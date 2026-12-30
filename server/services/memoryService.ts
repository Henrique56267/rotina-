import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import { detectSensitiveData } from '../security/promptGuard.js';
import { logAudit } from './auditService.js';
import type { MemoryItem, MemoryLayer } from '../../shared/types.js';

interface MemoryRow {
  id: string;
  layer: string;
  key: string;
  content: string;
  source: string;
  confidence: number;
  is_sensitive: number;
  enabled: number;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapMemoryRow(r: MemoryRow): MemoryItem {
  return {
    id: r.id,
    layer: r.layer as MemoryLayer,
    key: r.key,
    content: r.content,
    source: r.source,
    confidence: r.confidence,
    isSensitive: Boolean(r.is_sensitive),
    enabled: Boolean(r.enabled),
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

export function cosineSimilarity(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const fa = new Map<string, number>();
  const fb = new Map<string, number>();
  for (const t of ta) fa.set(t, (fa.get(t) || 0) + 1);
  for (const t of tb) fb.set(t, (fb.get(t) || 0) + 1);

  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [k, v] of fa.entries()) {
    magA += v * v;
    if (fb.has(k)) dot += v * (fb.get(k) || 0);
  }
  for (const v of fb.values()) magB += v * v;
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function listMemories(
  userId: string,
  options?: { layer?: MemoryLayer; includeDisabled?: boolean; includeExpired?: boolean }
): MemoryItem[] {
  const db = getDb();
  const clauses = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  if (options?.layer) {
    clauses.push('layer = ?');
    params.push(options.layer);
  }
  if (!options?.includeDisabled) {
    clauses.push('enabled = 1');
  }
  if (!options?.includeExpired) {
    clauses.push('(expires_at IS NULL OR expires_at > ?)');
    params.push(new Date().toISOString());
  }

  const rows = db
    .prepare(
      `SELECT id, layer, key, content, source, confidence, is_sensitive, enabled, expires_at, created_at, updated_at
       FROM memories
       WHERE ${clauses.join(' AND ')}
       ORDER BY updated_at DESC`
    )
    .all(...params) as unknown as MemoryRow[];

  return rows.map(mapMemoryRow);
}

export function searchMemories(userId: string, query: string, limit = 8): Array<MemoryItem & { score: number }> {
  const items = listMemories(userId, { includeDisabled: false, includeExpired: false });
  if (!query.trim()) {
    return items.slice(0, limit).map((m) => ({ ...m, score: 1 }));
  }

  return items
    .map((m) => {
      const score = Math.max(
        cosineSimilarity(query, `${m.key} ${m.content}`),
        m.content.toLowerCase().includes(query.toLowerCase()) || m.key.toLowerCase().includes(query.toLowerCase())
          ? 0.85
          : 0
      );
      return { ...m, score };
    })
    .filter((m) => m.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function createMemory(
  userId: string,
  input: {
    layer: MemoryLayer;
    key: string;
    content: string;
    source: string;
    confidence?: number;
    isSensitive?: boolean;
    enabled?: boolean;
    expiresAt?: string | null;
    allowSensitiveExplicit?: boolean;
  }
): { item: MemoryItem; deduplicated: boolean; blockedSensitive?: boolean } {
  const autoSensitive = detectSensitiveData(`${input.key} ${input.content}`);
  const isSensitive = Boolean(input.isSensitive || autoSensitive);

  // Never automatically store inferred sensitive information without explicit user action
  if (isSensitive && !input.allowSensitiveExplicit && input.source.startsWith('auto')) {
    throw new Error('Sensitive data cannot be stored automatically without explicit user consent.');
  }

  // Deduplication check across active memories in the same layer
  const existing = listMemories(userId, { layer: input.layer, includeDisabled: true, includeExpired: false });
  const duplicate = existing.find(
    (m) =>
      m.key.toLowerCase() === input.key.trim().toLowerCase() ||
      cosineSimilarity(m.content, input.content) >= 0.92
  );

  const db = getDb();
  const now = new Date().toISOString();

  if (duplicate) {
    db.prepare(
      `UPDATE memories
       SET content = ?, source = ?, confidence = ?, is_sensitive = ?, expires_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      input.content.trim(),
      input.source,
      Math.max(0, Math.min(1, input.confidence ?? duplicate.confidence)),
      isSensitive ? 1 : duplicate.isSensitive ? 1 : 0,
      input.expiresAt !== undefined ? input.expiresAt : duplicate.expiresAt,
      now,
      duplicate.id,
      userId
    );
    logAudit({
      userId,
      actor: input.source,
      eventType: 'memory.updated',
      resourceType: 'memory',
      resourceId: duplicate.id,
      summary: `Memória atualizada por deduplicação: ${duplicate.key}`,
    });
    const updated = db
      .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
      .get(duplicate.id, userId) as unknown as MemoryRow;
    return { item: mapMemoryRow(updated), deduplicated: true };
  }

  const id = generateId('mem');
  db.prepare(
    `INSERT INTO memories (id, user_id, layer, key, content, source, confidence, is_sensitive, enabled, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.layer,
    input.key.trim(),
    input.content.trim(),
    input.source,
    Math.max(0, Math.min(1, input.confidence ?? 1.0)),
    isSensitive ? 1 : 0,
    input.enabled === false ? 0 : 1,
    input.expiresAt ?? null,
    now,
    now
  );

  logAudit({
    userId,
    actor: input.source,
    eventType: 'memory.created',
    resourceType: 'memory',
    resourceId: id,
    summary: `Memória criada (${input.layer}): ${input.key}`,
    metadata: { isSensitive },
  });

  const created = db
    .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .get(id, userId) as unknown as MemoryRow;
  return { item: mapMemoryRow(created), deduplicated: false };
}

export function updateMemory(
  userId: string,
  memoryId: string,
  patch: Partial<{
    layer: MemoryLayer;
    key: string;
    content: string;
    confidence: number;
    isSensitive: boolean;
    enabled: boolean;
    expiresAt: string | null;
  }>
): MemoryItem | null {
  const db = getDb();
  const current = db
    .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .get(memoryId, userId) as unknown as MemoryRow | undefined;
  if (!current) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE memories
     SET layer = ?, key = ?, content = ?, confidence = ?, is_sensitive = ?, enabled = ?, expires_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    patch.layer ?? current.layer,
    patch.key !== undefined ? patch.key.trim() : current.key,
    patch.content !== undefined ? patch.content.trim() : current.content,
    patch.confidence !== undefined ? Math.max(0, Math.min(1, patch.confidence)) : current.confidence,
    patch.isSensitive !== undefined ? (patch.isSensitive ? 1 : 0) : current.is_sensitive,
    patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : current.enabled,
    patch.expiresAt !== undefined ? patch.expiresAt : current.expires_at,
    now,
    memoryId,
    userId
  );

  logAudit({
    userId,
    actor: 'user',
    eventType: 'memory.updated',
    resourceType: 'memory',
    resourceId: memoryId,
    summary: `Memória editada: ${patch.key ?? current.key}`,
  });

  const updated = db
    .prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .get(memoryId, userId) as unknown as MemoryRow;
  return mapMemoryRow(updated);
}

export function deleteMemory(userId: string, memoryId: string): boolean {
  const db = getDb();
  const result = db.prepare('DELETE FROM memories WHERE id = ? AND user_id = ?').run(memoryId, userId);
  if (result.changes > 0) {
    logAudit({
      userId,
      actor: 'user',
      eventType: 'memory.deleted',
      resourceType: 'memory',
      resourceId: memoryId,
      summary: 'Memória excluída pelo usuário',
    });
    return true;
  }
  return false;
}
