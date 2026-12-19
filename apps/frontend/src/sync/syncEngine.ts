import {
  createDefaultSyncMeta,
  db,
  initializeDatabase,
  SYNCABLE_TABLES,
  type DisciplineOSDatabase,
  type SyncableTableName,
  type SyncMetaRecord,
} from '@/db/database';
import {
  ApiError,
  type ApiClient,
  type SyncPullEventItem,
  type SyncPushResultItem,
} from '@/sync/apiClient';

const MAX_RETRIES = 6;
const BATCH_SIZE = 50;

export interface SyncRunResult {
  ok: boolean;
  pushed: number;
  pulled: number;
  conflicts: SyncPushResultItem[];
  merged: number;
  lastSyncedAt: string | null;
  error?: string;
}

function isSyncableTable(value: string): value is SyncableTableName {
  return (SYNCABLE_TABLES as readonly string[]).includes(value);
}

function computeBackoffMs(attempts: number): number {
  const base = Math.min(60_000, 1500 * Math.pow(2, Math.max(0, attempts - 1)));
  return base;
}

async function applyPulledEventLocally(
  database: DisciplineOSDatabase,
  ev: SyncPullEventItem
): Promise<void> {
  if (!isSyncableTable(ev.entityType)) return;
  const table = database.table(ev.entityType);

  const knownVersion = await database.entityVersions.get(`${ev.entityType}:${ev.entityId}`);
  if (knownVersion && knownVersion.version >= ev.version) return;
  const pending = await database.syncQueue.where('entityId').equals(ev.entityId)
    .filter((item) => item.entityType === ev.entityType).count();
  if (pending > 0) return;

  database.suppressSyncCapture = true;
  try {
    if (ev.operation === 'delete' || ev.deletedAt) {
      await table.delete(ev.entityId);
    } else if (ev.payload) {
      const cleanRecord = { ...ev.payload };
      delete cleanRecord.version;
      delete cleanRecord.deletedAt;
      await table.put(cleanRecord);
    }
    await database.entityVersions.put({
      key: `${ev.entityType}:${ev.entityId}`,
      entityType: ev.entityType,
      entityId: ev.entityId,
      version: ev.version,
      updatedAt: ev.createdAt,
    });
  } finally {
    database.suppressSyncCapture = false;
  }
}

export async function getOrCreateSyncMeta(
  database: DisciplineOSDatabase = db
): Promise<SyncMetaRecord> {
  await initializeDatabase(database);
  const existing = await database.syncMeta.get('sync-meta');
  if (existing) return existing;
  const created = createDefaultSyncMeta();
  await database.syncMeta.put(created);
  return created;
}

/**
 * Bidirectional offline-first sync engine:
 * 1. Pushes queued local mutations in bounded idempotent batches with exponential backoff.
 * 2. Reconciles server versions, non-destructive merges, and explicit conflicts.
 * 3. Pulls incremental server-cursor events into IndexedDB without relying on client clocks.
 * 4. Marks lastSyncedAt ONLY after the server acknowledges both push and pull cleanly.
 */
