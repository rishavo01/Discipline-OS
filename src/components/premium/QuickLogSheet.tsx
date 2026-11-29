import { useState } from 'react';
import {
  Activity,
  BookMarked,
  BookOpen,
  Briefcase,
  Check,
  Code2,
  Moon,
  Plus,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import type { ActivitySubTab, AppSettings, GrowthCategory } from '@/types/domain';
import { db } from '@/db/database';
import { ALL_CATEGORIES, CATEGORY_META, cn, createId } from '@/lib/utils';
import { BottomSheet } from '@/components/premium/BottomSheet';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';

interface QuickLogSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  settings: AppSettings;
  onStartFocus: (category?: GrowthCategory) => void;
  onOpenModule: (tab: ActivitySubTab) => void;
}

type QuickMode = 'menu' | 'task' | 'body' | 'english' | 'coding' | 'discipline' | 'sleep';

export function QuickLogSheet({
  open,
  onOpenChange,
  today,
  settings,
  onStartFocus,
  onOpenModule,
}: QuickLogSheetProps) {
  const [mode, setMode] = useState<QuickMode>('menu');
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('30');
  const [distanceKm, setDistanceKm] = useState('3.0');
  const [sleepHours, setSleepHours] = useState('7.5');
  const [reelsMinutes, setReelsMinutes] = useState('0');
  const [taskCategory, setTaskCategory] = useState<GrowthCategory>('coding');

  const closeAndReset = () => {
    setMode('menu');
    setTitle('');
    onOpenChange(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();

    if (mode === 'task') {
      if (!title.trim()) return;
      await db.tasks.put({
        id: createId('task'),
        title: title.trim(),
        category: taskCategory,
        date: today,
        completed: false,
        completedAt: null,
        important: true,
        notes: '',
        createdAt: now,
      });
    } else if (mode === 'body') {
      await db.fitnessLogs.put({
        id: createId('fit'),
        date: today,
        type: 'run',
        title: title.trim() || 'Outdoor Run / Workout',
        durationMinutes: Math.max(1, Number(minutes) || 30),
        distanceKm: Math.max(0, Number(distanceKm) || 0),
        exercisesCompleted: [],
        notes: '',
        createdAt: now,
      });
    } else if (mode === 'english') {
      await db.englishLogs.put({
        id: createId('eng'),
        date: today,
        skill: 'speaking',
        durationMinutes: Math.max(1, Number(minutes) || 30),
        topic: title.trim() || 'IELTS Speaking & Pitch Practice',
        notes: '',
        createdAt: now,
      });
    } else if (mode === 'coding') {
      const projects = await db.codingProjects.toArray();
      const projectId =
        projects.find((p) => p.isDefault)?.id ?? projects[0]?.id ?? 'proj_meropharma';
      await db.codingLogs.put({
        id: createId('code'),
        date: today,
        projectId,
        durationMinutes: Math.max(1, Number(minutes) || 60),
        objective: title.trim() || 'MeroPharma deep work sprint',
        featuresCompleted: [],
        bugsResolved: [],
        skillsLearned: [],
        notes: '',
        createdAt: now,
      });
    } else if (mode === 'discipline') {
      const existing = await db.disciplineLogs.get(today);
      await db.disciplineLogs.put({
        id: today,
        date: today,
        reelsMinutes: Math.max(0, Number(reelsMinutes) || 0),
        limitMinutes:
          existing?.limitMinutes ?? settings.dailyTargets.standard.screenTimeLimitMinutes,
        urgesResisted: existing?.urgesResisted ?? 0,
        distractions: existing?.distractions ?? [],
        notes: existing?.notes ?? '',
        updatedAt: now,
      });
    } else if (mode === 'sleep') {
      const existing = await db.bodyMetrics.get(today);
      await db.bodyMetrics.put({
        id: today,
        date: today,
        weightKg: existing?.weightKg ?? null,
        waterMl: existing?.waterMl ?? 0,
        sleepHours: Math.max(0, Math.min(24, Number(sleepHours) || 7.5)),
        notes: existing?.notes ?? '',
        updatedAt: now,
      });
    }

    closeAndReset();
  };

  const quickActions = [
    {
      id: 'body' as const,
      label: 'Body Workout',
      sub: 'Run, walk, home circuit',
      icon: Activity,
      tone: 'bg-[var(--cat-body-soft)] text-[var(--cat-body)]',
    },
    {
      id: 'english' as const,
      label: 'English / IELTS',
      sub: 'Speaking, reading, pitch',
      icon: BookOpen,
      tone: 'bg-[var(--cat-english-soft)] text-[var(--cat-english)]',
    },
    {
      id: 'coding' as const,
      label: 'Coding Sprint',
      sub: 'MeroPharma output',
      icon: Code2,
      tone: 'bg-[var(--cat-coding-soft)] text-[var(--cat-coding)]',
    },
    {
      id: 'discipline' as const,
      label: 'Reels Check-in',
      sub: 'Screen-time log',
      icon: ShieldCheck,
      tone: 'bg-[var(--cat-discipline-soft)] text-[var(--cat-discipline)]',
    },
    {
      id: 'sleep' as const,
      label: 'Log Sleep',
      sub: `Goal ${settings.dailySleepGoalHours}h`,
      icon: Moon,
      tone: 'bg-[var(--cat-sleep-soft)] text-[var(--cat-sleep)]',
    },
    {
      id: 'task' as const,
      label: 'Daily Priority',
      sub: 'Add to Today',
      icon: Plus,
      tone: 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
    },
  ];

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setMode('menu');
        onOpenChange(next);
      }}
      title={mode === 'menu' ? 'Quick Log & Add Habit' : `Log ${mode.charAt(0).toUpperCase() + mode.slice(1)}`}
      description={
        mode === 'menu'
          ? 'Record progress in seconds or jump straight into Focus.'
          : 'Saved instantly to your local IndexedDB.'
      }
    >
      {mode === 'menu' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {quickActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMinutes(item.id === 'coding' ? '60' : '30');
                    setMode(item.id);
                  }}
                  className="text-left rounded-[22px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] p-3.5 hover:border-[var(--border-strong)] transition-colors flex flex-col gap-2"
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-2xl',
                      item.tone
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold">{item.label}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{item.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                closeAndReset();
                onStartFocus('coding');
              }}
            >
              <Timer className="h-3.5 w-3.5" />
              Focus
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                closeAndReset();
                onOpenModule('sales');
              }}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Sales CRM
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                closeAndReset();
                onOpenModule('journal');
              }}
            >
              <BookMarked className="h-3.5 w-3.5" />
              Journal
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {mode === 'task' && (
            <>
              <div>
                <Label htmlFor="ql-task">Task title</Label>
                <Input
                  id="ql-task"
                  required
                  autoFocus
                  placeholder="What must get done today?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ql-cat">Pillar</Label>
                <Select
                  id="ql-cat"
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as GrowthCategory)}
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_META[c].label}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}

          {(mode === 'body' || mode === 'english' || mode === 'coding') && (
            <>
              <div>
                <Label htmlFor="ql-title">
                  {mode === 'coding' ? 'Objective / output' : 'Activity label'}
                </Label>
                <Input
                  id="ql-title"
                  placeholder={
                    mode === 'body'
                      ? 'Morning 5K run'
                      : mode === 'english'
                        ? 'IELTS Speaking Part 2'
                        : 'MeroPharma expiry alert fix'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ql-min">Minutes</Label>
                  <Input
                    id="ql-min"
                    type="number"
                    min={1}
                    max={480}
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                  />
                </div>
                {mode === 'body' && (
                  <div>
                    <Label htmlFor="ql-km">Distance (km)</Label>
                    <Input
                      id="ql-km"
                      type="number"
                      step="0.1"
                      min={0}
                      value={distanceKm}
                      onChange={(e) => setDistanceKm(e.target.value)}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {mode === 'discipline' && (
            <div>
              <Label htmlFor="ql-reels">
                Instagram Reels minutes today (limit{' '}
                {settings.dailyTargets.standard.screenTimeLimitMinutes}m)
              </Label>
              <Input
                id="ql-reels"
                type="number"
                min={0}
                max={600}
                value={reelsMinutes}
                onChange={(e) => setReelsMinutes(e.target.value)}
              />
            </div>
          )}

          {mode === 'sleep' && (
            <div>
              <Label htmlFor="ql-sleep">
                Hours slept last night (goal {settings.dailySleepGoalHours}h)
              </Label>
              <Input
                id="ql-sleep"
                type="number"
                step="0.5"
                min={0}
                max={18}
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <Button variant="ghost" onClick={() => setMode('menu')}>
              Back
            </Button>
            <Button type="submit">
              <Check className="h-4 w-4" />
              Save log
            </Button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
