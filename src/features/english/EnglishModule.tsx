import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CalendarClock,
  Check,
  Mic,
  Plus,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AppSettings,
  EnglishLog,
  EnglishSkill,
  IeltsMockTest,
  VocabularyItem,
  VoiceRecording,
} from '@/types/domain';
import { db } from '@/db/database';
import { daysBetween, formatShortDate, getLastNDays } from '@/lib/dates';
import { SPEAKING_CHALLENGES } from '@/lib/presets';
import { cn, createId, formatMinutes, roundIeltsBand } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface EnglishModuleProps {
  today: string;
  settings: AppSettings;
  englishLogs: EnglishLog[];
  vocabulary: VocabularyItem[];
  ieltsMocks: IeltsMockTest[];
}

const SKILLS: { id: EnglishSkill; label: string }[] = [
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'writing', label: 'Writing' },
  { id: 'speaking', label: 'Speaking' },
  { id: 'saas_pitch', label: 'MeroPharma Pitch' },
];

export function EnglishModule({
  today,
  settings,
  englishLogs,
  vocabulary,
  ieltsMocks,
}: EnglishModuleProps) {
  const voiceRecordingsQuery = useLiveQuery(() => db.voiceRecordings.toArray(), []);

  const [skill, setSkill] = useState<EnglishSkill>('speaking');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');

  // Vocabulary state
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');

  // Mock test state
  const [mockL, setMockL] = useState('7.0');
  const [mockR, setMockR] = useState('7.0');
  const [mockW, setMockW] = useState('6.5');
  const [mockS, setMockS] = useState('7.0');
  const [mockNotes, setMockNotes] = useState('');

  // Speaking challenge & voice recording
  const [selectedPromptId, setSelectedPromptId] = useState(SPEAKING_CHALLENGES[0].id);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [playingUrl, setPlayingUrl] = useState<{ id: string; url: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (playingUrl) URL.revokeObjectURL(playingUrl.url);
    };
  }, [playingUrl]);

  const selectedPrompt =
    SPEAKING_CHALLENGES.find((p) => p.id === selectedPromptId) ?? SPEAKING_CHALLENGES[0];

  const daysToExam = daysBetween(today, settings.ieltsExamDate);

  const last7Set = useMemo(() => new Set(getLastNDays(today, 7)), [today]);
  const weeklyMinutes = useMemo(
    () =>
      englishLogs
        .filter((l) => last7Set.has(l.date))
        .reduce((acc, l) => acc + l.durationMinutes, 0),
    [englishLogs, last7Set]
  );

  const speakingTotalMinutes = useMemo(
    () =>
      englishLogs
        .filter((l) => l.skill === 'speaking' || l.skill === 'saas_pitch')
        .reduce((acc, l) => acc + l.durationMinutes, 0),
    [englishLogs]
  );

  const weeklyGoalPct = Math.min(
    100,
    Math.round((weeklyMinutes / Math.max(1, settings.englishWeeklyGoalMinutes)) * 100)
  );

  const latestMock = useMemo(() => {
    const sorted = [...ieltsMocks].sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0] ?? null;
  }, [ieltsMocks]);

  const handleLogPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Number(durationMinutes) || 0);
    await db.englishLogs.put({
      id: createId('eng'),
      date: today,
      skill,
      durationMinutes: mins,
      topic: topic.trim() || SKILLS.find((s) => s.id === skill)?.label || 'Practice',
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });
    setTopic('');
    setNotes('');
  };

  const handleAddVocab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !meaning.trim()) return;
    await db.vocabulary.put({
      id: createId('vocab'),
      date: today,
      word: word.trim(),
      meaning: meaning.trim(),
      example: example.trim(),
      mastered: false,
      createdAt: new Date().toISOString(),
    });
    setWord('');
    setMeaning('');
    setExample('');
  };

  const handleAddMock = async (e: React.FormEvent) => {
    e.preventDefault();
    const l = Math.min(9, Math.max(0, Number(mockL) || 0));
    const r = Math.min(9, Math.max(0, Number(mockR) || 0));
    const w = Math.min(9, Math.max(0, Number(mockW) || 0));
    const s = Math.min(9, Math.max(0, Number(mockS) || 0));
    const overall = roundIeltsBand((l + r + w + s) / 4);

    await db.ieltsMocks.put({
      id: createId('mock'),
      date: today,
      listening: l,
      reading: r,
      writing: w,
      speaking: s,
      overall,
      notes: mockNotes.trim(),
      createdAt: new Date().toISOString(),
    });
    setMockNotes('');
  };

  const startRecording = async () => {
    setRecordingError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecordingError(
        'Audio recording is not supported in this browser context. You can still time and log your speaking practice.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        await db.voiceRecordings.put({
          id: createId('rec'),
          date: today,
          title: selectedPrompt.title,
          prompt: selectedPrompt.prompt,
          durationSeconds: durationSec,
          mimeType: blob.type,
          audioBlob: blob,
          createdAt: new Date().toISOString(),
        });

        // Also log speaking practice minutes automatically
        await db.englishLogs.put({
          id: createId('eng'),
          date: today,
          skill: selectedPrompt.type === 'saas_pitch' ? 'saas_pitch' : 'speaking',
          durationMinutes: Math.max(1, Math.round(durationSec / 60)),
          topic: selectedPrompt.title,
          notes: `Voice recording saved (${durationSec}s)`,
          createdAt: new Date().toISOString(),
        });
      };

      recordStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
      mediaRecorderRef.current = recorder;

      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch {
      setRecordingError('Microphone permission denied or unavailable.');
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const playRecording = (rec: VoiceRecording) => {
    if (playingUrl) {
      URL.revokeObjectURL(playingUrl.url);
    }
    const url = URL.createObjectURL(rec.audioBlob);
    setPlayingUrl({ id: rec.id, url });
  };

  const sortedRecordings = useMemo(
    () => [...(voiceRecordingsQuery ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [voiceRecordingsQuery]
  );

  const sortedVocab = useMemo(
    () => [...vocabulary].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [vocabulary]
  );

  const recentLogs = useMemo(
    () => [...englishLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10),
    [englishLogs]
  );

  return (
    <div className="space-y-5">
      {/* IELTS Countdown + Weekly Goal Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <CalendarClock className="h-3.5 w-3.5 text-[var(--cat-english)]" />
              IELTS Countdown
            </span>
            <Badge tone="english">Target 7.0–7.5</Badge>
          </div>
          <p className="text-2xl font-semibold tabular-nums">
            {daysToExam >= 0 ? `${daysToExam} days` : 'Exam date passed'}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <label htmlFor="ielts-date-inline" className="text-[11px] text-[var(--text-tertiary)] shrink-0">
              Exam date:
            </label>
            <input
              id="ielts-date-inline"
              type="date"
              value={settings.ieltsExamDate}
              onChange={(e) => {
                if (e.target.value) {
                  void db.settings.update('app-settings', { ieltsExamDate: e.target.value });
                }
              }}
              className="text-xs bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] rounded-lg px-2 py-1"
            />
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Weekly study goal</span>
            <span className="tabular-nums">{weeklyGoalPct}%</span>
          </div>
          <p className="text-2xl font-semibold tabular-nums">
            {formatMinutes(weeklyMinutes)}
            <span className="text-xs font-normal text-[var(--text-tertiary)]">
              {' '}
              / {formatMinutes(settings.englishWeeklyGoalMinutes)}
            </span>
          </p>
          <div className="h-1.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--cat-english)] origin-left transition-[transform] duration-300"
              style={{ transform: `scaleX(${weeklyGoalPct / 100})` }}
            />
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between gap-2">
          <span className="text-xs text-[var(--text-secondary)]">
            Latest Mock · Speaking Time
          </span>
          <p className="text-2xl font-semibold tabular-nums">
            {latestMock ? `Band ${latestMock.overall.toFixed(1)}` : 'No mock yet'}
          </p>
          <p className="text-xs text-[var(--text-tertiary)] tabular-nums">
            Total speaking logged: {formatMinutes(speakingTotalMinutes)}
          </p>
        </Card>
      </div>

      {/* Practice Logger + Speaking Challenge / SaaS Pitch Recorder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Log IELTS &amp; Speaking Practice</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogPractice} className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {SKILLS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSkill(s.id)}
                    className={cn(
                      'px-3 h-9 rounded-xl border text-xs font-medium transition-colors',
                      skill === s.id
                        ? 'bg-[var(--cat-english-soft)] border-[var(--cat-english)]/40 text-[var(--cat-english)]'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="eng-min">Minutes</Label>
                  <Input
                    id="eng-min"
                    type="number"
                    min={1}
                    max={360}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="eng-topic">Topic / Passage / Prompt</Label>
                  <Input
                    id="eng-topic"
                    placeholder="e.g., Cambridge 18 Test 2 or MeroPharma Demo"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="eng-notes">Mistakes noticed / improvements</Label>
                <Textarea
                  id="eng-notes"
                  className="min-h-[68px]"
                  placeholder="Pronunciation, filler words, essay structure, vocabulary..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button type="submit">
                <Plus className="h-4 w-4" />
                Save Practice Session
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Daily Speaking Challenges & MeroPharma Pitch Studio */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Speaking &amp; MeroPharma Pitch Lab</CardTitle>
            <Badge tone="english">Local Audio</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="speaking-prompt">Choose challenge prompt</Label>
              <Select
                id="speaking-prompt"
                value={selectedPromptId}
                onChange={(e) => setSelectedPromptId(e.target.value)}
              >
                {SPEAKING_CHALLENGES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.type === 'saas_pitch' ? '[MeroPharma Pitch] ' : '[IELTS] '}
                    {p.title}
                  </option>
                ))}
              </Select>
            </div>

            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--cat-english)]">
                  {selectedPrompt.title}
                </p>
                <span className="text-[11px] text-[var(--text-tertiary)] tabular-nums">
                  Target {selectedPrompt.targetSeconds}s
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                {selectedPrompt.prompt}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isRecording ? (
                <Button variant="destructive" onClick={stopRecording}>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop &amp; Save ({recordingSeconds}s)
                </Button>
              ) : (
                <Button onClick={startRecording}>
                  <Mic className="h-4 w-4" />
                  Record voice take
                </Button>
              )}
              <span className="text-xs text-[var(--text-tertiary)]">
                Saved privately in IndexedDB for playback.
              </span>
            </div>

            {recordingError && (
              <p className="text-xs text-[var(--cat-discipline)]">{recordingError}</p>
            )}

            {playingUrl && (
              <div className="rounded-xl bg-[var(--bg-surface-elevated)] p-2.5">
                <audio controls src={playingUrl.url} className="w-full h-9" />
              </div>
            )}

            {sortedRecordings.length > 0 && (
              <ul className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                {sortedRecordings.slice(0, 4).map((rec) => (
                  <li
                    key={rec.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => playRecording(rec)}
                      className="flex items-center gap-2 min-w-0 text-left hover:text-[var(--cat-english)] transition-colors"
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--cat-english)]" />
                      <span className="truncate font-medium">{rec.title}</span>
                      <span className="text-[var(--text-tertiary)] tabular-nums shrink-0">
                        {rec.durationSeconds}s
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete recording ${rec.title}`}
                      onClick={() => db.voiceRecordings.delete(rec.id)}
                      className="text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)] p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daily Vocabulary + IELTS Mock Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Daily Vocabulary Bank</CardTitle>
            <Badge tone="neutral">
              {vocabulary.filter((v) => v.mastered).length}/{vocabulary.length} mastered
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddVocab} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Input
                placeholder="Word / phrase"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                required
              />
              <Input
                placeholder="Clear meaning"
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Input
                  placeholder="Example sentence"
                  value={example}
                  onChange={(e) => setExample(e.target.value)}
                />
                <Button type="submit" size="icon" aria-label="Add vocabulary">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>

            {sortedVocab.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No vocabulary saved yet"
                description="Add 3–5 practical IELTS and SaaS communication phrases daily."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {sortedVocab.slice(0, 12).map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{item.word}</span>
                        {item.mastered && <Badge tone="emerald">Mastered</Badge>}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">{item.meaning}</p>
                      {item.example && (
                        <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                          &ldquo;{item.example}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          db.vocabulary.update(item.id, { mastered: !item.mastered })
                        }
                        aria-label={`Toggle mastered for ${item.word}`}
                        className={cn(
                          'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
                          item.mastered
                            ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                            : 'text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-elevated)]'
                        )}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => db.vocabulary.delete(item.id)}
                        aria-label={`Delete ${item.word}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>IELTS Mock Test Scores</CardTitle>
            <Badge tone="english">{ieltsMocks.length} tests</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddMock} className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <Label htmlFor="m-l">L</Label>
                  <Input
                    id="m-l"
                    type="number"
                    step="0.5"
                    min={0}
                    max={9}
                    value={mockL}
                    onChange={(e) => setMockL(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="m-r">R</Label>
                  <Input
                    id="m-r"
                    type="number"
                    step="0.5"
                    min={0}
                    max={9}
                    value={mockR}
                    onChange={(e) => setMockR(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="m-w">W</Label>
                  <Input
                    id="m-w"
                    type="number"
                    step="0.5"
                    min={0}
                    max={9}
                    value={mockW}
                    onChange={(e) => setMockW(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="m-s">S</Label>
                  <Input
                    id="m-s"
                    type="number"
                    step="0.5"
                    min={0}
                    max={9}
                    value={mockS}
                    onChange={(e) => setMockS(e.target.value)}
                  />
                </div>
              </div>
              <Input
                placeholder="Test source / weak area notes..."
                value={mockNotes}
                onChange={(e) => setMockNotes(e.target.value)}
              />
              <Button type="submit" variant="secondary" className="w-full">
                Log Mock Score (Overall{' '}
                {roundIeltsBand(
                  ((Number(mockL) || 0) +
                    (Number(mockR) || 0) +
                    (Number(mockW) || 0) +
                    (Number(mockS) || 0)) /
                    4
                ).toFixed(1)}
                )
              </Button>
            </form>

            {ieltsMocks.length > 0 && (
              <ul className="divide-y divide-[var(--border-hairline)] pt-2">
                {[...ieltsMocks]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 6)
                  .map((m) => (
                    <li key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--text-primary)] tabular-nums">
                          Band {m.overall.toFixed(1)}
                          <span className="font-normal text-[var(--text-tertiary)]">
                            {' '}
                            · L {m.listening} · R {m.reading} · W {m.writing} · S {m.speaking}
                          </span>
                        </p>
                        {m.notes && (
                          <p className="text-[var(--text-secondary)] mt-0.5">{m.notes}</p>
                        )}
                      </div>
                      <span className="text-[var(--text-tertiary)] tabular-nums shrink-0">
                        {formatShortDate(m.date)}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent English Practice */}
      {recentLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent English Practice</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {recentLogs.map((log) => (
                <li key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="english">
                        {SKILLS.find((s) => s.id === log.skill)?.label ?? log.skill}
                      </Badge>
                      <span className="text-sm font-medium truncate">{log.topic}</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                      {formatShortDate(log.date)} · {log.durationMinutes} min
                      {log.notes ? ` · ${log.notes}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${log.topic}`}
                    onClick={() => db.englishLogs.delete(log.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
