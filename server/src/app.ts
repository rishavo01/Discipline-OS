import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config.js';
import type { DataStore } from './repositories/store.js';
import { createLogger } from './lib/logger.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createDomainRouter, createSyncRouter } from './routes/domainAndSync.js';
import { createFilesRouter } from './routes/files.js';

export function createApp(store: DataStore, config: AppConfig): Express {
  const app = express();
  const logger = createLogger(config.LOG_LEVEL);

  // Behind Nginx reverse proxy in production
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
    })
  );

  app.use(
    cors({
      origin: config.APP_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    })
  );

  app.use(
    pinoHttp({
      logger,
      autoLogging: config.NODE_ENV !== 'test',
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  // Never allow caching of authenticated API responses in browsers or SW caches
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // General API rate limit
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: config.NODE_ENV === 'test' ? 1000 : 240,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Public health check
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'discipline-os-backend',
      timestamp: new Date().toISOString(),
    });
  });

  // Auth routes
  app.use('/api/v1/auth', createAuthRouter(store, config));

  // Protected routes (require valid HttpOnly session + CSRF token on mutations)
  const { requireAuth, requireCsrf } = createAuthMiddleware(store, config);
  app.use('/api/v1/sync', requireAuth, requireCsrf, createSyncRouter(store));
  app.use('/api/v1/files', requireAuth, requireCsrf, createFilesRouter(store, config));
  app.use('/api/v1', requireAuth, requireCsrf, createDomainRouter(store));

  app.use(errorHandler);
  return app;
}
