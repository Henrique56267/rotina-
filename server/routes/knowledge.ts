import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  createDocument,
  deleteDocument,
  listDocuments,
  searchDocuments,
} from '../services/knowledgeService.js';

export const knowledgeRouter = Router();
knowledgeRouter.use(requireAuth);

const docSchema = z.object({
  title: z.string().min(1).max(180),
  content: z.string().min(1).max(200000),
  docType: z.enum(['note', 'document', 'idea', 'reference', 'conversation_excerpt']).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  projectId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

knowledgeRouter.get('/', (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  if (q.trim()) {
    res.json({ documents: searchDocuments(req.user!.id, q, 20) });
    return;
  }
  res.json({ documents: listDocuments(req.user!.id) });
});

knowledgeRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = docSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Documento inválido.' });
    return;
  }
  try {
    const document = createDocument(req.user!.id, parsed.data);
    res.status(201).json({ document });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar documento.' });
  }
});

knowledgeRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteDocument(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Documento não encontrado.' });
    return;
  }
  res.json({ ok: true });
});
