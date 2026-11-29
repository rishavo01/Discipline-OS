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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/primitives';

interface ProfileSettingsViewProps {
  settings: AppSettings;
}

export function ProfileSettingsView({ settings }: ProfileSettingsViewProps) {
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
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Profile &amp; Settings</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Customize targets, routine, appearance, iPhone installation, and encrypted-free JSON backups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            <Globe className="h-3 w-3" />
            {settings.timezone}
          </Badge>
          <Badge tone="emerald">{settings.currency}</Badge>
        </div>
      </header>

      {/* Backup Reminder Banner */}
      {needsBackupReminder && (
        <div className="rounded-2xl border border-[var(--cat-sales)]/30 bg-[var(--cat-sales-soft)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <HardDrive className="h-4 w-4 text-[var(--cat-sales)] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-[var(--text-primary)]">
                {daysSinceBackup === null
                  ? 'Export your first local backup'
                  : `Last backup was ${daysSinceBackup} days ago`}
              </p>
              <p className="text-[var(--text-secondary)] mt-0.5">
                All data lives privately in IndexedDB on this device. Clearing Safari website data
                or uninstalling the PWA deletes local storage — export JSON weekly to stay safe.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" />
            Backup now
          </Button>
        </div>
      )}

      {/* Theme Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent>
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
                    'flex items-center justify-center gap-2 h-11 rounded-xl border text-sm font-medium transition-colors',
                    selected
                      ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Personal Profile, Challenge & Daily Targets */}
      <Card>
        <CardHeader>
          <CardTitle>Challenge &amp; Daily Targets</CardTitle>
          {saveMessage && (
            <span className="text-xs font-medium text-[var(--accent-primary)] flex items-center gap-1">
              <Check className="h-3.5 w-3.5" />
              {saveMessage}
            </span>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveGeneral} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <Label htmlFor="set-name">Your name (greeting)</Label>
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-hairline)]">
              {/* Standard Day Targets */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Standard Day Targets</h3>
                  <p className="text-xs text-[var(--text-tertiary)]">
                    Full daily commitment across all five pillars.
                  </p>
                </div>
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

              {/* Minimum Day Targets */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Minimum Day Targets</h3>
                  <p className="text-xs text-[var(--text-tertiary)]">
                    Low-energy floor that keeps your consistency streak alive.
                  </p>
                </div>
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
        </CardContent>
      </Card>

      {/* Configurable Daily Routine */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Routine Blueprint</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y divide-[var(--border-hairline)]">
            {settings.dailyRoutine.map((item) => {
              const meta = CATEGORY_META[item.category];
              return (
                <li
                  key={item.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-semibold tabular-nums text-[var(--text-tertiary)] w-12 shrink-0">
                      {item.time}
                    </span>
                    <span className="text-sm font-medium truncate">{item.title}</span>
                    <Badge tone={item.category} className="hidden sm:inline-flex">
                      {meta.shortLabel}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove routine item ${item.title}`}
                    onClick={() => handleDeleteRoutine(item.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>

          <form
            onSubmit={handleAddRoutine}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-[var(--border-hairline)]"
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
        </CardContent>
      </Card>

      {/* Data Backup, Restore & Reset */}
      <Card>
        <CardHeader>
          <CardTitle>Data Backup, Restore &amp; Storage</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Discipline OS runs 100% local-first in IndexedDB without a backend or account. Note
            that browser storage can be evicted if Safari website data is cleared or on very low
            device storage. Export a JSON snapshot regularly (voice recordings remain device-local
            to keep backup files lightweight).
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button onClick={handleExportJson}>
              <Download className="h-4 w-4" />
              Export JSON backup
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="sr-only"
              id="import-json-input"
            />
            <Button
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Restore from JSON
            </Button>

            <Button
              variant="destructive"
              onClick={() => setResetDialogOpen(true)}
              className="sm:ml-auto"
            >
              <RotateCcw className="h-4 w-4" />
              Reset all data
            </Button>
          </div>

          {backupStatus && (
            <p
              role="status"
              className={cn(
                'text-xs font-medium',
                backupStatus.type === 'ok'
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--cat-discipline)]'
              )}
            >
              {backupStatus.message}
            </p>
          )}
        </CardContent>
      </Card>

      {/* iPhone Safari PWA Installation Instructions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" />
            Install Discipline OS on iPhone (No App Store)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <ol className="list-decimal pl-4 space-y-2 text-[var(--text-primary)]">
            <li>
              Open Discipline OS in <strong>Safari</strong> on your iPhone (HTTPS deployment such as
              Vercel, Cloudflare Pages, or Netlify).
            </li>
            <li>
              Tap the <strong>Share</strong> icon (
              <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom" />) in the bottom
              Safari toolbar.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>, confirm the name{' '}
              <strong>Discipline OS</strong>, and tap <strong>Add</strong>.
            </li>
            <li>
              Launch Discipline OS from your Home Screen. It opens full-screen without Safari
              chrome, respects iPhone safe areas, and works offline once cached.
            </li>
          </ol>
        </CardContent>
      </Card>

      {/* Reset Confirmation Modal */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent
          title="Reset all local data?"
          description="This permanently erases your tasks, logs, CRM leads, voice notes, and reflections on this device."
        >
          <div className="space-y-4">
            <div className="rounded-xl bg-[var(--cat-discipline-soft)] border border-[var(--cat-discipline)]/25 p-3 text-xs text-[var(--cat-discipline)] flex items-start gap-2">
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
        </DialogContent>
      </Dialog>
    </div>
  );
}
