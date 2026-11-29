import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DataStore } from '../repositories/store.js';
import {
  generateSecureToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../lib/crypto.js';
import { AppError } from '../middleware/errorHandler.js';
import { createAuthMiddleware } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(200),
  deviceId: z.string().min(4).max(128).optional(),
  deviceName: z.string().max(120).optional(),
  platform: z.string().max(40).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(200),
  newPassword: z
    .string()
    .min(12, 'New password must be at least 12 characters')
    .max(200),
  revokeOtherSessions: z.boolean().default(true),
});

export function createAuthRouter(store: DataStore, config: AppConfig): Router {
  const router = Router();
  const { requireAuth, requireCsrf } = createAuthMiddleware(store, config);

  const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.NODE_ENV === 'test' ? 100 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait and try again.',
      },
    },
  });

  const setAuthCookies = (
    res: import('express').Response,
    rawToken: string,
    csrfToken: string,
    expiresAt: Date
  ) => {
    const cookieBase = {
      expires: expiresAt,
      secure: config.cookieSecureEffective,
      sameSite: config.COOKIE_SAMESITE,
      path: '/',
    };
    res.cookie(config.SESSION_COOKIE_NAME, rawToken, {
      ...cookieBase,
      httpOnly: true,
    });
    res.cookie(config.CSRF_COOKIE_NAME, csrfToken, {
      ...cookieBase,
      httpOnly: false, // Readable by SPA to echo in X-CSRF-Token header
    });
  };

  const clearAuthCookies = (res: import('express').Response) => {
    res.clearCookie(config.SESSION_COOKIE_NAME, { path: '/' });
    res.clearCookie(config.CSRF_COOKIE_NAME, { path: '/' });
  };

  // Public registration disabled by default
  router.post('/register', (_req, _res, next) => {
    if (!config.ALLOW_PUBLIC_REGISTRATION) {
      next(
        new AppError(
          403,
          'REGISTRATION_DISABLED',
          'Public registration is disabled. Use the server admin CLI to create the owner account.'
        )
      );
      return;
    }
    next(new AppError(501, 'NOT_ENABLED', 'Registration flow not enabled'));
  });

  // Login with Argon2id verification & account lockout protection
  router.post('/login', loginRateLimiter, async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      const user = await store.findUserByEmail(body.email);

      if (!user || !user.isActive) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        throw new AppError(
          429,
          'ACCOUNT_LOCKED',
          'Account temporarily locked due to repeated failed login attempts. Try again later.'
        );
      }

      const ok = await verifyPassword(user.passwordHash, body.password);
      if (!ok) {
        const nextAttempts = user.failedLoginAttempts + 1;
        const lockedUntil =
          nextAttempts >= config.LOGIN_MAX_ATTEMPTS
            ? new Date(Date.now() + config.LOGIN_LOCKOUT_MINUTES * 60 * 1000)
            : null;
        await store.updateUserLoginFailure(user.id, nextAttempts, lockedUntil);
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      await store.resetUserLoginFailures(user.id);

      const userAgent = req.header('user-agent') ?? '';
      const deviceId = body.deviceId ?? `dev_${generateSecureToken(12)}`;
      const device = await store.upsertDevice({
        id: deviceId,
        userId: user.id,
        name: body.deviceName || (userAgent.includes('iPhone') ? 'iPhone Safari' : 'Web Browser'),
        platform: body.platform || (userAgent.includes('iPhone') ? 'ios' : 'web'),
        userAgent: userAgent.slice(0, 240),
      });

      const rawToken = generateSecureToken(32);
      const tokenHash = hashSessionToken(rawToken, config.SESSION_SECRET);
      const csrfToken = generateSecureToken(24);
      const expiresAt = new Date(Date.now() + config.SESSION_TTL_DAYS * 86_400_000);

      const session = await store.createSession({
        userId: user.id,
        deviceId: device.id,
        tokenHash,
        csrfToken,
        ipAddress: req.ip ?? '',
        userAgent: userAgent.slice(0, 240),
        expiresAt,
      });

      setAuthCookies(res, rawToken, csrfToken, expiresAt);

      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        },
        session: {
          id: session.id,
          deviceId: device.id,
          expiresAt: session.expiresAt.toISOString(),
        },
        csrfToken,
      });
    } catch (err) {
      next(err);
    }
  });

  // Current session info
  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const { user, session } = req.auth!;
      res.json({
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        },
        session: {
          id: session.id,
          deviceId: session.deviceId,
          expiresAt: session.expiresAt.toISOString(),
          lastActiveAt: session.lastActiveAt.toISOString(),
        },
        csrfToken: session.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  });

  // Logout current session
  router.post('/logout', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const { user, session } = req.auth!;
      await store.revokeSession(user.id, session.id);
      clearAuthCookies(res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Logout from all devices
  router.post('/logout-all', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const { user } = req.auth!;
      const revokedCount = await store.revokeAllUserSessions(user.id);
      clearAuthCookies(res);
      res.json({ ok: true, revokedCount });
    } catch (err) {
      next(err);
    }
  });

  // Change password
  router.post('/change-password', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const body = changePasswordSchema.parse(req.body);
      const { user, session } = req.auth!;

      const valid = await verifyPassword(user.passwordHash, body.currentPassword);
      if (!valid) {
        throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
      }

      const nextHash = await hashPassword(body.newPassword);
      await store.updateUserPassword(user.id, nextHash);

      let revokedOtherSessions = 0;
      if (body.revokeOtherSessions) {
        revokedOtherSessions = await store.revokeAllUserSessions(user.id, session.id);
      }

      res.json({ ok: true, revokedOtherSessions });
    } catch (err) {
      next(err);
    }
  });

  // List active sessions & devices
  router.get('/sessions', requireAuth, async (req, res, next) => {
    try {
      const { user, session: current } = req.auth!;
      const [sessions, devices] = await Promise.all([
        store.listUserSessions(user.id),
        store.listDevices(user.id),
      ]);
      const deviceById = new Map(devices.map((d) => [d.id, d]));

      res.json({
        sessions: sessions.map((s) => {
          const dev = s.deviceId ? deviceById.get(s.deviceId) : null;
          return {
            id: s.id,
            isCurrent: s.id === current.id,
            deviceId: s.deviceId,
            deviceName: dev?.name ?? 'Web Browser',
            platform: dev?.platform ?? 'web',
            syncCursor: dev?.syncCursor ?? 0,
            userAgent: s.userAgent,
            lastActiveAt: s.lastActiveAt.toISOString(),
            expiresAt: s.expiresAt.toISOString(),
            createdAt: s.createdAt.toISOString(),
          };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  // Revoke an individual session
  router.delete('/sessions/:sessionId', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      const { user, session } = req.auth!;
      const sessionId = String(req.params.sessionId ?? '');
      const revoked = await store.revokeSession(user.id, sessionId);
      if (!revoked) {
        throw new AppError(404, 'SESSION_NOT_FOUND', 'Session not found');
      }
      if (sessionId === session.id) {
        clearAuthCookies(res);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
