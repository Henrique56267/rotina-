import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import type { AuditLogItem } from '../../shared/types.js';

export function logAudit(params: {
  userId: string;
  actor: string;
  eventType: string;
  resourceType: string;
  resourceId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): AuditLogItem {
  const db = getDb();
  const id = generateId('aud');
  const createdAt = new Date().toISOString();
  const metadata = params.metadata || {};

  db.prepare(
    `INSERT INTO audit_logs (id, user_id, actor, event_type, resource_type, resource_id, summary, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.actor,
    params.eventType,
    params.resourceType,
    params.resourceId ?? null,
    params.summary,
    JSON.stringify(metadata),
    createdAt
  );

  return {
    id,
    actor: params.actor,
    eventType: params.eventType,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    summary: params.summary,
    metadata,
    createdAt,
  };
}

export function listAuditLogs(userId: string, limit = 100): AuditLogItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, actor, event_type, resource_type, resource_id, summary, metadata, created_at
       FROM audit_logs
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, Math.max(1, Math.min(500, limit))) as Array<{
    id: string;
    actor: string;
    event_type: string;
    resource_type: string;
    resource_id: string | null;
    summary: string;
    metadata: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    actor: r.actor,
    eventType: r.event_type,
    resourceType: r.resource_type,
    resourceId: r.resource_id,
    summary: r.summary,
    metadata: safeJsonParse(r.metadata, {}),
    createdAt: r.created_at,
  }));
}

function safeJsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
