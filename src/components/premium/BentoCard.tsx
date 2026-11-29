import { motion } from 'motion/react';
import type { BentoTone } from '@/types/domain';
import { cn } from '@/lib/utils';

interface BentoCardProps {
  tone?: BentoTone;
  interactive?: boolean;
  delay?: number;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}

const TONE_SURFACE: Record<BentoTone, string> = {
  neutral: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]',
  lime: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]',
  body: 'bg-[var(--bento-body-bg)] text-[var(--bento-body-fg)] border-[var(--border-hairline)]',
  english: 'bg-[var(--bento-english-bg)] text-[var(--bento-english-fg)] border-[var(--border-hairline)]',
  coding: 'bg-[var(--bento-coding-bg)] text-[var(--bento-coding-fg)] border-[var(--border-hairline)]',
  sales: 'bg-[var(--bento-sales-bg)] text-[var(--bento-sales-fg)] border-[var(--border-hairline)]',
  discipline:
    'bg-[var(--bento-discipline-bg)] text-[var(--bento-discipline-fg)] border-[var(--border-hairline)]',
  sleep: 'bg-[var(--bento-sleep-bg)] text-[var(--bento-sleep-fg)] border-[var(--border-hairline)]',
};

export function BentoCard({
  tone = 'neutral',
  interactive = false,
  delay = 0,
  className,
  children,
  onClick,
}: BentoCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: [0.22, 1, 0.36, 1] }}
      onClick={onClick}
      className={cn(
        'rounded-[28px] border [box-shadow:var(--shadow-card)]',
        TONE_SURFACE[tone],
        interactive && 'transition-transform duration-150 active:scale-[0.985] cursor-pointer',
        className
      )}
    >
      {children}
    </motion.div>
  );
}
