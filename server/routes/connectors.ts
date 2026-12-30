import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  connectAndVerify,
  disconnectConnector,
  listConnectorsForUser,
} from '../services/connectorService.js';

export const connectorsRouter = Router();
connectorsRouter.use(requireAuth);

connectorsRouter.get('/', (req: AuthenticatedRequest, res) => {
  res.json({ connectors: listConnectorsForUser(req.user!.id) });
});

const connectSchema = z.object({
  token: z.string().max(400).optional(),
  baseUrl: z.string().max(300).optional(),
  accountLabel: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

connectorsRouter.post('/:id/connect', async (req: AuthenticatedRequest, res) => {
  const parsed = connectSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Parâmetros de conexão inválidos.' });
    return;
  }
  try {
    const result = await connectAndVerify(req.user!.id, String(req.params.id), parsed.data);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Falha na verificação do conector.' });
  }
});

connectorsRouter.post('/:id/disconnect', (req: AuthenticatedRequest, res) => {
  disconnectConnector(req.user!.id, String(req.params.id));
  res.json({ ok: true });
});
