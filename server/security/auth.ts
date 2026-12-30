import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/index.js';
import { config } from '../config.js';
import { hashToken } from './crypto.js';
import type { UserProfile, SupportedLocale, PlanTier } from '../../shared/types.js';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionId?: string;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  locale: string;
  timezone: string;
  plan_tier: string;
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
  created_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    locale: row.locale as SupportedLocale,
    timezone: row.timezone,
    planTier: row.plan_tier as PlanTier,
    communicationTone: row.communication_tone as UserProfile['communicationTone'],
    organizationFormat: row.organization_format as UserProfile['organizationFormat'],
    preferredDayStart: row.preferred_day_start,
    preferredDayEnd: row.preferred_day_end,
    memoryEnabled: Boolean(row.memory_enabled),
    autoMemoryEnabled: Boolean(row.auto_memory_enabled),
    proactiveEnabled: Boolean(row.proactive_enabled),
    voiceEnabled: Boolean(row.voice_enabled),
    micConsentGranted: Boolean(row.mic_consent_granted),
    quietHoursStart: row.quiet_hours_start,
    quietHoursEnd: row.quiet_hours_end,
    alertFrequency: row.alert_frequency as UserProfile['alertFrequency'],
    createdAt: row.created_at,
  };
}

export function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies?.[config.sessionCookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const db = getDb();
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (UserRow & { session_id: string; expires_at: string }) | undefined;

  if (!row) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    res.status(401).json({ error: 'Session expired' });
    return;
  }

  req.user = mapUserRow(row);
  req.sessionId = row.session_id;
  next();
}
