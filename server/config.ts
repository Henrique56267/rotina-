import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';

const isProduction = process.env.NODE_ENV === 'production';

function resolveEphemeralSecret(envKey: string): string {
  const value = process.env[envKey]?.trim();
  if (value) return value;
  if (isProduction) {
    throw new Error(`Missing required environment variable in production: ${envKey}`);
  }
  // Ephemeral secret scoped strictly to this dev process so no secret is ever hardcoded.
  return crypto.randomBytes(32).toString('hex');
}

export const config = {
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:5173',
  dbPath: process.env.AVENIQ_DB_PATH
    ? path.resolve(process.env.AVENIQ_DB_PATH)
    : path.resolve(process.cwd(), 'data', 'aveniq.db'),
  sessionSecret: resolveEphemeralSecret('AVENIQ_SESSION_SECRET'),
  encryptionKeyRaw: resolveEphemeralSecret('AVENIQ_ENCRYPTION_KEY'),
  sessionCookieName: 'aveniq_session',
  sessionTtlDays: 14,
  primaryProvider: (process.env.AVENIQ_PRIMARY_PROVIDER || 'anthropic') as
    | 'anthropic'
    | 'openai'
    | 'local',
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY?.trim() || '',
    model: process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-20250514',
    baseUrl: (process.env.ANTHROPIC_BASE_URL?.trim() || 'https://api.anthropic.com').replace(/\/$/, ''),
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY?.trim() || '',
    model: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    baseUrl: (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, ''),
  },
  agentLimits: {
    maxSteps: Math.max(1, Math.min(12, Number(process.env.AVENIQ_MAX_AGENT_STEPS || 6))),
    timeoutMs: Math.max(5000, Math.min(180000, Number(process.env.AVENIQ_AGENT_TIMEOUT_MS || 60000))),
    maxRetries: 2,
  },
  oauth: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
      redirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || '',
    },
    microsoft: {
      clientId: process.env.MICROSOFT_CLIENT_ID?.trim() || '',
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET?.trim() || '',
      redirectUri: process.env.MICROSOFT_REDIRECT_URI?.trim() || '',
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID?.trim() || '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET?.trim() || '',
    },
    notion: {
      clientId: process.env.NOTION_CLIENT_ID?.trim() || '',
      clientSecret: process.env.NOTION_CLIENT_SECRET?.trim() || '',
    },
    slack: {
      clientId: process.env.SLACK_CLIENT_ID?.trim() || '',
      clientSecret: process.env.SLACK_CLIENT_SECRET?.trim() || '',
    },
    dropbox: {
      clientId: process.env.DROPBOX_CLIENT_ID?.trim() || '',
      clientSecret: process.env.DROPBOX_CLIENT_SECRET?.trim() || '',
    },
  },
  hasPersistentEncryptionKey: Boolean(process.env.AVENIQ_ENCRYPTION_KEY?.trim()),
};
