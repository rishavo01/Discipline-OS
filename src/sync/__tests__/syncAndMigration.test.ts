import { afterEach, describe, expect, it } from 'vitest';
import { DisciplineOSDatabase, initializeDatabase } from '@/db/database';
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
    async getMe() {
      return {
        user: { id: 'owner_1', email: 'owner@discipline.local', role: 'owner' },
        session: { id: 'sess_1', deviceId: 'dev_1', expiresAt: '2027-01-01T00:00:00Z' },
        csrfToken: 'csrf_test',
      };
    },
    async login() {
      return (await this.getMe())!;
    },
    async logout() {},
    async logoutAll() {
      return { revokedCount: 1 };
    },
    async changePassword() {
      return { revokedOtherSessions: 0 };
    },
    async listSessions() {
      return [];
    },
    async revokeSession() {},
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
