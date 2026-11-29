import { useMemo } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import type {
  ActivitySubTab,
  AppSettings,
  BodyMetricEntry,
  CodingLog,
  CodingProject,
  DisciplineLog,
  EnglishLog,
  FitnessLog,
  FocusSession,
  IeltsMockTest,
  JournalEntry,
  SalesActivity,
  SalesLead,
  VocabularyItem,
} from '@/types/domain';
import { computeDaySummary, type ActivityDataset } from '@/lib/scoring';
import { IllustrationCard } from '@/components/premium/IllustrationCard';
import { SegmentedControl } from '@/components/premium/SegmentedControl';
import { CATEGORY_ILLUSTRATION } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { BodyModule } from '@/features/body/BodyModule';
import { EnglishModule } from '@/features/english/EnglishModule';
import { CodingModule } from '@/features/coding/CodingModule';
import { SalesModule } from '@/features/sales/SalesModule';
import { DisciplineModule } from '@/features/discipline/DisciplineModule';
import { JournalView } from '@/features/journal/JournalView';

interface ActivityHubProps {
  subTab: ActivitySubTab;
  onSelectSubTab: (tab: ActivitySubTab) => void;
  onBackHome: () => void;
  today: string;
  settings: AppSettings;
  dataset: ActivityDataset;
  fitnessLogs: FitnessLog[];
  bodyMetrics: BodyMetricEntry[];
  englishLogs: EnglishLog[];
  vocabulary: VocabularyItem[];
  ieltsMocks: IeltsMockTest[];
  codingProjects: CodingProject[];
  codingLogs: CodingLog[];
  salesLeads: SalesLead[];
  salesActivities: SalesActivity[];
  disciplineLogs: DisciplineLog[];
  focusSessions: FocusSession[];
  journalEntries: JournalEntry[];
  onStartFocus: (category: 'body' | 'english' | 'coding' | 'sales' | 'discipline') => void;
}

const SUB_TABS: { id: ActivitySubTab; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'english', label: 'English' },
  { id: 'coding', label: 'Coding' },
  { id: 'sales', label: 'Sales' },
  { id: 'discipline', label: 'Discipline' },
  { id: 'journal', label: 'Journal' },
];

