import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  dismissAlert,
  isWithinQuietHours,
  refreshProactiveAlerts,
} from '../services/proactiveService.js';

export const proactiveRouter = Router();
proactiveRouter.use(requireAuth);

proactiveRouter.get('/', (req: AuthenticatedRequest, res) => {
  const alerts = refreshProactiveAlerts(req.user!);
  res.json({
    alerts,
    proactiveEnabled: req.user!.proactiveEnabled,
    quietHoursActive: isWithinQuietHours(req.user!),
    quietHoursStart: req.user!.quietHoursStart,
    quietHoursEnd: req.user!.quietHoursEnd,
  });
});

proactiveRouter.post('/:id/dismiss', (req: AuthenticatedRequest, res) => {
  const ok = dismissAlert(req.user!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Alerta não encontrado.' });
    return;
  }
  res.json({ ok: true });
});
