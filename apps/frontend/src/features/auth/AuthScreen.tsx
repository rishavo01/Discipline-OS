import { SignIn } from '@clerk/react';
import { Compass, ShieldCheck, WifiOff } from 'lucide-react';
import { getDisciplineClerkAppearance, isClerkConfigured } from '@/lib/clerkConfig';
import { Button } from '@/components/ui/button';

interface AuthScreenProps {
  isDark: boolean;
  isOnline: boolean;
  hasCachedLocalAccount: boolean;
  onContinueOfflineLocal?: () => void;
}

export function AuthScreen({
  isDark,
  isOnline,
  hasCachedLocalAccount,
  onContinueOfflineLocal,
}: AuthScreenProps) {
  return (
    <div className="min-h-screen min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between safe-top-page safe-bottom px-4 py-6">
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col items-center justify-center gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#C6FF63] text-[#101010] shadow-lg">
            <Compass className="h-7 w-7" strokeWidth={2.4} />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-primary)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Discipline OS · Personal Cloud
            </span>
            <h1 className="font-display text-[28px] sm:text-[34px] font-extrabold tracking-[-0.03em] leading-[1.1]">
              Build Your Discipline. Change Your Life.
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              Sign in with Google or your verified email to synchronize your iPhone and laptop
              securely.
            </p>
          </div>
        </div>

        {/* Auth Card */}
        {!isOnline ? (
          <div className="w-full rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
              <WifiOff className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold">You&apos;re currently offline</h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                First-time Clerk sign-in requires an internet connection. Reconnect to authenticate
                your session.
              </p>
            </div>
            {hasCachedLocalAccount && onContinueOfflineLocal && (
              <Button className="w-full" onClick={onContinueOfflineLocal}>
                Continue in Offline Local Mode
              </Button>
            )}
          </div>
        ) : isClerkConfigured ? (
          <div className="w-full flex justify-center">
            <SignIn
              routing="hash"
              appearance={getDisciplineClerkAppearance(isDark)}
              fallbackRedirectUrl="/"
            />
          </div>
        ) : (
          <div className="w-full rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 text-center space-y-3">
            <p className="font-display text-base font-bold">Clerk key not configured</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Set <code>VITE_CLERK_PUBLISHABLE_KEY</code> in <code>.env</code> to enable Clerk
              sign-in.
            </p>
          </div>
        )}

        {isOnline && hasCachedLocalAccount && onContinueOfflineLocal && (
          <button
            type="button"
            onClick={onContinueOfflineLocal}
            className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4"
          >
            View local cached data offline (sync paused)
          </button>
        )}
      </div>

      <footer className="pt-6 pb-2 text-center text-[11px] text-[var(--text-tertiary)]">
        Private invitation-only access · Offline-first IndexedDB + self-hosted PostgreSQL
      </footer>
    </div>
  );
}
