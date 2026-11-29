import { Router } from 'express';
import type { DataStore } from '../../repositories/store.js';
import { syncPushRequestSchema } from '../../repositories/syncTypes.js';

export function createSyncRouter(store: DataStore): Router {
  const router = Router();

  // Batch idempotent push
  router.post('/push', async (req, res, next) => {
    try {
      const userId = req.auth!.user.id;
      const body = syncPushRequestSchema.parse(req.body);

      await store.upsertDevice({
        id: body.deviceId,
        userId,
        name: body.deviceName || 'Web Client',
        platform: body.platform || 'web',
        userAgent: (req.header('user-agent') ?? '').slice(0, 240),
      });

      const results = [];
      let maxSeq = 0;

      for (const mutation of body.mutations) {
        const result = await store.applySyncMutation(userId, body.deviceId, mutation);
        if (result.serverSeq > maxSeq) maxSeq = result.serverSeq;
        results.push(result);
      }

      if (maxSeq > 0) {
        await store.updateDeviceCursor(userId, body.deviceId, maxSeq);
      }

      res.json({
        results,
        serverTime: new Date().toISOString(),
        latestCursor: maxSeq,
      });
    } catch (err) {
      next(err);
    }
  });

  // Incremental cursor-based pull
  router.get('/pull', async (req, res, next) => {
    try {
      const userId = req.auth!.user.id;
      const cursor = Math.max(0, Number(req.query.cursor ?? 0) || 0);
      const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 200) || 200));
      const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId : null;

      const pulled = await store.pullSyncEvents(userId, cursor, limit);

      if (deviceId && pulled.nextCursor > cursor) {
        await store.updateDeviceCursor(userId, deviceId, pulled.nextCursor);
      }

      res.json({
        events: pulled.events,
        nextCursor: pulled.nextCursor,
        hasMore: pulled.hasMore,
        serverTime: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Sync status summary for authenticated user
  router.get('/status', async (req, res, next) => {
    try {
      const userId = req.auth!.user.id;
      const [devices, pullPeek] = await Promise.all([
        store.listDevices(userId),
        store.pullSyncEvents(userId, 0, 1),
      ]);
      res.json({
        devices: devices.map((d) => ({
          id: d.id,
          name: d.name,
          platform: d.platform,
          syncCursor: d.syncCursor,
          lastSeenAt: d.lastSeenAt.toISOString(),
        })),
        hasServerData: pullPeek.events.length > 0,
        serverTime: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
