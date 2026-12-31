import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { getDb } from './db/index.js';
import { authRouter } from './routes/auth.js';
import { chatRouter } from './routes/chat.js';
import { lifeRouter } from './routes/life.js';
import { memoriesRouter } from './routes/memories.js';
import { knowledgeRouter } from './routes/knowledge.js';
import { automationRouter } from './routes/automation.js';
import { connectorsRouter } from './routes/connectors.js';
import { proactiveRouter } from './routes/proactive.js';
import { privacyRouter } from './routes/privacy.js';
import { settingsRouter } from './routes/settings.js';
import { getProviderStatuses } from './ai/router.js';

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin || origin === config.appOrigin) return true;
  if (config.isProduction) return false;

  try {
    const parsed = new URL(origin);
    const hostname = parsed.hostname.toLowerCase().replace(/\\.$/, '');
    const isLocalVite = parsed.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(hostname) &&
      /^51[0-9]{2}$/.test(parsed.port);
    // Codespaces forwards each port using a subdomain under github.dev.
    // Matching the trusted suffix supports both the base Codespace URL and
    // port-specific hosts such as <codespace>-5174.app.github.dev.
    const isCodespacesForwardedPort = parsed.protocol === 'https:' &&
      hostname !== 'github.dev' &&
      hostname.endsWith('.github.dev');
    return isLocalVite || isCodespacesForwardedPort;
  } catch {
    return false;
  }
}

export function createApp() {
  getDb();
  const app = express();

  app.disable('x-powered-by');
  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin não permitido pela política CORS da AVENIQ (origem recebida: ${origin || 'ausente'}).`));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'AVENIQ AI',
      version: '0.1.0',
      providers: getProviderStatuses().map((p) => ({
        id: p.id,
        active: p.active,
        configured: p.configured,
      })),
      encryptionKeyPersistent: config.hasPersistentEncryptionKey,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/life', lifeRouter);
  app.use('/api/memories', memoriesRouter);
  app.use('/api/knowledge', knowledgeRouter);
  app.use('/api/automation', automationRouter);
  app.use('/api/connectors', connectorsRouter);
  app.use('/api/proactive', proactiveRouter);
  app.use('/api/privacy', privacyRouter);
  app.use('/api/settings', settingsRouter);

  // Serve built frontend in production if dist/ exists
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const errorId = randomUUID();
    const detail = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error(
      `[AVENIQ] ${req.method} ${req.originalUrl} failed (errorId=${errorId}):`,
      stack || detail
    );

    res.status(500).json({
      error: 'Erro interno do servidor.',
      errorId,
      ...(config.isProduction ? {} : { detail }),
    });
  });

  return app;
}
