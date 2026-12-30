import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  createMemory,
  deleteMemory,
  listMemories,
  searchMemories,
  updateMemory,
} from '../services/memoryService.js';
import type { MemoryLayer } from '../../shared/types.js';

export const memoriesRouter = Router();
memoriesRouter.use(requireAuth);

const layers = ['conversation', 'session', 'preference', 'activity', 'long_term', 'temporal'] as const;

const createSchema = z.object({
  layer: z.enum(layers),
  key: z.string().min(1).max(120),
  content: z.string().min(1).max(4000),
  confidence: z.number().min(0).max(1).optional(),
  isSensitive: z.boolean().optional(),
  enabled: z.boolean().optional(),
  expiresAt: z.string().nullable().optional(),
});

memoriesRouter.get('/', (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const layer = layers.includes(req.query.layer as MemoryLayer)
    ? (req.query.layer as MemoryLayer)
    : undefined;

  if (q.trim()) {
    res.json({ memories: searchMemories(req.user!.id, q, 25) });
    return;
  }
  res.json({
    memories: listMemories(req.user!.id, { layer, includeDisabled: true, includeExpired: true }),
  });
});

memoriesRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados de memória inválidos.' });
    return;
  }
  const result = createMemory(req.user!.id, {
    ...parsed.data,
    source: 'user',
    allowSensitiveExplicit: true,
  });
  res.status(result.deduplicated ? 200 : 201).json(result);
});

memoriesRouter.patch('/:id', (req: AuthenticatedRequest, res) => {
  const parsed = createSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Atualização inválida.' });
    return;
  }
  const item = updateMemory(req.user!.id, String(req.params.id), parsed.data);
  if (!item) {
    res.status(404).json({ error: 'Memória não encontrada.' });
    return;
  }
  res.json({ item });
});

memoriesRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteMemory(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Memória não encontrada.' });
    return;
  }
  res.json({ ok: true });
});
