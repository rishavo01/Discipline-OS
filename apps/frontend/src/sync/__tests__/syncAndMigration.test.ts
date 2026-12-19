import { afterEach, describe, expect, it, vi } from 'vitest';
import { DisciplineOSDatabase, exportAllData, importAllData, initializeDatabase } from '@/db/database';
import type {
  ApiClient,
  SyncPullEventItem,
  SyncPushMutationPayload,
  SyncPushResultItem,
} from '@/sync/apiClient';
import { runBidirectionalSync } from '@/sync/syncEngine';
import {
  inspectExistingLocalData,
  migrateExistingLocalData,
} from '@/sync/migrationService';

/**
 * In-process mock cloud sync server mirroring the exact PostgreSQL sync semantics
 * so we can test TWO independent IndexedDB instances (Laptop + iPhone) offline & online.
 */
function createMockCloudServer(): ApiClient {
  let seq = 0;
  const records = new Map<
    string,
    { version: number; deletedAt: string | null; data: Record<string, unknown> }
  >();
  const ops = new Map<string, SyncPushResultItem>();
  const events: SyncPullEventItem[] = [];

  return {
    async getAccountMe() {
      return {
        user: {
          id: 'internal_uuid_1',
          clerkUserId: 'user_clerk_owner_1',
          email: 'owner@discipline.local',
          displayName: 'Owner',
          avatarUrl: '',
          timezone: 'Asia/Kathmandu',
        },
        sessionId: 'sess_clerk_1',
        devices: [],
      };
    },
    async listDevices() {
      return [];
    },
    async pushSync({ mutations }: { mutations: SyncPushMutationPayload[] }) {
      const results: SyncPushResultItem[] = [];
      const nowIso = new Date().toISOString();

      for (const m of mutations) {
        const dup = ops.get(m.clientMutationId);
        if (dup) {
          results.push({ ...dup, status: 'duplicate' });
          continue;
        }

        const key = `${m.entityType}:${m.entityId}`;
        const existing = records.get(key);

        if (existing && m.baseVersion > 0 && m.baseVersion < existing.version) {
          if (m.entityType === 'journalEntries' && m.operation === 'upsert' && m.payload) {
            const nextVer = existing.version + 1;
            seq += 1;
            const mergedData = {
              ...existing.data,
              ...m.payload,
              accomplished: `${String(existing.data.accomplished ?? '')}\n\n[Merged sync edit]\n${String(m.payload.accomplished ?? '')}`,
            };
            records.set(key, { version: nextVer, deletedAt: null, data: mergedData });
            events.push({
              seq,
              entityType: m.entityType,
              entityId: m.entityId,
              operation: 'upsert',
              version: nextVer,
              payload: mergedData,
              deletedAt: null,
              createdAt: nowIso,
            });
            const r: SyncPushResultItem = {
              clientMutationId: m.clientMutationId,
              entityType: m.entityType,
              entityId: m.entityId,
              operation: 'upsert',
              status: 'merged',
              version: nextVer,
              serverSeq: seq,
              serverRecord: mergedData,
            };
            ops.set(m.clientMutationId, r);
            results.push(r);
            continue;
          }

          const conflict: SyncPushResultItem = {
            clientMutationId: m.clientMutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            operation: m.operation,
            status: 'conflict',
            version: existing.version,
            serverSeq: seq,
            serverRecord: existing.deletedAt ? null : existing.data,
            conflictReason: 'Version conflict',
          };
          ops.set(m.clientMutationId, conflict);
          results.push(conflict);
          continue;
        }

        const nextVer = existing ? existing.version + 1 : 1;
        seq += 1;
        if (m.operation === 'delete') {
          records.set(key, {
            version: nextVer,
            deletedAt: nowIso,
            data: existing?.data ?? { id: m.entityId },
          });
          events.push({
            seq,
            entityType: m.entityType,
            entityId: m.entityId,
            operation: 'delete',
            version: nextVer,
            payload: null,
            deletedAt: nowIso,
            createdAt: nowIso,
          });
          const r: SyncPushResultItem = {
            clientMutationId: m.clientMutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            operation: 'delete',
            status: 'applied',
            version: nextVer,
            serverSeq: seq,
            serverRecord: null,
          };
          ops.set(m.clientMutationId, r);
          results.push(r);
        } else {
          const saved = { ...(m.payload ?? {}), id: m.entityId };
          records.set(key, { version: nextVer, deletedAt: null, data: saved });
          events.push({
            seq,
            entityType: m.entityType,
            entityId: m.entityId,
            operation: 'upsert',
            version: nextVer,
            payload: saved,
            deletedAt: null,
            createdAt: nowIso,
          });
          const r: SyncPushResultItem = {
            clientMutationId: m.clientMutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            operation: 'upsert',
            status: 'applied',
            version: nextVer,
            serverSeq: seq,
            serverRecord: saved,
          };
          ops.set(m.clientMutationId, r);
          results.push(r);
        }
      }

      return { results, serverTime: nowIso, latestCursor: seq };
    },
    async pullSync(cursor) {
      const matching = events.filter((e) => e.seq > cursor);
      const nextCursor = matching.length > 0 ? matching[matching.length - 1].seq : cursor;
      return {
        events: matching,
        nextCursor,
        hasMore: false,
        serverTime: new Date().toISOString(),
      };
    },
  };
}

