import { getDb } from '../db/index.js';
import { verifyPassword } from '../security/crypto.js';
import { listAuditLogs, logAudit } from './auditService.js';
import { listConnectorsForUser } from './connectorService.js';
import { listMemories } from './memoryService.js';
import { buildDigitalLifeSnapshot } from './lifeService.js';
import { listDocuments } from './knowledgeService.js';
import { getPlanQuota } from './planService.js';
import type { UserProfile } from '../../shared/types.js';

export function getPrivacyDashboard(user: UserProfile) {
  const db = getDb();
  const countTable = (table: string) =>
    Number(
      (db.prepare(`SELECT COUNT(*) as c FROM ${table} WHERE user_id = ?`).get(user.id) as { c: number })
        ?.c || 0
    );

  const connectors = listConnectorsForUser(user.id);
  const connected = connectors.filter((c) => c.status === 'connected');

  return {
    profile: user,
    dataInventory: {
      conversations: countTable('conversations'),
      messages: countTable('messages'),
      memories: countTable('memories'),
      tasks: countTable('tasks'),
      events: countTable('calendar_events'),
      projects: countTable('projects'),
      contacts: countTable('contacts'),
      documents: countTable('documents'),
      habits: countTable('rotina_habits'),
      actions: countTable('actions'),
      agentRuns: countTable('agent_runs'),
      voiceHistory: countTable('voice_history'),
      auditLogs: countTable('audit_logs'),
    },
    connectedServices: connected.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      accountLabel: c.accountLabel,
      scopes: c.scopes,
      privacyDisclosure: c.privacyDisclosure,
      lastCheckedAt: c.lastCheckedAt,
    })),
    permissions: {
      memoryEnabled: user.memoryEnabled,
      autoMemoryEnabled: user.autoMemoryEnabled,
      proactiveEnabled: user.proactiveEnabled,
      voiceEnabled: user.voiceEnabled,
      micConsentGranted: user.micConsentGranted,
    },
    quota: getPlanQuota(user.id, user.planTier),
    recentAudit: listAuditLogs(user.id, 30),
  };
}

export function exportAllUserData(user: UserProfile) {
  const db = getDb();
  const life = buildDigitalLifeSnapshot(user.id);
  const memories = listMemories(user.id, { includeDisabled: true, includeExpired: true });
  const documents = listDocuments(user.id);
  const conversations = db
    .prepare('SELECT id, title, locale, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY created_at DESC')
    .all(user.id);
  const messages = db
    .prepare('SELECT id, conversation_id, role, content, provider, model, created_at FROM messages WHERE user_id = ? ORDER BY created_at ASC')
    .all(user.id);
  const habits = db.prepare('SELECT * FROM rotina_habits WHERE user_id = ?').all(user.id);
  const voiceHistory = db
    .prepare('SELECT id, transcript, response_text, locale, duration_ms, created_at FROM voice_history WHERE user_id = ?')
    .all(user.id);
  const connectors = listConnectorsForUser(user.id)
    .filter((c) => c.status !== 'not_configured')
    .map((c) => ({ id: c.id, name: c.name, status: c.status, scopes: c.scopes, accountLabel: c.accountLabel }));

  logAudit({
    userId: user.id,
    actor: 'user',
    eventType: 'privacy.data_exported',
    resourceType: 'user',
    resourceId: user.id,
    summary: 'Exportação completa de dados pessoais (LGPD)',
  });

  return {
    exportedAt: new Date().toISOString(),
    platform: 'AVENIQ AI',
    lgpdNotice: 'Este arquivo contém todos os dados pessoais armazenados para esta conta. Credenciais de conectores nunca são exportadas.',
    profile: user,
    memories,
    life,
    documents,
    habits,
    conversations,
    messages,
    voiceHistory,
    connectors,
    auditLogs: listAuditLogs(user.id, 200),
  };
}

export function wipeUserDataCategory(
  userId: string,
  category: 'memories' | 'conversations' | 'voice' | 'alerts' | 'all_content'
): number {
  const db = getDb();
  let deleted = 0;

  const del = (table: string) => {
    deleted += Number(db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId).changes || 0);
  };

  if (category === 'memories' || category === 'all_content') del('memories');
  if (category === 'conversations' || category === 'all_content') {
    del('messages');
    del('conversations');
  }
  if (category === 'voice' || category === 'all_content') del('voice_history');
  if (category === 'alerts' || category === 'all_content') del('proactive_alerts');
  if (category === 'all_content') {
    del('tasks');
    del('calendar_events');
    del('projects');
    del('contacts');
    del('documents');
    del('entity_links');
    del('rotina_checkins');
    del('rotina_habits');
    del('actions');
    del('agent_runs');
  }

  logAudit({
    userId,
    actor: 'user',
    eventType: 'privacy.data_wiped',
    resourceType: 'privacy',
    resourceId: category,
    summary: `Limpeza de dados executada (${category}): ${deleted} registro(s) removido(s)`,
  });

  return deleted;
}

export function deleteUserAccount(userId: string, confirmPassword: string): void {
  const db = getDb();
  const user = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;
  if (!user || !verifyPassword(confirmPassword, user.password_hash)) {
    throw new Error('Senha inválida. Exclusão de conta cancelada por segurança.');
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}
