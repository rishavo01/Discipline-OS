import {
  db,
  initializeDatabase,
  SYNCABLE_TABLES,
  type DisciplineOSDatabase,
  type SyncableTableName,
} from '@/db/database';
import { defaultApiClient, type ApiClient, type SyncPushMutationPayload } from '@/sync/apiClient';
import { getOrCreateSyncMeta } from '@/sync/syncEngine';

export interface LocalDataInventory {
  totalRecords: number;
  byTable: Partial<Record<SyncableTableName, number>>;
}

export interface MigrationReport {
  ok: boolean;
  totalEligible: number;
  uploadedApplied: number;
  alreadyMigratedDuplicate: number;
  mergedCount: number;
  conflictCount: number;
  verifiedAt: string;
  error?: string;
}

const MIGRATION_BATCH_SIZE = 40;

/**
 * Inspects existing IndexedDB records eligible for safe migration to PostgreSQL.
 * Never mutates or deletes local records.
 */
export async function inspectExistingLocalData(
  database: DisciplineOSDatabase = db
): Promise<LocalDataInventory> {
  await initializeDatabase(database);
  const byTable: Partial<Record<SyncableTableName, number>> = {};
  let totalRecords = 0;

  for (const tableName of SYNCABLE_TABLES) {
    const count = await database.table(tableName).count();
    if (count > 0) {
      byTable[tableName] = count;
      totalRecords += count;
    }
  }

  return { totalRecords, byTable };
}

/**
 * Safe, idempotent, retryable batch migration of existing IndexedDB data to PostgreSQL.
 * - Uses deterministic `clientMutationId` per `(userId, table, entityId)` so retrying NEVER duplicates records.
 * - Preserves all original IndexedDB data untouched.
 * - Verifies server acknowledgement for every uploaded batch.
 */
export async function migrateExistingLocalData(
  userId: string,
  userEmail: string,
  api: ApiClient = defaultApiClient,
  database: DisciplineOSDatabase = db
): Promise<MigrationReport> {
  const meta = await getOrCreateSyncMeta(database);
  const mutations: SyncPushMutationPayload[] = [];

  for (const tableName of SYNCABLE_TABLES) {
    const rows = (await database.table(tableName).toArray()) as Record<string, unknown>[];
    for (const row of rows) {
      const entityId = String(row.id ?? '');
      if (!entityId) continue;
      mutations.push({
        clientMutationId: `migrate_${userId}_${tableName}_${entityId}`,
        entityType: tableName,
        entityId,
        operation: 'upsert',
        baseVersion: 0,
        payload: row,
      });
    }
  }

  let uploadedApplied = 0;
  let alreadyMigratedDuplicate = 0;
  let mergedCount = 0;
  let conflictCount = 0;
  let maxSeq = meta.lastCursor;

  try {
    for (let i = 0; i < mutations.length; i += MIGRATION_BATCH_SIZE) {
      const batch = mutations.slice(i, i + MIGRATION_BATCH_SIZE);
      const res = await api.pushSync({
        deviceId: meta.deviceId,
        deviceName: meta.deviceName,
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent ?? '') ? 'ios' : 'web',
        mutations: batch,
      });

      for (const item of res.results) {
        if (item.serverSeq > maxSeq) maxSeq = item.serverSeq;
        if (item.status === 'applied') uploadedApplied++;
        else if (item.status === 'duplicate') alreadyMigratedDuplicate++;
        else if (item.status === 'merged') mergedCount++;
        else if (item.status === 'conflict') conflictCount++;

        await database.entityVersions.put({
          key: `${item.entityType}:${item.entityId}`,
          entityType: item.entityType as SyncableTableName,
          entityId: item.entityId,
          version: item.version,
          updatedAt: res.serverTime,
        });
      }
    }

    const verifiedAt = new Date().toISOString();
    await database.syncMeta.update('sync-meta', {
      ownerUserId: userId,
      ownerEmail: userEmail,
      lastCursor: maxSeq,
      migratedAt: verifiedAt,
      lastSyncedAt: verifiedAt,
      lastError: null,
    });

    return {
      ok: true,
      totalEligible: mutations.length,
      uploadedApplied,
      alreadyMigratedDuplicate,
      mergedCount,
      conflictCount,
      verifiedAt,
    };
  } catch (err) {
    return {
      ok: false,
      totalEligible: mutations.length,
      uploadedApplied,
      alreadyMigratedDuplicate,
      mergedCount,
      conflictCount,
      verifiedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : 'Migration failed — safe to retry.',
    };
  }
}
