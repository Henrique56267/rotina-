export type SupportedLocale =
  | 'pt-BR'
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'ja'
  | 'zh';

export type PlanTier =
  | 'free'
  | 'personal'
  | 'premium'
  | 'family'
  | 'professional';

export type ActionCategory = 'A' | 'B' | 'C' | 'D';

export type ActionStatus =
  | 'pending_approval'
  | 'approved'
  | 'executing'
  | 'completed'
  | 'failed'
  | 'rejected'
  | 'cancelled';

export type AgentId =
  | 'core'
  | 'life'
  | 'voice'
  | 'memory'
  | 'connect'
  | 'communication'
  | 'knowledge'
  | 'planner'
  | 'automation'
  | 'device';

export type AgentRunState =
  | 'planning'
  | 'awaiting_info'
  | 'awaiting_approval'
  | 'executing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type MemoryLayer =
  | 'conversation'
  | 'session'
  | 'preference'
  | 'activity'
  | 'long_term'
  | 'temporal';

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'cancelled';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ConnectorStatus =
  | 'not_configured'
  | 'available_needs_auth'
  | 'connected'
  | 'error'
  | 'revoked';

export type ConnectorCategory =
  | 'communication'
  | 'calendar'
  | 'storage'
  | 'productivity'
  | 'devices'
  | 'services';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  locale: SupportedLocale;
  timezone: string;
  planTier: PlanTier;
  communicationTone: 'balanced' | 'concise' | 'warm' | 'executive';
  organizationFormat: 'priority' | 'chronological' | 'energy';
  preferredDayStart: string;
  preferredDayEnd: string;
  memoryEnabled: boolean;
  autoMemoryEnabled: boolean;
  proactiveEnabled: boolean;
  voiceEnabled: boolean;
  micConsentGranted: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  alertFrequency: 'low' | 'balanced' | 'high';
  createdAt: string;
}

export interface ProviderStatusInfo {
  id: 'anthropic' | 'openai' | 'local';
  label: string;
  model: string;
  configured: boolean;
  active: boolean;
  supportsStreaming: boolean;
  note: string;
}

export interface Conversation {
  id: string;
  title: string;
  locale: SupportedLocale;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: string;
  model?: string;
  agentsUsed?: AgentId[];
  runId?: string | null;
  sources?: Array<{ type: 'personal' | 'external' | 'connector'; label: string; ref?: string; date?: string }>;
  locale?: SupportedLocale;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  layer: MemoryLayer;
  key: string;
  content: string;
  source: string;
  confidence: number;
  isSensitive: boolean;
  enabled: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  estimatedMinutes: number;
  projectId: string | null;
  contactId: string | null;
  source: string;
  energyLevel: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  location: string;
  projectId: string | null;
  contactId: string | null;
  category: 'meeting' | 'appointment' | 'event' | 'reservation' | 'deadline' | 'focus' | 'personal';
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'completed';
  goal: string;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactItem {
  id: string;
  name: string;
  role: string;
  relationship: string;
  email: string;
  phone: string;
  commPreference: string;
  notes: string;
  authorized: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  content: string;
  docType: 'note' | 'document' | 'idea' | 'reference' | 'conversation_excerpt';
  tags: string[];
  source: string;
  projectId: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EntityLink {
  id: string;
  fromType: 'task' | 'event' | 'project' | 'contact' | 'document';
  fromId: string;
  toType: 'task' | 'event' | 'project' | 'contact' | 'document';
  toId: string;
  relation: string;
  createdAt: string;
}

export interface RotinaHabit {
  id: string;
  title: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  targetDays: number;
  durationMinutes: number;
  energyCost: 'light' | 'moderate' | 'deep';
  active: boolean;
  completedToday?: boolean;
  streakCount?: number;
  createdAt: string;
}

export interface ActionRecord {
  id: string;
  runId: string | null;
  toolName: string;
  objective: string;
  category: ActionCategory;
  impact: string;
  payload: Record<string, unknown>;
  requiredPermissions: string[];
  status: ActionStatus;
  requiresReauth: boolean;
  verified: boolean;
  result: Record<string, unknown> | null;
  error: string | null;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  conversationId: string | null;
  objective: string;
  primaryAgent: AgentId;
  agentsInvolved: AgentId[];
  state: AgentRunState;
  steps: Array<{
    step: number;
    agent: AgentId;
    label: string;
    status: 'pending' | 'running' | 'done' | 'failed' | 'skipped';
    detail?: string;
  }>;
  maxSteps: number;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ConnectorCatalogItem {
  id: string;
  name: string;
  category: ConnectorCategory;
  description: string;
  authType: 'oauth2' | 'api_token' | 'public_api';
  envKeysRequired: string[];
  configuredOnServer: boolean;
  readCapabilities: string[];
  writeCapabilities: string[];
  privacyDisclosure: string;
  scopes: string[];
  docsUrl: string;
  status: ConnectorStatus;
  accountLabel: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  supportsUserToken: boolean;
}

export interface ProactiveAlert {
  id: string;
  type: 'upcoming_event' | 'overdue_task' | 'schedule_conflict' | 'document_deadline' | 'pending_approval' | 'routine_overload' | 'project_deadline';
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  actionLabel?: string;
  actionRoute?: string;
  dismissed: boolean;
  sourceRef?: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actor: string;
  eventType: string;
  resourceType: string;
  resourceId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface VoiceHistoryItem {
  id: string;
  conversationId: string | null;
  transcript: string;
  responseText: string;
  locale: SupportedLocale;
  durationMs: number;
  createdAt: string;
}

export interface PlanQuotaInfo {
  tier: PlanTier;
  monthlyAiRequestsLimit: number;
  monthlyAiRequestsUsed: number;
  maxActiveConnectors: number;
  maxDocuments: number;
  note: string;
}

export interface SSEEventPayload {
  type:
    | 'meta'
    | 'status'
    | 'agent'
    | 'token'
    | 'action_proposal'
    | 'memory_note'
    | 'sources'
    | 'done'
    | 'error'
    | 'cancelled';
  data: Record<string, unknown>;
}
