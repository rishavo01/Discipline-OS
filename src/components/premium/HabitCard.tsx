import { ArrowUpRight, Check, Play } from 'lucide-react';
import { motion } from 'motion/react';
import type { BentoTone } from '@/types/domain';
import { cn } from '@/lib/utils';
import { BentoCard } from '@/components/premium/BentoCard';
import { ProgressRing } from '@/components/premium/ProgressRing';

export interface HabitCardProps {
  tone: Exclude<BentoTone, 'neutral' | 'lime'>;
  title: string;
  targetLabel: string;
  progressLabel: string;
  percent: number;
  illustrationSrc: string;
  illustrationAlt: string;
  completed: boolean;
  actionLabel: string;
  onOpen: () => void;
  onQuickAction: () => void;
  delay?: number;
}

export function HabitCard({
  tone,
  title,
  targetLabel,
  progressLabel,
  percent,
  illustrationSrc,
  illustrationAlt,
  completed,
  actionLabel,
  onOpen,
  onQuickAction,
  delay = 0,
}: HabitCardProps) {
  return (
    <BentoCard
      tone={tone}
      delay={delay}
      className="relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-h-[268px] sm:min-h-[296px]"
    >
      {/* Top Row: Title + Circular Progress Ring */}
      <div className="flex items-start justify-between gap-2 z-10">
        <button
          type="button"
          onClick={onOpen}
          className="text-left min-w-0 group focus-visible:outline-offset-4"
        >
          <div className="flex items-center gap-1.5">
            <h3 className="font-display text-[17px] sm:text-[20px] font-extrabold tracking-[-0.02em] leading-tight truncate">
              {title}
            </h3>
            <ArrowUpRight className="h-4 w-4 opacity-50 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>
          <p className="mt-0.5 text-[12px] sm:text-[13px] opacity-70 truncate">
            {targetLabel}
          </p>
        </button>

        <ProgressRing
          value={percent}
          size={48}
          strokeWidth={5}
          gradient
          ariaLabel={`${title} progress ${Math.round(percent)} percent`}
        >
          {completed ? (
            <Check className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={3} />
          ) : (
            <span className="text-[11px] font-bold tabular-nums">{Math.round(percent)}%</span>
          )}
        </ProgressRing>
      </div>

      {/* Prominent 3D Character Illustration */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${title}`}
        className="relative mx-auto w-full flex items-center justify-center py-0.5 group"
      >
        <div className="relative h-32 w-32 sm:h-40 sm:w-40 rounded-[26px] overflow-hidden bg-[#1B1B1B] shadow-sm dark:shadow-none ring-1 ring-black/10 dark:ring-0 transition-transform duration-200 group-hover:scale-[1.03]">
          <img
            src={illustrationSrc}
            alt={illustrationAlt}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      </button>

      {/* Bottom Row: Current Progress + Action Pill */}
      <div className="flex items-center justify-between gap-2 pt-1 z-10">
        <div className="min-w-0">
          <p className="font-display text-sm sm:text-base font-bold tabular-nums truncate">
            {progressLabel}
          </p>
          <p className="text-[11px] font-medium opacity-70">
            {completed ? 'Completed' : 'In progress'}
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={onQuickAction}
          className={cn(
            'shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-bold transition-colors',
            completed
              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/30'
              : 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)]'
          )}
        >
          {completed ? (
            <>
              <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
              <span>Done</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current" />
              <span>{actionLabel}</span>
            </>
          )}
        </motion.button>
      </div>
    </BentoCard>
  );
}
