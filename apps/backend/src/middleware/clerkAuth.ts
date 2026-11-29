import { createClerkClient, clerkMiddleware, getAuth } from '@clerk/express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AppConfig } from '../config.js';
import type { DataStore, UserRecord } from '../repositories/store.js';
import { AppError } from './errorHandler.js';

export interface ClerkVerifiedIdentity {
  clerkUserId: string;
  sessionId: string | null;
  email: string;
  displayName: string;
  avatarUrl: string;
}

export type ClerkIdentityResolver = (
  req: Request
) => Promise<ClerkVerifiedIdentity | null>;

export interface AuthContext {
  user: UserRecord;
  clerkUserId: string;
  sessionId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface CachedProfile {
  email: string;
  displayName: string;
  avatarUrl: string;
  expiresAt: number;
}

/**
 * Default resolver powered by official @clerk/express `getAuth(req)` + `clerkClient`.
 * Caches Clerk profile metadata briefly in memory (5 min) while always verifying
 * the Clerk session token on every single request.
 */
export function createOfficialClerkResolver(config: AppConfig): ClerkIdentityResolver {
  const profileCache = new Map<string, CachedProfile>();
  const clerk = createClerkClient({
    publishableKey: config.CLERK_PUBLISHABLE_KEY || undefined,
    secretKey: config.CLERK_SECRET_KEY || undefined,
  });

  return async (req: Request): Promise<ClerkVerifiedIdentity | null> => {
    const auth = getAuth(req);
    if (!auth?.userId) return null;

    const clerkUserId = auth.userId;
    const now = Date.now();
    const cached = profileCache.get(clerkUserId);

    if (cached && cached.expiresAt > now) {
      return {
        clerkUserId,
        sessionId: auth.sessionId ?? null,
        email: cached.email,
        displayName: cached.displayName,
        avatarUrl: cached.avatarUrl,
      };
    }

    const clerkUser = await clerk.users.getUser(clerkUserId);
    const primaryEmail =
      clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress ??
      clerkUser.emailAddresses[0]?.emailAddress ??
      '';
    const displayName =
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() ||
      clerkUser.username ||
      primaryEmail.split('@')[0] ||
      'Owner';
    const avatarUrl = clerkUser.imageUrl ?? '';

    profileCache.set(clerkUserId, {
      email: primaryEmail.toLowerCase(),
      displayName,
      avatarUrl,
      expiresAt: now + 5 * 60 * 1000,
    });

    return {
      clerkUserId,
      sessionId: auth.sessionId ?? null,
      email: primaryEmail.toLowerCase(),
      displayName,
      avatarUrl,
    };
  };
}

export function createClerkAuthStack(
  store: DataStore,
  config: AppConfig,
  customResolver?: ClerkIdentityResolver
): {
  baseMiddleware: RequestHandler;
  requireClerkAuth: RequestHandler;
} {
  const clerkConfigured = Boolean(
    config.CLERK_PUBLISHABLE_KEY && config.CLERK_SECRET_KEY
  );

  const baseMiddleware: RequestHandler =
    customResolver || !clerkConfigured
      ? (_req, _res, next) => next()
      : clerkMiddleware({
          publishableKey: config.CLERK_PUBLISHABLE_KEY,
          secretKey: config.CLERK_SECRET_KEY,
          authorizedParties: config.authorizedParties,
        });

  const resolveIdentity = customResolver ?? createOfficialClerkResolver(config);

  const requireClerkAuth = async (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {
    try {
      if (!customResolver && !clerkConfigured) {
        throw new AppError(
          503,
          'AUTH_NOT_CONFIGURED',
          'Clerk authentication is not configured on the backend server.'
        );
      }

      // Validate Origin header on state-changing requests against configured APP_URL / authorizedParties
      const method = req.method.toUpperCase();
      if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        const origin = req.header('origin');
        if (origin && !config.authorizedParties.includes(origin)) {
          throw new AppError(403, 'ORIGIN_FORBIDDEN', 'Request origin is not authorized');
        }
      }

      const identity = await resolveIdentity(req);
      if (!identity || !identity.clerkUserId) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Valid Clerk session token required');
      }

      // Enforce backend personal-account allowlist when configured
      const hasAllowlist =
        config.allowedClerkUserIds.length > 0 || config.allowedOwnerEmails.length > 0;
      if (hasAllowlist) {
        const idAllowed = config.allowedClerkUserIds.includes(identity.clerkUserId);
        const emailAllowed =
          Boolean(identity.email) &&
          config.allowedOwnerEmails.includes(identity.email.toLowerCase());

        if (!idAllowed && !emailAllowed) {
          throw new AppError(
            403,
            'ACCOUNT_NOT_ALLOWED',
            'This account is not authorized for this private Discipline OS instance.'
          );
        }
      }

      // Safely create or update internal application User mapped by unique clerkUserId
      const user = await store.upsertUserByClerkId({
        clerkUserId: identity.clerkUserId,
        email: identity.email,
        displayName: identity.displayName,
        avatarUrl: identity.avatarUrl,
        timezone: config.DEFAULT_TIMEZONE,
      });

      req.auth = {
        user,
        clerkUserId: identity.clerkUserId,
        sessionId: identity.sessionId,
      };
      next();
    } catch (err) {
      next(err);
    }
  };

  return { baseMiddleware, requireClerkAuth };
}
