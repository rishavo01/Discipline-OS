import { Flame, Play, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { BentoCard } from '@/components/premium/BentoCard';
import { ProgressRing } from '@/components/premium/ProgressRing';

interface DisciplineHeroProps {
  score: number;
  completedCount: number;
  totalCount: number;
  currentStreak: number;
  bestStreak: number;
  motivationLine: string;
  statusLabel: string;
  onStartFocus: () => void;
}

export function DisciplineHero({
  score,
  completedCount,
  totalCount,
  currentStreak,
  bestStreak,
  motivationLine,
  statusLabel,
  onStartFocus,
}: DisciplineHeroProps) {
  const remaining = Math.max(0, totalCount - completedCount);

  return (
    <BentoCard
      tone="neutral"
      className="relative overflow-hidden p-4 sm:p-6 rounded-[26px] sm:rounded-[32px]"
    >
      {/* Compact horizontal mobile layout (~35% shorter on iPhone) scaling up smoothly on sm/desktop */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:gap-7">
        {/* Top Row on Mobile: Ring + Score Details side by side */}
        <div className="flex items-center gap-4 sm:contents">
          {/* Mobile Ring (112px) */}
          <div className="sm:hidden shrink-0">
            <ProgressRing
              value={score}
              size={112}
              strokeWidth={11}
              gradient
              ariaLabel={`Daily discipline score ${score} out of 100`}
            >
              <span className="font-display text-[30px] font-extrabold tracking-[-0.04em] tabular-nums leading-none">
                {score}
              </span>
              <span className="mt-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                {score}%
              </span>
            </ProgressRing>
          </div>

          {/* Desktop / Tablet Ring (164px) */}
          <div className="hidden sm:flex shrink-0">
            <ProgressRing
              value={score}
              size={164}
              strokeWidth={14}
              gradient
              ariaLabel={`Daily discipline score ${score} out of 100`}
            >
              <span className="font-display text-5xl font-extrabold tracking-[-0.04em] tabular-nums leading-none">
                {score}
              </span>
              <span className="mt-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                {score}% today
              </span>
            </ProgressRing>
          </div>

          {/* Text & Badges Column */}
          <div className="flex-1 min-w-0 flex flex-col gap-2 sm:gap-3">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary-soft)] px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-[var(--accent-primary)]">
                <Sparkles className="h-3 w-3 shrink-0" />
                {statusLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-elevated)] px-2.5 py-0.5 text-[11px] sm:text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                <Flame className="h-3 w-3 text-[var(--cat-sales)] shrink-0" />
                {currentStreak}d
                {bestStreak > 0 && (
                  <span className="text-[var(--text-secondary)] font-normal">
                    · {bestStreak}d best
                  </span>
                )}
              </span>
            </div>

            <div className="space-y-0.5">
              <h2 className="font-display text-[19px] sm:text-[25px] font-extrabold tracking-[-0.025em] leading-tight">
                Daily Discipline Score
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug line-clamp-2 max-w-md">
                {motivationLine}
              </p>
            </div>

            {/* Desktop Stats + Focus CTA inline */}
            <div className="hidden sm:flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4">
                <div>
                  <p className="font-display text-xl font-extrabold tabular-nums leading-none">
                    {completedCount}/{totalCount}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Completed</p>
                </div>
                <div className="h-7 w-px bg-[var(--border-hairline)]" />
                <div>
                  <p className="font-display text-xl font-extrabold tabular-nums leading-none">
                    {remaining}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Remaining</p>
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={onStartFocus}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] text-sm font-bold transition-colors"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Focus</span>
              </motion.button>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Action Bar inside Hero: Compact Stats + Start Focus Button */}
        <div className="sm:hidden flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--border-hairline)]">
          <div className="flex items-center gap-3.5">
            <div>
              <p className="font-display text-base font-extrabold tabular-nums leading-none">
                {completedCount}/{totalCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Done</p>
            </div>
            <div className="h-6 w-px bg-[var(--border-hairline)]" />
            <div>
              <p className="font-display text-base font-extrabold tabular-nums leading-none">
                {remaining}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">Left</p>
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onStartFocus}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] text-[13px] font-bold transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start Focus</span>
          </motion.button>
        </div>
      </div>
    </BentoCard>
  );
}
