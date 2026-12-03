import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, useClerk, useUser } from '@clerk/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import {
  getDisciplineClerkAppearance,
  isClerkConfigured,
  isDocumentDarkTheme,
} from '@/lib/clerkConfig';
import {
  ApiError,
  createClerkApiClient,
  type ApiClient,
  type SyncedDeviceItem,
} from '@/sync/apiClient';
import {
  getOrCreateSyncMeta,
  runBidirectionalSync,
  type SyncRunResult,
} from '@/sync/syncEngine';

export interface CloudUserProfile {
  clerkUserId: string;
  email: string;
  displayName: string;
  avatarUrl: string;
}

export interface CloudSyncController {
  clerkConfigured: boolean;
  authLoaded: boolean;
  isSignedIn: boolean;
  sessionExpired: boolean;
  accessDeniedMessage: string | null;
  offlineLocalAccess: boolean;
  user: CloudUserProfile | null;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  migratedAt: string | null;
  deviceId: string;
  deviceName: string;
  devices: SyncedDeviceItem[];
  apiClient: ApiClient | null;
  syncNow: () => Promise<SyncRunResult>;
  openAccountManager: () => void;
  signOut: () => Promise<void>;
  refreshDevices: () => Promise<void>;
}

/**
 * Local-only fallback controller used when VITE_CLERK_PUBLISHABLE_KEY is not set
 * (e.g., unit tests or pure local-first development without Clerk keys).
 */
