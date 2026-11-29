import type { BentoTone } from '@/types/domain';
import { BentoCard } from '@/components/premium/BentoCard';
import { ProgressRing } from '@/components/premium/ProgressRing';

interface IllustrationCardProps {
  tone: BentoTone;
  title: string;
  subtitle: string;
  illustrationSrc: string;
  illustrationAlt: string;
  progressPercent?: number;
  statLabel?: string;
  statValue?: string;
  action?: React.ReactNode;
}

export function IllustrationCard({
  tone,
  title,
  subtitle,
  illustrationSrc,
  illustrationAlt,
  progressPercent,
  statLabel,
  statValue,
  action,
}: IllustrationCardProps) {
  return (
    <BentoCard tone={tone} className="p-5 sm:p-6 rounded-[30px]">
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="h-28 w-28 sm:h-32 sm:w-32 shrink-0 rounded-[26px] overflow-hidden bg-[#1B1B1B] shadow-md ring-1 ring-black/10 dark:ring-white/10">
          <img
            src={illustrationSrc}
            alt={illustrationAlt}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
          <h2 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-[-0.025em] leading-tight">
            {title}
          </h2>
          <p className="text-sm opacity-75 leading-snug max-w-xl">{subtitle}</p>
          {action ? <div className="pt-2">{action}</div> : null}
        </div>

        {progressPercent !== undefined && (
          <div className="shrink-0 flex flex-col items-center gap-1">
            <ProgressRing value={progressPercent} size={84} strokeWidth={8} gradient>
              <span className="font-display text-lg font-extrabold tabular-nums">
                {Math.round(progressPercent)}%
              </span>
            </ProgressRing>
            {statValue && (
              <span className="text-xs font-bold tabular-nums">{statValue}</span>
            )}
            {statLabel && (
              <span className="text-[11px] opacity-70">{statLabel}</span>
            )}
          </div>
        )}
      </div>
    </BentoCard>
  );
}
