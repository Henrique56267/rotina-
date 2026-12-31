import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { decryptSecret, encryptSecret, generateId } from '../security/crypto.js';
import { logAudit } from './auditService.js';
import type { ConnectorCatalogItem, ConnectorCategory, ConnectorStatus } from '../../shared/types.js';

interface CatalogDef {
  id: string;
  name: string;
  category: ConnectorCategory;
  description: string;
  authType: 'oauth2' | 'api_token' | 'public_api';
  envKeysRequired: string[];
  isConfigured: () => boolean;
  readCapabilities: string[];
  writeCapabilities: string[];
  privacyDisclosure: string;
  scopes: string[];
  docsUrl: string;
  supportsUserToken: boolean;
  implementationStatus?: 'ready' | 'partial' | 'planned';
}

const CATALOG: CatalogDef[] = [
  {
    id: 'open_meteo',
    implementationStatus: 'ready',
    name: 'Previsão do Tempo (Open-Meteo)',
    category: 'services',
    description: 'Consulta meteorológica real via API pública Open-Meteo (não requer chave de API).',
    authType: 'public_api',
    envKeysRequired: [],
    isConfigured: () => true,
    readCapabilities: ['Temperatura atual', 'Previsão diária', 'Condições climáticas por coordenada'],
    writeCapabilities: [],
    privacyDisclosure: 'Envia apenas latitude/longitude informadas para api.open-meteo.com ao consultar previsão.',
    scopes: ['public:weather.read'],
    docsUrl: 'https://open-meteo.com/en/docs',
    supportsUserToken: false,
  },
  {
    id: 'google_calendar',
    implementationStatus: 'ready',
    name: 'Google Calendar',
    category: 'calendar',
    description: 'Lê próximos eventos do calendário principal e permite que a AVENIQ consulte sua agenda autorizada.',
    authType: 'oauth2',
    envKeysRequired: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'AVENIQ_ENCRYPTION_KEY'],
    isConfigured: () => Boolean(config.oauth.google.clientId && config.oauth.google.clientSecret && config.oauth.google.redirectUri && config.hasPersistentEncryptionKey),
    readCapabilities: ['Listar próximos eventos do calendário principal'],
    writeCapabilities: [],
    privacyDisclosure: 'Lê títulos, horários e locais dos eventos autorizados. Quando você pergunta sobre a agenda, esses dados são enviados ao provedor de IA ativo para gerar a resposta.',
    scopes: ['https://www.googleapis.com/auth/calendar.events.readonly'],
    docsUrl: 'https://developers.google.com/calendar/api',
    supportsUserToken: false,
  },
  {
    id: 'gmail',
    implementationStatus: 'ready',
    name: 'Gmail',
    category: 'communication',
    description: 'Lê cabeçalhos e prévias de mensagens recentes da caixa de entrada autorizada. Não envia e-mails nesta fase.',
    authType: 'oauth2',
    envKeysRequired: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'AVENIQ_ENCRYPTION_KEY'],
    isConfigured: () => Boolean(config.oauth.google.clientId && config.oauth.google.clientSecret && config.oauth.google.redirectUri && config.hasPersistentEncryptionKey),
    readCapabilities: ['Listar cabeçalhos e prévias de mensagens recentes'],
    writeCapabilities: [],
    privacyDisclosure: 'Lê cabeçalhos e prévias da caixa de entrada autorizada. Quando você pede análise dos e-mails, os dados retornados são enviados ao provedor de IA ativo para gerar a resposta.',
    scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    docsUrl: 'https://developers.google.com/gmail/api',
    supportsUserToken: false,
  },
  {
    id: 'google_drive',
    implementationStatus: 'planned',
    name: 'Google Drive',
    category: 'storage',
    description: 'Pesquisa e resume documentos autorizados armazenados no Google Drive.',
    authType: 'oauth2',
    envKeysRequired: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'AVENIQ_ENCRYPTION_KEY'],
    isConfigured: () => false,
    readCapabilities: ['Buscar arquivos', 'Ler documentos autorizados'],
    writeCapabilities: [],
    privacyDisclosure: 'Acesso somente leitura aos arquivos selecionados/autorizados.',
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    docsUrl: 'https://developers.google.com/drive/api',
    supportsUserToken: false,
  },
  {
    id: 'outlook_calendar',
    implementationStatus: 'planned',
    name: 'Microsoft Outlook / Calendar',
    category: 'calendar',
    description: 'Integra e-mail e calendário Microsoft 365 via Microsoft Graph API.',
    authType: 'oauth2',
    envKeysRequired: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'MICROSOFT_REDIRECT_URI'],
    isConfigured: () => false,
    readCapabilities: ['Listar e-mails', 'Listar eventos do calendário'],
    writeCapabilities: ['Criar rascunhos (Cat. B)', 'Criar eventos (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Usa Microsoft Graph com escopos mínimos autorizados.',
    scopes: ['Mail.Read', 'Calendars.ReadWrite'],
    docsUrl: 'https://learn.microsoft.com/en-us/graph/overview',
    supportsUserToken: false,
  },
  {
    id: 'microsoft_teams',
    implementationStatus: 'planned',
    name: 'Microsoft Teams',
    category: 'communication',
    description: 'Consulta reuniões e mensagens autorizadas no Teams.',
    authType: 'oauth2',
    envKeysRequired: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    isConfigured: () => false,
    readCapabilities: ['Consultar agenda de reuniões'],
    writeCapabilities: ['Preparar mensagens (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Requer permissão administrativa ou consentimento OAuth do tenant Microsoft.',
    scopes: ['OnlineMeetings.Read', 'Chat.Read'],
    docsUrl: 'https://learn.microsoft.com/en-us/graph/teams-concept-overview',
    supportsUserToken: false,
  },
  {
    id: 'onedrive',
    implementationStatus: 'planned',
    name: 'OneDrive',
    category: 'storage',
    description: 'Pesquisa documentos autorizados no OneDrive.',
    authType: 'oauth2',
    envKeysRequired: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    isConfigured: () => false,
    readCapabilities: ['Listar e buscar arquivos'],
    writeCapabilities: [],
    privacyDisclosure: 'Acesso somente leitura aos arquivos autorizados via OAuth.',
    scopes: ['Files.Read'],
    docsUrl: 'https://learn.microsoft.com/en-us/onedrive/developer/',
    supportsUserToken: false,
  },
  {
    id: 'github',
    implementationStatus: 'partial',
    name: 'GitHub',
    category: 'productivity',
    description: 'Consulta repositórios, issues e pull requests autorizados via API oficial do GitHub.',
    authType: 'api_token',
    envKeysRequired: [],
    isConfigured: () => true,
    readCapabilities: ['Listar repositórios', 'Consultar issues e PRs'],
    writeCapabilities: ['Criar issues (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Um Personal Access Token (escopo mínimo) é criptografado com AES-256-GCM e validado em api.github.com.',
    scopes: ['read:user', 'repo (opcional)'],
    docsUrl: 'https://docs.github.com/en/rest',
    supportsUserToken: true,
  },
  {
    id: 'notion',
    implementationStatus: 'partial',
    name: 'Notion',
    category: 'productivity',
    description: 'Consulta páginas e bancos de dados autorizados no Notion.',
    authType: 'api_token',
    envKeysRequired: [],
    isConfigured: () => true,
    readCapabilities: ['Buscar páginas compartilhadas', 'Ler notas'],
    writeCapabilities: ['Criar rascunhos de página (Cat. C)'],
    privacyDisclosure: 'Acessa exclusivamente as páginas compartilhadas com a integração.',
    scopes: ['read_content'],
    docsUrl: 'https://developers.notion.com/',
    supportsUserToken: true,
  },
  {
    id: 'slack',
    implementationStatus: 'planned',
    name: 'Slack',
    category: 'communication',
    description: 'Lê canais autorizados e prepara rascunhos de mensagem.',
    authType: 'oauth2',
    envKeysRequired: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'],
    isConfigured: () => false,
    readCapabilities: ['Listar canais autorizados', 'Ler histórico'],
    writeCapabilities: ['Enviar mensagens (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Apenas canais em que o app for explicitamente adicionado.',
    scopes: ['channels:read', 'chat:write'],
    docsUrl: 'https://api.slack.com/',
    supportsUserToken: false,
  },
  {
    id: 'telegram',
    implementationStatus: 'partial',
    name: 'Telegram Bot API',
    category: 'communication',
    description: 'Envia lembretes autorizados através de um bot Telegram oficial configurado por você.',
    authType: 'api_token',
    envKeysRequired: [],
    isConfigured: () => true,
    readCapabilities: ['Receber mensagens enviadas ao seu bot'],
    writeCapabilities: ['Enviar lembretes (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Requer token oficial do @BotFather; nunca acessa sua conta pessoal.',
    scopes: ['bot:messaging'],
    docsUrl: 'https://core.telegram.org/bots/api',
    supportsUserToken: true,
  },
  {
    id: 'whatsapp_business',
    implementationStatus: 'planned',
    name: 'WhatsApp Business Platform',
    category: 'communication',
    description: 'Integração empresarial oficial via Meta Cloud API (não acessa WhatsApp pessoal).',
    authType: 'oauth2',
    envKeysRequired: ['WHATSAPP_BUSINESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    isConfigured: () => false,
    readCapabilities: ['Webhooks de mensagens recebidas no número comercial'],
    writeCapabilities: ['Enviar templates/respostas (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Apenas contas comerciais oficiais verificadas na Meta. Não acessa conversas pessoais.',
    scopes: ['whatsapp_business_messaging'],
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
    supportsUserToken: false,
  },
  {
    id: 'dropbox',
    implementationStatus: 'planned',
    name: 'Dropbox',
    category: 'storage',
    description: 'Pesquisa documentos autorizados armazenados no Dropbox.',
    authType: 'oauth2',
    envKeysRequired: ['DROPBOX_CLIENT_ID', 'DROPBOX_CLIENT_SECRET'],
    isConfigured: () => false,
    readCapabilities: ['Listar e buscar arquivos'],
    writeCapabilities: [],
    privacyDisclosure: 'Acesso somente leitura aos arquivos autorizados.',
    scopes: ['files.metadata.read', 'files.content.read'],
    docsUrl: 'https://www.dropbox.com/developers/documentation',
    supportsUserToken: false,
  },
  {
    id: 'trello',
    implementationStatus: 'planned',
    name: 'Trello / Asana / ClickUp',
    category: 'productivity',
    description: 'Adaptadores preparados para quadros e tarefas via API oficial (configuração futura).',
    authType: 'oauth2',
    envKeysRequired: ['PRODUCTIVITY_CONNECTOR_CLIENT_ID', 'PRODUCTIVITY_CONNECTOR_SECRET'],
    isConfigured: () => false,
    readCapabilities: ['Listar tarefas e quadros'],
    writeCapabilities: ['Criar/atualizar cartões (Cat. C)'],
    privacyDisclosure: 'Requer autorização OAuth específica por plataforma antes de qualquer acesso.',
    scopes: ['read', 'write (opcional)'],
    docsUrl: 'https://developer.atlassian.com/cloud/trello/',
    supportsUserToken: false,
  },
  {
    id: 'home_assistant',
    implementationStatus: 'partial',
    name: 'Casa Inteligente (Home Assistant)',
    category: 'devices',
    description: 'Arquitetura AVENIQ DEVICE para lâmpadas, sensores e termostatos via instância oficial Home Assistant.',
    authType: 'api_token',
    envKeysRequired: [],
    isConfigured: () => true,
    readCapabilities: ['Ler estado de sensores e dispositivos'],
    writeCapabilities: ['Controlar dispositivos (Cat. C — exige aprovação)'],
    privacyDisclosure: 'Requer URL HTTPS e Long-Lived Access Token da sua instância Home Assistant. Sem vigilância ou gravação oculta.',
    scopes: ['ha:states.read', 'ha:services.call'],
    docsUrl: 'https://developers.home-assistant.io/docs/api/rest/',
    supportsUserToken: true,
  },
];

interface ConnectionRow {
  connector_id: string;
  status: string;
  account_label: string | null;
  scopes: string;
  encrypted_credentials: string | null;
  last_checked_at: string | null;
  last_error: string | null;
}

export function listConnectorsForUser(userId: string): ConnectorCatalogItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT connector_id, status, account_label, scopes, encrypted_credentials, last_checked_at, last_error
       FROM connector_connections WHERE user_id = ?`
    )
    .all(userId) as unknown as ConnectionRow[];

  const map = new Map<string, ConnectionRow>();
  for (const r of rows) map.set(r.connector_id, r);

  return CATALOG.map((def) => {
    const conn = map.get(def.id);
    const configuredOnServer = def.isConfigured();
    let status: ConnectorStatus = 'not_configured';
    if (conn) {
      status = conn.status as ConnectorStatus;
    } else if (configuredOnServer) {
      status = def.authType === 'public_api' ? 'available_needs_auth' : 'available_needs_auth';
    }
    return {
      id: def.id,
      name: def.name,
      category: def.category,
      description: def.description,
      authType: def.authType,
      envKeysRequired: def.envKeysRequired,
      configuredOnServer,
      readCapabilities: def.readCapabilities,
      writeCapabilities: def.writeCapabilities,
      privacyDisclosure: def.privacyDisclosure,
      scopes: def.scopes,
      docsUrl: def.docsUrl,
      status,
      accountLabel: conn?.account_label ?? null,
      lastCheckedAt: conn?.last_checked_at ?? null,
      lastError: conn?.last_error ?? null,
      supportsUserToken: def.supportsUserToken,
      implementationStatus: def.implementationStatus ?? 'planned',
    };
  });
}

export function getConnectorDef(connectorId: string): CatalogDef | undefined {
  return CATALOG.find((c) => c.id === connectorId);
}

/**
 * Connects and verifies a connector using REAL API validation.
 * Never marks a connector as connected without a successful verification call!
 */
export async function connectAndVerify(
  userId: string,
  connectorId: string,
  input: { token?: string; baseUrl?: string; accountLabel?: string; latitude?: number; longitude?: number }
): Promise<{ status: ConnectorStatus; accountLabel: string | null; detail: string }> {
  const def = getConnectorDef(connectorId);
  if (!def) throw new Error('Unknown connector');

  if (def.supportsUserToken && connectorId !== 'open_meteo' && !config.hasPersistentEncryptionKey) {
    throw new Error('Configure AVENIQ_ENCRYPTION_KEY persistente antes de armazenar credenciais externas. Gere com: openssl rand -hex 32.');
  }

  const db = getDb();
  const now = new Date().toISOString();

  if (connectorId === 'open_meteo') {
    const lat = Number.isFinite(input.latitude) ? input.latitude! : -23.5505;
    const lon = Number.isFinite(input.longitude) ? input.longitude! : -46.6333;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Open-Meteo returned HTTP ${res.status}`);
    const data = (await res.json()) as { current_weather?: { temperature?: number; windspeed?: number } };
    const temp = data.current_weather?.temperature;
    const creds = encryptSecret(JSON.stringify({ latitude: lat, longitude: lon }));
    const label = input.accountLabel || `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
    upsertConnection(db, userId, connectorId, 'connected', label, def.scopes, creds, now, null);
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.connected',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `Conector Open-Meteo conectado e verificado (${temp ?? '?'}°C)`,
    });
    return {
      status: 'connected',
      accountLabel: label,
      detail: `Verificado com sucesso! Temperatura atual: ${temp ?? 'N/D'}°C.`,
    };
  }

  if (connectorId === 'github') {
    const token = input.token?.trim();
    if (!token) throw new Error('Informe um GitHub Personal Access Token válido para verificação real.');
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'AVENIQ-AI',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Falha na verificação do GitHub: HTTP ${res.status}`);
    const profile = (await res.json()) as { login?: string };
    const label = `@${profile.login || 'github-user'}`;
    const creds = encryptSecret(JSON.stringify({ token }));
    upsertConnection(db, userId, connectorId, 'connected', label, def.scopes, creds, now, null);
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.connected',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `GitHub conectado e verificado (${label})`,
    });
    return { status: 'connected', accountLabel: label, detail: `Conta verificada: ${label}` };
  }

  if (connectorId === 'home_assistant') {
    const token = input.token?.trim();
    const baseUrl = input.baseUrl?.trim().replace(/\/$/, '');
    if (!token || !baseUrl || !/^https?:\/\//i.test(baseUrl)) {
      throw new Error('Informe URL válida da instância Home Assistant e um Long-Lived Access Token.');
    }
    const res = await fetch(`${baseUrl}/api/`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Home Assistant retornou HTTP ${res.status}`);
    const label = input.accountLabel || baseUrl;
    const creds = encryptSecret(JSON.stringify({ token, baseUrl }));
    upsertConnection(db, userId, connectorId, 'connected', label, def.scopes, creds, now, null);
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.connected',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `Home Assistant conectado e verificado (${label})`,
    });
    return { status: 'connected', accountLabel: label, detail: 'API do Home Assistant verificada.' };
  }

  if (connectorId === 'telegram') {
    const token = input.token?.trim();
    if (!token) throw new Error('Informe o token oficial do bot gerado pelo @BotFather.');
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, {
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { ok?: boolean; result?: { username?: string } };
    if (!res.ok || !data.ok) throw new Error('Token do bot Telegram inválido ou recusado pela API oficial.');
    const label = `@${data.result?.username || 'bot'}`;
    const creds = encryptSecret(JSON.stringify({ token }));
    upsertConnection(db, userId, connectorId, 'connected', label, def.scopes, creds, now, null);
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.connected',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `Telegram Bot verificado (${label})`,
    });
    return { status: 'connected', accountLabel: label, detail: `Bot verificado: ${label}` };
  }

  if (connectorId === 'notion') {
    const token = input.token?.trim();
    if (!token) throw new Error('Informe um Internal Integration Token válido do Notion.');
    const res = await fetch('https://api.notion.com/v1/users/me', {
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Notion retornou HTTP ${res.status}`);
    const data = (await res.json()) as { name?: string };
    const label = data.name || 'Notion Integration';
    const creds = encryptSecret(JSON.stringify({ token }));
    upsertConnection(db, userId, connectorId, 'connected', label, def.scopes, creds, now, null);
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.connected',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `Notion conectado e verificado (${label})`,
    });
    return { status: 'connected', accountLabel: label, detail: `Integração verificada: ${label}` };
  }

  throw new Error(
    `O conector "${def.name}" requer configuração OAuth no servidor (${def.envKeysRequired.join(', ')}) antes de autenticar. Consulte docs/INTEGRATIONS.md.`
  );
}

