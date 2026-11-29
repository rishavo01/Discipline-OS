import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: BottomSheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-[3px] transition-opacity duration-200" />
        <DialogPrimitive.Content
          className={cn(
            'fixed inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-[61] w-full sm:w-[calc(100%-2rem)] sm:max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[var(--bg-surface)] border-t sm:border border-[var(--border-strong)] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:p-6 [box-shadow:var(--shadow-sheet)]',
            className
          )}
        >
          {/* iOS drag handle pill */}
          <div className="sm:hidden mx-auto mb-3.5 h-1.5 w-11 rounded-full bg-[var(--border-strong)]" />

          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-[13px] text-[var(--text-secondary)]">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  {title}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close sheet"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
