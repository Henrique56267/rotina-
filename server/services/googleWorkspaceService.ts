import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { decryptSecret, encryptSecret, generateId } from '../security/crypto.js';
import { logAudit } from './auditService.js';

export type GoogleWorkspaceServiceId = 'google_calendar' | 'gmail';

interface PendingOAuthState {
  state_hash: string;
  user_id: string;
  connector_id: GoogleWorkspaceServiceId;
  scopes: string;
  return_origin: string;
  expires_at: string;
}

interface GoogleTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope: string;
  token_type?: string;
}

const SCOPES: Record<GoogleWorkspaceServiceId, string[]> = {
  google_calendar: ['https://www.googleapis.com/auth/calendar.events.readonly'],
  gmail: ['https://www.googleapis.com/auth/gmail.readonly'],
};

function missingGoogleOAuthConfig(): string[] {
  const missing: string[] = [];
  if (!config.oauth.google.clientId) missing.push('GOOGLE_CLIENT_ID');
  if (!config.oauth.google.clientSecret) missing.push('GOOGLE_CLIENT_SECRET');
  if (!config.oauth.google.redirectUri) missing.push('GOOGLE_REDIRECT_URI');
  if (!config.hasPersistentEncryptionKey) missing.push('AVENIQ_ENCRYPTION_KEY (persistente)');
  return missing;
}

function googleOAuthConfigured(): boolean {
  return missingGoogleOAuthConfig().length === 0;
}

export function createGoogleAuthorizationUrl(
  userId: string,
  connectorId: GoogleWorkspaceServiceId,
  returnOrigin: string
): string {
  if (!googleOAuthConfigured()) {
    throw new Error(`Configure no servidor: ${missingGoogleOAuthConfig().join(', ')}.`);
  }

  const db = getDb();
  const rawState = crypto.randomBytes(32).toString('base64url');
  const stateHash = crypto.createHash('sha256').update(rawState).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
  const scopes = SCOPES[connectorId];

  db.prepare('DELETE FROM oauth_states WHERE expires_at <= ?').run(now.toISOString());
  db.prepare(
    `INSERT INTO oauth_states (state_hash, user_id, connector_id, scopes, return_origin, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    stateHash,
    userId,
    connectorId,
    JSON.stringify(scopes),
    returnOrigin,
    expiresAt,
    now.toISOString()
  );

  const params = new URLSearchParams({
    client_id: config.oauth.google.clientId,
    redirect_uri: config.oauth.google.redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    state: rawState,
  });

  const existing = db.prepare(
    'SELECT encrypted_credentials FROM connector_connections WHERE user_id = ? AND connector_id = ? AND status = ?'
  ).get(userId, connectorId, 'connected') as { encrypted_credentials: string | null } | undefined;

  // Ask for consent on the first connection so Google can issue a refresh token.
  // Reauthorizations keep the existing refresh token without generating unnecessary new tokens.
  params.set('prompt', existing?.encrypted_credentials ? 'select_account' : 'consent');

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function consumeGoogleOAuthState(rawState: string): PendingOAuthState | null {
  if (!rawState || rawState.length > 256) return null;
  const stateHash = crypto.createHash('sha256').update(rawState).digest('hex');
  const db = getDb();
  const row = db.prepare('SELECT * FROM oauth_states WHERE state_hash = ?').get(stateHash) as PendingOAuthState | undefined;
  if (!row) return null;

  // State is one-time-use, including when the user denies consent.
  db.prepare('DELETE FROM oauth_states WHERE state_hash = ?').run(stateHash);
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return row;
}

function getExistingTokens(userId: string, connectorId: GoogleWorkspaceServiceId): GoogleTokens | null {
  const row = getDb().prepare(
    'SELECT encrypted_credentials FROM connector_connections WHERE user_id = ? AND connector_id = ?'
  ).get(userId, connectorId) as { encrypted_credentials: string | null } | undefined;
  if (!row?.encrypted_credentials) return null;
  try {
    return JSON.parse(decryptSecret(row.encrypted_credentials)) as GoogleTokens;
  } catch {
    return null;
  }
}

function saveGoogleConnection(
  userId: string,
  connectorId: GoogleWorkspaceServiceId,
  accountLabel: string,
  scopes: string[],
  tokens: GoogleTokens
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO connector_connections
      (id, user_id, connector_id, status, account_label, scopes, encrypted_credentials, last_checked_at, last_error, created_at, updated_at)
     VALUES (?, ?, ?, 'connected', ?, ?, ?, ?, NULL, ?, ?)
     ON CONFLICT(user_id, connector_id) DO UPDATE SET
       status = 'connected',
       account_label = excluded.account_label,
       scopes = excluded.scopes,
       encrypted_credentials = excluded.encrypted_credentials,
       last_checked_at = excluded.last_checked_at,
       last_error = NULL,
       updated_at = excluded.updated_at`
  ).run(
    generateId('cnx'),
    userId,
    connectorId,
    accountLabel,
    JSON.stringify(scopes),
    encryptSecret(JSON.stringify(tokens)),
    now,
    now,
    now
  );
}

