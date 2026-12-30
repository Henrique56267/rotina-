import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import { createRateLimiter } from '../security/rateLimit.js';
import { runOrchestrator, cancelAgentRun } from '../agents/orchestrator.js';
import { getProviderStatuses } from '../ai/router.js';
import { SUPPORTED_LOCALES } from '../services/i18n.js';

export const chatRouter = Router();
chatRouter.use(requireAuth);

const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, label: 'chat' });

chatRouter.get('/providers', (_req, res) => {
  res.json({ providers: getProviderStatuses(), locales: SUPPORTED_LOCALES });
});

chatRouter.get('/conversations', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.id, c.title, c.locale, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as message_count
       FROM conversations c
       WHERE c.user_id = ?
       ORDER BY c.updated_at DESC
       LIMIT 100`
    )
    .all(req.user!.id) as Array<{
    id: string;
    title: string;
    locale: string;
    created_at: string;
    updated_at: string;
    message_count: number;
  }>;

  res.json({
    conversations: rows.map((r) => ({
      id: r.id,
      title: r.title,
      locale: r.locale,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      messageCount: Number(r.message_count),
    })),
  });
});

chatRouter.post('/conversations', (req: AuthenticatedRequest, res) => {
  const title = typeof req.body?.title === 'string' && req.body.title.trim()
    ? req.body.title.trim().slice(0, 120)
    : 'Nova conversa';
  const db = getDb();
  const id = generateId('cnv');
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO conversations (id, user_id, title, locale, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, req.user!.id, title, req.user!.locale, now, now);

  res.status(201).json({
    conversation: { id, title, locale: req.user!.locale, createdAt: now, updatedAt: now, messageCount: 0 },
  });
});

chatRouter.get('/conversations/:id/messages', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const convId = String(req.params.id);
  const conv = db
    .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
    .get(convId, req.user!.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversa não encontrada.' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC')
    .all(convId, req.user!.id) as Array<{
    id: string;
    conversation_id: string;
    role: string;
    content: string;
    provider: string | null;
    model: string | null;
    agents_used: string | null;
    run_id: string | null;
    sources: string | null;
    locale: string | null;
    created_at: string;
  }>;

  res.json({
    messages: rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      role: r.role,
      content: r.content,
      provider: r.provider || undefined,
      model: r.model || undefined,
      agentsUsed: r.agents_used ? JSON.parse(r.agents_used) : [],
      runId: r.run_id,
      sources: r.sources ? JSON.parse(r.sources) : [],
      locale: r.locale || undefined,
      createdAt: r.created_at,
    })),
  });
});

chatRouter.delete('/conversations/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const resDel = db
    .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.user!.id);
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'Conversa não encontrada.' });
    return;
  }
  res.json({ ok: true });
});

const streamSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(8000),
  sourceMode: z.enum(['text', 'voice']).optional(),
});

chatRouter.post('/stream', chatLimiter, async (req: AuthenticatedRequest, res) => {
  const parsed = streamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Mensagem inválida.' });
    return;
  }

  const db = getDb();
  const user = req.user!;
  const now = new Date().toISOString();

  let conversationId = parsed.data.conversationId;
  if (conversationId) {
    const exists = db
      .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
      .get(conversationId, user.id);
    if (!exists) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }
  } else {
    conversationId = generateId('cnv');
    const title = parsed.data.message.trim().slice(0, 56) || 'Nova conversa';
    db.prepare(
      'INSERT INTO conversations (id, user_id, title, locale, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(conversationId, user.id, title, user.locale, now, now);
  }

  // Load recent history before persisting current turn
  const historyRows = db
    .prepare(
      'SELECT role, content FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 12'
    )
    .all(conversationId, user.id) as Array<{ role: 'user' | 'assistant'; content: string }>;
  const history = historyRows.reverse();

  // Persist user message
  db.prepare(
    `INSERT INTO messages (id, conversation_id, user_id, role, content, locale, created_at)
     VALUES (?, ?, ?, 'user', ?, ?, ?)`
  ).run(generateId('msg'), conversationId, user.id, parsed.data.message.trim(), user.locale, now);

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let activeRunId: string | null = null;
  let closed = false;

  const sendEvent = (type: string, data: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    if (type === 'meta' && typeof data.runId === 'string') {
      activeRunId = data.runId;
    }
    res.write(`event: ${type}\ndata: ${JSON.stringify({ ...data, conversationId })}\n\n`);
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
      if (activeRunId) {
        cancelAgentRun(user.id, activeRunId);
      }
    }
  });

  try {
    const startMs = Date.now();
    const outcome = await runOrchestrator({
      user,
      conversationId,
      userMessage: parsed.data.message.trim(),
      history,
      emit: (ev) => sendEvent(ev.type, ev.data),
    });

    const finishedAt = new Date().toISOString();
    const msgId = generateId('msg');
    db.prepare(
      `INSERT INTO messages (id, conversation_id, user_id, role, content, provider, model, agents_used, run_id, sources, locale, created_at)
       VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      msgId,
      conversationId,
      user.id,
      outcome.responseText || (outcome.cancelled ? '[Execução cancelada pelo usuário]' : ''),
      outcome.provider,
      outcome.model,
      JSON.stringify(outcome.agentsUsed),
      outcome.runId,
      JSON.stringify(outcome.sources),
      outcome.locale,
      finishedAt
    );

    db.prepare('UPDATE conversations SET updated_at = ?, locale = ? WHERE id = ? AND user_id = ?').run(
      finishedAt,
      outcome.locale,
      conversationId,
      user.id
    );

    if (parsed.data.sourceMode === 'voice') {
      db.prepare(
        `INSERT INTO voice_history (id, user_id, conversation_id, transcript, response_text, locale, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        generateId('vox'),
        user.id,
        conversationId,
        parsed.data.message.trim(),
        outcome.responseText,
        outcome.locale,
        Date.now() - startMs,
        finishedAt
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao processar conversa.';
    sendEvent('error', { message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});
