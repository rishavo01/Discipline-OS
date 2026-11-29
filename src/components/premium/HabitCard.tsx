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
      className="relative overflow-hidden p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-h-[232px] sm:min-h-[288px]"
    >
      {/* Top Row: Title + Circular Progress Ring */}
      <div className="flex items-start justify-between gap-2 z-10">
        <button
          type="button"
          onClick={onOpen}
          className="text-left min-w-0 group focus-visible:outline-offset-4"
        >
          <div className="flex items-center gap-1">
            <h3 className="font-display text-[16px] sm:text-[20px] font-extrabold tracking-[-0.02em] leading-tight truncate">
              {title}
            </h3>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-50 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>
          <p className="mt-0.5 text-[11px] sm:text-[13px] opacity-70 truncate">
            {targetLabel}
          </p>
        </button>

        <ProgressRing
          value={percent}
          size={42}
          strokeWidth={4.5}
          gradient
          ariaLabel={`${title} progress ${Math.round(percent)} percent`}
        >
          {completed ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent-primary)]" strokeWidth={3} />
          ) : (
            <span className="text-[10px] font-bold tabular-nums">{Math.round(percent)}%</span>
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
        <div className="relative h-24 w-24 min-[390px]:h-28 min-[390px]:w-28 sm:h-36 sm:w-36 rounded-[22px] sm:rounded-[26px] overflow-hidden bg-[#1B1B1B] shadow-sm dark:shadow-none ring-1 ring-black/10 dark:ring-0 transition-transform duration-200 group-hover:scale-[1.03]">
          <img
            src={illustrationSrc}
            alt={illustrationAlt}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      </button>

      {/* Bottom Row: Current Progress + Action Pill */}
      <div className="flex items-center justify-between gap-1.5 pt-0.5 z-10">
        <div className="min-w-0">
          <p className="font-display text-[13px] sm:text-base font-bold tabular-nums truncate">
            {progressLabel}
          </p>
          <p className="text-[10px] sm:text-[11px] font-medium opacity-70 truncate">
            {completed ? 'Completed' : 'In progress'}
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={onQuickAction}
          className={cn(
            'shrink-0 inline-flex items-center justify-center gap-1 min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-bold transition-colors',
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
