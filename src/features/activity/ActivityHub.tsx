import { BookMarked } from 'lucide-react';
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
import { CATEGORY_META, cn } from '@/lib/utils';
import { CategoryIcon } from '@/components/visuals/CategoryIcon';
import { BodyModule } from '@/features/body/BodyModule';
import { EnglishModule } from '@/features/english/EnglishModule';
import { CodingModule } from '@/features/coding/CodingModule';
import { SalesModule } from '@/features/sales/SalesModule';
import { DisciplineModule } from '@/features/discipline/DisciplineModule';
import { JournalView } from '@/features/journal/JournalView';

interface ActivityHubProps {
  subTab: ActivitySubTab;
  onSelectSubTab: (tab: ActivitySubTab) => void;
  today: string;
  settings: AppSettings;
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
  onStartFocus: (category: 'coding' | 'discipline') => void;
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
  today,
  settings,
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
  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Activity &amp; Modules</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Log real work across your five pillars and evening reflection.
          </p>
        </div>

        {/* Segmented pill bar */}
        <div
          role="tablist"
          aria-label="Growth modules"
          className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            const catMeta = tab.id !== 'journal' ? CATEGORY_META[tab.id] : null;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onSelectSubTab(tab.id)}
                className={cn(
                  'shrink-0 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border text-xs font-medium transition-colors',
                  active
                    ? catMeta
                      ? cn(catMeta.softBgClass, catMeta.textClass, catMeta.borderClass)
                      : 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/30'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {tab.id === 'journal' ? (
                  <BookMarked className="h-3.5 w-3.5" />
                ) : (
                  <CategoryIcon category={tab.id} className="h-3.5 w-3.5" />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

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
