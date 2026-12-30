import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import { config } from '../config.js';
import {
  deleteUserAccount,
  exportAllUserData,
  getPrivacyDashboard,
  wipeUserDataCategory,
} from '../services/privacyService.js';

export const privacyRouter = Router();
privacyRouter.use(requireAuth);

privacyRouter.get('/', (req: AuthenticatedRequest, res) => {
  res.json(getPrivacyDashboard(req.user!));
});

privacyRouter.get('/export', (req: AuthenticatedRequest, res) => {
  const payload = exportAllUserData(req.user!);
  res.setHeader('Content-Disposition', `attachment; filename="aveniq-export-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(payload);
});

const wipeSchema = z.object({
  category: z.enum(['memories', 'conversations', 'voice', 'alerts', 'all_content']),
});

privacyRouter.post('/wipe', (req: AuthenticatedRequest, res) => {
  const parsed = wipeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Categoria inválida.' });
    return;
  }
  const deletedCount = wipeUserDataCategory(req.user!.id, parsed.data.category);
  res.json({ ok: true, deletedCount });
});

privacyRouter.post('/delete-account', (req: AuthenticatedRequest, res) => {
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (!confirmPassword) {
    res.status(400).json({ error: 'Confirme sua senha para excluir a conta.' });
    return;
  }
  try {
    deleteUserAccount(req.user!.id, confirmPassword);
    res.clearCookie(config.sessionCookieName);
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'Erro ao excluir conta.' });
  }
});