export async function runBidirectionalSync(
  api: ApiClient,
  database: DisciplineOSDatabase = db,
  options: { forceRetryFailed?: boolean; ownerUserId?: string; ownerEmail?: string } = {}
): Promise<SyncRunResult> {
  const meta = await getOrCreateSyncMeta(database);

  // Strict user isolation: never merge a second account into a different owner's local DB
  if (
    options.ownerUserId &&
    meta.ownerUserId &&
    meta.ownerUserId !== options.ownerUserId
  ) {
    const msg =
      'Local IndexedDB belongs to a different account. Export a JSON backup and reset local data before syncing this account.';
    await database.syncMeta.update('sync-meta', { lastError: msg });
    return {
      ok: false,
      pushed: 0,
      pulled: 0,
      conflicts: [],
      merged: 0,
      lastSyncedAt: meta.lastSyncedAt,
      error: msg,
    };
  }

  if (options.ownerUserId && !meta.ownerUserId) {
    await database.syncMeta.update('sync-meta', {
      ownerUserId: options.ownerUserId,
      ownerEmail: options.ownerEmail ?? null,
    });
  }

  let pushed = 0;
  let pulled = 0;
  let merged = 0;
  const conflicts: SyncPushResultItem[] = [];

  try {
    const now = Date.now();
    const allQueued = await database.syncQueue.orderBy('createdAt').toArray();
    const eligible = allQueued.filter((item) => {
      if (options.forceRetryFailed) return true;
      if (item.status === 'failed' && item.attempts >= MAX_RETRIES) return false;
      return item.nextRetryAt <= now;
    });

    // 1. Push local mutation batches
    for (let i = 0; i < eligible.length; i += BATCH_SIZE) {
      const batch = eligible.slice(i, i + BATCH_SIZE);
      const res = await api.pushSync({
        deviceId: meta.deviceId,
        deviceName: meta.deviceName,
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent ?? '') ? 'ios' : 'web',
        mutations: batch.map((item) => ({
          clientMutationId: item.id,
          entityType: item.entityType,
          entityId: item.entityId,
          operation: item.operation,
          baseVersion: item.baseVersion,
          payload: item.payload,
        })),
      });

      if (res.results.length !== batch.length || batch.some((mutation) =>
        !res.results.some((item) => item.clientMutationId === mutation.id)
      )) {
        throw new Error('Sync acknowledgement incomplete — changes remain queued.');
      }

      for (const itemResult of res.results) {
        if (itemResult.status === 'applied' || itemResult.status === 'duplicate') {
          await database.syncQueue.delete(itemResult.clientMutationId);
          if (isSyncableTable(itemResult.entityType)) {
            // A duplicate can be the retry of a merged/conflicting mutation whose
            // response was lost. Apply its snapshot before advancing the version,
            // otherwise the pull phase will skip that canonical server record.
            if (itemResult.status === 'duplicate' && itemResult.serverRecord !== undefined) {
              await applyPulledEventLocally(database, {
                seq: itemResult.serverSeq,
                entityType: itemResult.entityType,
                entityId: itemResult.entityId,
                operation: itemResult.serverRecord ? 'upsert' : 'delete',
                version: itemResult.version,
                payload: itemResult.serverRecord ?? null,
                deletedAt: itemResult.serverRecord ? null : res.serverTime,
                createdAt: res.serverTime,
              });
            }
            await database.entityVersions.put({
              key: `${itemResult.entityType}:${itemResult.entityId}`,
              entityType: itemResult.entityType,
              entityId: itemResult.entityId,
              version: itemResult.version,
              updatedAt: res.serverTime,
            });
            await database.syncQueue.where('entityId').equals(itemResult.entityId)
              .filter((item) => item.entityType === itemResult.entityType)
              .modify({ baseVersion: itemResult.version });
          }
          pushed++;
        } else if (itemResult.status === 'merged') {
          await database.syncQueue.delete(itemResult.clientMutationId);
          if (isSyncableTable(itemResult.entityType) && itemResult.serverRecord) {
            await applyPulledEventLocally(database, {
              seq: itemResult.serverSeq,
              entityType: itemResult.entityType,
              entityId: itemResult.entityId,
              operation: 'upsert',
              version: itemResult.version,
              payload: itemResult.serverRecord,
              deletedAt: null,
              createdAt: res.serverTime,
            });
          }
          merged++;
          pushed++;
        } else if (itemResult.status === 'conflict') {
          // Adopt server authoritative state locally so sync converges cleanly and report conflict
          await database.syncQueue.delete(itemResult.clientMutationId);
          if (isSyncableTable(itemResult.entityType)) {
            await applyPulledEventLocally(database, {
              seq: itemResult.serverSeq,
              entityType: itemResult.entityType,
              entityId: itemResult.entityId,
              operation: itemResult.serverRecord ? 'upsert' : 'delete',
              version: itemResult.version,
              payload: itemResult.serverRecord ?? null,
              deletedAt: itemResult.serverRecord ? null : res.serverTime,
              createdAt: res.serverTime,
            });
          }
          conflicts.push(itemResult);
        }
      }
    }

    // 2. Pull incremental changes from server using strictly monotonic cursor
    let cursor = (await database.syncMeta.get('sync-meta'))?.lastCursor ?? 0;
    let hasMore = true;
    let serverTime = new Date().toISOString();

    while (hasMore) {
      const pullRes = await api.pullSync(cursor, meta.deviceId, 200);
      serverTime = pullRes.serverTime;

      for (const ev of pullRes.events) {
        // Avoid clobbering an entity that still has an unsent local mutation
        const hasPendingForEntity = await database.syncQueue
          .where('entityId')
          .equals(ev.entityId)
          .filter((q) => q.entityType === ev.entityType)
          .count();
        if (hasPendingForEntity === 0) {
          await applyPulledEventLocally(database, ev);
          pulled++;
        }
      }

      cursor = pullRes.nextCursor;
      hasMore = pullRes.hasMore;
      await database.syncMeta.update('sync-meta', { lastCursor: cursor });
    }

    // Acknowledge sync ONLY after server confirmed push + pull
    await database.syncMeta.update('sync-meta', {
      lastSyncedAt: serverTime,
      lastError:
        conflicts.length > 0
          ? `${conflicts.length} conflict(s) reconciled with server version.`
          : null,
    });

    return {
      ok: true,
      pushed,
      pulled,
      conflicts,
      merged,
      lastSyncedAt: serverTime,
    };
  } catch (err) {
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Network unavailable — offline changes remain safely queued.';

    // Apply bounded exponential backoff to pending mutations on transient failures
    const queued = await database.syncQueue.toArray();
    const now = Date.now();
    for (const q of queued) {
      const nextAttempts = q.attempts + 1;
      await database.syncQueue.update(q.id, {
        attempts: nextAttempts,
        status: nextAttempts >= MAX_RETRIES ? 'failed' : 'pending',
        nextRetryAt: now + computeBackoffMs(nextAttempts),
        lastError: message,
      });
    }

    await database.syncMeta.update('sync-meta', { lastError: message });

    return {
      ok: false,
      pushed,
      pulled,
      conflicts,
      merged,
      lastSyncedAt: meta.lastSyncedAt,
      error: message,
    };
  }
}