const dbsToClean: DisciplineOSDatabase[] = [];

async function createTestDatabase() {
  const database = new DisciplineOSDatabase(`Regression_${crypto.randomUUID()}`);
  dbsToClean.push(database);
  await initializeDatabase(database);
  return database;
}

function task(title = 'Original task') {
  return {
    id: 'task_race', title, date: '2026-12-01', category: 'coding' as const,
    completed: false, completedAt: null, important: false, notes: '',
    createdAt: '2026-12-01T00:00:00Z',
  };
}

async function waitForTaskQueue(database: DisciplineOSDatabase, title: string) {
  await vi.waitFor(async () => {
    const queued = await database.syncQueue.where('entityId').equals('task_race').toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].payload?.title).toBe(title);
  });
}

describe('Sync regression coverage', () => {
  it('propagates restored values and removed records to a second device', async () => {
    const database = await createTestDatabase();
    const otherDevice = await createTestDatabase();
    const server = createMockCloudServer();
    await database.tasks.put(task('Backed-up title'));
    await waitForTaskQueue(database, 'Backed-up title');
    await runBidirectionalSync(server, database);
    const backup = await exportAllData(database);

    await database.tasks.update('task_race', { title: 'Newer cloud title' });
    await database.tasks.put({ ...task('Remove on restore'), id: 'removed_task' });
    await waitForTaskQueue(database, 'Newer cloud title');
    await vi.waitFor(async () => expect(await database.syncQueue.count()).toBe(2));
    await runBidirectionalSync(server, database);
    await runBidirectionalSync(server, otherDevice);
    expect(await otherDevice.tasks.get('removed_task')).toBeDefined();

    await database.tasks.update('task_race', { title: 'Stale offline edit' });
    await waitForTaskQueue(database, 'Stale offline edit');
    await importAllData(backup, database);
    expect((await runBidirectionalSync(server, database)).ok).toBe(true);
    await runBidirectionalSync(server, otherDevice);
    expect((await otherDevice.tasks.get('task_race'))?.title).toBe('Backed-up title');
    expect(await otherDevice.tasks.get('removed_task')).toBeUndefined();
    expect(await database.syncQueue.count()).toBe(0);
  });

  it('applies a server deletion when a conflict response is lost and retried', async () => {
    const database = await createTestDatabase();
    const server = createMockCloudServer();
    await database.tasks.put(task());
    await waitForTaskQueue(database, 'Original task');
    await runBidirectionalSync(server, database);
    await server.pushSync({ deviceId: 'remote', deviceName: 'Remote', platform: 'web', mutations: [{
      clientMutationId: 'remote_delete', entityType: 'tasks', entityId: 'task_race',
      operation: 'delete', baseVersion: 1,
    }] });
    await database.tasks.update('task_race', { title: 'Offline edit' });
    await waitForTaskQueue(database, 'Offline edit');
    const lostResponseApi: ApiClient = {
      ...server,
      async pushSync(input) {
        await server.pushSync(input);
        throw new Error('Response lost after conflict');
      },
    };
    expect((await runBidirectionalSync(lostResponseApi, database)).ok).toBe(false);
    expect((await runBidirectionalSync(server, database, { forceRetryFailed: true })).ok).toBe(true);
    expect(await database.tasks.get('task_race')).toBeUndefined();
    expect(await database.syncQueue.count()).toBe(0);
  });

  it('recovers merged journal text when the merge response is lost and retried', async () => {
    const database = await createTestDatabase();
    const server = createMockCloudServer();
    const journal = {
      id: '2026-12-01', date: '2026-12-01', accomplished: 'Initial text',
      distracted: '', avoided: '', learned: '', tomorrowPriority: '',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const remoteEdit = (id: string, text: string, baseVersion: number) => server.pushSync({
      deviceId: 'remote', deviceName: 'Remote', platform: 'web', mutations: [{
        clientMutationId: id, entityType: 'journalEntries', entityId: journal.id,
        operation: 'upsert', baseVersion, payload: { ...journal, accomplished: text },
      }],
    });
    await remoteEdit('initial', 'Initial text', 0);
    await runBidirectionalSync(server, database);
    await remoteEdit('remote_edit', 'Remote contribution', 1);
    await database.journalEntries.update(journal.id, { accomplished: 'Local contribution' });
    await vi.waitFor(async () => expect(await database.syncQueue.count()).toBe(1));
    const lostResponseApi: ApiClient = {
      ...server,
      async pushSync(input) {
        await server.pushSync(input);
        throw new Error('Response lost after commit');
      },
    };
    expect((await runBidirectionalSync(lostResponseApi, database)).ok).toBe(false);
    const retry = await runBidirectionalSync(server, database, { forceRetryFailed: true });
    expect(retry.ok).toBe(true);
    const saved = await database.journalEntries.get(journal.id);
    expect(saved?.accomplished).toContain('Remote contribution');
    expect(saved?.accomplished).toContain('Local contribution');
    expect(await database.syncQueue.count()).toBe(0);
    await runBidirectionalSync(server, database);
    expect((await database.journalEntries.get(journal.id))?.accomplished).toBe(saved?.accomplished);
  });

  it('preserves an edit made while its previous payload is uploading', async () => {
    const database = await createTestDatabase();
    const server = createMockCloudServer();
    await database.tasks.put(task());
    await waitForTaskQueue(database, 'Original task');
    const api: ApiClient = {
      ...server,
      async pushSync(input) {
        await database.tasks.update('task_race', { title: 'Edited during upload' });
        await waitForTaskQueue(database, 'Edited during upload');
        return server.pushSync(input);
      },
    };
    expect((await runBidirectionalSync(api, database)).ok).toBe(true);
    expect((await database.tasks.get('task_race'))?.title).toBe('Edited during upload');
    const queued = await database.syncQueue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].baseVersion).toBe(1);
    await runBidirectionalSync(server, database);
    const otherDevice = await createTestDatabase();
    await runBidirectionalSync(server, otherDevice);
    expect((await otherDevice.tasks.get('task_race'))?.title).toBe('Edited during upload');
  });

  it('does not upload writes from an aborted transaction', async () => {
    const database = await createTestDatabase();
    await expect(database.transaction('rw', database.tasks, async () => {
      await database.tasks.put(task());
      throw new Error('Abort');
    })).rejects.toThrow('Abort');
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(await database.tasks.count()).toBe(0);
    expect(await database.syncQueue.count()).toBe(0);
  });

  it('replaces failed mutations with the latest edit and a fresh retry budget', async () => {
    const database = await createTestDatabase();
    await database.tasks.put(task());
    await waitForTaskQueue(database, 'Original task');
    const original = (await database.syncQueue.toArray())[0];
    await database.syncQueue.update(original.id, { status: 'failed', attempts: 6, lastError: 'Offline' });
    await database.tasks.update('task_race', { title: 'Retry latest edit' });
    await waitForTaskQueue(database, 'Retry latest edit');
    const queued = (await database.syncQueue.toArray())[0];
    expect(queued.id).not.toBe(original.id);
    expect(queued.status).toBe('pending');
    expect(queued.attempts).toBe(0);
    expect(queued.lastError).toBeNull();
  });

  it('serializes concurrent queue updates and captures nested field changes', async () => {
    const database = await createTestDatabase();
    await Promise.all([
      database.recordMutationToQueue('tasks', 'task_race', 'upsert', task('First')),
      database.recordMutationToQueue('tasks', 'task_race', 'upsert', task('Second')),
    ]);
    expect(await database.syncQueue.count()).toBe(1);
    await database.settings.update('app-settings', { 'dailyTargets.standard.codingMinutes': 90 });
    await vi.waitFor(async () => {
      const queued = await database.syncQueue.where('entityType').equals('settings').first();
      expect(queued?.payload?.dailyTargets).toMatchObject({ standard: { codingMinutes: 90 } });
      expect(Object.keys(queued?.payload ?? {})).not.toContain('dailyTargets.standard.codingMinutes');
    });
  });

  it('retains queued data when the server omits an acknowledgement', async () => {
    const database = await createTestDatabase();
    await database.tasks.put(task());
    await waitForTaskQueue(database, 'Original task');
    const server = createMockCloudServer();
    const result = await runBidirectionalSync({
      ...server,
      async pushSync() { return { results: [], latestCursor: 0, serverTime: new Date().toISOString() }; },
    }, database);
    expect(result.ok).toBe(false);
    expect(result.lastSyncedAt).toBeNull();
    expect(await database.syncQueue.count()).toBe(1);
  });

  it('refuses migration to a different account before sending data', async () => {
    const database = await createTestDatabase();
    await database.syncMeta.update('sync-meta', { ownerUserId: 'original_owner' });
    const api = createMockCloudServer();
    const push = vi.spyOn(api, 'pushSync');
    const result = await migrateExistingLocalData('other_owner', 'other@example.com', api, database);
    expect(result.ok).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect((await database.syncMeta.get('sync-meta'))?.ownerUserId).toBe('original_owner');
  });

  it('does not mark migration complete without every server acknowledgement', async () => {
    const database = await createTestDatabase();
    const server = createMockCloudServer();
    const result = await migrateExistingLocalData('owner', 'owner@example.com', {
      ...server,
      async pushSync() { return { results: [], latestCursor: 0, serverTime: new Date().toISOString() }; },
    }, database);
    expect(result.ok).toBe(false);
    expect((await database.syncMeta.get('sync-meta'))?.migratedAt).toBeNull();
    expect(await database.codingProjects.count()).toBe(1);
  });

  it('pulls existing remote history after migrating local data', async () => {
    const database = await createTestDatabase();
    const api = createMockCloudServer();
    await api.pushSync({ deviceId: 'remote', deviceName: 'Remote', platform: 'web', mutations: [{
      clientMutationId: 'remote_mutation', entityType: 'tasks', entityId: 'remote_task',
      operation: 'upsert', baseVersion: 0, payload: { ...task(), id: 'remote_task' },
    }] });
    expect((await migrateExistingLocalData('owner', 'owner@example.com', api, database)).ok).toBe(true);
    expect((await database.syncMeta.get('sync-meta'))?.lastCursor).toBe(0);
    expect((await runBidirectionalSync(api, database)).ok).toBe(true);
    expect(await database.tasks.get('remote_task')).toBeDefined();
  });
});

