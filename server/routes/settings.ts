import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { mapUserRow, requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import { logAudit } from '../services/auditService.js';
import { getPlanQuota } from '../services/planService.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

const settingsSchema = z.object({
  displayName: z.string().min(2).max(100).optional(),
  locale: z.enum(['pt-BR', 'en', 'es', 'fr', 'de', 'it', 'ja', 'zh']).optional(),
  timezone: z.string().min(1).max(80).optional(),
  communicationTone: z.enum(['balanced', 'concise', 'warm', 'executive']).optional(),
  organizationFormat: z.enum(['priority', 'chronological', 'energy']).optional(),
  preferredDayStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  preferredDayEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  memoryEnabled: z.boolean().optional(),
  autoMemoryEnabled: z.boolean().optional(),
  proactiveEnabled: z.boolean().optional(),
  voiceEnabled: z.boolean().optional(),
  micConsentGranted: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  alertFrequency: z.enum(['low', 'balanced', 'high']).optional(),
});

settingsRouter.patch('/', (req: AuthenticatedRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Configurações inválidas.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as {
    display_name: string;
    locale: string;
    timezone: string;
    communication_tone: string;
    organization_format: string;
    preferred_day_start: string;
    preferred_day_end: string;
    memory_enabled: number;
    auto_memory_enabled: number;
    proactive_enabled: number;
    voice_enabled: number;
    mic_consent_granted: number;
    quiet_hours_start: string;
    quiet_hours_end: string;
    alert_frequency: string;
  };
  const d = parsed.data;

  db.prepare(
    `UPDATE users SET
      display_name = ?, locale = ?, timezone = ?, communication_tone = ?, organization_format = ?,
      preferred_day_start = ?, preferred_day_end = ?, memory_enabled = ?, auto_memory_enabled = ?,
      proactive_enabled = ?, voice_enabled = ?, mic_consent_granted = ?, quiet_hours_start = ?,
      quiet_hours_end = ?, alert_frequency = ?
     WHERE id = ?`
  ).run(
    d.displayName ?? cur.display_name,
    d.locale ?? cur.locale,
    d.timezone ?? cur.timezone,
    d.communicationTone ?? cur.communication_tone,
    d.organizationFormat ?? cur.organization_format,
    d.preferredDayStart ?? cur.preferred_day_start,
    d.preferredDayEnd ?? cur.preferred_day_end,
    d.memoryEnabled !== undefined ? (d.memoryEnabled ? 1 : 0) : cur.memory_enabled,
    d.autoMemoryEnabled !== undefined ? (d.autoMemoryEnabled ? 1 : 0) : cur.auto_memory_enabled,
    d.proactiveEnabled !== undefined ? (d.proactiveEnabled ? 1 : 0) : cur.proactive_enabled,
    d.voiceEnabled !== undefined ? (d.voiceEnabled ? 1 : 0) : cur.voice_enabled,
    d.micConsentGranted !== undefined ? (d.micConsentGranted ? 1 : 0) : cur.mic_consent_granted,
    d.quietHoursStart ?? cur.quiet_hours_start,
    d.quietHoursEnd ?? cur.quiet_hours_end,
    d.alertFrequency ?? cur.alert_frequency,
    req.user!.id
  );

  logAudit({
    userId: req.user!.id,
    actor: 'user',
    eventType: 'settings.updated',
    resourceType: 'user',
    resourceId: req.user!.id,
    summary: `Preferências atualizadas: ${Object.keys(d).join(', ')}`,
  });

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as never;
  res.json({ user: mapUserRow(updated), quota: getPlanQuota(req.user!.id, req.user!.planTier) });
});

settingsRouter.get('/voice-history', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, conversation_id, transcript, response_text, locale, duration_ms, created_at
       FROM voice_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
    )
    .all(req.user!.id) as Array<{
    id: string;
    conversation_id: string | null;
    transcript: string;
    response_text: string;
    locale: string;
    duration_ms: number;
    created_at: string;
  }>;

  res.json({
    history: rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      transcript: r.transcript,
      responseText: r.response_text,
      locale: r.locale,
      durationMs: r.duration_ms,
      createdAt: r.created_at,
    })),
  });
});

settingsRouter.get('/quota', (req: AuthenticatedRequest, res) => {
  res.json({ quota: getPlanQuota(req.user!.id, req.user!.planTier) });
});
