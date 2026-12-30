import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import { cosineSimilarity } from './memoryService.js';
import { logAudit } from './auditService.js';
import type { KnowledgeDocument } from '../../shared/types.js';

interface DocRow {
  id: string;
  title: string;
  content: string;
  doc_type: string;
  tags: string;
  source: string;
  project_id: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

const mapDoc = (r: DocRow): KnowledgeDocument => ({
  id: r.id,
  title: r.title,
  content: r.content,
  docType: r.doc_type as KnowledgeDocument['docType'],
  tags: safeParseArray(r.tags),
  source: r.source,
  projectId: r.project_id,
  dueDate: r.due_date,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function safeParseArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function listDocuments(userId: string): KnowledgeDocument[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId) as unknown as DocRow[];
  return rows.map(mapDoc);
}

export function createDocument(
  userId: string,
  input: {
    title: string;
    content: string;
    docType?: KnowledgeDocument['docType'];
    tags?: string[];
    source?: string;
    projectId?: string | null;
    dueDate?: string | null;
  }
): KnowledgeDocument {
  if (input.content.length > 200_000) {
    throw new Error('Document exceeds maximum allowed size (200KB)');
  }
  const db = getDb();
  const id = generateId('doc');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO documents (id, user_id, title, content, doc_type, tags, source, project_id, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.title.trim(),
    input.content.trim(),
    input.docType || 'note',
    JSON.stringify(input.tags || []),
    input.source || 'manual',
    input.projectId ?? null,
    input.dueDate ?? null,
    now,
    now
  );

  logAudit({
    userId,
    actor: 'user',
    eventType: 'document.created',
    resourceType: 'document',
    resourceId: id,
    summary: `Documento adicionado: ${input.title}`,
  });

  return mapDoc(
    db.prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(id, userId) as unknown as DocRow
  );
}

export function deleteDocument(userId: string, docId: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(docId, userId);
  return res.changes > 0;
}

export function searchDocuments(
  userId: string,
  query: string,
  limit = 6
): Array<KnowledgeDocument & { score: number; excerpt: string }> {
  const docs = listDocuments(userId);
  if (!query.trim()) {
    return docs.slice(0, limit).map((d) => ({
      ...d,
      score: 1,
      excerpt: d.content.slice(0, 220),
    }));
  }

  return docs
    .map((d) => {
      const hay = `${d.title} ${d.tags.join(' ')} ${d.content}`;
      const score = Math.max(
        cosineSimilarity(query, hay),
        hay.toLowerCase().includes(query.toLowerCase()) ? 0.85 : 0
      );
      const excerpt = d.content.slice(0, 240);
      return { ...d, score, excerpt };
    })
    .filter((d) => d.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
