import { Router } from 'express';
import type { DataStore } from '../../repositories/store.js';

export function createAccountRouter(store: DataStore): Router {
  const router = Router();

  router.get('/me', async (req, res, next) => {
    try {
      const { user, clerkUserId, sessionId } = req.auth!;
      const devices = await store.listDevices(user.id);
      res.json({
        user: {
          id: user.id,
          clerkUserId,
          email: user.email,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          timezone: user.timezone,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
        sessionId,
        devices: devices.map((d) => ({
          id: d.id,
          name: d.name,
          platform: d.platform,
          syncCursor: d.syncCursor,
          lastSeenAt: d.lastSeenAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/devices', async (req, res, next) => {
    try {
      const devices = await store.listDevices(req.auth!.user.id);
      res.json({
        devices: devices.map((d) => ({
          id: d.id,
          name: d.name,
          platform: d.platform,
          userAgent: d.userAgent,
          syncCursor: d.syncCursor,
          lastSeenAt: d.lastSeenAt.toISOString(),
          createdAt: d.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
