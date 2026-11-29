import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  createDefaultSettings,
  createDefaultTimerState,
  db,
  initializeDatabase,
} from '@/db/database';
import { getTodayDate } from '@/lib/dates';
import type { ActivityDataset } from '@/lib/scoring';

export function useAppBootstrap() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to initialize local database');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return { ready, error };
}

export function useAppData() {
  const settings = useLiveQuery(
    async () => (await db.settings.get('app-settings')) ?? null,
    []
  );
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const focusSessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  const activeTimer = useLiveQuery(
    async () => (await db.activeTimer.get('current-timer')) ?? null,
    []
  );
  const fitnessLogs = useLiveQuery(() => db.fitnessLogs.toArray(), []);
  const bodyMetrics = useLiveQuery(() => db.bodyMetrics.toArray(), []);
  const englishLogs = useLiveQuery(() => db.englishLogs.toArray(), []);
  const vocabulary = useLiveQuery(() => db.vocabulary.toArray(), []);
  const ieltsMocks = useLiveQuery(() => db.ieltsMocks.toArray(), []);
  const codingProjects = useLiveQuery(() => db.codingProjects.toArray(), []);
  const codingLogs = useLiveQuery(() => db.codingLogs.toArray(), []);
  const salesLeads = useLiveQuery(() => db.salesLeads.toArray(), []);
  const salesActivities = useLiveQuery(() => db.salesActivities.toArray(), []);
  const disciplineLogs = useLiveQuery(() => db.disciplineLogs.toArray(), []);
  const journalEntries = useLiveQuery(() => db.journalEntries.toArray(), []);

  const isLoading =
    settings === undefined ||
    tasks === undefined ||
    focusSessions === undefined ||
    activeTimer === undefined ||
    fitnessLogs === undefined ||
    bodyMetrics === undefined ||
    englishLogs === undefined ||
    vocabulary === undefined ||
    ieltsMocks === undefined ||
    codingProjects === undefined ||
    codingLogs === undefined ||
    salesLeads === undefined ||
    salesActivities === undefined ||
    disciplineLogs === undefined ||
    journalEntries === undefined;

  const resolvedSettings = settings ?? createDefaultSettings();
  const today = getTodayDate(resolvedSettings.timezone);

  const dataset: ActivityDataset = {
    settings: resolvedSettings,
    tasks: tasks ?? [],
    focusSessions: focusSessions ?? [],
    fitnessLogs: fitnessLogs ?? [],
    englishLogs: englishLogs ?? [],
    codingLogs: codingLogs ?? [],
    salesActivities: salesActivities ?? [],
    disciplineLogs: disciplineLogs ?? [],
    salesLeads: salesLeads ?? [],
    ieltsMocks: ieltsMocks ?? [],
  };

  return {
    isLoading,
    today,
    settings: resolvedSettings,
    tasks: tasks ?? [],
    focusSessions: focusSessions ?? [],
    activeTimer: activeTimer ?? createDefaultTimerState(),
    fitnessLogs: fitnessLogs ?? [],
    bodyMetrics: bodyMetrics ?? [],
    englishLogs: englishLogs ?? [],
    vocabulary: vocabulary ?? [],
    ieltsMocks: ieltsMocks ?? [],
    codingProjects: codingProjects ?? [],
    codingLogs: codingLogs ?? [],
    salesLeads: salesLeads ?? [],
    salesActivities: salesActivities ?? [],
    disciplineLogs: disciplineLogs ?? [],
    journalEntries: journalEntries ?? [],
    dataset,
  };
}
