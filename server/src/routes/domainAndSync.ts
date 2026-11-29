import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import type { DataStore } from '../repositories/store.js';
import {
  syncEntityTypeSchema,
  syncPushRequestSchema,
  type SyncEntityType,
} from '../repositories/syncTypes.js';
import { AppError } from '../middleware/errorHandler.js';

const upsertBodySchema = z.object({
  id: z.string().min(1).max(128).optional(),
  baseVersion: z.number().int().min(0).default(0),
  data: z.record(z.string(), z.unknown()),
});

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

export function createDomainRouter(store: DataStore): Router {
  const router = Router();

  const ROUTE_TO_ENTITY: Record<string, SyncEntityType> = {
    settings: 'settings',
    'active-timer': 'activeTimer',
    tasks: 'tasks',
    'focus-sessions': 'focusSessions',
    'fitness-logs': 'fitnessLogs',
    'body-metrics': 'bodyMetrics',
    'english-logs': 'englishLogs',
    vocabulary: 'vocabulary',
    'ielts-mocks': 'ieltsMocks',
    'coding-projects': 'codingProjects',
    'coding-logs': 'codingLogs',
    'sales-leads': 'salesLeads',
    'sales-activities': 'salesActivities',
    'discipline-logs': 'disciplineLogs',
    journal: 'journalEntries',
  };

  for (const [segment, entityType] of Object.entries(ROUTE_TO_ENTITY)) {
    // List entities (paginated, scoped strictly to authenticated user)
    router.get(`/${segment}`, async (req, res, next) => {
      try {
        const userId = req.auth!.user.id;
        const date = typeof req.query.date === 'string' ? req.query.date : undefined;
        const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 200) || 200));
        const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);
        const items = await store.listEntities(userId, entityType, { date, limit, offset });
        res.json({ items, count: items.length, limit, offset });
      } catch (err) {
        next(err);
      }
    });

    // Get single entity
    router.get(`/${segment}/:id`, async (req, res, next) => {
      try {
        const userId = req.auth!.user.id;
        const item = await store.getEntity(userId, entityType, String(req.params.id));
        if (!item) {
          throw new AppError(404, 'NOT_FOUND', `${entityType} record not found`);
        }
        res.json({ item });
      } catch (err) {
        next(err);
      }
    });

    // Create / Upsert via transactional sync engine so every REST write emits a SyncEvent!
    router.put(`/${segment}/:id`, async (req, res, next) => {
      try {
        const userId = req.auth!.user.id;
        const parsed = upsertBodySchema.parse(req.body);
        const entityId = String(req.params.id);
        const result = await store.applySyncMutation(userId, req.auth!.session.deviceId, {
          clientMutationId: `rest_${crypto.randomUUID()}`,
          entityType,
          entityId,
          operation: 'upsert',
          baseVersion: parsed.baseVersion,
          payload: parsed.data,
        });
        if (result.status === 'conflict') {
          res.status(409).json({ error: { code: 'VERSION_CONFLICT', message: result.conflictReason }, result });
          return;
        }
        res.json({ item: result.serverRecord, version: result.version, serverSeq: result.serverSeq });
      } catch (err) {
        next(err);
      }
    });

    // Soft-delete with tombstone
    router.delete(`/${segment}/:id`, async (req, res, next) => {
      try {
        const userId = req.auth!.user.id;
        const entityId = String(req.params.id);
        const result = await store.applySyncMutation(userId, req.auth!.session.deviceId, {
          clientMutationId: `rest_del_${crypto.randomUUID()}`,
          entityType,
          entityId,
          operation: 'delete',
          baseVersion: 0,
        });
        res.json({ ok: true, version: result.version, serverSeq: result.serverSeq });
      } catch (err) {
        next(err);
      }
    });
  }

  // Backup export endpoint (authenticated owner only)
  router.get('/backup/export', async (req, res, next) => {
    try {
      const snapshot = await store.exportUserSnapshot(req.auth!.user.id);
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  // Live computed analytics summary (never stored as independent source of truth!)
  router.get('/analytics/summary', async (req, res, next) => {
    try {
      const userId = req.auth!.user.id;
      const [tasks, focusSessions, fitnessLogs, englishLogs, codingLogs, salesLeads, salesActivities] =
        await Promise.all([
          store.listEntities(userId, 'tasks'),
          store.listEntities(userId, 'focusSessions'),
          store.listEntities(userId, 'fitnessLogs'),
          store.listEntities(userId, 'englishLogs'),
          store.listEntities(userId, 'codingLogs'),
          store.listEntities(userId, 'salesLeads'),
          store.listEntities(userId, 'salesActivities'),
        ]);

      const closedRevenueNpr = salesLeads
        .filter((l) => l.stage === 'paying_customer')
        .reduce((acc, l) => acc + Number(l.estimatedValueNpr ?? 0), 0);

      res.json({
        totals: {
          tasksCount: tasks.length,
          completedTasksCount: tasks.filter((t) => Boolean(t.completed)).length,
          focusMinutes: focusSessions.reduce((a, f) => a + Number(f.actualMinutes ?? 0), 0),
          runningKm: Number(
            fitnessLogs
              .filter((f) => f.type === 'run')
              .reduce((a, f) => a + Number(f.distanceKm ?? 0), 0)
              .toFixed(2)
          ),
          englishMinutes: englishLogs.reduce((a, e) => a + Number(e.durationMinutes ?? 0), 0),
          codingMinutes: codingLogs.reduce((a, c) => a + Number(c.durationMinutes ?? 0), 0),
          salesOutreachCount: salesActivities.length,
          payingCustomersCount: salesLeads.filter((l) => l.stage === 'paying_customer').length,
          closedRevenueNpr,
        },
        computedAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Validate entity query helper (unused warning guard)
  void syncEntityTypeSchema;

  return router;
}
