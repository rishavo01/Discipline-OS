import { z } from 'zod';

export const SYNC_ENTITY_TYPES = [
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
  'voiceRecordings',
] as const;

export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];

export const syncEntityTypeSchema = z.enum(SYNC_ENTITY_TYPES);

export const syncMutationSchema = z.object({
  clientMutationId: z.string().min(4).max(128),
  entityType: syncEntityTypeSchema,
  entityId: z.string().min(1).max(128),
  operation: z.enum(['upsert', 'delete']),
  baseVersion: z.number().int().min(0).default(0),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type SyncMutationInput = z.infer<typeof syncMutationSchema>;

export const syncPushRequestSchema = z.object({
  deviceId: z.string().min(4).max(128),
  deviceName: z.string().max(120).optional(),
  platform: z.string().max(40).optional(),
  mutations: z.array(syncMutationSchema).max(250),
});

export interface SyncMutationResult {
  clientMutationId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'upsert' | 'delete';
  status: 'applied' | 'merged' | 'conflict' | 'duplicate';
  version: number;
  serverSeq: number;
  serverRecord?: Record<string, unknown> | null;
  conflictReason?: string;
}

export interface SyncEventRecord {
  seq: number;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'upsert' | 'delete';
  version: number;
  payload: Record<string, unknown> | null;
  deletedAt: string | null;
  createdAt: string;
}

/**
 * Non-destructive field-level merge for Journal entries on version conflict.
 * Guarantees no evening reflection prose is ever silently overwritten.
 */
export function mergeJournalFields(
  serverRecord: Record<string, unknown>,
  incomingPayload: Record<string, unknown>
): Record<string, unknown> {
  const fields = [
    'accomplished',
    'distracted',
    'avoided',
    'learned',
    'tomorrowPriority',
  ] as const;

  const merged: Record<string, unknown> = { ...serverRecord };

  for (const field of fields) {
    const existingText = String(serverRecord[field] ?? '').trim();
    const incomingText = String(incomingPayload[field] ?? '').trim();

    if (!incomingText || incomingText === existingText) {
      merged[field] = existingText;
    } else if (!existingText) {
      merged[field] = incomingText;
    } else if (existingText.includes(incomingText)) {
      merged[field] = existingText;
    } else if (incomingText.includes(existingText)) {
      merged[field] = incomingText;
    } else {
      merged[field] = `${existingText}\n\n[Merged sync edit]\n${incomingText}`;
    }
  }

  merged.date = String(serverRecord.date ?? incomingPayload.date ?? '');
  merged.updatedAt = new Date().toISOString();
  return merged;
}

export function getLocalDateAsiaKathmandu(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kathmandu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '01';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