export async function completeGoogleOAuth(
  code: string,
  pending: PendingOAuthState
): Promise<{ accountLabel: string; connectorId: GoogleWorkspaceServiceId }> {
  if (!googleOAuthConfigured()) throw new Error(`Configuração OAuth Google incompleta: ${missingGoogleOAuthConfig().join(', ')}.`);

  const body = new URLSearchParams({
    code,
    client_id: config.oauth.google.clientId,
    client_secret: config.oauth.google.clientSecret,
    redirect_uri: config.oauth.google.redirectUri,
    grant_type: 'authorization_code',
  });

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(12000),
  });
  const tokenData = await tokenResponse.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
    error?: string;
  };

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(`Google não concluiu a autorização (${tokenData.error || tokenResponse.status}).`);
  }

  const previous = getExistingTokens(pending.user_id, pending.connector_id);
  const refreshToken = tokenData.refresh_token || previous?.refresh_token;
  if (!refreshToken) {
    throw new Error('O Google não forneceu refresh token. Revogue o acesso antigo do app e tente conectar novamente com consentimento.');
  }

  const scopes = tokenData.scope?.split(' ').filter(Boolean) ?? JSON.parse(pending.scopes) as string[];
  const tokens: GoogleTokens = {
    access_token: tokenData.access_token,
    refresh_token: refreshToken,
    expires_at: Date.now() + Math.max(60, tokenData.expires_in ?? 3600) * 1000,
    scope: scopes.join(' '),
    token_type: tokenData.token_type || 'Bearer',
  };

  let accountLabel = 'Conta Google';
  const verifyUrl = pending.connector_id === 'google_calendar'
    ? 'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=1'
    : 'https://gmail.googleapis.com/gmail/v1/users/me/profile';
  const verifyResponse = await fetch(verifyUrl, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!verifyResponse.ok) {
    throw new Error(`A autorização foi recebida, mas a verificação da API falhou (HTTP ${verifyResponse.status}). Confira se a API correspondente está ativada no Google Cloud.`);
  }
  const verified = await verifyResponse.json() as { id?: string; summary?: string; emailAddress?: string };
  accountLabel = pending.connector_id === 'google_calendar'
    ? 'Google Calendar'
    : (verified.emailAddress || 'Conta Gmail');

  saveGoogleConnection(pending.user_id, pending.connector_id, accountLabel, scopes, tokens);
  logAudit({
    userId: pending.user_id,
    actor: 'user',
    eventType: 'connector.connected',
    resourceType: 'connector',
    resourceId: pending.connector_id,
    summary: `${pending.connector_id} autorizado e verificado via Google OAuth (${accountLabel})`,
  });

  return { accountLabel, connectorId: pending.connector_id };
}

async function getGoogleAccessToken(
  userId: string,
  connectorId: GoogleWorkspaceServiceId
): Promise<string> {
  const db = getDb();
  const row = db.prepare(
    'SELECT encrypted_credentials, scopes, account_label FROM connector_connections WHERE user_id = ? AND connector_id = ? AND status = ?'
  ).get(userId, connectorId, 'connected') as {
    encrypted_credentials: string | null;
    scopes: string;
    account_label: string | null;
  } | undefined;

  if (!row?.encrypted_credentials) {
    throw new Error(`${connectorId === 'gmail' ? 'Gmail' : 'Google Calendar'} não está conectado nesta conta.`);
  }

  let tokens: GoogleTokens;
  try {
    tokens = JSON.parse(decryptSecret(row.encrypted_credentials)) as GoogleTokens;
  } catch {
    throw new Error('Não foi possível ler as credenciais criptografadas do Google. Reconecte a conta.');
  }

  if (tokens.expires_at > Date.now() + 60_000) return tokens.access_token;
  if (!tokens.refresh_token) throw new Error('Refresh token do Google ausente. Reconecte a conta.');

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.oauth.google.clientId,
      client_secret: config.oauth.google.clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !data.access_token) {
    const message = `Falha ao renovar a autorização Google (${data.error || response.status}). Reconecte a conta.`;
    db.prepare(
      'UPDATE connector_connections SET status = ?, last_error = ?, last_checked_at = ? WHERE user_id = ? AND connector_id = ?'
    ).run('error', message, new Date().toISOString(), userId, connectorId);
    throw new Error(message);
  }

  const refreshed: GoogleTokens = {
    ...tokens,
    access_token: data.access_token,
    expires_at: Date.now() + Math.max(60, data.expires_in ?? 3600) * 1000,
  };
  db.prepare(
    'UPDATE connector_connections SET encrypted_credentials = ?, last_checked_at = ?, last_error = NULL, updated_at = ? WHERE user_id = ? AND connector_id = ?'
  ).run(
    encryptSecret(JSON.stringify(refreshed)),
    new Date().toISOString(),
    new Date().toISOString(),
    userId,
    connectorId
  );
  return refreshed.access_token;
}

