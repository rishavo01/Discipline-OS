import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import type { ActivitySubTab, GrowthCategory, NavTab } from '@/types/domain';
import { db } from '@/db/database';
import { useAppBootstrap, useAppData } from '@/hooks/useAppData';
import {
  useClerkCloudSync,
  useLocalOnlySyncController,
  type CloudSyncController,
} from '@/hooks/useCloudSync';
import { useThemeSync } from '@/hooks/useThemeSync';
import { isClerkConfigured } from '@/lib/clerkConfig';
import { FloatingNavigation } from '@/components/premium/FloatingNavigation';
import { QuickLogSheet } from '@/components/premium/QuickLogSheet';
import { Skeleton } from '@/components/ui/primitives';
import { TodayDashboard } from '@/features/today/TodayDashboard';
import { AuthScreen } from '@/features/auth/AuthScreen';

const FocusTimer = lazy(() =>
  import('@/components/premium/FocusTimer').then((m) => ({ default: m.FocusTimer }))
);
const CalendarView = lazy(() =>
  import('@/features/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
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
    <div className="min-h-screen min-h-[100dvh] bg-[var(--bg-canvas)] p-6 safe-top-page max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36 rounded-full" />
          <Skeleton className="h-9 w-56 rounded-2xl" />
        </div>
        <Skeleton className="h-12 w-12 rounded-full" />
      </div>
      <Skeleton className="h-44 w-full rounded-[30px]" />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-56 rounded-[28px]" />
        ))}
      </div>
    </div>
  );
}

function TabFallback() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-10 w-52 rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-[32px]" />
      <Skeleton className="h-48 w-full rounded-[28px]" />
    </div>
  );
}

function DisciplineAppShell({ sync }: { sync: CloudSyncController }) {
  const { ready, error } = useAppBootstrap();
  const data = useAppData();

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [activitySubTab, setActivitySubTab] = useState<ActivitySubTab>('body');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [allowOfflineLocalBypass, setAllowOfflineLocalBypass] = useState(false);
  const [preferredFocusCategory, setPreferredFocusCategory] = useState<
    GrowthCategory | undefined
  >(undefined);

  useThemeSync(data.settings.theme);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab, activitySubTab]);

  if (error) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="max-w-md rounded-[28px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-3 text-center">
          <h1 className="font-display text-lg font-bold">Local storage unavailable</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Discipline OS requires IndexedDB to store your data privately on this device ({error}).
          </p>
        </div>
      </div>
    );
  }

  if (!ready || data.isLoading || (sync.clerkConfigured && !sync.authLoaded)) {
    return <AppSkeleton />;
  }

  // Protected route gate when Clerk is configured
  const needsAuthScreen =
    sync.clerkConfigured &&
    !sync.isSignedIn &&
    !(allowOfflineLocalBypass && sync.offlineLocalAccess);

  if (needsAuthScreen) {
    const isDark =
      data.settings.theme === 'dark' ||
      (data.settings.theme === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);

    return (
      <AuthScreen
        isDark={isDark}
        isOnline={sync.isOnline}
        hasCachedLocalAccount={sync.offlineLocalAccess}
        onToggleTheme={() => {
          void db.settings.update('app-settings', { theme: isDark ? 'light' : 'dark' });
        }}
        onContinueOfflineLocal={() => setAllowOfflineLocalBypass(true)}
      />
    );
  }

  const handleQuickFocus = (category?: GrowthCategory) => {
    setPreferredFocusCategory(category);
    setActiveTab('focus');
  };

  const handleOpenModule = (subTab: ActivitySubTab) => {
    setActivitySubTab(subTab);
    setActiveTab('activity');
  };

  const displayName = sync.user?.displayName || data.settings.userName;
  const avatarUrl = sync.user?.avatarUrl || '/illustrations/profile-avatar.jpg';

  return (
    <MotionConfig reducedMotion="user">
      <FloatingNavigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAddSheet={() => setQuickLogOpen(true)}
        activeTimer={data.activeTimer}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab === 'activity' ? `activity-${activitySubTab}` : activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense fallback={<TabFallback />}>
              {activeTab === 'today' && (
                <TodayDashboard
                  today={data.today}
                  settings={data.settings}
                  tasks={data.tasks}
                  bodyMetrics={data.bodyMetrics}
                  salesLeads={data.salesLeads}
                  journalEntries={data.journalEntries}
                  dataset={data.dataset}
                  displayName={displayName}
                  avatarUrl={avatarUrl}
                  onQuickFocus={handleQuickFocus}
                  onOpenModule={handleOpenModule}
                  onOpenProfile={() => setActiveTab('profile')}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarView
                  today={data.today}
                  settings={data.settings}
                  tasks={data.tasks}
                  journalEntries={data.journalEntries}
                  dataset={data.dataset}
                  onOpenFocus={() => setActiveTab('focus')}
                  onOpenModule={handleOpenModule}
                />
              )}

              {activeTab === 'focus' && (
                <FocusTimer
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
                  onBackHome={() => setActiveTab('today')}
                  today={data.today}
                  settings={data.settings}
                  dataset={data.dataset}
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

              {activeTab === 'profile' && (
                <ProfileSettingsView settings={data.settings} sync={sync} />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>

        <QuickLogSheet
          open={quickLogOpen}
          onOpenChange={setQuickLogOpen}
          today={data.today}
          settings={data.settings}
          onStartFocus={handleQuickFocus}
          onOpenModule={handleOpenModule}
        />
      </FloatingNavigation>
    </MotionConfig>
  );
}

function ClerkEnabledApp() {
  const sync = useClerkCloudSync();
  return <DisciplineAppShell sync={sync} />;
}

function LocalOnlyApp() {
  const sync = useLocalOnlySyncController();
  return <DisciplineAppShell sync={sync} />;
}

export function App() {
  return isClerkConfigured ? <ClerkEnabledApp /> : <LocalOnlyApp />;
}

export default App;
