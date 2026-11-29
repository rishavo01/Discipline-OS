import { z } from 'zod';

const growthCategorySchema = z.enum(['body', 'english', 'coding', 'sales', 'discipline']);

const dailyTargetConfigSchema = z.object({
  fitnessMinutes: z.number().min(1).max(600),
  englishMinutes: z.number().min(1).max(600),
  codingMinutes: z.number().min(1).max(720),
  salesContacts: z.number().min(1).max(200),
  screenTimeLimitMinutes: z.number().min(0).max(360),
});

export const backupPayloadSchema = z.object({
  app: z.literal('Discipline OS'),
  version: z.number().int().min(1),
  exportedAt: z.string(),
  settings: z.object({
    id: z.literal('app-settings'),
    userName: z.string().max(80),
    theme: z.enum(['dark', 'light', 'system']),
    timezone: z.string().min(1),
    currency: z.literal('NPR'),
    challengeStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    challengeLength: z.union([z.literal(7), z.literal(30), z.literal(90)]),
    ieltsExamDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    targetWeightKg: z.number().nullable(),
    dailyWaterGoalMl: z.number().min(500).max(8000),
    dailySleepGoalHours: z.number().min(4).max(12),
    englishWeeklyGoalMinutes: z.number().min(30).max(3000),
    dailyTargets: z.object({
      standard: dailyTargetConfigSchema,
      minimum: dailyTargetConfigSchema,
    }),
    weeklyWorkoutSchedule: z.array(
      z.object({
        dayIndex: z.number().int().min(0).max(6),
        label: z.string(),
        focus: z.string(),
        isRestDay: z.boolean(),
      })
    ),
    dailyRoutine: z.array(
      z.object({
        id: z.string(),
        time: z.string(),
        title: z.string(),
        category: growthCategorySchema,
      })
    ),
    lastBackupAt: z.string().nullable(),
    schemaVersion: z.number().int().min(1),
  }),
  tasks: z.array(z.any()),
  focusSessions: z.array(z.any()),
  fitnessLogs: z.array(z.any()),
  bodyMetrics: z.array(z.any()),
  englishLogs: z.array(z.any()),
  vocabulary: z.array(z.any()),
  ieltsMocks: z.array(z.any()),
  codingProjects: z.array(z.any()),
  codingLogs: z.array(z.any()),
  salesLeads: z.array(z.any()),
  salesActivities: z.array(z.any()),
  disciplineLogs: z.array(z.any()),
  journalEntries: z.array(z.any()),
});
