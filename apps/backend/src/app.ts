import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config.js';
import type { DataStore } from './repositories/store.js';
import { createLogger } from './lib/logger.js';
import {
  createClerkAuthStack,
  type ClerkIdentityResolver,
} from './middleware/clerkAuth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAccountRouter } from './modules/account/account.routes.js';
import { createDomainRouter } from './modules/domain/domain.routes.js';
import { createFilesRouter } from './modules/files/files.routes.js';
import { createSyncRouter } from './modules/sync/sync.routes.js';

export function createApp(
  store: DataStore,
  config: AppConfig,
  customIdentityResolver?: ClerkIdentityResolver
): Express {
  const app = express();
  const logger = createLogger(config.LOG_LEVEL);

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
    })
  );

  app.use(
    cors({
      origin: config.authorizedParties,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(
    pinoHttp({
      logger,
      autoLogging: config.NODE_ENV !== 'test',
    })
  );

  app.use(express.json({ limit: '4mb' }));

  // Never cache authenticated API responses in browsers or SW caches
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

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
      authProvider: 'clerk',
      timestamp: new Date().toISOString(),
    });
  });

  // Official Clerk Express middleware + protected routes
  const { baseMiddleware, requireClerkAuth } = createClerkAuthStack(
    store,
    config,
    customIdentityResolver
  );
  app.use(baseMiddleware);

  app.use('/api/v1/account', requireClerkAuth, createAccountRouter(store));
  app.use('/api/v1/sync', requireClerkAuth, createSyncRouter(store));
  app.use('/api/v1/files', requireClerkAuth, createFilesRouter(store, config));
  app.use('/api/v1', requireClerkAuth, createDomainRouter(store));

  app.use(errorHandler);
  return app;
}