export function useLocalOnlySyncController(): CloudSyncController {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const pendingCount = useLiveQuery(() => db.syncQueue.count(), []) ?? 0;
  const syncMeta = useLiveQuery(
    async () => (await db.syncMeta.get('sync-meta')) ?? null,
    []
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return {
    clerkConfigured: false,
    authLoaded: true,
    isSignedIn: false,
    sessionExpired: false,
    accessDeniedMessage: null,
    offlineLocalAccess: true,
    user: null,
    isOnline,
    isSyncing: false,
    pendingCount,
    lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
    lastError: syncMeta?.lastError ?? null,
    migratedAt: syncMeta?.migratedAt ?? null,
    deviceId: syncMeta?.deviceId ?? '',
    deviceName: syncMeta?.deviceName ?? 'Browser',
    devices: [],
    apiClient: null,
    async syncNow() {
      return {
        ok: false,
        pushed: 0,
        pulled: 0,
        conflicts: [],
        merged: 0,
        lastSyncedAt: null,
        error: 'Configure VITE_CLERK_PUBLISHABLE_KEY to enable cloud sync.',
      };
    },
    openAccountManager() {},
    async signOut() {},
    async refreshDevices() {},
  };
}

/**
 * Full Clerk-authenticated bidirectional sync controller.
 * Must only be called inside `<ClerkProvider>`.
 */
export function useClerkCloudSync(): CloudSyncController {
  const { isLoaded: authLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user: clerkUser } = useUser();
  const clerk = useClerk();

  const [isSyncing, setIsSyncing] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [devices, setDevices] = useState<SyncedDeviceItem[]>([]);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const syncingRef = useRef(false);

  const pendingCount = useLiveQuery(() => db.syncQueue.count(), []) ?? 0;
  const syncMeta = useLiveQuery(
    async () => (await db.syncMeta.get('sync-meta')) ?? null,
    []
  );

  const apiClient = useMemo(
    () => (isSignedIn ? createClerkApiClient(() => getToken()) : null),
    [isSignedIn, getToken]
  );

  const profile: CloudUserProfile | null = useMemo(() => {
    if (!isSignedIn || !userId) return null;
    const email = clerkUser?.primaryEmailAddress?.emailAddress ?? '';
    const displayName =
      clerkUser?.fullName ||
      clerkUser?.firstName ||
      clerkUser?.username ||
      email.split('@')[0] ||
      'Owner';
    return {
      clerkUserId: userId,
      email,
      displayName,
      avatarUrl: clerkUser?.imageUrl ?? '',
    };
  }, [isSignedIn, userId, clerkUser]);

  const refreshDevices = useCallback(async () => {
    if (!apiClient || !navigator.onLine) return;
    try {
      const me = await apiClient.getAccountMe();
      setDevices(me.devices);
      setSessionExpired(false);
      setAccessDeniedMessage(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSessionExpired(true);
      } else if (err instanceof ApiError && err.status === 403) {
        setAccessDeniedMessage(err.message);
      }
    }
  }, [apiClient]);

  const syncNow = useCallback(async (): Promise<SyncRunResult> => {
    if (!apiClient || !profile || syncingRef.current) {
      return {
        ok: false,
        pushed: 0,
        pulled: 0,
        conflicts: [],
        merged: 0,
        lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
        error: !profile ? 'Sign in with Clerk to synchronize.' : undefined,
      };
    }

    if (!navigator.onLine) {
      return {
        ok: false,
        pushed: 0,
        pulled: 0,
        conflicts: [],
        merged: 0,
        lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
        error: 'Offline — changes remain safely queued in IndexedDB.',
      };
    }

    syncingRef.current = true;
    setIsSyncing(true);
    try {
      await getOrCreateSyncMeta(db);
      const res = await runBidirectionalSync(apiClient, db, {
        forceRetryFailed: true,
        ownerUserId: profile.clerkUserId,
        ownerEmail: profile.email,
      });
      if (res.ok) {
        setSessionExpired(false);
        setAccessDeniedMessage(null);
      } else if (res.error?.toLowerCase().includes('session') || res.error?.includes('401')) {
        setSessionExpired(true);
      }
      return res;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSessionExpired(true);
      } else if (err instanceof ApiError && err.status === 403) {
        setAccessDeniedMessage(err.message);
      }
      return {
        ok: false,
        pushed: 0,
        pulled: 0,
        conflicts: [],
        merged: 0,
        lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
        error: err instanceof Error ? err.message : 'Sync failed',
      };
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [apiClient, profile, syncMeta?.lastSyncedAt]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (isSignedIn) void syncNow();
    };
    const onOffline = () => setIsOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && isSignedIn) {
        void syncNow();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isSignedIn, syncNow]);

  // Verify account & load devices once signed in online
  useEffect(() => {
    let active = true;
    if (!isSignedIn || !isOnline || !apiClient) {
      return () => {
        active = false;
      };
    }
    apiClient
      .getAccountMe()
      .then((me) => {
        if (!active) return;
        setDevices(me.devices);
        setSessionExpired(false);
        setAccessDeniedMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setSessionExpired(true);
        } else if (err instanceof ApiError && err.status === 403) {
          setAccessDeniedMessage(err.message);
        }
      });
    return () => {
      active = false;
    };
  }, [isSignedIn, isOnline, apiClient]);

  // Auto-sync queued offline changes when online & authenticated
  useEffect(() => {
    if (!isSignedIn || !isOnline || pendingCount === 0 || sessionExpired) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [isSignedIn, isOnline, pendingCount, sessionExpired, syncNow]);

  return {
    clerkConfigured: isClerkConfigured,
    authLoaded,
    isSignedIn: Boolean(isSignedIn),
    sessionExpired,
    accessDeniedMessage,
    offlineLocalAccess: !isOnline && Boolean(syncMeta?.ownerUserId),
    user: profile,
    isOnline,
    isSyncing,
    pendingCount,
    lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
    lastError: syncMeta?.lastError ?? null,
    migratedAt: syncMeta?.migratedAt ?? null,
    deviceId: syncMeta?.deviceId ?? '',
    deviceName: syncMeta?.deviceName ?? 'Browser',
    devices,
    apiClient,
    syncNow,
    openAccountManager: () =>
      clerk.openUserProfile({
        appearance: getDisciplineClerkAppearance(isDocumentDarkTheme()),
      }),
    signOut: async () => {
      await clerk.signOut();
    },
    refreshDevices,
  };
}
