import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Download,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  UserCog,
} from 'lucide-react';
import { exportAllData } from '@/db/database';
import {
  inspectExistingLocalData,
  migrateExistingLocalData,
  type LocalDataInventory,
  type MigrationReport,
} from '@/sync/migrationService';
import type { CloudSyncController } from '@/hooks/useCloudSync';
import { BentoCard } from '@/components/premium/BentoCard';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

interface CloudSyncPanelProps {
  sync: CloudSyncController;
}

export function CloudSyncPanel({ sync }: CloudSyncPanelProps) {
  const [inventory, setInventory] = useState<LocalDataInventory | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [backupDownloaded, setBackupDownloaded] = useState(false);

  useEffect(() => {
    void inspectExistingLocalData().then(setInventory);
  }, [sync.user, sync.lastSyncedAt]);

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
    if (!sync.user || !sync.apiClient) return;
    setMigrating(true);
    try {
      const report = await migrateExistingLocalData(
        sync.user.clerkUserId,
        sync.user.email,
        sync.apiClient
      );
      setMigrationReport(report);
      if (report.ok) {
        await sync.syncNow();
        await sync.refreshDevices();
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
    Boolean(sync.isSignedIn && sync.user && sync.apiClient) &&
    !sync.migratedAt &&
    (inventory?.totalRecords ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* Clerk Cloud Sync Status Card */}
      <BentoCard tone="neutral" className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
              {sync.isOnline ? (
                <Cloud className="h-5 w-5 text-[var(--accent-primary)]" />
              ) : (
                <CloudOff className="h-5 w-5 text-[var(--text-secondary)]" />
              )}
              Clerk Account &amp; Cloud Sync
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Clerk identity + self-hosted PostgreSQL sync. Works offline via IndexedDB.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={sync.isOnline ? 'emerald' : 'neutral'}>
              {sync.isOnline ? 'Online' : 'Offline Local Access'}
            </Badge>
            {sync.pendingCount > 0 && (
              <Badge tone="sales">{sync.pendingCount} pending offline</Badge>
            )}
          </div>
        </div>

        {!sync.clerkConfigured ? (
          <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-4 text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">
              Local-only mode active (Clerk key not set)
            </p>
            <p>
              Add <code>VITE_CLERK_PUBLISHABLE_KEY</code> to <code>.env</code> and configure your
              self-hosted backend to enable Google &amp; Email sign-in with cross-device PostgreSQL
              sync.
            </p>
          </div>
        ) : sync.user ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={sync.user.avatarUrl || '/illustrations/profile-avatar.jpg'}
                  alt={sync.user.displayName}
                  className="h-11 w-11 rounded-full object-cover bg-[#1B1B1B] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{sync.user.displayName}</p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">{sync.user.email}</p>
                  <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5 tabular-nums">
                    Last synced: {formattedLastSync} · {sync.deviceName}
                  </p>
                </div>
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
                <Button size="sm" variant="secondary" onClick={sync.openAccountManager}>
                  <UserCog className="h-3.5 w-3.5" />
                  Account &amp; Devices
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void sync.signOut()}>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </div>

            {sync.sessionExpired && (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--cat-sales-soft)] px-4 py-3 text-xs font-medium flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Your Clerk session expired. All {sync.pendingCount} pending offline changes remain
                  safe locally — sign out and sign back in to resume syncing.
                </span>
              </div>
            )}

            {sync.accessDeniedMessage && (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--cat-discipline-soft)] px-4 py-3 text-xs font-medium text-[var(--cat-discipline)] flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{sync.accessDeniedMessage}</span>
              </div>
            )}

            {sync.lastError && !sync.sessionExpired && !sync.accessDeniedMessage && (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--cat-discipline-soft)] px-4 py-3 text-xs font-medium text-[var(--cat-discipline)] flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{sync.lastError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-4 text-xs text-[var(--text-secondary)] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
            <span>
              Offline local access active. Connect to the internet to verify your Clerk session and
              sync queued changes.
            </span>
          </div>
        )}
      </BentoCard>

      {/* Safe Existing IndexedDB Data Migration Wizard */}
      {showMigrationPrompt && inventory && (
        <BentoCard tone="coding" className="p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
              <UploadCloud className="h-5 w-5" />
              Migrate Existing Local Data
            </h2>
            <p className="text-xs opacity-80 mt-1 leading-relaxed">
              Detected <strong>{inventory.totalRecords}</strong> local records in IndexedDB.
              Original local data is preserved — download a JSON backup first, then upload safely in
              idempotent batches.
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

      {/* Synced Devices List */}
      {sync.isSignedIn && sync.devices.length > 0 && (
        <BentoCard tone="neutral" className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Synced Devices</h2>
            <Button size="sm" variant="secondary" onClick={sync.openAccountManager}>
              Manage Clerk Sessions
            </Button>
          </div>
          <ul className="space-y-2.5">
            {sync.devices.map((d) => (
              <li
                key={d.id}
                className="rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {d.platform === 'ios' ? (
                    <Smartphone className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                  ) : (
                    <Laptop className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      {d.name}
                      {d.id === sync.deviceId ? ' (This device)' : ''}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      Cursor #{d.syncCursor} · Last seen {new Date(d.lastSeenAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </BentoCard>
      )}
    </div>
  );
}