export function disconnectConnector(userId: string, connectorId: string): boolean {
  const db = getDb();
  const res = db
    .prepare(
      `UPDATE connector_connections
       SET status = 'revoked', encrypted_credentials = NULL, last_checked_at = ?, updated_at = ?
       WHERE user_id = ? AND connector_id = ?`
    )
    .run(new Date().toISOString(), new Date().toISOString(), userId, connectorId);

  if (res.changes > 0) {
    logAudit({
      userId,
      actor: 'user',
      eventType: 'connector.revoked',
      resourceType: 'connector',
      resourceId: connectorId,
      summary: `Acesso revogado e credenciais removidas para ${connectorId}`,
    });
    return true;
  }
  return false;
}

export async function fetchWeatherIfConnected(userId: string): Promise<{ temperature?: number; windspeed?: number } | null> {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT encrypted_credentials, status FROM connector_connections
       WHERE user_id = ? AND connector_id = 'open_meteo' AND status = 'connected'`
    )
    .get(userId) as { encrypted_credentials: string | null; status: string } | undefined;
  if (!row?.encrypted_credentials) return null;
  try {
    const parsed = JSON.parse(decryptSecret(row.encrypted_credentials)) as { latitude: number; longitude: number };
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${parsed.latitude}&longitude=${parsed.longitude}&current_weather=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { current_weather?: { temperature?: number; windspeed?: number } };
    return data.current_weather || null;
  } catch {
    return null;
  }
}

function upsertConnection(
  db: ReturnType<typeof getDb>,
  userId: string,
  connectorId: string,
  status: ConnectorStatus,
  accountLabel: string,
  scopes: string[],
  encryptedCredentials: string,
  now: string,
  lastError: string | null
) {
  db.prepare(
    `INSERT INTO connector_connections (id, user_id, connector_id, status, account_label, scopes, encrypted_credentials, last_checked_at, last_error, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, connector_id) DO UPDATE SET
       status = excluded.status,
       account_label = excluded.account_label,
       scopes = excluded.scopes,
       encrypted_credentials = excluded.encrypted_credentials,
       last_checked_at = excluded.last_checked_at,
       last_error = excluded.last_error,
       updated_at = excluded.updated_at`
  ).run(
    generateId('cnx'),
    userId,
    connectorId,
    status,
    accountLabel,
    JSON.stringify(scopes),
    encryptedCredentials,
    now,
    lastError,
    now,
    now
  );
}
