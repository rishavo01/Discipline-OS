export const DEFAULT_TIMEZONE = 'Asia/Kathmandu' as const;
export const DEFAULT_CURRENCY = 'NPR' as const;

export type GrowthCategory = 'body' | 'english' | 'coding' | 'sales' | 'discipline';

export const ALL_CATEGORIES: GrowthCategory[] = [
  'body',
  'english',
  'coding',
  'sales',
  'discipline',
];

export type SalesStage =
  | 'new_lead'
  | 'contacted'
  | 'interested'
  | 'demo_scheduled'
  | 'negotiation'
  | 'paying_customer'
  | 'lost';

export const SYNCABLE_CLIENT_TABLES = [
  'settings',
  'activeTimer',
  'tasks',
  'focusSessions',
  'fitnessLogs',
  'bodyMetrics',
  'englishLogs',
  'vocabulary',
  'ieltsMocks',
  'codingProjects',
  'codingLogs',
  'salesLeads',
  'salesActivities',
  'disciplineLogs',
  'journalEntries',
] as const;

export type SyncableTableName = (typeof SYNCABLE_CLIENT_TABLES)[number];

export const SYNC_ENTITY_TYPES = [
  ...SYNCABLE_CLIENT_TABLES,
  'voiceRecordings',
] as const;

export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];
