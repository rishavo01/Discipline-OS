import { lazy, Suspense, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { ActivitySubTab, GrowthCategory, NavTab } from '@/types/domain';
import { useAppBootstrap, useAppData } from '@/hooks/useAppData';
import { useThemeSync } from '@/hooks/useThemeSync';
import { AppShell } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/primitives';
import { TodayDashboard } from '@/features/today/TodayDashboard';

const FocusView = lazy(() =>
  import('@/features/focus/FocusView').then((m) => ({ default: m.FocusView }))
);
const ActivityHub = lazy(() =>
  import('@/features/activity/ActivityHub').then((m) => ({ default: m.ActivityHub }))
);
const InsightsView = lazy(() =>
  import('@/features/insights/InsightsView').then((m) => ({ default: m.InsightsView }))
);
const ProfileSettingsView = lazy(() =>
  import('@/features/profile/ProfileSettingsView').then((m) => ({
    default: m.ProfileSettingsView,
  }))
);

function AppSkeleton() {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] p-5 max-w-5xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <Skeleton className="h-48 md:col-span-7 rounded-[20px]" />
        <Skeleton className="h-48 md:col-span-5 rounded-[20px]" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-[20px]" />
        ))}
      </div>
    </div>
  );
}

function TabFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-56 w-full rounded-[20px]" />
      <Skeleton className="h-40 w-full rounded-[20px]" />
    </div>
  );
}

export function App() {
  const { ready, error } = useAppBootstrap();
  const data = useAppData();

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [activitySubTab, setActivitySubTab] = useState<ActivitySubTab>('body');
  const [preferredFocusCategory, setPreferredFocusCategory] = useState<
    GrowthCategory | undefined
  >(undefined);

  useThemeSync(data.settings.theme);

  if (error) {
    return (
      <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-3 text-center">
          <h1 className="text-lg font-semibold">Local storage unavailable</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Discipline OS requires IndexedDB to store your data privately on this device. Check
            that private browsing restrictions are not blocking storage ({error}).
          </p>
        </div>
      </div>
    );
  }

  if (!ready || data.isLoading) {
    return <AppSkeleton />;
  }

  const handleQuickFocus = (category?: GrowthCategory) => {
    setPreferredFocusCategory(category);
    setActiveTab('focus');
  };

  const handleOpenModule = (subTab: ActivitySubTab) => {
    setActivitySubTab(subTab);
    setActiveTab('activity');
  };

  return (
    <MotionConfig reducedMotion="user">
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeTimer={data.activeTimer}
      >
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'today' && (
            <TodayDashboard
              today={data.today}
              settings={data.settings}
              tasks={data.tasks}
              journalEntries={data.journalEntries}
              dataset={data.dataset}
              onQuickFocus={handleQuickFocus}
              onOpenModule={handleOpenModule}
            />
          )}

          {activeTab === 'focus' && (
            <FocusView
              today={data.today}
              activeTimer={data.activeTimer}
              focusSessions={data.focusSessions}
              initialCategory={preferredFocusCategory}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityHub
              subTab={activitySubTab}
              onSelectSubTab={setActivitySubTab}
              today={data.today}
              settings={data.settings}
              fitnessLogs={data.fitnessLogs}
              bodyMetrics={data.bodyMetrics}
              englishLogs={data.englishLogs}
              vocabulary={data.vocabulary}
              ieltsMocks={data.ieltsMocks}
              codingProjects={data.codingProjects}
              codingLogs={data.codingLogs}
              salesLeads={data.salesLeads}
              salesActivities={data.salesActivities}
              disciplineLogs={data.disciplineLogs}
              focusSessions={data.focusSessions}
              journalEntries={data.journalEntries}
              onStartFocus={(cat) => handleQuickFocus(cat)}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsView
              today={data.today}
              settings={data.settings}
              dataset={data.dataset}
              fitnessLogs={data.fitnessLogs}
              bodyMetrics={data.bodyMetrics}
              englishLogs={data.englishLogs}
              codingLogs={data.codingLogs}
              focusSessions={data.focusSessions}
              salesLeads={data.salesLeads}
              salesActivities={data.salesActivities}
              disciplineLogs={data.disciplineLogs}
            />
          )}

          {activeTab === 'profile' && <ProfileSettingsView settings={data.settings} />}
        </Suspense>
      </AppShell>
    </MotionConfig>
  );
}

export default App;
