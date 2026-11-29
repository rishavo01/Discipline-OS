import { useMemo, useState } from 'react';
import { BookMarked, Check, Plus, Save } from 'lucide-react';
import type { JournalEntry } from '@/types/domain';
import { db } from '@/db/database';
import { addDays, formatDisplayDate, formatShortDate } from '@/lib/dates';
import { createId } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface JournalViewProps {
  today: string;
  entries: JournalEntry[];
}

function JournalEditor({
  selectedDate,
  today,
  existing,
  onBackToToday,
}: {
  selectedDate: string;
  today: string;
  existing?: JournalEntry;
  onBackToToday: () => void;
}) {
  const [accomplished, setAccomplished] = useState(existing?.accomplished ?? '');
  const [distracted, setDistracted] = useState(existing?.distracted ?? '');
  const [avoided, setAvoided] = useState(existing?.avoided ?? '');
  const [learned, setLearned] = useState(existing?.learned ?? '');
  const [tomorrowPriority, setTomorrowPriority] = useState(existing?.tomorrowPriority ?? '');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [promotedTask, setPromotedTask] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.journalEntries.put({
      id: selectedDate,
      date: selectedDate,
      accomplished: accomplished.trim(),
      distracted: distracted.trim(),
      avoided: avoided.trim(),
      learned: learned.trim(),
      tomorrowPriority: tomorrowPriority.trim(),
      updatedAt: new Date().toISOString(),
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2500);
  };

  const promoteToTomorrowTask = async () => {
    const title = tomorrowPriority.trim();
    if (!title) return;
    await db.tasks.put({
      id: createId('task'),
      title,
      category: 'coding',
      date: addDays(selectedDate, 1),
      completed: false,
      completedAt: null,
      important: true,
      notes: `Promoted from ${selectedDate} evening journal`,
      createdAt: new Date().toISOString(),
    });
    setPromotedTask(true);
  };

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Evening Reflection</CardTitle>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {formatDisplayDate(selectedDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedDate !== today && (
            <Button size="sm" variant="secondary" onClick={onBackToToday}>
              Back to today
            </Button>
          )}
          <Badge tone={existing ? 'emerald' : 'neutral'}>
            {existing ? 'Saved locally' : 'Not written yet'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="j-accomplished">What did I accomplish today?</Label>
            <Textarea
              id="j-accomplished"
              placeholder="Concrete wins across fitness, IELTS, MeroPharma coding, and sales..."
              value={accomplished}
              onChange={(e) => setAccomplished(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="j-distracted">What distracted me?</Label>
            <Textarea
              id="j-distracted"
              placeholder="Reels triggers, notifications, context switching, low-value browsing..."
              value={distracted}
              onChange={(e) => setDistracted(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="j-avoided">What did I avoid doing?</Label>
            <Textarea
              id="j-avoided"
              placeholder="Be honest — cold calls, speaking aloud, hard bug, workout..."
              value={avoided}
              onChange={(e) => setAvoided(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="j-learned">What did I learn?</Label>
            <Textarea
              id="j-learned"
              placeholder="Technical insight, pharmacy customer objection, English phrasing, personal habit..."
              value={learned}
              onChange={(e) => setLearned(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="j-tomorrow">What is tomorrow&apos;s most important task?</Label>
            <Textarea
              id="j-tomorrow"
              className="min-h-[68px]"
              placeholder="One non-negotiable outcome for tomorrow..."
              value={tomorrowPriority}
              onChange={(e) => setTomorrowPriority(e.target.value)}
            />
            {tomorrowPriority.trim() && (
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={promoteToTomorrowTask}
                  disabled={promotedTask}
                >
                  {promotedTask ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Added to tomorrow&apos;s tasks
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      Add as tomorrow&apos;s important task
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            {savedFeedback && (
              <span className="text-xs font-medium text-[var(--accent-primary)] flex items-center gap-1">
                <Check className="h-3.5 w-3.5" />
                Reflection saved
              </span>
            )}
            <Button type="submit">
              <Save className="h-4 w-4" />
              Save reflection
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function JournalView({ today, entries }: JournalViewProps) {
  const [selectedDate, setSelectedDate] = useState(today);
  const existing = useMemo(
    () => entries.find((e) => e.date === selectedDate),
    [entries, selectedDate]
  );

  const pastEntries = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries]
  );

  return (
    <div className="space-y-5">
      <JournalEditor
        key={`${selectedDate}-${existing?.updatedAt ?? 'empty'}`}
        selectedDate={selectedDate}
        today={today}
        existing={existing}
        onBackToToday={() => setSelectedDate(today)}
      />

      <Card>
        <CardHeader>
          <CardTitle>Past Reflections</CardTitle>
          <Badge tone="neutral">{pastEntries.length} entries</Badge>
        </CardHeader>
        <CardContent>
          {pastEntries.length === 0 ? (
            <EmptyState
              icon={<BookMarked className="h-5 w-5" />}
              title="No reflections saved yet"
              description="Write your first evening check-in above. Reviewing weekly patterns reveals what consistently drives or derails execution."
            />
          ) : (
            <ul className="space-y-3">
              {pastEntries.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(entry.date)}
                    className="w-full text-left rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-4 hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {formatDisplayDate(entry.date)}
                      </span>
                      <span className="text-xs text-[var(--text-tertiary)] tabular-nums">
                        {formatShortDate(entry.date)}
                      </span>
                    </div>
                    {entry.accomplished && (
                      <p className="mt-1.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                        <span className="font-medium text-[var(--text-primary)]">Wins: </span>
                        {entry.accomplished}
                      </p>
                    )}
                    {entry.tomorrowPriority && (
                      <p className="mt-1 text-xs text-[var(--accent-primary)] line-clamp-1">
                        Next priority: {entry.tomorrowPriority}
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
