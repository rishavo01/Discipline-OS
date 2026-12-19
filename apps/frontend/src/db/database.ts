import Dexie, { type EntityTable, type Transaction } from 'dexie';
import {
  SYNCABLE_CLIENT_TABLES,
  type SyncableTableName,
} from '@discipline-os/shared';
import type {
  ActiveTimerState,
  AppSettings,
  BackupPayload,
  BodyMetricEntry,
  CodingLog,
  CodingProject,
  DisciplineLog,
  EnglishLog,
  FitnessLog,
  FocusSession,
  IeltsMockTest,
  JournalEntry,
  SalesActivity,
  SalesLead,
  TaskItem,
  VocabularyItem,
  VoiceRecording,
} from '@/types/domain';
import { addDays, DEFAULT_TIMEZONE, getTodayDate } from '@/lib/dates';
import { DEFAULT_DAILY_ROUTINE, DEFAULT_WORKOUT_SCHEDULE } from '@/lib/presets';
import { backupPayloadSchema } from '@/db/backupSchema';
import { createId } from '@/lib/utils';

export const CURRENT_SCHEMA_VERSION = 2;

export type { SyncableTableName };

export const SYNCABLE_TABLES: SyncableTableName[] = [...SYNCABLE_CLIENT_TABLES];

export interface SyncQueueItem {
  id: string; // clientMutationId
  entityType: SyncableTableName;
  entityId: string;
  operation: 'upsert' | 'delete';
  baseVersion: number;
  payload?: Record<string, unknown>;
  attempts: number;
  nextRetryAt: number;
  status: 'pending' | 'failed';
  lastError: string | null;
  createdAt: string;
}

export interface SyncMetaRecord {
  id: 'sync-meta';
  deviceId: string;
  deviceName: string;
  ownerUserId: string | null;
  ownerEmail: string | null;
  lastCursor: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  migratedAt: string | null;
}

export interface EntityVersionRecord {
  key: string; // `${entityType}:${entityId}`
  entityType: SyncableTableName;
  entityId: string;
  version: number;
  updatedAt: string;
}

