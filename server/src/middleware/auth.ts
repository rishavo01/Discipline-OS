import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import type { DataStore, SessionRecord, UserRecord } from '../repositories/store.js';
import { hashSessionToken, timingSafeEqualStr } from '../lib/crypto.js';
import { AppError } from './errorHandler.js';

export interface AuthContext {
  user: UserRecord;
  session: SessionRecord;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function createAuthMiddleware(store: DataStore, config: AppConfig) {
  const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const rawToken = req.cookies?.[config.SESSION_COOKIE_NAME];
      if (!rawToken || typeof rawToken !== 'string') {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
      }

      const tokenHash = hashSessionToken(rawToken, config.SESSION_SECRET);
      const session = await store.findSessionByTokenHash(tokenHash);
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        throw new AppError(401, 'SESSION_EXPIRED', 'Session is invalid or expired');
      }

      const user = await store.findUserById(session.userId);
      if (!user || !user.isActive) {
        throw new AppError(401, 'ACCOUNT_DISABLED', 'Account is disabled');
      }

      req.auth = { user, session };
      void store.touchSession(session.id);
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireCsrf = (req: Request, _res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const session = req.auth?.session;
    if (!session) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
      return;
    }

    const headerToken = req.header('x-csrf-token') ?? '';
    const cookieToken = req.cookies?.[config.CSRF_COOKIE_NAME] ?? '';

    if (
      !headerToken ||
      !cookieToken ||
      typeof cookieToken !== 'string' ||
      !timingSafeEqualStr(headerToken, session.csrfToken) ||
      !timingSafeEqualStr(cookieToken, session.csrfToken)
    ) {
      next(new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token'));
      return;
    }

    next();
  };

  return { requireAuth, requireCsrf };
}
