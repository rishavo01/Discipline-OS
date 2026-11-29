import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Download,
  KeyRound,
  Laptop,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  UploadCloud,
} from 'lucide-react';
import { exportAllData } from '@/db/database';
import { defaultApiClient, type ActiveSessionItem } from '@/sync/apiClient';
import {
  inspectExistingLocalData,
  migrateExistingLocalData,
  type LocalDataInventory,
  type MigrationReport,
} from '@/sync/migrationService';
import type { CloudSyncController } from '@/hooks/useCloudSync';
import { BentoCard } from '@/components/premium/BentoCard';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

interface CloudSyncPanelProps {
  sync: CloudSyncController;
}

export function CloudSyncPanel({ sync }: CloudSyncPanelProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const [inventory, setInventory] = useState<LocalDataInventory | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [backupDownloaded, setBackupDownloaded] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!sync.user) return;
    setSessionsLoading(true);
    try {
      const list = await defaultApiClient.listSessions();
      setSessions(list);
    } catch {
      // Keep UI resilient offline
    } finally {
      setSessionsLoading(false);
    }
  }, [sync.user]);

  useEffect(() => {
    void inspectExistingLocalData().then(setInventory);
  }, [sync.user, sync.lastSyncedAt]);

  useEffect(() => {
    let active = true;
    if (!sync.user) {
      return () => {
        active = false;
      };
    }
    defaultApiClient
      .listSessions()
      .then((list) => {
        if (active) setSessions(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sync.user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      await sync.login(email.trim(), password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    try {
      const res = await defaultApiClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage({
        type: 'ok',
        text: `Password updated (${res.revokedOtherSessions} other session(s) signed out).`,
      });
      void loadSessions();
    } catch (err) {
      setPwMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not change password',
      });
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    await defaultApiClient.revokeSession(sessionId);
    await loadSessions();
  };

  const handleDownloadPreMigrationBackup = async () => {
    const payload = await exportAllData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `discipline-os-pre-migration-${payload.exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupDownloaded(true);
  };

  const handleRunMigration = async () => {
    if (!sync.user) return;
    setMigrating(true);
    try {
      const report = await migrateExistingLocalData(sync.user.id, sync.user.email);
      setMigrationReport(report);
      if (report.ok) {
        await sync.syncNow();
      }
    } finally {
      setMigrating(false);
    }
  };

  const formattedLastSync = sync.lastSyncedAt
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(sync.lastSyncedAt))
    : 'Not synced yet';

  const showMigrationPrompt =
    Boolean(sync.user) &&
    !sync.migratedAt &&
    (inventory?.totalRecords ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* Cloud Sync Status & Login */}
      <BentoCard tone="neutral" className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
              {sync.isOnline ? (
                <Cloud className="h-5 w-5 text-[var(--accent-primary)]" />
              ) : (
                <CloudOff className="h-5 w-5 text-[var(--text-secondary)]" />
              )}
              Cloud Sync &amp; Account
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Self-hosted PostgreSQL sync between iPhone and laptop. Offline-first via IndexedDB.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={sync.isOnline ? 'emerald' : 'neutral'}>
              {sync.isOnline ? 'Online' : 'Offline'}
            </Badge>
            {sync.pendingCount > 0 && (
              <Badge tone="sales">{sync.pendingCount} pending offline</Badge>
            )}
          </div>
        </div>

        {!sync.user ? (
          <form onSubmit={handleLogin} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="sync-email">Owner email</Label>
                <Input
                  id="sync-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="sync-password">Password</Label>
                <Input
                  id="sync-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {authError && (
              <p role="alert" className="text-xs font-semibold text-[var(--cat-discipline)] flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {authError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[var(--text-secondary)]">
                HttpOnly cookie session · Public signup disabled · Local-only mode works without signing in.
              </p>
              <Button type="submit" disabled={authLoading || !sync.isOnline}>
                <Shield className="h-4 w-4" />
                {authLoading ? 'Signing in...' : 'Sign in to Sync'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{sync.user.email}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  Last synced: {formattedLastSync} · Device: {sync.deviceName}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => void sync.syncNow()}
                  disabled={sync.isSyncing || !sync.isOnline}
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', sync.isSyncing && 'animate-spin')} />
                  {sync.isSyncing ? 'Syncing...' : 'Sync Now'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void sync.logout()}>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </div>

            {sync.lastError && (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--cat-discipline-soft)] px-4 py-3 text-xs font-medium text-[var(--cat-discipline)] flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{sync.lastError}</span>
              </div>
            )}
          </div>
        )}
      </BentoCard>

      {/* Safe Existing Local Data Migration Wizard */}
      {showMigrationPrompt && inventory && (
        <BentoCard tone="coding" className="p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
              <UploadCloud className="h-5 w-5" />
              Migrate Existing Local Data
            </h2>
            <p className="text-xs opacity-80 mt-1 leading-relaxed">
              Detected <strong>{inventory.totalRecords}</strong> existing local records in IndexedDB.
              Your local data will never be deleted — download a backup first, then upload safely
              in idempotent batches.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(inventory.byTable).map(([table, count]) => (
              <span
                key={table}
                className="rounded-full bg-black/10 dark:bg-white/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums"
              >
                {table}: {count}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" variant="secondary" onClick={handleDownloadPreMigrationBackup}>
              <Download className="h-3.5 w-3.5" />
              {backupDownloaded ? 'Backup saved' : '1. Download JSON Backup'}
            </Button>
            <Button size="sm" onClick={handleRunMigration} disabled={migrating || !sync.isOnline}>
              <UploadCloud className="h-3.5 w-3.5" />
              {migrating ? 'Migrating...' : '2. Upload & Verify Records'}
            </Button>
          </div>
        </BentoCard>
      )}

      {migrationReport && (
        <BentoCard tone="body" className="p-5 space-y-2 text-xs">
          <p className="font-display text-sm font-bold flex items-center gap-1.5">
            <Check className="h-4 w-4" />
            {migrationReport.ok ? 'Migration Verified' : 'Migration Interrupted (Safe to Retry)'}
          </p>
          <p className="opacity-85 tabular-nums">
            Eligible: {migrationReport.totalEligible} · Uploaded: {migrationReport.uploadedApplied} ·
            Skipped duplicates: {migrationReport.alreadyMigratedDuplicate} · Merged:{' '}
            {migrationReport.mergedCount} · Conflicts: {migrationReport.conflictCount}
          </p>
          {migrationReport.error && (
            <p className="font-semibold text-[var(--cat-discipline)]">{migrationReport.error}</p>
          )}
        </BentoCard>
      )}

      {/* Active Devices & Password Security (Authenticated Only) */}
      {sync.user && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <BentoCard tone="neutral" className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold">Active Devices</h2>
              <Button size="sm" variant="destructive" onClick={() => void sync.logoutAll()}>
                Sign out all
              </Button>
            </div>

            {sessionsLoading ? (
              <p className="text-xs text-[var(--text-secondary)]">Loading active sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Connect online to view and manage active sessions.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {s.platform === 'ios' ? (
                        <Smartphone className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                      ) : (
                        <Laptop className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">
                          {s.deviceName}
                          {s.isCurrent ? ' (This device)' : ''}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Cursor #{s.syncCursor} · Active{' '}
                          {new Date(s.lastActiveAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    {!s.isCurrent && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleRevokeSession(s.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>

          <BentoCard tone="neutral" className="p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--accent-primary)]" />
              Change Password
            </h2>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <Label htmlFor="cur-pw">Current password</Label>
                <Input
                  id="cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="new-pw">New password (min 12 characters)</Label>
                <Input
                  id="new-pw"
                  type="password"
                  required
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              {pwMessage && (
                <p
                  className={cn(
                    'text-xs font-semibold',
                    pwMessage.type === 'ok'
                      ? 'text-[var(--accent-primary)]'
                      : 'text-[var(--cat-discipline)]'
                  )}
                >
                  {pwMessage.text}
                </p>
              )}
              <Button type="submit" variant="secondary">
                Update Password
              </Button>
            </form>
          </BentoCard>
        </div>
      )}
    </div>
  );
}
