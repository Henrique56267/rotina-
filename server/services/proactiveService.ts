import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import { buildDigitalLifeSnapshot } from './lifeService.js';
import { listActions } from './automationService.js';
import { listDocuments } from './knowledgeService.js';
import { getRotinaWellnessSummary } from '../modules/rotinaMaisLeve/index.js';
import type { ProactiveAlert, UserProfile } from '../../shared/types.js';

interface AlertRow {
  id: string;
  alert_key: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  action_label: string | null;
  action_route: string | null;
  source_ref: string | null;
  dismissed: number;
  created_at: string;
}

const mapAlert = (r: AlertRow): ProactiveAlert => ({
  id: r.id,
  type: r.type as ProactiveAlert['type'],
  severity: r.severity as ProactiveAlert['severity'],
  title: r.title,
  message: r.message,
  actionLabel: r.action_label || undefined,
  actionRoute: r.action_route || undefined,
  sourceRef: r.source_ref || undefined,
  dismissed: Boolean(r.dismissed),
  createdAt: r.created_at,
});

export function isWithinQuietHours(user: UserProfile, nowDate = new Date()): boolean {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: user.timezone,
    });
    const hhmm = formatter.format(nowDate);
    const start = user.quietHoursStart;
    const end = user.quietHoursEnd;
    if (start === end) return false;
    if (start < end) {
      return hhmm >= start && hhmm < end;
    }
    return hhmm >= start || hhmm < end;
  } catch {
    return false;
  }
}

export function refreshProactiveAlerts(user: UserProfile): ProactiveAlert[] {
  const db = getDb();
  if (!user.proactiveEnabled) {
    return listProactiveAlerts(user.id, true);
  }

  const life = buildDigitalLifeSnapshot(user.id);
  const pendingActions = listActions(user.id, 'pending_approval');
  const docs = listDocuments(user.id);
  const rotina = getRotinaWellnessSummary(user.id, user.timezone);
  const nowMs = Date.now();
  const in24h = nowMs + 24 * 60 * 60 * 1000;
  const in72h = nowMs + 72 * 60 * 60 * 1000;

  const candidates: Array<{
    alertKey: string;
    type: ProactiveAlert['type'];
    severity: ProactiveAlert['severity'];
    title: string;
    message: string;
    actionLabel: string;
    actionRoute: string;
    sourceRef?: string;
  }> = [];

  for (const conflict of life.conflicts.slice(0, 3)) {
    candidates.push({
      alertKey: `conflict:${conflict.a.id}:${conflict.b.id}`,
      type: 'schedule_conflict',
      severity: 'urgent',
      title: 'Conflito de agenda detectado',
      message: `"${conflict.a.title}" e "${conflict.b.title}" se sobrepõem por ${conflict.overlapMinutes} min.`,
      actionLabel: 'Revisar agenda',
      actionRoute: 'life',
      sourceRef: conflict.a.id,
    });
  }

  for (const evt of life.upcomingEvents) {
    const startMs = new Date(evt.startTime).getTime();
    if (startMs >= nowMs && startMs <= in24h) {
      candidates.push({
        alertKey: `upcoming:${evt.id}`,
        type: 'upcoming_event',
        severity: 'info',
        title: 'Compromisso próximo',
        message: `"${evt.title}" está agendado para as próximas 24 horas.`,
        actionLabel: 'Ver agenda',
        actionRoute: 'life',
        sourceRef: evt.id,
      });
    }
  }

  if (life.overdueTasks.length > 0) {
    candidates.push({
      alertKey: `overdue:${life.overdueTasks.length}:${new Date().toISOString().slice(0, 10)}`,
      type: 'overdue_task',
      severity: 'warning',
      title: `${life.overdueTasks.length} tarefa(s) atrasada(s)`,
      message: `Existem tarefas pendentes além do prazo: ${life.overdueTasks
        .slice(0, 2)
        .map((t) => `"${t.title}"`)
        .join(', ')}.`,
      actionLabel: 'Reorganizar',
      actionRoute: 'life',
    });
  }

  if (pendingActions.length > 0) {
    candidates.push({
      alertKey: `pending_actions:${pendingActions.length}`,
      type: 'pending_approval',
      severity: 'warning',
      title: `${pendingActions.length} ação(ões) aguardando aprovação`,
      message: 'A AVENIQ preparou ações que exigem sua confirmação explícita antes de executar.',
      actionLabel: 'Revisar fila',
      actionRoute: 'automation',
    });
  }

  for (const doc of docs) {
    if (!doc.dueDate) continue;
    const dueMs = new Date(doc.dueDate).getTime();
    if (dueMs >= nowMs && dueMs <= in72h) {
      candidates.push({
        alertKey: `doc_due:${doc.id}`,
        type: 'document_deadline',
        severity: 'warning',
        title: 'Documento com prazo próximo',
        message: `"${doc.title}" possui prazo nos próximos 3 dias.`,
        actionLabel: 'Abrir documento',
        actionRoute: 'knowledge',
        sourceRef: doc.id,
      });
    }
  }

  for (const prj of life.projects) {
    if (prj.status !== 'active' || !prj.deadline) continue;
    const dueMs = new Date(prj.deadline).getTime();
    if (dueMs >= nowMs && dueMs <= in72h) {
      candidates.push({
        alertKey: `prj_due:${prj.id}`,
        type: 'project_deadline',
        severity: 'info',
        title: 'Prazo de projeto próximo',
        message: `O projeto "${prj.name}" se aproxima do prazo definido.`,
        actionLabel: 'Ver projeto',
        actionRoute: 'knowledge',
        sourceRef: prj.id,
      });
    }
  }

  if (rotina.overloadLevel === 'heavy') {
    candidates.push({
      alertKey: `overload:${new Date().toISOString().slice(0, 10)}`,
      type: 'routine_overload',
      severity: 'warning',
      title: 'Possível sobrecarga na rotina',
      message: rotina.suggestion,
      actionLabel: 'Ajustar rotina',
      actionRoute: 'life',
    });
  }

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO proactive_alerts (id, user_id, alert_key, type, severity, title, message, action_label, action_route, source_ref, dismissed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );

  for (const c of candidates) {
    stmt.run(
      generateId('alt'),
      user.id,
      c.alertKey,
      c.type,
      c.severity,
      c.title,
      c.message,
      c.actionLabel,
      c.actionRoute,
      c.sourceRef ?? null,
      now
    );
  }

  return listProactiveAlerts(user.id, false);
}

export function listProactiveAlerts(userId: string, includeDismissed = false): ProactiveAlert[] {
  const db = getDb();
  const rows = includeDismissed
    ? (db
        .prepare('SELECT * FROM proactive_alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 80')
        .all(userId) as unknown as AlertRow[])
    : (db
        .prepare(
          'SELECT * FROM proactive_alerts WHERE user_id = ? AND dismissed = 0 ORDER BY CASE severity WHEN \'urgent\' THEN 0 WHEN \'warning\' THEN 1 ELSE 2 END, created_at DESC LIMIT 80'
        )
        .all(userId) as unknown as AlertRow[]);
  return rows.map(mapAlert);
}

export function dismissAlert(userId: string, alertId: string): boolean {
  const db = getDb();
  return (
    db
      .prepare('UPDATE proactive_alerts SET dismissed = 1 WHERE id = ? AND user_id = ?')
      .run(alertId, userId).changes > 0
  );
}
