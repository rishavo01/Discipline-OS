import { z } from 'zod';
import { isValidDateStr } from '@/lib/dates';

const growthCategorySchema = z.enum(['body', 'english', 'coding', 'sales', 'discipline']);
const dateSchema = z.string().refine(isValidDateStr, 'Invalid calendar date');
const optionalDateSchema = z.union([z.literal(''), dateSchema]);
const nonnegative = z.number().min(0);
const recordFields = { id: z.string().min(1), date: dateSchema };
const logFields = { ...recordFields, notes: z.string(), createdAt: z.string() };

const taskSchema = z.object({
  ...logFields, title: z.string(), category: growthCategorySchema,
  completed: z.boolean(), completedAt: z.string().nullable(), important: z.boolean(),
});
const focusSchema = z.object({
  ...recordFields, category: growthCategorySchema,
  mode: z.enum(['pomodoro_25', 'deep_50', 'ultra_90', 'custom']),
  plannedMinutes: nonnegative, actualMinutes: nonnegative,
  startedAt: z.string(), endedAt: z.string(), completed: z.boolean(),
  distractionFree: z.boolean(), notes: z.string(),
});
const fitnessSchema = z.object({
  ...logFields, type: z.enum(['run', 'walk', 'bodyweight', 'rest']), title: z.string(),
  durationMinutes: nonnegative, distanceKm: nonnegative, exercisesCompleted: z.array(z.string()),
});
const bodySchema = z.object({
  ...recordFields, weightKg: nonnegative.nullable(), waterMl: nonnegative,
  sleepHours: nonnegative.nullable(), notes: z.string(), updatedAt: z.string(),
});
const englishSchema = z.object({
  ...logFields, skill: z.enum(['listening', 'reading', 'writing', 'speaking', 'saas_pitch']),
  durationMinutes: nonnegative, topic: z.string(),
});
const vocabularySchema = z.object({
  ...recordFields, word: z.string(), meaning: z.string(), example: z.string(),
  mastered: z.boolean(), createdAt: z.string(),
});
const bandSchema = z.number().min(0).max(9);
const mockSchema = z.object({
  ...logFields, listening: bandSchema, reading: bandSchema, writing: bandSchema,
  speaking: bandSchema, overall: bandSchema,
});
const projectSchema = z.object({
  id: z.string().min(1), name: z.string(), description: z.string(),
  status: z.enum(['active', 'paused', 'completed']), isDefault: z.boolean(),
  createdAt: z.string(), updatedAt: z.string(),
});
const codingSchema = z.object({
  ...logFields, projectId: z.string(), durationMinutes: nonnegative, objective: z.string(),
  featuresCompleted: z.array(z.string()), bugsResolved: z.array(z.string()), skillsLearned: z.array(z.string()),
});
const leadSchema = z.object({
  id: z.string().min(1), pharmacyName: z.string(), contactPerson: z.string(),
  phone: z.string(), location: z.string(),
  stage: z.enum(['new_lead', 'contacted', 'interested', 'demo_scheduled', 'negotiation', 'paying_customer', 'lost']),
  estimatedValueNpr: nonnegative, followUpDate: optionalDateSchema, lastContactedDate: optionalDateSchema,
  demoCompleted: z.boolean(), notes: z.string(), createdAt: z.string(), updatedAt: z.string(),
});
const salesSchema = z.object({
  ...logFields, leadId: z.string(), pharmacyName: z.string(),
  type: z.enum(['outreach', 'follow_up', 'demo', 'conversion']),
});
const disciplineSchema = z.object({
  ...recordFields, reelsMinutes: nonnegative.nullable(), limitMinutes: nonnegative,
  urgesResisted: nonnegative, notes: z.string(), updatedAt: z.string(),
  distractions: z.array(z.object({
    id: z.string().min(1), time: z.string(), trigger: z.string(),
    minutesLost: nonnegative, replacementUsed: z.string(),
  })),
});
const journalSchema = z.object({
  ...recordFields, accomplished: z.string(), distracted: z.string(), avoided: z.string(),
  learned: z.string(), tomorrowPriority: z.string(), updatedAt: z.string(),
});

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
    challengeStartDate: dateSchema,
    challengeLength: z.union([z.literal(7), z.literal(30), z.literal(90)]),
    ieltsExamDate: dateSchema,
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
  tasks: z.array(taskSchema),
  focusSessions: z.array(focusSchema),
  fitnessLogs: z.array(fitnessSchema),
  bodyMetrics: z.array(bodySchema),
  englishLogs: z.array(englishSchema),
  vocabulary: z.array(vocabularySchema),
  ieltsMocks: z.array(mockSchema),
  codingProjects: z.array(projectSchema),
  codingLogs: z.array(codingSchema),
  salesLeads: z.array(leadSchema),
  salesActivities: z.array(salesSchema),
  disciplineLogs: z.array(disciplineSchema),
  journalEntries: z.array(journalSchema),
});
