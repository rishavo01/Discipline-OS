import { DEFAULT_TIMEZONE } from '@discipline-os/shared';

export {
  SYNC_ENTITY_TYPES,
  type SyncEntityType,
  syncEntityTypeSchema,
  syncMutationSchema,
  type SyncMutationInput,
  syncPushRequestSchema,
  type SyncMutationResult,
  type SyncEventRecord,
  mergeJournalFields,
} from '@discipline-os/shared';

export function getLocalDateAsiaKathmandu(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '01';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
