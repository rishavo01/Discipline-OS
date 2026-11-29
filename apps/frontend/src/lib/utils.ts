import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { GrowthCategory, SalesStage } from '@/types/domain';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function formatNPR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `NPR ${safe.toLocaleString('en-NP')}`;
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return `${rounded}m`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function roundIeltsBand(value: number): number {
  return Math.round(value * 2) / 2;
}

export const CATEGORY_META: Record<
  GrowthCategory,
  {
    label: string;
    shortLabel: string;
    accentVar: string;
    softVar: string;
    textClass: string;
    bgClass: string;
    softBgClass: string;
    borderClass: string;
    ringColor: string;
  }
> = {
  body: {
    label: 'Body & Fitness',
    shortLabel: 'Body',
    accentVar: 'var(--cat-body)',
    softVar: 'var(--cat-body-soft)',
    textClass: 'text-[var(--cat-body)]',
    bgClass: 'bg-[var(--cat-body)]',
    softBgClass: 'bg-[var(--cat-body-soft)]',
    borderClass: 'border-[var(--cat-body)]/25',
    ringColor: 'var(--cat-body)',
  },
  english: {
    label: 'English & IELTS',
    shortLabel: 'English',
    accentVar: 'var(--cat-english)',
    softVar: 'var(--cat-english-soft)',
    textClass: 'text-[var(--cat-english)]',
    bgClass: 'bg-[var(--cat-english)]',
    softBgClass: 'bg-[var(--cat-english-soft)]',
    borderClass: 'border-[var(--cat-english)]/25',
    ringColor: 'var(--cat-english)',
  },
  coding: {
    label: 'Coding & Engineering',
    shortLabel: 'Coding',
    accentVar: 'var(--cat-coding)',
    softVar: 'var(--cat-coding-soft)',
    textClass: 'text-[var(--cat-coding)]',
    bgClass: 'bg-[var(--cat-coding)]',
    softBgClass: 'bg-[var(--cat-coding-soft)]',
    borderClass: 'border-[var(--cat-coding)]/25',
    ringColor: 'var(--cat-coding)',
  },
  sales: {
    label: 'Sales & MeroPharma',
    shortLabel: 'Sales',
    accentVar: 'var(--cat-sales)',
    softVar: 'var(--cat-sales-soft)',
    textClass: 'text-[var(--cat-sales)]',
    bgClass: 'bg-[var(--cat-sales)]',
    softBgClass: 'bg-[var(--cat-sales-soft)]',
    borderClass: 'border-[var(--cat-sales)]/25',
    ringColor: 'var(--cat-sales)',
  },
  discipline: {
    label: 'Digital Discipline',
    shortLabel: 'Discipline',
    accentVar: 'var(--cat-discipline)',
    softVar: 'var(--cat-discipline-soft)',
    textClass: 'text-[var(--cat-discipline)]',
    bgClass: 'bg-[var(--cat-discipline)]',
    softBgClass: 'bg-[var(--cat-discipline-soft)]',
    borderClass: 'border-[var(--cat-discipline)]/25',
    ringColor: 'var(--cat-discipline)',
  },
};

export const ALL_CATEGORIES: GrowthCategory[] = [
  'body',
  'english',
  'coding',
  'sales',
  'discipline',
];

export const CATEGORY_ILLUSTRATION: Record<GrowthCategory | 'sleep', string> = {
  body: '/illustrations/body-runner.jpg',
  english: '/illustrations/english-speaker.jpg',
  coding: '/illustrations/coding-dev.jpg',
  sales: '/illustrations/sales-founder.jpg',
  discipline: '/illustrations/discipline-focus.jpg',
  sleep: '/illustrations/sleep-rest.jpg',
};

export const SALES_STAGES: { id: SalesStage; label: string; shortLabel: string }[] = [
  { id: 'new_lead', label: 'New lead', shortLabel: 'New' },
  { id: 'contacted', label: 'Contacted', shortLabel: 'Contacted' },
  { id: 'interested', label: 'Interested', shortLabel: 'Interested' },
  { id: 'demo_scheduled', label: 'Demo scheduled', shortLabel: 'Demo' },
  { id: 'negotiation', label: 'Negotiation', shortLabel: 'Negotiating' },
  { id: 'paying_customer', label: 'Paying customer', shortLabel: 'Customer' },
  { id: 'lost', label: 'Lost', shortLabel: 'Lost' },
];
