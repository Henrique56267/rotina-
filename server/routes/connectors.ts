import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth, type AuthenticatedRequest } from '../security/auth.js';
import {
  connectAndVerify,
  disconnectConnector,
  listConnectorsForUser,
} from '../services/connectorService.js';
import {
  completeGoogleOAuth,
  consumeGoogleOAuthState,
  createGoogleAuthorizationUrl,
  listGoogleCalendarEvents,
  listGmailRecentMessages,
  revokeGoogleConnection,
  type GoogleWorkspaceServiceId,
} from '../services/googleWorkspaceService.js';

export const connectorsRouter = Router();

function safeReturnOrigin(value: unknown): string {
  const fallback = config.appOrigin;
  if (typeof value !== 'string' || value.length > 300) return fallback;
  try {
    const requested = new URL(value);
    const fallbackUrl = new URL(fallback);
    const isLocalhost = requested.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(requested.hostname);
    const isCodespaces = requested.protocol === 'https:' &&
      requested.hostname.endsWith('.app.github.dev');
    const isConfiguredOrigin = requested.origin === fallbackUrl.origin;
    return isLocalhost || isCodespaces || isConfiguredOrigin ? requested.origin : fallback;
  } catch {
    return fallback;
  }
}

function googleResultRedirect(origin: string, status: 'success' | 'error', service?: string): string {
  const target = new URL('/', origin);
  target.searchParams.set('view', 'connect');
  target.searchParams.set('google_oauth', status);
  if (service) target.searchParams.set('service', service);
  return target.toString();
}

// Google redirects to this unauthenticated callback. The one-time OAuth state maps
// the response to the user who initiated the flow; no browser session cookie is needed here.
connectorsRouter.get('/oauth/google/callback', async (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const pending = consumeGoogleOAuthState(state);
  if (!pending) {
    res.status(400).send('Estado OAuth inválido ou expirado. Volte à AVENIQ e tente conectar novamente.');
    return;
  }

  if (typeof req.query.error === 'string') {
    res.redirect(googleResultRedirect(pending.return_origin, 'error', pending.connector_id));
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) {
    res.redirect(googleResultRedirect(pending.return_origin, 'error', pending.connector_id));
    return;
  }

  try {
    await completeGoogleOAuth(code, pending);
    res.redirect(googleResultRedirect(pending.return_origin, 'success', pending.connector_id));
  } catch (err) {
    console.error('[AVENIQ] Google OAuth callback failed:', err instanceof Error ? err.message : 'unknown error');
    res.redirect(googleResultRedirect(pending.return_origin, 'error', pending.connector_id));
  }
});

connectorsRouter.get('/oauth/google/start', requireAuth, (req: AuthenticatedRequest, res) => {
  const service = req.query.service;
  if (service !== 'google_calendar' && service !== 'gmail') {
    res.status(400).send('Serviço Google inválido. Escolha Google Calendar ou Gmail.');
    return;
  }

  const returnOrigin = safeReturnOrigin(req.query.returnOrigin);
  try {
    const url = createGoogleAuthorizationUrl(req.user!.id, service as GoogleWorkspaceServiceId, returnOrigin);
    res.redirect(302, url);
  } catch (err) {
    res.status(503).send(err instanceof Error ? err.message : 'OAuth Google não está configurado.');
  }
});

connectorsRouter.use(requireAuth);

connectorsRouter.get('/', (req: AuthenticatedRequest, res) => {
  res.json({ connectors: listConnectorsForUser(req.user!.id) });
});

connectorsRouter.get('/google/calendar/events', async (req: AuthenticatedRequest, res) => {
  try {
    const maxResults = Number(req.query.maxResults || 10);
    const events = await listGoogleCalendarEvents(req.user!.id, maxResults);
    res.json({ events, count: events.length });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao consultar Google Calendar.' });
  }
});

connectorsRouter.get('/google/gmail/messages', async (req: AuthenticatedRequest, res) => {
  try {
    const maxResults = Number(req.query.maxResults || 10);
    const messages = await listGmailRecentMessages(req.user!.id, maxResults);
    res.json({ messages, count: messages.length });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao consultar Gmail.' });
  }
});

const connectSchema = z.object({
  token: z.string().max(400).optional(),
  baseUrl: z.string().max(300).optional(),
  accountLabel: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

connectorsRouter.post('/:id/connect', async (req: AuthenticatedRequest, res) => {
  const parsed = connectSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Parâmetros de conexão inválidos.' });
    return;
  }
  try {
    const result = await connectAndVerify(req.user!.id, String(req.params.id), parsed.data);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Falha na verificação do conector.' });
  }
});

connectorsRouter.post('/:id/disconnect', async (req: AuthenticatedRequest, res) => {
  const connectorId = String(req.params.id);
  if (connectorId === 'google_calendar' || connectorId === 'gmail') {
    await revokeGoogleConnection(req.user!.id, connectorId);
  } else {
    disconnectConnector(req.user!.id, connectorId);
  }
  res.json({ ok: true });
});
