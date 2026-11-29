export type GrowthCategory = 'body' | 'english' | 'coding' | 'sales' | 'discipline';

export type BentoTone = GrowthCategory | 'sleep' | 'neutral' | 'lime';

export type NavTab = 'today' | 'calendar' | 'focus' | 'activity' | 'insights' | 'profile';

export type ActivitySubTab = GrowthCategory | 'journal';

export type ThemePreference = 'dark' | 'light' | 'system';

export type ChallengeLength = 7 | 30 | 90;

export type DayMode = 'standard' | 'minimum';

export type DayCompletionStatus = 'standard' | 'minimum' | 'partial' | 'missed';

export interface DailyTargetConfig {
  fitnessMinutes: number;
  englishMinutes: number;
  codingMinutes: number;
  salesContacts: number;
  screenTimeLimitMinutes: number;
}

export interface WorkoutScheduleDay {
  dayIndex: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  label: string;
  focus: string;
  isRestDay: boolean;
}

export interface RoutineItem {
  id: string;
  time: string;
  title: string;
  category: GrowthCategory;
}

export interface AppSettings {
  id: 'app-settings';
  userName: string;
  theme: ThemePreference;
  timezone: string;
  currency: 'NPR';
  challengeStartDate: string; // YYYY-MM-DD
  challengeLength: ChallengeLength;
  ieltsExamDate: string; // YYYY-MM-DD
  targetWeightKg: number | null;
  dailyWaterGoalMl: number;
  dailySleepGoalHours: number;
  englishWeeklyGoalMinutes: number;
  dailyTargets: {
    standard: DailyTargetConfig;
    minimum: DailyTargetConfig;
  };
  weeklyWorkoutSchedule: WorkoutScheduleDay[];
  dailyRoutine: RoutineItem[];
  lastBackupAt: string | null;
  schemaVersion: number;
}

export interface TaskItem {
  id: string;
  title: string;
  category: GrowthCategory;
  date: string; // YYYY-MM-DD
  completed: boolean;
  completedAt: string | null;
  important: boolean;
  notes: string;
  createdAt: string;
}

export type FocusPresetMode = 'pomodoro_25' | 'deep_50' | 'ultra_90' | 'custom';

export interface FocusSession {
  id: string;
  date: string; // YYYY-MM-DD in local tz
  category: GrowthCategory;
  mode: FocusPresetMode;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: string;
  endedAt: string;
  completed: boolean;
  distractionFree: boolean;
  notes: string;
}

export interface ActiveTimerState {
  id: 'current-timer';
  status: 'idle' | 'running' | 'paused' | 'break_running' | 'break_paused';
  category: GrowthCategory;
  mode: FocusPresetMode;
  plannedSeconds: number;
  startedAtMs: number | null;
  accumulatedSeconds: number;
  sessionStartedIso: string | null;
  breakPlannedSeconds: number;
  breakStartedAtMs: number | null;
  breakAccumulatedSeconds: number;
  distractionFree: boolean;
}

export type FitnessActivityType = 'run' | 'walk' | 'bodyweight' | 'rest';

export interface FitnessLog {
  id: string;
  date: string;
  type: FitnessActivityType;
  title: string;
  durationMinutes: number;
  distanceKm: number;
  exercisesCompleted: string[];
  notes: string;
  createdAt: string;
}

export interface BodyMetricEntry {
  id: string; // YYYY-MM-DD
  date: string;
  weightKg: number | null;
  waterMl: number;
  sleepHours: number | null;
  notes: string;
  updatedAt: string;
}

export type EnglishSkill = 'listening' | 'reading' | 'writing' | 'speaking' | 'saas_pitch';

export interface EnglishLog {
  id: string;
  date: string;
  skill: EnglishSkill;
  durationMinutes: number;
  topic: string;
  notes: string;
  createdAt: string;
}

export interface VocabularyItem {
  id: string;
  date: string;
  word: string;
  meaning: string;
  example: string;
  mastered: boolean;
  createdAt: string;
}

export interface IeltsMockTest {
  id: string;
  date: string;
  listening: number;
  reading: number;
  writing: number;
  speaking: number;
  overall: number;
  notes: string;
  createdAt: string;
}

export interface VoiceRecording {
  id: string;
  date: string;
  title: string;
  prompt: string;
  durationSeconds: number;
  mimeType: string;
  audioBlob: Blob;
  createdAt: string;
}

export type ProjectStatus = 'active' | 'paused' | 'completed';

export interface CodingProject {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CodingLog {
  id: string;
  date: string;
  projectId: string;
  durationMinutes: number;
  objective: string;
  featuresCompleted: string[];
  bugsResolved: string[];
  skillsLearned: string[];
  notes: string;
  createdAt: string;
}

export type SalesStage =
  | 'new_lead'
  | 'contacted'
  | 'interested'
  | 'demo_scheduled'
  | 'negotiation'
  | 'paying_customer'
  | 'lost';

export interface SalesLead {
  id: string;
  pharmacyName: string;
  contactPerson: string;
  phone: string;
  location: string;
  stage: SalesStage;
  estimatedValueNpr: number;
  followUpDate: string; // YYYY-MM-DD or ''
  lastContactedDate: string; // YYYY-MM-DD or ''
  demoCompleted: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type SalesActivityType = 'outreach' | 'follow_up' | 'demo' | 'conversion';

export interface SalesActivity {
  id: string;
  date: string;
  leadId: string;
  pharmacyName: string;
  type: SalesActivityType;
  notes: string;
  createdAt: string;
}

export interface DistractionEvent {
  id: string;
  time: string;
  trigger: string;
  minutesLost: number;
  replacementUsed: string;
}

export interface DisciplineLog {
  id: string; // YYYY-MM-DD
  date: string;
  reelsMinutes: number | null; // null = not checked in yet
  limitMinutes: number;
  urgesResisted: number;
  distractions: DistractionEvent[];
  notes: string;
  updatedAt: string;
}

export interface JournalEntry {
  id: string; // YYYY-MM-DD
  date: string;
  accomplished: string;
  distracted: string;
  avoided: string;
  learned: string;
  tomorrowPriority: string;
  updatedAt: string;
}

export interface CategoryDailySummary {
  category: GrowthCategory;
  actual: number;
  standardTarget: number;
  minimumTarget: number;
  unit: string;
  score: number; // 0-20
  metStandard: boolean;
  metMinimum: boolean;
  isRestDay?: boolean;
  logged: boolean;
}

export interface DaySummary {
  date: string;
  totalScore: number; // 0-100
  status: DayCompletionStatus;
  categories: Record<GrowthCategory, CategoryDailySummary>;
  focusMinutes: number;
  completedTasksCount: number;
  totalTasksCount: number;
  hasAnyActivity: boolean;
}

export interface BackupPayload {
  app: 'Discipline OS';
  version: number;
  exportedAt: string;
  settings: AppSettings;
  tasks: TaskItem[];
  focusSessions: FocusSession[];
  fitnessLogs: FitnessLog[];
  bodyMetrics: BodyMetricEntry[];
  englishLogs: EnglishLog[];
  vocabulary: VocabularyItem[];
  ieltsMocks: IeltsMockTest[];
  codingProjects: CodingProject[];
  codingLogs: CodingLog[];
  salesLeads: SalesLead[];
  salesActivities: SalesActivity[];
  disciplineLogs: DisciplineLog[];
  journalEntries: JournalEntry[];
}
