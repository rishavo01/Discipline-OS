import Dexie, { type EntityTable } from 'dexie';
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

export const CURRENT_SCHEMA_VERSION = 1;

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
    description: 'Pharmacy management, inventory, expiry alert, and billing SaaS for Nepali pharmacies.',
    status: 'active',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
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
  }
}

export const db = new DisciplineOSDatabase();

let initPromise: Promise<void> | null = null;

export async function initializeDatabase(database: DisciplineOSDatabase = db): Promise<void> {
  if (database === db && initPromise) {
    return initPromise;
  }

  const run = async () => {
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

  await database.settings.update('app-settings', { lastBackupAt: nowIso });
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

  await database.transaction(
    'rw',
    [
      database.settings,
      database.tasks,
      database.focusSessions,
      database.fitnessLogs,
      database.bodyMetrics,
      database.englishLogs,
      database.vocabulary,
      database.ieltsMocks,
      database.codingProjects,
      database.codingLogs,
      database.salesLeads,
      database.salesActivities,
      database.disciplineLogs,
      database.journalEntries,
    ],
    async () => {
      await Promise.all([
        database.settings.clear(),
        database.tasks.clear(),
        database.focusSessions.clear(),
        database.fitnessLogs.clear(),
        database.bodyMetrics.clear(),
        database.englishLogs.clear(),
        database.vocabulary.clear(),
        database.ieltsMocks.clear(),
        database.codingProjects.clear(),
        database.codingLogs.clear(),
        database.salesLeads.clear(),
        database.salesActivities.clear(),
        database.disciplineLogs.clear(),
        database.journalEntries.clear(),
      ]);

      await database.settings.put(data.settings);
      if (data.tasks.length) await database.tasks.bulkPut(data.tasks);
      if (data.focusSessions.length) await database.focusSessions.bulkPut(data.focusSessions);
      if (data.fitnessLogs.length) await database.fitnessLogs.bulkPut(data.fitnessLogs);
      if (data.bodyMetrics.length) await database.bodyMetrics.bulkPut(data.bodyMetrics);
      if (data.englishLogs.length) await database.englishLogs.bulkPut(data.englishLogs);
      if (data.vocabulary.length) await database.vocabulary.bulkPut(data.vocabulary);
      if (data.ieltsMocks.length) await database.ieltsMocks.bulkPut(data.ieltsMocks);
      if (data.codingProjects.length) {
        await database.codingProjects.bulkPut(data.codingProjects);
      } else {
        await database.codingProjects.put(createDefaultMeroPharmaProject());
      }
      if (data.codingLogs.length) await database.codingLogs.bulkPut(data.codingLogs);
      if (data.salesLeads.length) await database.salesLeads.bulkPut(data.salesLeads);
      if (data.salesActivities.length) await database.salesActivities.bulkPut(data.salesActivities);
      if (data.disciplineLogs.length) await database.disciplineLogs.bulkPut(data.disciplineLogs);
      if (data.journalEntries.length) await database.journalEntries.bulkPut(data.journalEntries);
    }
  );

  return { importedTables: 14 };
}

export async function resetAllData(database: DisciplineOSDatabase = db): Promise<void> {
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
      ]);

      await database.settings.put(createDefaultSettings());
      await database.activeTimer.put(createDefaultTimerState());
      await database.codingProjects.put(createDefaultMeroPharmaProject());
    }
  );
}
