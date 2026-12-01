import { DEFAULT_TIMEZONE } from '@discipline-os/shared';

export { DEFAULT_TIMEZONE };

function getDatePartsInTz(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: get('hour') % 24,
      minute: get('minute'),
    };
  } catch {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
    };
  }
}

export function formatLocalDate(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const { year, month, day } = getDatePartsInTz(date, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getTodayDate(timeZone: string = DEFAULT_TIMEZONE, now = new Date()): string {
  return formatLocalDate(now, timeZone);
}

export function getCurrentTimeHHMM(timeZone: string = DEFAULT_TIMEZONE, now = new Date()): string {
  const { hour, minute } = getDatePartsInTz(now, timeZone);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function getGreeting(timeZone: string = DEFAULT_TIMEZONE, now = new Date()): string {
  const { hour } = getDatePartsInTz(now, timeZone);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function addDays(dateStr: string, deltaDays: number): string {
  const dt = parseDateStr(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(startDateStr: string, endDateStr: string): number {
  const start = parseDateStr(startDateStr).getTime();
  const end = parseDateStr(endDateStr).getTime();
  return Math.round((end - start) / 86_400_000);
}

export function getChallengeDay(startDateStr: string, todayStr: string): number {
  const diff = daysBetween(startDateStr, todayStr);
  return diff < 0 ? 0 : diff + 1;
}

export function getWeekdayIndex(dateStr: string): number {
  // 0 = Sunday ... 6 = Saturday
  return parseDateStr(dateStr).getUTCDay();
}

export function getLastNDays(endDateStr: string, count: number): string[] {
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    days.push(addDays(endDateStr, -i));
  }
  return days;
}

export function formatDisplayDate(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return 'No date';
  const dt = parseDateStr(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatWeekdayShort(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function isValidDateStr(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
