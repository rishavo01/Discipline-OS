export interface AccountUser {
  id: string; // Internal PostgreSQL UUID
  clerkUserId: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  timezone: string;
}

export interface SyncedDeviceItem {
  id: string;
  name: string;
  platform: string;
  syncCursor: number;
  lastSeenAt: string;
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
  getAccountMe(): Promise<{
    user: AccountUser;
    sessionId: string | null;
    devices: SyncedDeviceItem[];
  }>;
  listDevices(): Promise<SyncedDeviceItem[]>;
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

export const DEFAULT_API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api/v1';

/**
 * Authenticated API client powered by Clerk's `getToken()` session token API.
 * Tokens are obtained fresh per request and NEVER persisted in localStorage or IndexedDB.
 */
export function createClerkApiClient(
  getToken: () => Promise<string | null>,
  baseUrl = DEFAULT_API_BASE_URL
): ApiClient {
  async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await getToken();
    if (!token) {
      throw new ApiError(
        401,
        'SESSION_EXPIRED',
        'Session expired or unavailable. Sign in again to continue syncing.'
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers as Record<string, string> | undefined),
    };

    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'same-origin',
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
    async getAccountMe() {
      return requestJson('/account/me');
    },

    async listDevices() {
      const res = await requestJson<{ devices: SyncedDeviceItem[] }>('/account/devices');
      return res.devices;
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