afterEach(async () => {
  while (dbsToClean.length) {
    const d = dbsToClean.pop();
    if (d) await d.delete();
  }
});

describe('Two-device (Laptop + iPhone) offline-first sync & existing IndexedDB migration', () => {
  it('migrates pre-existing local data safely without duplicates on retry and syncs Laptop <-> iPhone with conflict merge & tombstones', async () => {
    const api = createMockCloudServer();
    const laptopDb = new DisciplineOSDatabase(`LaptopDB_${Date.now()}`);
    const iphoneDb = new DisciplineOSDatabase(`iPhoneDB_${Date.now()}`);
    dbsToClean.push(laptopDb, iphoneDb);

    await initializeDatabase(laptopDb);
    await initializeDatabase(iphoneDb);

    // 1. Pre-existing offline data on Laptop BEFORE signing in
    await laptopDb.tasks.put({
      id: 'task_existing_1',
      title: 'Finish MeroPharma billing screen',
      category: 'coding',
      date: '2026-11-29',
      completed: false,
      completedAt: null,
      important: true,
      notes: '',
      createdAt: '2026-11-29T05:00:00Z',
    });
    await laptopDb.journalEntries.put({
      id: '2026-11-29',
      date: '2026-11-29',
      accomplished: 'Built PostgreSQL sync layer on laptop.',
      distracted: '',
      avoided: '',
      learned: '',
      tomorrowPriority: '',
      updatedAt: '2026-11-29T06:00:00Z',
    });

    // Wait for Dexie microtask hooks
    await new Promise((r) => setTimeout(r, 25));

    // Inspect existing local data & run safe migration twice (retry idempotency!)
    const inventory = await inspectExistingLocalData(laptopDb);
    expect(inventory.totalRecords).toBeGreaterThanOrEqual(5);

    const mig1 = await migrateExistingLocalData('owner_1', 'owner@discipline.local', api, laptopDb);
    expect(mig1.ok).toBe(true);
    expect(mig1.uploadedApplied).toBe(inventory.totalRecords);

    const mig2 = await migrateExistingLocalData('owner_1', 'owner@discipline.local', api, laptopDb);
    expect(mig2.ok).toBe(true);
    expect(mig2.alreadyMigratedDuplicate).toBe(inventory.totalRecords);
    expect(mig2.uploadedApplied).toBe(0);

    // Original local data preserved untouched!
    expect((await laptopDb.tasks.get('task_existing_1'))?.title).toBe(
      'Finish MeroPharma billing screen'
    );

    // 2. iPhone syncs and receives Laptop's migrated task & journal
    const iphoneSync1 = await runBidirectionalSync(api, iphoneDb, {
      ownerUserId: 'owner_1',
      ownerEmail: 'owner@discipline.local',
    });
    expect(iphoneSync1.ok).toBe(true);
    expect((await iphoneDb.tasks.get('task_existing_1'))?.title).toBe(
      'Finish MeroPharma billing screen'
    );
    expect((await iphoneDb.journalEntries.get('2026-11-29'))?.accomplished).toContain(
      'Built PostgreSQL sync layer'
    );

    // 3. Offline concurrent edits on BOTH Laptop and iPhone
    await laptopDb.journalEntries.update('2026-11-29', {
      accomplished: 'Built PostgreSQL sync layer on laptop + Docker prod.',
    });
    await iphoneDb.journalEntries.update('2026-11-29', {
      accomplished: 'Practiced 30m IELTS speaking on iPhone.',
    });
    await new Promise((r) => setTimeout(r, 25));

    // Laptop pushes first (v1 -> v2)
    await runBidirectionalSync(api, laptopDb, { ownerUserId: 'owner_1' });
    // iPhone pushes stale v1 -> non-destructive journal merge preserves BOTH!
    const iphoneSync2 = await runBidirectionalSync(api, iphoneDb, { ownerUserId: 'owner_1' });
    expect(iphoneSync2.merged).toBe(1);
    const mergedOnIphone = await iphoneDb.journalEntries.get('2026-11-29');
    expect(mergedOnIphone?.accomplished).toContain('Docker prod');
    expect(mergedOnIphone?.accomplished).toContain('30m IELTS speaking on iPhone');

    // 4. Deletion on Laptop propagates via tombstone to iPhone
    await laptopDb.tasks.delete('task_existing_1');
    await new Promise((r) => setTimeout(r, 25));
    await runBidirectionalSync(api, laptopDb, { ownerUserId: 'owner_1' });
    await runBidirectionalSync(api, iphoneDb, { ownerUserId: 'owner_1' });

    expect(await iphoneDb.tasks.get('task_existing_1')).toBeUndefined();

    // 5. Cross-account isolation refuses syncing a second user into owner_1's local DB
    const wrongAccount = await runBidirectionalSync(api, iphoneDb, {
      ownerUserId: 'different_user_2',
    });
    expect(wrongAccount.ok).toBe(false);
    expect(wrongAccount.error).toMatch(/different account/i);
  });
});
