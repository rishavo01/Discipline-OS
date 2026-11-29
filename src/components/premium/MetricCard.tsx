import type { BentoTone } from '@/types/domain';
import { BentoCard } from '@/components/premium/BentoCard';
import { cn } from '@/lib/utils';

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: BentoTone;
  className?: string;
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  tone = 'neutral',
  className,
}: MetricCardProps) {
  return (
    <BentoCard tone={tone} className={cn('p-5 flex flex-col justify-between gap-2', className)}>
      <div className="flex items-center justify-between gap-2 text-[13px] font-medium opacity-75">
        <span className="truncate">{label}</span>
        {icon ? <span className="shrink-0">{icon}</span> : null}
      </div>
      <p className="font-display text-2xl sm:text-[28px] font-extrabold tracking-[-0.03em] tabular-nums leading-tight truncate">
        {value}
      </p>
      {sublabel ? (
        <p className="text-xs opacity-70 truncate">{sublabel}</p>
      ) : null}
    </BentoCard>
  );
}