export function createDefaultSettings(today = getTodayDate(DEFAULT_TIMEZONE)): AppSettings {
  return {
    id: 'app-settings',
    userName: '',
    theme: 'dark',
    timezone: DEFAULT_TIMEZONE,
    currency: 'NPR',
    challengeStartDate: today,
    challengeLength: 30,
    ieltsExamDate: addDays(today, 90),
    targetWeightKg: null,
    dailyWaterGoalMl: 2500,
    dailySleepGoalHours: 7.5,
    englishWeeklyGoalMinutes: 420,
    dailyTargets: {
      standard: {
        fitnessMinutes: 30,
        englishMinutes: 60,
        codingMinutes: 60,
        salesContacts: 3,
        screenTimeLimitMinutes: 30,
      },
      minimum: {
        fitnessMinutes: 5,
        englishMinutes: 10,
        codingMinutes: 10,
        salesContacts: 1,
        screenTimeLimitMinutes: 45,
      },
    },
    weeklyWorkoutSchedule: DEFAULT_WORKOUT_SCHEDULE,
    dailyRoutine: DEFAULT_DAILY_ROUTINE,
    lastBackupAt: null,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export function createDefaultTimerState(): ActiveTimerState {
  return {
    id: 'current-timer',
    status: 'idle',
    category: 'coding',
    mode: 'deep_50',
    plannedSeconds: 50 * 60,
    startedAtMs: null,
    accumulatedSeconds: 0,
    sessionStartedIso: null,
    breakPlannedSeconds: 10 * 60,
    breakStartedAtMs: null,
    breakAccumulatedSeconds: 0,
    distractionFree: true,
  };
}

export function createDefaultMeroPharmaProject(): CodingProject {
  const now = new Date().toISOString();
  return {
    id: 'proj_meropharma',
    name: 'MeroPharma',
    description:
      'Pharmacy management, inventory, expiry alert, and billing SaaS for Nepali pharmacies.',
    status: 'active',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultSyncMeta(): SyncMetaRecord {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIphone = /iPhone|iPad|iPod/i.test(ua);
  return {
    id: 'sync-meta',
    deviceId: createId('dev'),
    deviceName: isIphone ? 'iPhone Safari' : 'Desktop Browser',
    ownerUserId: null,
    ownerEmail: null,
    lastCursor: 0,
    lastSyncedAt: null,
    lastError: null,
    migratedAt: null,
  };
}

export class DisciplineOSDatabase extends Dexie {
  settings!: EntityTable<AppSettings, 'id'>;
  tasks!: EntityTable<TaskItem, 'id'>;
  focusSessions!: EntityTable<FocusSession, 'id'>;
  activeTimer!: EntityTable<ActiveTimerState, 'id'>;
  fitnessLogs!: EntityTable<FitnessLog, 'id'>;
  bodyMetrics!: EntityTable<BodyMetricEntry, 'id'>;
  englishLogs!: EntityTable<EnglishLog, 'id'>;
  vocabulary!: EntityTable<VocabularyItem, 'id'>;
  ieltsMocks!: EntityTable<IeltsMockTest, 'id'>;
  voiceRecordings!: EntityTable<VoiceRecording, 'id'>;
  codingProjects!: EntityTable<CodingProject, 'id'>;
  codingLogs!: EntityTable<CodingLog, 'id'>;
  salesLeads!: EntityTable<SalesLead, 'id'>;
  salesActivities!: EntityTable<SalesActivity, 'id'>;
  disciplineLogs!: EntityTable<DisciplineLog, 'id'>;
  journalEntries!: EntityTable<JournalEntry, 'id'>;

  // v2 local-first sync tables
  syncQueue!: EntityTable<SyncQueueItem, 'id'>;
  syncMeta!: EntityTable<SyncMetaRecord, 'id'>;
  entityVersions!: EntityTable<EntityVersionRecord, 'key'>;

  suppressSyncCapture = false;

  constructor(name = 'DisciplineOSDB') {
    super(name);

    this.version(1).stores({
      settings: 'id',
      tasks: 'id, date, category, completed, important',
      focusSessions: 'id, date, category, completed',
      activeTimer: 'id',
      fitnessLogs: 'id, date, type',
      bodyMetrics: 'id, date',
      englishLogs: 'id, date, skill',
      vocabulary: 'id, date, mastered',
      ieltsMocks: 'id, date',
      voiceRecordings: 'id, date',
      codingProjects: 'id, status, isDefault',
      codingLogs: 'id, date, projectId',
      salesLeads: 'id, stage, followUpDate, updatedAt',
      salesActivities: 'id, date, leadId, type',
      disciplineLogs: 'id, date',
      journalEntries: 'id, date',
    });

    this.version(2).stores({
      settings: 'id',
      tasks: 'id, date, category, completed, important',
      focusSessions: 'id, date, category, completed',
      activeTimer: 'id',
      fitnessLogs: 'id, date, type',
      bodyMetrics: 'id, date',
      englishLogs: 'id, date, skill',
      vocabulary: 'id, date, mastered',
      ieltsMocks: 'id, date',
      voiceRecordings: 'id, date',
      codingProjects: 'id, status, isDefault',
      codingLogs: 'id, date, projectId',
      salesLeads: 'id, stage, followUpDate, updatedAt',
      salesActivities: 'id, date, leadId, type',
      disciplineLogs: 'id, date',
      journalEntries: 'id, date',
      syncQueue: 'id, entityType, entityId, status, createdAt',
      syncMeta: 'id',
      entityVersions: 'key, entityType',
    });

    this.registerSyncHooks();
  }

  private enqueueLocalMutation(
    entityType: SyncableTableName,
    entityId: string,
    operation: 'upsert' | 'delete',
    transaction: Transaction,
    payload?: Record<string, unknown>
  ): void {
    if (this.suppressSyncCapture) return;
    // Aborted writes must never enter the upload queue.
    transaction.on('complete', () => {
      void this.recordMutationToQueue(entityType, entityId, operation, payload);
    });
  }

  async recordMutationToQueue(
    entityType: SyncableTableName,
    entityId: string,
    operation: 'upsert' | 'delete',
    payload?: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.transaction('rw', this.entityVersions, this.syncQueue, async () => {
        const verRec = await this.entityVersions.get(`${entityType}:${entityId}`);
        const baseVersion = verRec?.version ?? 0;

        // Coalesce multiple pending offline edits for the same entity into one clean mutation
        const existingPending = await this.syncQueue
          .where('entityId')
          .equals(entityId)
          .filter((q) => q.entityType === entityType)
          .first();

        if (existingPending) {
          // A changed payload needs a new idempotency key, even if the previous
          // request is in flight or its response was lost.
          await this.syncQueue.delete(existingPending.id);
          await this.syncQueue.put({
            ...existingPending,
            id: createId('mut'),
            operation,
            payload: operation === 'upsert' ? payload : undefined,
            baseVersion,
            attempts: 0,
            status: 'pending',
            lastError: null,
            nextRetryAt: 0,
          });
          return;
        }

        await this.syncQueue.put({
          id: createId('mut'),
          entityType,
          entityId,
          operation,
          baseVersion,
          payload: operation === 'upsert' ? payload : undefined,
          attempts: 0,
          nextRetryAt: 0,
          status: 'pending',
          lastError: null,
          createdAt: new Date().toISOString(),
        });
      });
    } catch {
      // Never crash local-first writes if DB is closing/resetting
    }
  }

  private registerSyncHooks(): void {
    for (const tableName of SYNCABLE_TABLES) {
      const table = this.table(tableName);

      table.hook('creating', (_primKey, obj: Record<string, unknown>, transaction) => {
        const entityId = String(obj.id ?? _primKey ?? '');
        if (!entityId) return;
        this.enqueueLocalMutation(tableName, entityId, 'upsert', transaction, { ...obj });
      });

      table.hook('updating', (modifications, primKey, obj: Record<string, unknown>, transaction) => {
        const entityId = String(obj.id ?? primKey ?? '');
        if (!entityId) return;
        const merged = structuredClone(obj);
        for (const [path, value] of Object.entries(modifications)) {
          Dexie.setByKeyPath(merged, path, value);
        }
        this.enqueueLocalMutation(tableName, entityId, 'upsert', transaction, merged);
      });

      table.hook('deleting', (primKey, obj: Record<string, unknown>, transaction) => {
        const entityId = String(obj?.id ?? primKey ?? '');
        if (!entityId) return;
        this.enqueueLocalMutation(tableName, entityId, 'delete', transaction);
      });
    }
  }
}

export const db = new DisciplineOSDatabase();

let initPromise: Promise<void> | null = null;

export async function initializeDatabase(database: DisciplineOSDatabase = db): Promise<void> {
  if (database === db && initPromise) {
    return initPromise;
  }

  const run = async () => {
    database.suppressSyncCapture = true;
    try {
      const existingSettings = await database.settings.get('app-settings');
      if (!existingSettings) {
        await database.settings.put(createDefaultSettings());
      }

      const existingTimer = await database.activeTimer.get('current-timer');
      if (!existingTimer) {
        await database.activeTimer.put(createDefaultTimerState());
      }

      const projectCount = await database.codingProjects.count();
      if (projectCount === 0) {
        await database.codingProjects.put(createDefaultMeroPharmaProject());
      }

      const existingSyncMeta = await database.syncMeta.get('sync-meta');
      if (!existingSyncMeta) {
        await database.syncMeta.put(createDefaultSyncMeta());
      }
    } finally {
      database.suppressSyncCapture = false;
    }
  };

  if (database === db) {
    initPromise = run().catch((err) => {
      initPromise = null;
      throw err;
    });
    return initPromise;
  }

  return run();
}

export async function exportAllData(database: DisciplineOSDatabase = db): Promise<BackupPayload> {
  await initializeDatabase(database);
  const settings = (await database.settings.get('app-settings')) ?? createDefaultSettings();
  const nowIso = new Date().toISOString();

  database.suppressSyncCapture = true;
  try {
    await database.settings.update('app-settings', { lastBackupAt: nowIso });
  } finally {
    database.suppressSyncCapture = false;
  }

  const updatedSettings: AppSettings = { ...settings, lastBackupAt: nowIso };

  const [
    tasks,
    focusSessions,
    fitnessLogs,
    bodyMetrics,
    englishLogs,
    vocabulary,
    ieltsMocks,
    codingProjects,
    codingLogs,
    salesLeads,
    salesActivities,
    disciplineLogs,
    journalEntries,
  ] = await Promise.all([
    database.tasks.toArray(),
    database.focusSessions.toArray(),
    database.fitnessLogs.toArray(),
    database.bodyMetrics.toArray(),
    database.englishLogs.toArray(),
    database.vocabulary.toArray(),
    database.ieltsMocks.toArray(),
    database.codingProjects.toArray(),
    database.codingLogs.toArray(),
    database.salesLeads.toArray(),
    database.salesActivities.toArray(),
    database.disciplineLogs.toArray(),
    database.journalEntries.toArray(),
  ]);

  return {
    app: 'Discipline OS',
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: nowIso,
    settings: updatedSettings,
    tasks,
    focusSessions,
    fitnessLogs,
    bodyMetrics,
    englishLogs,
    vocabulary,
    ieltsMocks,
    codingProjects,
    codingLogs,
    salesLeads,
    salesActivities,
    disciplineLogs,
    journalEntries,
  };
}

export async function importAllData(
  raw: unknown,
  database: DisciplineOSDatabase = db
): Promise<{ importedTables: number }> {
  const parsed = backupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `Invalid backup file: ${firstIssue?.path.join('.') || 'root'} — ${firstIssue?.message || 'format mismatch'}`
    );
  }

  const data = parsed.data as BackupPayload;
  const restoredTables: { name: SyncableTableName; records: { id: string }[] }[] = [
    { name: 'settings', records: [data.settings] },
    { name: 'tasks', records: data.tasks },
    { name: 'focusSessions', records: data.focusSessions },
    { name: 'fitnessLogs', records: data.fitnessLogs },
    { name: 'bodyMetrics', records: data.bodyMetrics },
    { name: 'englishLogs', records: data.englishLogs },
    { name: 'vocabulary', records: data.vocabulary },
    { name: 'ieltsMocks', records: data.ieltsMocks },
    { name: 'codingProjects', records: data.codingProjects.length
      ? data.codingProjects : [createDefaultMeroPharmaProject()] },
    { name: 'codingLogs', records: data.codingLogs },
    { name: 'salesLeads', records: data.salesLeads },
    { name: 'salesActivities', records: data.salesActivities },
    { name: 'disciplineLogs', records: data.disciplineLogs },
    { name: 'journalEntries', records: data.journalEntries },
  ];

  database.suppressSyncCapture = true;
  try {
    await database.transaction(
      'rw',
      [
        ...restoredTables.map(({ name }) => database.table(name)),
        database.syncQueue,
        database.entityVersions,
      ],
      async () => {
        const now = new Date().toISOString();
        for (const { name, records } of restoredTables) {
          const table = database.table(name);
          const previousIds = new Set((await table.toCollection().primaryKeys()).map(String));
          const queued = await database.syncQueue.where('entityType').equals(name).toArray();
          queued.forEach((item) => previousIds.add(item.entityId));

          // Replace data and its pending mutations together. Fresh mutation IDs
          // prevent retries from reusing pre-restore server acknowledgements.
          await database.syncQueue.where('entityType').equals(name).delete();
          await table.clear();
          if (records.length) await table.bulkPut(records);

          const mutations: SyncQueueItem[] = [];
          for (const record of records) {
            previousIds.delete(record.id);
            const known = await database.entityVersions.get(`${name}:${record.id}`);
            mutations.push({
              id: createId('mut'), entityType: name, entityId: record.id,
              operation: 'upsert', baseVersion: known?.version ?? 0,
              payload: { ...record }, attempts: 0, nextRetryAt: 0,
              status: 'pending', lastError: null, createdAt: now,
            });
          }
          // Records omitted by the backup must also be removed from the cloud.
          for (const entityId of previousIds) {
            const known = await database.entityVersions.get(`${name}:${entityId}`);
            mutations.push({
              id: createId('mut'), entityType: name, entityId,
              operation: 'delete', baseVersion: known?.version ?? 0,
              attempts: 0, nextRetryAt: 0, status: 'pending', lastError: null, createdAt: now,
            });
          }
          if (mutations.length) await database.syncQueue.bulkPut(mutations);
        }
      }
    );
  } finally {
    database.suppressSyncCapture = false;
  }

  return { importedTables: 14 };
}

export async function resetAllData(database: DisciplineOSDatabase = db): Promise<void> {
  database.suppressSyncCapture = true;
  try {
    await database.transaction(
      'rw',
      [
        database.settings,
        database.tasks,
        database.focusSessions,
        database.activeTimer,
        database.fitnessLogs,
        database.bodyMetrics,
        database.englishLogs,
        database.vocabulary,
        database.ieltsMocks,
        database.voiceRecordings,
        database.codingProjects,
        database.codingLogs,
        database.salesLeads,
        database.salesActivities,
        database.disciplineLogs,
        database.journalEntries,
        database.syncQueue,
        database.syncMeta,
        database.entityVersions,
      ],
      async () => {
        await Promise.all([
          database.settings.clear(),
          database.tasks.clear(),
          database.focusSessions.clear(),
          database.activeTimer.clear(),
          database.fitnessLogs.clear(),
          database.bodyMetrics.clear(),
          database.englishLogs.clear(),
          database.vocabulary.clear(),
          database.ieltsMocks.clear(),
          database.voiceRecordings.clear(),
          database.codingProjects.clear(),
          database.codingLogs.clear(),
          database.salesLeads.clear(),
          database.salesActivities.clear(),
          database.disciplineLogs.clear(),
          database.journalEntries.clear(),
          database.syncQueue.clear(),
          database.syncMeta.clear(),
          database.entityVersions.clear(),
        ]);

        await database.settings.put(createDefaultSettings());
        await database.activeTimer.put(createDefaultTimerState());
        await database.codingProjects.put(createDefaultMeroPharmaProject());
        await database.syncMeta.put(createDefaultSyncMeta());
      }
    );
  } finally {
    database.suppressSyncCapture = false;
  }
}
