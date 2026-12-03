import { SignIn } from '@clerk/react';
import { Moon, ShieldCheck, Sun, WifiOff } from 'lucide-react';
import { getDisciplineClerkAppearance, isClerkConfigured } from '@/lib/clerkConfig';
import { Button } from '@/components/ui/button';

interface AuthScreenProps {
  isDark: boolean;
  isOnline: boolean;
  hasCachedLocalAccount: boolean;
  onToggleTheme?: () => void;
  onContinueOfflineLocal?: () => void;
}

export function AuthScreen({
  isDark,
  isOnline,
  hasCachedLocalAccount,
  onToggleTheme,
  onContinueOfflineLocal,
}: AuthScreenProps) {
  return (
    <div className="relative min-h-screen min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between safe-top-page safe-bottom px-4 py-5 overflow-x-hidden">
      {/* Subtle theme-matched ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 -z-0 opacity-60"
        style={{
          background: isDark
            ? 'radial-gradient(60% 70% at 50% 0%, rgba(198, 255, 99, 0.14) 0%, rgba(16, 16, 16, 0) 100%)'
            : 'radial-gradient(60% 70% at 50% 0%, rgba(213, 234, 185, 0.75) 0%, rgba(245, 245, 242, 0) 100%)',
        }}
      />

      {/* Top utility bar with theme toggle */}
      <div className="relative z-10 mx-auto w-full max-w-md flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          Discipline OS · Personal Cloud
        </span>

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors active:scale-95"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#C6FF63]" />
                Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#141414]" />
                Dark
              </>
            )}
          </button>
        )}
      </div>

      {/* Main centered auth layout */}
      <div className="relative z-10 mx-auto w-full max-w-md flex-1 flex flex-col items-center justify-center gap-6 py-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div
            className={
              isDark
                ? 'flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#141414] ring-2 ring-[#C6FF63]/50 shadow-[0_12px_32px_rgba(198,255,99,0.16)] overflow-hidden'
                : 'flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#141414] ring-2 ring-black/10 shadow-[0_12px_28px_rgba(20,20,20,0.12)] overflow-hidden'
            }
          >
            <img
              src="/icons/pwa-192x192.png"
              alt="Discipline OS"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="space-y-1.5">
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
              key={isDark ? 'clerk-signin-dark' : 'clerk-signin-light'}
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

      <footer className="relative z-10 pt-4 pb-2 text-center text-[11px] text-[var(--text-tertiary)]">
        Private authorized access · Offline-first IndexedDB + self-hosted PostgreSQL
      </footer>
    </div>
  );
}
