import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import { listAgents } from '../agents/registry.js';
import { cancelAgentRun, listAgentRuns } from '../agents/orchestrator.js';
import {
  approveAndExecuteAction,
  listActions,
  proposeAction,
  rejectOrCancelAction,
} from '../services/automationService.js';
import { listAuditLogs } from '../services/auditService.js';

export const automationRouter = Router();
automationRouter.use(requireAuth);

automationRouter.get('/agents', (_req, res) => {
  res.json({ agents: listAgents() });
});

automationRouter.get('/runs', (req: AuthenticatedRequest, res) => {
  res.json({ runs: listAgentRuns(req.user!.id, 50) });
});

automationRouter.post('/runs/:id/cancel', (req: AuthenticatedRequest, res) => {
  const ok = cancelAgentRun(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Execução não encontrada.' });
    return;
  }
  res.json({ ok: true });
});

automationRouter.get('/actions', (req: AuthenticatedRequest, res) => {
  res.json({ actions: listActions(req.user!.id) });
});

const proposeSchema = z.object({
  toolName: z.string().min(1).max(120),
  objective: z.string().min(1).max(240),
  category: z.enum(['A', 'B', 'C', 'D']),
  impact: z.string().min(1).max(400),
  payload: z.record(z.unknown()),
  requiredPermissions: z.array(z.string()).default([]),
  idempotencyKey: z.string().max(120).optional(),
});

automationRouter.post('/actions', (req: AuthenticatedRequest, res) => {
  const parsed = proposeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Proposta de ação inválida.' });
    return;
  }
  const result = proposeAction(req.user!.id, parsed.data);
  res.status(result.deduplicated ? 200 : 201).json(result);
});

automationRouter.post('/actions/:id/approve', async (req: AuthenticatedRequest, res) => {
  try {
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : undefined;
    const action = await approveAndExecuteAction(req.user!.id, String(req.params.id), {
      confirmPassword,
    });
    res.json({ action });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao executar ação.';
    const status = /senha|reautentica/i.test(msg) ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

automationRouter.post('/actions/:id/reject', (req: AuthenticatedRequest, res) => {
  try {
    const action = rejectOrCancelAction(req.user!.id, String(req.params.id), 'rejected');
    if (!action) {
      res.status(404).json({ error: 'Ação não encontrada.' });
      return;
    }
    res.json({ action });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao recusar ação.' });
  }
});

automationRouter.post('/actions/:id/cancel', (req: AuthenticatedRequest, res) => {
  try {
    const action = rejectOrCancelAction(req.user!.id, String(req.params.id), 'cancelled');
    if (!action) {
      res.status(404).json({ error: 'Ação não encontrada.' });
      return;
    }
    res.json({ action });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao cancelar ação.' });
  }
});

automationRouter.get('/audit', (req: AuthenticatedRequest, res) => {
  res.json({ logs: listAuditLogs(req.user!.id, 120) });
});