export function ActivityHub({
  subTab,
  onSelectSubTab,
  onBackHome,
  today,
  settings,
  dataset,
  fitnessLogs,
  bodyMetrics,
  englishLogs,
  vocabulary,
  ieltsMocks,
  codingProjects,
  codingLogs,
  salesLeads,
  salesActivities,
  disciplineLogs,
  focusSessions,
  journalEntries,
  onStartFocus,
}: ActivityHubProps) {
  const daySummary = useMemo(() => computeDaySummary(today, dataset), [today, dataset]);

  const heroMeta = useMemo(() => {
    switch (subTab) {
      case 'body': {
        const stat = daySummary.categories.body;
        return {
          tone: 'body' as const,
          title: 'Body & Fitness',
          subtitle: stat.isRestDay
            ? 'Today is a protected rest day. Recover well or log light mobility.'
            : 'Outdoor running, brisk walks, and equipment-free home strength.',
          illustrationSrc: CATEGORY_ILLUSTRATION.body,
          illustrationAlt: '3D runner character',
          pct: Math.min(100, Math.round((stat.score / 20) * 100)),
          statValue: `${stat.actual}/${stat.standardTarget}m`,
          statLabel: 'Today',
        };
      }
      case 'english': {
        const stat = daySummary.categories.english;
        return {
          tone: 'english' as const,
          title: 'English & IELTS',
          subtitle: 'Band 7.0–7.5 preparation, vocabulary, voice recordings, and MeroPharma pitch drills.',
          illustrationSrc: CATEGORY_ILLUSTRATION.english,
          illustrationAlt: '3D character speaking with headphones',
          pct: Math.min(100, Math.round((stat.score / 20) * 100)),
          statValue: `${stat.actual}/${stat.standardTarget}m`,
          statLabel: 'Today',
        };
      }
      case 'coding': {
        const stat = daySummary.categories.coding;
        return {
          tone: 'coding' as const,
          title: 'Coding & MeroPharma',
          subtitle: 'Measure shipped features and bugs resolved — finish MeroPharma milestones first.',
          illustrationSrc: CATEGORY_ILLUSTRATION.coding,
          illustrationAlt: '3D developer at laptop',
          pct: Math.min(100, Math.round((stat.score / 20) * 100)),
          statValue: `${stat.actual}/${stat.standardTarget}m`,
          statLabel: 'Deep work',
        };
      }
      case 'sales': {
        const stat = daySummary.categories.sales;
        return {
          tone: 'sales' as const,
          title: 'Sales & Pharmacy CRM',
          subtitle: 'Track pharmacy leads, demos, conversions, and closed deals in NPR.',
          illustrationSrc: CATEGORY_ILLUSTRATION.sales,
          illustrationAlt: '3D founder on sales call',
          pct: Math.min(100, Math.round((stat.score / 20) * 100)),
          statValue: `${stat.actual}/${stat.standardTarget}`,
          statLabel: 'Outreach',
        };
      }
      case 'discipline': {
        const stat = daySummary.categories.discipline;
        return {
          tone: 'discipline' as const,
          title: 'Digital Discipline',
          subtitle: 'Reclaim attention from Instagram Reels with honest daily check-ins and urge tracking.',
          illustrationSrc: CATEGORY_ILLUSTRATION.discipline,
          illustrationAlt: '3D character putting smartphone away',
          pct: Math.min(100, Math.round((stat.score / 20) * 100)),
          statValue: stat.logged ? `${stat.actual}m` : 'Open',
          statLabel: `Max ${stat.standardTarget}m`,
        };
      }
      case 'journal':
        return null;
    }
  }, [subTab, daySummary]);

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to Home"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] leading-tight">
                {subTab === 'journal' ? 'Evening Journal' : 'Growth Pillars'}
              </h1>
            </div>
          </div>

          {subTab !== 'journal' && (
            <Button size="sm" onClick={() => onStartFocus(subTab)}>
              <Play className="h-3.5 w-3.5 fill-current" />
              Focus {subTab}
            </Button>
          )}
        </div>

        <SegmentedControl<ActivitySubTab>
          ariaLabel="Growth modules"
          value={subTab}
          onChange={onSelectSubTab}
          options={SUB_TABS}
        />
      </header>

      {heroMeta && (
        <IllustrationCard
          tone={heroMeta.tone}
          title={heroMeta.title}
          subtitle={heroMeta.subtitle}
          illustrationSrc={heroMeta.illustrationSrc}
          illustrationAlt={heroMeta.illustrationAlt}
          progressPercent={heroMeta.pct}
          statValue={heroMeta.statValue}
          statLabel={heroMeta.statLabel}
        />
      )}

      {subTab === 'body' && (
        <BodyModule
          today={today}
          settings={settings}
          fitnessLogs={fitnessLogs}
          bodyMetrics={bodyMetrics}
        />
      )}
      {subTab === 'english' && (
        <EnglishModule
          today={today}
          settings={settings}
          englishLogs={englishLogs}
          vocabulary={vocabulary}
          ieltsMocks={ieltsMocks}
        />
      )}
      {subTab === 'coding' && (
        <CodingModule
          today={today}
          projects={codingProjects}
          codingLogs={codingLogs}
          onStartCodingTimer={() => onStartFocus('coding')}
        />
      )}
      {subTab === 'sales' && (
        <SalesModule
          today={today}
          settings={settings}
          leads={salesLeads}
          activities={salesActivities}
        />
      )}
      {subTab === 'discipline' && (
        <DisciplineModule
          today={today}
          settings={settings}
          disciplineLogs={disciplineLogs}
          focusSessions={focusSessions}
          onStartFocus={() => onStartFocus('discipline')}
        />
      )}
      {subTab === 'journal' && <JournalView today={today} entries={journalEntries} />}
    </div>
  );
}
