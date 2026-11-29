import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Globe,
  HardDrive,
  Laptop,
  Moon,
  Plus,
  RotateCcw,
  Share,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  ChallengeLength,
  GrowthCategory,
  ThemePreference,
} from '@/types/domain';
import { db, exportAllData, importAllData, resetAllData } from '@/db/database';
import { ALL_CATEGORIES, CATEGORY_META, cn, createId } from '@/lib/utils';
import { BentoCard } from '@/components/premium/BentoCard';
import { BottomSheet } from '@/components/premium/BottomSheet';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/primitives';

import type { CloudSyncController } from '@/hooks/useCloudSync';
import { CloudSyncPanel } from '@/features/sync/CloudSyncPanel';

interface ProfileSettingsViewProps {
  settings: AppSettings;
  sync?: CloudSyncController;
}

export function ProfileSettingsView({ settings, sync }: ProfileSettingsViewProps) {
  const [userName, setUserName] = useState(settings.userName);
  const [challengeStartDate, setChallengeStartDate] = useState(settings.challengeStartDate);
  const [challengeLength, setChallengeLength] = useState<ChallengeLength>(
    settings.challengeLength
  );
  const [ieltsExamDate, setIeltsExamDate] = useState(settings.ieltsExamDate);
  const [englishWeeklyGoal, setEnglishWeeklyGoal] = useState(
    String(settings.englishWeeklyGoalMinutes)
  );
  const [stdTargets, setStdTargets] = useState(settings.dailyTargets.standard);
  const [minTargets, setMinTargets] = useState(settings.dailyTargets.minimum);

  const [newRoutineTime, setNewRoutineTime] = useState('07:30');
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineCat, setNewRoutineCat] = useState<GrowthCategory>('body');

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mountedAtMs] = useState(() => Date.now());

  const daysSinceBackup = settings.lastBackupAt
    ? Math.floor((mountedAtMs - new Date(settings.lastBackupAt).getTime()) / 86_400_000)
    : null;

  const needsBackupReminder = daysSinceBackup === null || daysSinceBackup >= 7;

  const updateTheme = async (theme: ThemePreference) => {
    await db.settings.update('app-settings', { theme });
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.settings.update('app-settings', {
      userName: userName.trim(),
      challengeStartDate,
      challengeLength,
      ieltsExamDate,
      englishWeeklyGoalMinutes: Math.max(30, Number(englishWeeklyGoal) || 420),
      dailyTargets: {
        standard: {
          fitnessMinutes: Math.max(1, Number(stdTargets.fitnessMinutes) || 30),
          englishMinutes: Math.max(1, Number(stdTargets.englishMinutes) || 60),
          codingMinutes: Math.max(1, Number(stdTargets.codingMinutes) || 60),
          salesContacts: Math.max(1, Number(stdTargets.salesContacts) || 3),
          screenTimeLimitMinutes: Math.max(0, Number(stdTargets.screenTimeLimitMinutes) || 30),
        },
        minimum: {
          fitnessMinutes: Math.max(1, Number(minTargets.fitnessMinutes) || 5),
          englishMinutes: Math.max(1, Number(minTargets.englishMinutes) || 10),
          codingMinutes: Math.max(1, Number(minTargets.codingMinutes) || 10),
          salesContacts: Math.max(1, Number(minTargets.salesContacts) || 1),
          screenTimeLimitMinutes: Math.max(0, Number(minTargets.screenTimeLimitMinutes) || 45),
        },
      },
    });
    setSaveMessage('Settings saved locally.');
    window.setTimeout(() => setSaveMessage(null), 2500);
  };

  const handleAddRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineTitle.trim()) return;
    const next = [
      ...settings.dailyRoutine,
      {
        id: createId('rt'),
        time: newRoutineTime,
        title: newRoutineTitle.trim(),
        category: newRoutineCat,
      },
    ].sort((a, b) => a.time.localeCompare(b.time));
    await db.settings.update('app-settings', { dailyRoutine: next });
    setNewRoutineTitle('');
  };

  const handleDeleteRoutine = async (id: string) => {
    await db.settings.update('app-settings', {
      dailyRoutine: settings.dailyRoutine.filter((r) => r.id !== id),
    });
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportAllData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `discipline-os-backup-${payload.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupStatus({ type: 'ok', message: 'JSON backup downloaded successfully.' });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Export failed.',
      });
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      await importAllData(parsed);
      setBackupStatus({
        type: 'ok',
        message: 'Backup restored cleanly. All local tables updated.',
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not import JSON file.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetConfirm = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    await resetAllData();
    setResetConfirmText('');
    setResetDialogOpen(false);
    setBackupStatus({ type: 'ok', message: 'All local data reset to clean defaults.' });
  };

  return (
    <div className="space-y-6">
      {/* Expressive Profile Hero Banner */}
      <BentoCard tone="neutral" className="p-6 rounded-[32px]">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <div className="h-20 w-20 rounded-full overflow-hidden ring-2 ring-[var(--accent-primary)] bg-[#1B1B1B] shrink-0">
              <img
                src={sync?.user?.avatarUrl || '/illustrations/profile-avatar.jpg'}
                alt="Your profile avatar"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h1 className="font-display text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] leading-tight">
                {sync?.user?.displayName || settings.userName || 'Profile & Settings'}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {sync?.user?.email
                  ? `${sync.user.email} · ${settings.challengeLength}-day system`
                  : `Discipline OS · ${settings.challengeLength}-day personal operating system`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge tone="neutral">
              <Globe className="h-3 w-3" />
              {settings.timezone}
            </Badge>
            <Badge tone="emerald">{settings.currency}</Badge>
          </div>
        </div>
      </BentoCard>

      {/* Cloud Sync, Auth, Devices & Existing Data Migration */}
      {sync && <CloudSyncPanel sync={sync} />}

      {/* Backup Reminder */}
      {needsBackupReminder && (
        <BentoCard tone="sales" className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <HardDrive className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-display text-sm font-bold">
                {daysSinceBackup === null
                  ? 'Export your first local backup'
                  : `Last backup was ${daysSinceBackup} days ago`}
              </p>
              <p className="opacity-80 mt-0.5">
                Your data is stored privately in browser IndexedDB. Export a weekly JSON snapshot so
                clearing Safari data never loses your history.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" />
            Backup now
          </Button>
        </BentoCard>
      )}

      {/* Appearance Theme Switcher */}
      <BentoCard tone="neutral" className="p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-extrabold">Visual Theme</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Dark mode uses neon-lime obsidian surfaces. Light mode uses pastel bento cards.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Laptop },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateTheme(opt.id)}
                className={cn(
                  'flex items-center justify-center gap-2 h-12 rounded-2xl border text-sm font-bold transition-colors',
                  selected
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon className="h-4 w-4" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </BentoCard>

      {/* Targets & Challenge Config */}
      <BentoCard tone="neutral" className="p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-extrabold">Challenge &amp; Daily Targets</h2>
          {saveMessage && (
            <span className="text-xs font-bold text-[var(--accent-primary)] flex items-center gap-1">
              <Check className="h-3.5 w-3.5" />
              {saveMessage}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveGeneral} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="set-name">Your name</Label>
              <Input
                id="set-name"
                placeholder="Optional"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="set-start">Challenge start date</Label>
              <Input
                id="set-start"
                type="date"
                value={challengeStartDate}
                onChange={(e) => setChallengeStartDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="set-len">Challenge length</Label>
              <Select
                id="set-len"
                value={String(challengeLength)}
                onChange={(e) =>
                  setChallengeLength(Number(e.target.value) as ChallengeLength)
                }
              >
                <option value="7">7-day sprint</option>
                <option value="30">30-day challenge</option>
                <option value="90">90-day transformation</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="set-ielts">IELTS exam date</Label>
              <Input
                id="set-ielts"
                type="date"
                value={ieltsExamDate}
                onChange={(e) => setIeltsExamDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-[var(--border-hairline)]">
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold">Standard Day Targets</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label htmlFor="std-fit">Fitness (min)</Label>
                  <Input
                    id="std-fit"
                    type="number"
                    min={1}
                    value={stdTargets.fitnessMinutes}
                    onChange={(e) =>
                      setStdTargets({ ...stdTargets, fitnessMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="std-eng">English (min)</Label>
                  <Input
                    id="std-eng"
                    type="number"
                    min={1}
                    value={stdTargets.englishMinutes}
                    onChange={(e) =>
                      setStdTargets({ ...stdTargets, englishMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="std-cod">Coding (min)</Label>
                  <Input
                    id="std-cod"
                    type="number"
                    min={1}
                    value={stdTargets.codingMinutes}
                    onChange={(e) =>
                      setStdTargets({ ...stdTargets, codingMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="std-sales">Sales contacts</Label>
                  <Input
                    id="std-sales"
                    type="number"
                    min={1}
                    value={stdTargets.salesContacts}
                    onChange={(e) =>
                      setStdTargets({ ...stdTargets, salesContacts: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="std-reels">Reels screen-time limit (min)</Label>
                  <Input
                    id="std-reels"
                    type="number"
                    min={0}
                    value={stdTargets.screenTimeLimitMinutes}
                    onChange={(e) =>
                      setStdTargets({
                        ...stdTargets,
                        screenTimeLimitMinutes: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-base font-bold">Minimum Day Targets</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label htmlFor="min-fit">Fitness (min)</Label>
                  <Input
                    id="min-fit"
                    type="number"
                    min={1}
                    value={minTargets.fitnessMinutes}
                    onChange={(e) =>
                      setMinTargets({ ...minTargets, fitnessMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="min-eng">English (min)</Label>
                  <Input
                    id="min-eng"
                    type="number"
                    min={1}
                    value={minTargets.englishMinutes}
                    onChange={(e) =>
                      setMinTargets({ ...minTargets, englishMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="min-cod">Coding (min)</Label>
                  <Input
                    id="min-cod"
                    type="number"
                    min={1}
                    value={minTargets.codingMinutes}
                    onChange={(e) =>
                      setMinTargets({ ...minTargets, codingMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="min-sales">Sales contacts</Label>
                  <Input
                    id="min-sales"
                    type="number"
                    min={1}
                    value={minTargets.salesContacts}
                    onChange={(e) =>
                      setMinTargets({ ...minTargets, salesContacts: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="eng-weekly">Weekly English study goal (min)</Label>
                  <Input
                    id="eng-weekly"
                    type="number"
                    min={30}
                    value={englishWeeklyGoal}
                    onChange={(e) => setEnglishWeeklyGoal(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit">Save targets &amp; preferences</Button>
          </div>
        </form>
      </BentoCard>

      {/* Daily Routine */}
      <BentoCard tone="neutral" className="p-6 space-y-4">
        <h2 className="font-display text-xl font-extrabold">Daily Routine Blueprint</h2>
        <ul className="space-y-2">
          {settings.dailyRoutine.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl bg-[var(--bg-surface-elevated)] px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-display text-xs font-extrabold tabular-nums text-[var(--accent-primary)] w-12 shrink-0">
                  {item.time}
                </span>
                <span className="text-sm font-semibold truncate">{item.title}</span>
              </div>
              <button
                type="button"
                aria-label={`Remove routine item ${item.title}`}
                onClick={() => handleDeleteRoutine(item.id)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--cat-discipline)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>

        <form
          onSubmit={handleAddRoutine}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2"
        >
          <Input
            type="time"
            aria-label="Routine time"
            value={newRoutineTime}
            onChange={(e) => setNewRoutineTime(e.target.value)}
            className="sm:col-span-3"
          />
          <Input
            placeholder="Routine block title..."
            value={newRoutineTitle}
            onChange={(e) => setNewRoutineTitle(e.target.value)}
            className="sm:col-span-5"
          />
          <Select
            aria-label="Routine category"
            value={newRoutineCat}
            onChange={(e) => setNewRoutineCat(e.target.value as GrowthCategory)}
            className="sm:col-span-2"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].shortLabel}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary" className="sm:col-span-2">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </BentoCard>

      {/* Data Backup + iPhone Install */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <BentoCard tone="neutral" className="p-6 space-y-4">
          <h2 className="font-display text-xl font-extrabold">Backup &amp; Restore</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            100% local-first in IndexedDB. Export JSON backups regularly before clearing Safari
            storage or switching devices.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button onClick={handleExportJson}>
              <Download className="h-4 w-4" />
              Export JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="sr-only"
              id="import-json-input"
            />
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Restore JSON
            </Button>
            <Button variant="destructive" onClick={() => setResetDialogOpen(true)}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          </div>
          {backupStatus && (
            <p
              role="status"
              className={cn(
                'text-xs font-bold',
                backupStatus.type === 'ok'
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--cat-discipline)]'
              )}
            >
              {backupStatus.message}
            </p>
          )}
        </BentoCard>

        <BentoCard tone="english" className="p-6 space-y-3">
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            Install on iPhone
          </h2>
          <ol className="list-decimal pl-4 space-y-1.5 text-xs leading-relaxed">
            <li>Open your HTTPS Discipline OS URL in iPhone Safari.</li>
            <li>
              Tap the <strong>Share</strong> button (
              <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom" />) in Safari.
            </li>
            <li>
              Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
            </li>
            <li>Launch full-screen with offline support and zero App Store needed.</li>
          </ol>
        </BentoCard>
      </div>

      {/* Reset Confirmation Bottom Sheet */}
      <BottomSheet
        open={resetDialogOpen}
        onOpenChange={setResetDialogOpen}
        title="Reset all local data?"
        description="This permanently erases tasks, logs, CRM leads, voice notes, and journal reflections on this device."
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[var(--cat-discipline-soft)] p-3.5 text-xs text-[var(--cat-discipline)] flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Export a JSON backup first if you might want this history later.</span>
          </div>
          <div>
            <Label htmlFor="reset-confirm">Type RESET to confirm</Label>
            <Input
              id="reset-confirm"
              placeholder="RESET"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResetDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={handleResetConfirm}
            >
              Erase &amp; Reset
            </Button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
