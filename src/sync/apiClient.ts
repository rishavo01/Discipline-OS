export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export interface AuthSessionInfo {
  id: string;
  deviceId: string | null;
  expiresAt: string;
  lastActiveAt?: string;
}

export interface ActiveSessionItem {
  id: string;
  isCurrent: boolean;
  deviceId: string | null;
  deviceName: string;
  platform: string;
  syncCursor: number;
  userAgent: string;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface SyncPushMutationPayload {
  clientMutationId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  baseVersion: number;
  payload?: Record<string, unknown>;
}

export interface SyncPushResultItem {
  clientMutationId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  status: 'applied' | 'merged' | 'conflict' | 'duplicate';
  version: number;
  serverSeq: number;
  serverRecord?: Record<string, unknown> | null;
  conflictReason?: string;
}

export interface SyncPullEventItem {
  seq: number;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  version: number;
  payload: Record<string, unknown> | null;
  deletedAt: string | null;
  createdAt: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface ApiClient {
  getMe(): Promise<{ user: AuthUser; session: AuthSessionInfo; csrfToken: string } | null>;
  login(input: {
    email: string;
    password: string;
    deviceId: string;
    deviceName: string;
    platform: string;
  }): Promise<{ user: AuthUser; session: AuthSessionInfo; csrfToken: string }>;
  logout(): Promise<void>;
  logoutAll(): Promise<{ revokedCount: number }>;
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }): Promise<{ revokedOtherSessions: number }>;
  listSessions(): Promise<ActiveSessionItem[]>;
  revokeSession(sessionId: string): Promise<void>;
  pushSync(input: {
    deviceId: string;
    deviceName: string;
    platform: string;
    mutations: SyncPushMutationPayload[];
  }): Promise<{ results: SyncPushResultItem[]; serverTime: string; latestCursor: number }>;
  pullSync(
    cursor: number,
    deviceId: string,
    limit?: number
  ): Promise<{
    events: SyncPullEventItem[];
    nextCursor: number;
    hasMore: boolean;
    serverTime: string;
  }>;
}

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
}

export function createHttpApiClient(baseUrl = '/api/v1'): ApiClient {
  let memoryCsrfToken = '';

  const getCsrf = () => memoryCsrfToken || readCookie('dos_csrf');

  async function requestJson<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (method !== 'GET' && method !== 'HEAD') {
      const csrf = getCsrf();
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }

    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include', // HttpOnly session cookie, never localStorage
      cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errObj = (data as { error?: { code?: string; message?: string } }).error;
      throw new ApiError(
        res.status,
        errObj?.code ?? 'REQUEST_FAILED',
        errObj?.message ?? `Request failed (${res.status})`
      );
    }
    return data as T;
  }

  return {
    async getMe() {
      try {
        const res = await requestJson<{
          user: AuthUser;
          session: AuthSessionInfo;
          csrfToken: string;
        }>('/auth/me');
        memoryCsrfToken = res.csrfToken;
        return res;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          memoryCsrfToken = '';
          return null;
        }
        throw err;
      }
    },

    async login(input) {
      const res = await requestJson<{
        user: AuthUser;
        session: AuthSessionInfo;
        csrfToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      memoryCsrfToken = res.csrfToken;
      return res;
    },

    async logout() {
      await requestJson('/auth/logout', { method: 'POST' });
      memoryCsrfToken = '';
    },

    async logoutAll() {
      const res = await requestJson<{ revokedCount: number }>('/auth/logout-all', {
        method: 'POST',
      });
      memoryCsrfToken = '';
      return res;
    },

    async changePassword(input) {
      return requestJson<{ revokedOtherSessions: number }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },

    async listSessions() {
      const res = await requestJson<{ sessions: ActiveSessionItem[] }>('/auth/sessions');
      return res.sessions;
    },

    async revokeSession(sessionId) {
      await requestJson(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
    },

    async pushSync(input) {
      return requestJson('/sync/push', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },

    async pullSync(cursor, deviceId, limit = 200) {
      const qs = new URLSearchParams({
        cursor: String(cursor),
        deviceId,
        limit: String(limit),
      });
      return requestJson(`/sync/pull?${qs.toString()}`);
    },
  };
}

export const defaultApiClient = createHttpApiClient();
