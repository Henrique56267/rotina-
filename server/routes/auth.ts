import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { config } from '../config.js';
import {
  generateId,
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../security/crypto.js';
import { mapUserRow, requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import { createRateLimiter } from '../security/rateLimit.js';
import { logAudit } from '../services/auditService.js';

export const authRouter = Router();

const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20, label: 'auth' });

const registerSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(100),
  locale: z.enum(['pt-BR', 'en', 'es', 'fr', 'de', 'it', 'ja', 'zh']).optional(),
  timezone: z.string().min(1).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(128),
});

function issueSession(userId: string, userAgent?: string): { token: string; expiresAt: string } {
  const db = getDb();
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(generateId('ses'), userId, hashToken(token), userAgent || null, expiresAt, new Date().toISOString());
  return { token, expiresAt };
}

authRouter.post('/register', authLimiter, (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos.', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
    return;
  }

  const id = generateId('usr');
  const now = new Date().toISOString();
  const locale = parsed.data.locale || 'pt-BR';
  const timezone = parsed.data.timezone || 'America/Sao_Paulo';

  db.prepare(
    `INSERT INTO users (id, email, display_name, password_hash, locale, timezone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, email, parsed.data.displayName.trim(), hashPassword(parsed.data.password), locale, timezone, now);

  const session = issueSession(id, req.headers['user-agent']);
  res.cookie(config.sessionCookieName, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    maxAge: config.sessionTtlDays * 24 * 60 * 60 * 1000,
  });

  logAudit({
    userId: id,
    actor: 'user',
    eventType: 'auth.registered',
    resourceType: 'user',
    resourceId: id,
    summary: `Conta criada para ${email}`,
  });

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as never;
  res.status(201).json({ user: mapUserRow(row), token: session.token });
});

authRouter.post('/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Credenciais inválidas.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.trim().toLowerCase();
  const row = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email) as { id: string; password_hash: string } | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    return;
  }

  const session = issueSession(row.id, req.headers['user-agent']);
  res.cookie(config.sessionCookieName, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    maxAge: config.sessionTtlDays * 24 * 60 * 60 * 1000,
  });

  logAudit({
    userId: row.id,
    actor: 'user',
    eventType: 'auth.login',
    resourceType: 'session',
    summary: 'Sessão iniciada',
  });

  res.json({ user: mapUserRow(row as never), token: session.token });
});

authRouter.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  if (req.sessionId) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
  }
  res.clearCookie(config.sessionCookieName);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
