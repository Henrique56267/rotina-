import { getDb } from '../db/index.js';
import { generateId, verifyPassword } from '../security/crypto.js';
import { logAudit } from './auditService.js';
import { createEvent, createTask, deleteEvent, deleteTask, updateTask } from './lifeService.js';
import { createMemory, deleteMemory } from './memoryService.js';
import { createDocument } from './knowledgeService.js';
import type { ActionCategory, ActionRecord, ActionStatus } from '../../shared/types.js';

interface ActionRow {
  id: string;
  run_id: string | null;
  tool_name: string;
  objective: string;
  category: string;
  impact: string;
  payload: string;
  required_permissions: string;
  status: string;
  requires_reauth: number;
  verified: number;
  result: string | null;
  error: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

const mapAction = (r: ActionRow): ActionRecord => ({
  id: r.id,
  runId: r.run_id,
  toolName: r.tool_name,
  objective: r.objective,
  category: r.category as ActionCategory,
  impact: r.impact,
  payload: safeParse(r.payload, {}),
  requiredPermissions: safeParse(r.required_permissions, []),
  status: r.status as ActionStatus,
  requiresReauth: Boolean(r.requires_reauth),
  verified: Boolean(r.verified),
  result: r.result ? safeParse(r.result, null) : null,
  error: r.error,
  idempotencyKey: r.idempotency_key,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function safeParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function listActions(userId: string, status?: ActionStatus): ActionRecord[] {
  const db = getDb();
  const rows = status
    ? (db
        .prepare('SELECT * FROM actions WHERE user_id = ? AND status = ? ORDER BY created_at DESC LIMIT 100')
        .all(userId, status) as unknown as ActionRow[])
    : (db
        .prepare('SELECT * FROM actions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
        .all(userId) as unknown as ActionRow[]);
  return rows.map(mapAction);
}

export function getAction(userId: string, actionId: string): ActionRecord | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM actions WHERE id = ? AND user_id = ?')
    .get(actionId, userId) as unknown as ActionRow | undefined;
  return row ? mapAction(row) : null;
}

export function proposeAction(
  userId: string,
  input: {
    runId?: string | null;
    toolName: string;
    objective: string;
    category: ActionCategory;
    impact: string;
    payload: Record<string, unknown>;
    requiredPermissions: string[];
    idempotencyKey?: string;
  }
): { action: ActionRecord; deduplicated: boolean } {
  const db = getDb();
  const idempotencyKey = input.idempotencyKey || `${input.toolName}:${generateId('idem')}`;

  const existing = db
    .prepare('SELECT * FROM actions WHERE user_id = ? AND idempotency_key = ?')
    .get(userId, idempotencyKey) as unknown as ActionRow | undefined;
  if (existing) {
    return { action: mapAction(existing), deduplicated: true };
  }

  const id = generateId('act');
  const now = new Date().toISOString();
  const requiresReauth = input.category === 'D';
  const initialStatus: ActionStatus =
    input.category === 'A' ? 'approved' : 'pending_approval';

  db.prepare(
    `INSERT INTO actions (id, user_id, run_id, tool_name, objective, category, impact, payload, required_permissions, status, requires_reauth, verified, result, error, idempotency_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.runId ?? null,
    input.toolName,
    input.objective,
    input.category,
    input.impact,
    JSON.stringify(input.payload),
    JSON.stringify(input.requiredPermissions),
    initialStatus,
    requiresReauth ? 1 : 0,
    idempotencyKey,
    now,
    now
  );

  logAudit({
    userId,
    actor: input.runId ? `agent:${input.runId}` : 'aveniq-core',
    eventType: 'action.proposed',
    resourceType: 'action',
    resourceId: id,
    summary: `Ação proposta (Cat. ${input.category}): ${input.objective}`,
    metadata: { toolName: input.toolName, requiresReauth },
  });

  const created = db
    .prepare('SELECT * FROM actions WHERE id = ? AND user_id = ?')
    .get(id, userId) as unknown as ActionRow;
  return { action: mapAction(created), deduplicated: false };
}

export async function approveAndExecuteAction(
  userId: string,
  actionId: string,
  options?: { confirmPassword?: string }
): Promise<ActionRecord> {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM actions WHERE id = ? AND user_id = ?')
    .get(actionId, userId) as unknown as ActionRow | undefined;

  if (!row) throw new Error('Action not found');
  if (row.status === 'completed') return mapAction(row);
  if (row.status === 'cancelled' || row.status === 'rejected') {
    throw new Error(`Action is already ${row.status}`);
  }

  // Category D requires password re-authentication
  if (row.category === 'D' || row.requires_reauth) {
    if (!options?.confirmPassword) {
      throw new Error('Ação de alto impacto (Categoria D) exige confirmação de senha.');
    }
    const user = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;
    if (!user || !verifyPassword(options.confirmPassword, user.password_hash)) {
      logAudit({
        userId,
        actor: 'user',
        eventType: 'action.reauth_failed',
        resourceType: 'action',
        resourceId: actionId,
        summary: 'Falha na reautenticação para ação de alto impacto',
      });
      throw new Error('Senha de confirmação inválida.');
    }
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    'executing',
    now,
    actionId,
    userId
  );

  const payload = safeParse<Record<string, unknown>>(row.payload, {});
  try {
    const execResult = await executeRegisteredTool(userId, row.tool_name, payload);
    const verified = execResult.verified;

    if (!verified) {
      throw new Error(execResult.error || 'Falha na verificação do resultado da operação.');
    }

    db.prepare(
      `UPDATE actions SET status = 'completed', verified = 1, result = ?, error = NULL, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(JSON.stringify(execResult.data), new Date().toISOString(), actionId, userId);

    logAudit({
      userId,
      actor: 'user',
      eventType: 'action.completed',
      resourceType: 'action',
      resourceId: actionId,
      summary: `Ação concluída e verificada (Cat. ${row.category}): ${row.objective}`,
      metadata: { toolName: row.tool_name },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution error';
    db.prepare(
      `UPDATE actions SET status = 'failed', verified = 0, error = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(message, new Date().toISOString(), actionId, userId);

    logAudit({
      userId,
      actor: 'aveniq-automation',
      eventType: 'action.failed',
      resourceType: 'action',
      resourceId: actionId,
      summary: `Ação falhou: ${row.objective} (${message})`,
    });
  }

  return getAction(userId, actionId)!;
}

export function rejectOrCancelAction(
  userId: string,
  actionId: string,
  mode: 'rejected' | 'cancelled'
): ActionRecord | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM actions WHERE id = ? AND user_id = ?')
    .get(actionId, userId) as unknown as ActionRow | undefined;
  if (!row) return null;
  if (row.status === 'completed') {
    throw new Error('Cannot cancel an action that is already completed');
  }
  db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    mode,
    new Date().toISOString(),
    actionId,
    userId
  );
  logAudit({
    userId,
    actor: 'user',
    eventType: `action.${mode}`,
    resourceType: 'action',
    resourceId: actionId,
    summary: `Ação ${mode === 'rejected' ? 'recusada' : 'cancelada'}: ${row.objective}`,
  });
  return getAction(userId, actionId);
}

async function executeRegisteredTool(
  userId: string,
  toolName: string,
  payload: Record<string, unknown>
): Promise<{ verified: boolean; data: Record<string, unknown>; error?: string }> {
  const db = getDb();

  switch (toolName) {
    case 'life.create_task': {
      const title = String(payload.title || '').trim();
      if (!title) return { verified: false, data: {}, error: 'Título da tarefa ausente.' };
      const task = createTask(userId, {
        title,
        description: payload.description ? String(payload.description) : '',
        priority: (payload.priority as 'low' | 'medium' | 'high' | 'urgent') || 'medium',
        dueDate: payload.dueDate ? String(payload.dueDate) : null,
        estimatedMinutes: payload.estimatedMinutes ? Number(payload.estimatedMinutes) : 30,
        source: 'aveniq-agent',
      });
      const check = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(task.id, userId);
      return { verified: Boolean(check), data: { task } };
    }

    case 'life.complete_task': {
      const taskId = String(payload.taskId || '');
      const updated = updateTask(userId, taskId, { status: 'done' });
      return {
        verified: Boolean(updated && updated.status === 'done'),
        data: { task: updated },
        error: updated ? undefined : 'Tarefa não encontrada para verificação.',
      };
    }

    case 'life.delete_task': {
      const taskId = String(payload.taskId || '');
      const deleted = deleteTask(userId, taskId);
      const stillThere = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
      return {
        verified: deleted && !stillThere,
        data: { deletedTaskId: taskId },
        error: deleted ? undefined : 'Tarefa não encontrada.',
      };
    }

    case 'life.create_event': {
      const title = String(payload.title || '').trim();
      const startTime = String(payload.startTime || '');
      const endTime = String(payload.endTime || '');
      if (!title || !startTime || !endTime) {
        return { verified: false, data: {}, error: 'Dados incompletos para criar compromisso.' };
      }
      const event = createEvent(userId, {
        title,
        description: payload.description ? String(payload.description) : '',
        startTime,
        endTime,
        location: payload.location ? String(payload.location) : '',
        category: (payload.category as 'meeting' | 'appointment' | 'event' | 'focus' | 'personal') || 'event',
        source: 'aveniq-agent',
      });
      const check = db
        .prepare('SELECT id FROM calendar_events WHERE id = ? AND user_id = ?')
        .get(event.id, userId);
      return { verified: Boolean(check), data: { event } };
    }

    case 'life.delete_event': {
      const eventId = String(payload.eventId || '');
      const deleted = deleteEvent(userId, eventId);
      return {
        verified: deleted,
        data: { deletedEventId: eventId },
        error: deleted ? undefined : 'Compromisso não encontrado.',
      };
    }

    case 'memory.save': {
      const res = createMemory(userId, {
        layer: (payload.layer as 'long_term' | 'preference' | 'activity' | 'temporal' | 'session') || 'long_term',
        key: String(payload.key || 'Nota pessoal'),
        content: String(payload.content || ''),
        source: 'user-approved-agent',
        isSensitive: Boolean(payload.isSensitive),
        allowSensitiveExplicit: true,
      });
      const check = db
        .prepare('SELECT id FROM memories WHERE id = ? AND user_id = ?')
        .get(res.item.id, userId);
      return { verified: Boolean(check), data: { memory: res.item, deduplicated: res.deduplicated } };
    }

    case 'memory.delete': {
      const memoryId = String(payload.memoryId || '');
      const deleted = deleteMemory(userId, memoryId);
      return {
        verified: deleted,
        data: { deletedMemoryId: memoryId },
        error: deleted ? undefined : 'Memória não encontrada.',
      };
    }

    case 'knowledge.create_note': {
      const doc = createDocument(userId, {
        title: String(payload.title || 'Nova nota'),
        content: String(payload.content || ''),
        docType: 'note',
        source: 'aveniq-agent',
      });
      return { verified: Boolean(doc.id), data: { document: doc } };
    }

    case 'communication.create_draft': {
      const to = String(payload.to || 'Destinatário não especificado');
      const subject = String(payload.subject || 'Rascunho de mensagem');
      const body = String(payload.body || '');
      const doc = createDocument(userId, {
        title: `[Rascunho] ${subject}`,
        content: `Para: ${to}\nAssunto: ${subject}\n\n${body}`,
        docType: 'note',
        tags: ['draft', 'communication'],
        source: 'aveniq-communication',
      });
      return {
        verified: Boolean(doc.id),
        data: {
          document: doc,
          note: 'Rascunho salvo localmente em Conhecimento. Nenhum e-mail ou mensagem externa foi enviada.',
        },
      };
    }

    case 'communication.send_external': {
      return {
        verified: false,
        data: {},
        error:
          'Envio externo bloqueado: nenhum provedor de e-mail/mensageria OAuth está conectado e verificado nesta conta. O rascunho permanece seguro localmente.',
      };
    }

    case 'device.call_service': {
      return {
        verified: false,
        data: {},
        error:
          'Dispositivo externo não conectado/verificado. Conecte sua instância Home Assistant em AVENIQ CONNECT primeiro.',
      };
    }

    default:
      return {
        verified: false,
        data: {},
        error: `Ferramenta não suportada para execução automática: ${toolName}`,
      };
  }
}
