import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

export function Switch({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'peer inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-[var(--bg-surface-subtle)] p-0.5 transition-colors data-[state=checked]:bg-[var(--accent-primary)] disabled:opacity-50',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-6 w-6 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
    </SwitchPrimitive.Root>
  );
}

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: 'neutral' | 'emerald' | 'body' | 'english' | 'coding' | 'sales' | 'discipline';
}) {
  const toneClasses: Record<string, string> = {
    neutral: 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]',
    emerald: 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
    body: 'bg-[var(--cat-body-soft)] text-[var(--cat-body)]',
    english: 'bg-[var(--cat-english-soft)] text-[var(--cat-english)]',
    coding: 'bg-[var(--cat-coding-soft)] text-[var(--cat-coding)]',
    sales: 'bg-[var(--cat-sales-soft)] text-[var(--cat-sales)]',
    discipline: 'bg-[var(--cat-discipline-soft)] text-[var(--cat-discipline)]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-[var(--bg-surface-elevated)]', className)}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-9 px-5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]/50',
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
        {icon}
      </div>
      <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