async function googleApiGet<T>(
  userId: string,
  connectorId: GoogleWorkspaceServiceId,
  url: string
): Promise<T> {
  const token = await getGoogleAccessToken(userId, connectorId);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const message = await response.text().catch(() => '');
    throw new Error(`Google API (${connectorId}) retornou HTTP ${response.status}: ${message.slice(0, 180)}`);
  }
  return response.json() as Promise<T>;
}

export async function listGoogleCalendarEvents(
  userId: string,
  maxResults = 10
): Promise<Array<{ id: string; summary: string; start: string; end: string; location?: string; htmlLink?: string }>> {
  const params = new URLSearchParams({
    maxResults: String(Math.max(1, Math.min(50, Math.floor(maxResults)))),
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date().toISOString(),
  });
  const data = await googleApiGet<{ items?: Array<{
    id?: string; summary?: string; start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string }; location?: string; htmlLink?: string;
  }> }>(
    userId,
    'google_calendar',
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`
  );
  return (data.items ?? []).map((event) => ({
    id: event.id || '',
    summary: event.summary || '(Sem título)',
    start: event.start?.dateTime || event.start?.date || '',
    end: event.end?.dateTime || event.end?.date || '',
    location: event.location,
    htmlLink: event.htmlLink,
  }));
}

export async function listGmailRecentMessages(
  userId: string,
  maxResults = 10
): Promise<Array<{ id: string; threadId: string; subject: string; from: string; date: string; snippet: string }>> {
  const params = new URLSearchParams({
    maxResults: String(Math.max(1, Math.min(20, Math.floor(maxResults)))),
    q: 'in:inbox newer_than:30d',
  });
  const listing = await googleApiGet<{ messages?: Array<{ id: string; threadId: string }> }>(
    userId,
    'gmail',
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`
  );

  const messages = await Promise.all((listing.messages ?? []).map(async (message) => {
    const detail = await googleApiGet<{
      id: string; threadId: string; snippet?: string; internalDate?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    }>(
      userId,
      'gmail',
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(message.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`
    );
    const headers = detail.payload?.headers ?? [];
    const header = (name: string) => headers.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value || '';
    return {
      id: detail.id,
      threadId: detail.threadId,
      subject: header('Subject') || '(Sem assunto)',
      from: header('From') || '',
      date: header('Date') || (detail.internalDate ? new Date(Number(detail.internalDate)).toISOString() : ''),
      snippet: detail.snippet || '',
    };
  }));
  return messages;
}

export async function revokeGoogleConnection(userId: string, connectorId: GoogleWorkspaceServiceId): Promise<void> {
  const db = getDb();
  const row = db.prepare(
    'SELECT encrypted_credentials FROM connector_connections WHERE user_id = ? AND connector_id = ?'
  ).get(userId, connectorId) as { encrypted_credentials: string | null } | undefined;

  if (row?.encrypted_credentials) {
    try {
      const tokens = JSON.parse(decryptSecret(row.encrypted_credentials)) as GoogleTokens;
      const token = tokens.refresh_token || tokens.access_token;
      if (token) {
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => undefined);
      }
    } catch {
      // Local credential deletion must still complete if remote revocation is unavailable.
    }
  }

  db.prepare(
    `UPDATE connector_connections
     SET status = 'revoked', encrypted_credentials = NULL, last_checked_at = ?, last_error = NULL, updated_at = ?
     WHERE user_id = ? AND connector_id = ?`
  ).run(new Date().toISOString(), new Date().toISOString(), userId, connectorId);
  logAudit({
    userId,
    actor: 'user',
    eventType: 'connector.revoked',
    resourceType: 'connector',
    resourceId: connectorId,
    summary: `Acesso Google revogado e credenciais removidas para ${connectorId}`,
  });
}
