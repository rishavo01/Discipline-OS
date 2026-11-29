import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-[background-color,color,transform,opacity] duration-150 disabled:pointer-events-none disabled:opacity-45 select-none active:scale-[0.97]',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)]',
        secondary:
          'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-surface-subtle)]',
        ghost:
          'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]',
        destructive:
          'bg-[var(--cat-discipline-soft)] text-[var(--cat-discipline)] border border-[var(--cat-discipline)]/25 hover:opacity-90',
        outline:
          'border border-[var(--border-strong)] bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]',
      },
      size: {
        sm: 'min-h-[38px] h-10 px-4 text-xs rounded-full',
        md: 'min-h-[44px] h-11 px-5 text-sm rounded-full',
        lg: 'min-h-[50px] h-12 px-6 text-sm rounded-full',
        icon: 'min-h-[44px] min-w-[44px] h-11 w-11 rounded-full p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
