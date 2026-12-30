import { getDb } from '../db/index.js';
import { generateId } from '../security/crypto.js';
import type { PlanQuotaInfo, PlanTier } from '../../shared/types.js';

// Architectural plan limits ONLY — no invented pricing or live billing integration.
const PLAN_LIMITS: Record<
  PlanTier,
  { monthlyAiRequestsLimit: number; maxActiveConnectors: number; maxDocuments: number; note: string }
> = {
  free: {
    monthlyAiRequestsLimit: 150,
    maxActiveConnectors: 3,
    maxDocuments: 50,
    note: 'Plano base para avaliação. Preços e cobrança não configurados nesta versão.',
  },
  personal: {
    monthlyAiRequestsLimit: 1000,
    maxActiveConnectors: 10,
    maxDocuments: 500,
    note: 'Estrutura preparada para uso pessoal contínuo. Cobrança não configurada.',
  },
  premium: {
    monthlyAiRequestsLimit: 5000,
    maxActiveConnectors: 25,
    maxDocuments: 2500,
    note: 'Estrutura preparada para alta demanda e automações avançadas. Cobrança não configurada.',
  },
  family: {
    monthlyAiRequestsLimit: 8000,
    maxActiveConnectors: 30,
    maxDocuments: 5000,
    note: 'Estrutura preparada para múltiplos perfis familiares (gestão multi-perfil futura).',
  },
  professional: {
    monthlyAiRequestsLimit: 20000,
    maxActiveConnectors: 50,
    maxDocuments: 15000,
    note: 'Estrutura preparada para operação profissional com auditoria estendida.',
  },
};

export function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export function getPlanQuota(userId: string, tier: PlanTier): PlanQuotaInfo {
  const db = getDb();
  const monthKey = currentMonthKey();
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM ai_usage_logs WHERE user_id = ? AND month_key = ?')
    .get(userId, monthKey) as { cnt: number };

  const limits = PLAN_LIMITS[tier] || PLAN_LIMITS.free;
  return {
    tier,
    monthlyAiRequestsLimit: limits.monthlyAiRequestsLimit,
    monthlyAiRequestsUsed: Number(row?.cnt || 0),
    maxActiveConnectors: limits.maxActiveConnectors,
    maxDocuments: limits.maxDocuments,
    note: limits.note,
  };
}

export function recordAiUsage(params: {
  userId: string;
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO ai_usage_logs (id, user_id, provider, model, input_tokens, output_tokens, month_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    generateId('usg'),
    params.userId,
    params.provider,
    params.model,
    params.inputTokens || 0,
    params.outputTokens || 0,
    currentMonthKey(),
    new Date().toISOString()
  );
}
