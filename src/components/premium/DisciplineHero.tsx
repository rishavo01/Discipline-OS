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
      className="relative overflow-hidden p-6 sm:p-7 rounded-[32px]"
    >
      <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
        {/* Giant Animated Lime-to-Mint Ring */}
        <div className="relative flex items-center justify-center shrink-0">
          <ProgressRing
            value={score}
            size={186}
            strokeWidth={15}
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

        {/* Hero Copy, Stats & Start Focus */}
        <div className="flex-1 min-w-0 w-full flex flex-col items-center sm:items-start text-center sm:text-left gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-primary)]">
              <Sparkles className="h-3.5 w-3.5" />
              {statusLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              <Flame className="h-3.5 w-3.5 text-[var(--cat-sales)]" />
              {currentStreak}d streak
              {bestStreak > 0 && (
                <span className="text-[var(--text-secondary)] font-normal">
                  · {bestStreak}d best
                </span>
              )}
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-[-0.025em] leading-tight">
              Daily Discipline Score
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-snug max-w-md">
              {motivationLine}
            </p>
          </div>

          <div className="w-full flex flex-wrap items-center justify-center sm:justify-between gap-3 pt-1">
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
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] text-sm font-bold transition-colors"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Focus</span>
            </motion.button>
          </div>
        </div>
      </div>
    </BentoCard>
  );
}
