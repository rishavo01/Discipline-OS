import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import {
  defaultApiClient,
  type ApiClient,
  type AuthUser,
} from '@/sync/apiClient';
import {
  getOrCreateSyncMeta,
  runBidirectionalSync,
  type SyncRunResult,
} from '@/sync/syncEngine';

export interface CloudSyncController {
  user: AuthUser | null;
  authChecked: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  migratedAt: string | null;
  deviceId: string;
  deviceName: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  syncNow: () => Promise<SyncRunResult>;
  refreshAuth: () => Promise<void>;
}

export function useCloudSync(api: ApiClient = defaultApiClient): CloudSyncController {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const syncingRef = useRef(false);

  const pendingCount = useLiveQuery(() => db.syncQueue.count(), []) ?? 0;
  const syncMeta = useLiveQuery(
    async () => (await db.syncMeta.get('sync-meta')) ?? null,
    []
  );

  const syncNow = useCallback(async (): Promise<SyncRunResult> => {
    if (!user || syncingRef.current) {
      return {
        ok: false,
        pushed: 0,
        pulled: 0,
        conflicts: [],
        merged: 0,
        lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
        error: !user ? 'Sign in to synchronize with your cloud server.' : undefined,
      };
    }

    syncingRef.current = true;
    setIsSyncing(true);
    try {
      return await runBidirectionalSync(api, db, {
        forceRetryFailed: true,
        ownerUserId: user.id,
        ownerEmail: user.email,
      });
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [api, user, syncMeta?.lastSyncedAt]);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me?.user ?? null);
    } catch {
      // Backend offline or unreachable in pure local-first mode — stay offline gracefully
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, [api]);

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((me) => {
        if (active) setUser(me?.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (user) void syncNow();
    };
    const onOffline = () => setIsOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && user) {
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
  }, [user, syncNow]);

  // Auto-sync shortly after user logs in or new local changes are queued while online
  useEffect(() => {
    if (!user || !isOnline || pendingCount === 0) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [user, isOnline, pendingCount, syncNow]);

  const login = useCallback(
    async (email: string, password: string) => {
      const meta = await getOrCreateSyncMeta(db);
      const res = await api.login({
        email,
        password,
        deviceId: meta.deviceId,
        deviceName: meta.deviceName,
        platform: /iPhone|iPad|iPod/i.test(navigator.userAgent ?? '') ? 'ios' : 'web',
      });
      setUser(res.user);
      setAuthChecked(true);
    },
    [api]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, [api]);

  const logoutAll = useCallback(async () => {
    try {
      await api.logoutAll();
    } finally {
      setUser(null);
    }
  }, [api]);

  return {
    user,
    authChecked,
    isOnline,
    isSyncing,
    pendingCount,
    lastSyncedAt: syncMeta?.lastSyncedAt ?? null,
    lastError: syncMeta?.lastError ?? null,
    migratedAt: syncMeta?.migratedAt ?? null,
    deviceId: syncMeta?.deviceId ?? '',
    deviceName: syncMeta?.deviceName ?? 'Browser',
    login,
    logout,
    logoutAll,
    syncNow,
    refreshAuth,
  };
}
