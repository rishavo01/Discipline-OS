import type {
  SyncEntityType,
  SyncEventRecord,
  SyncMutationInput,
  SyncMutationResult,
} from './syncTypes.js';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeviceRecord {
  id: string;
  userId: string;
  name: string;
  platform: string;
  userAgent: string;
  syncCursor: number;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  deviceId: string | null;
  tokenHash: string;
  csrfToken: string;
  ipAddress: string;
  userAgent: string;
  expiresAt: Date;
  revokedAt: Date | null;
  lastActiveAt: Date;
  createdAt: Date;
}

export interface VoiceRecordingMeta {
  id: string;
  userId: string;
  date: string;
  title: string;
  prompt: string;
  durationSeconds: number;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  sha256: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DataStore {
  // Users
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(input: {
    email: string;
    passwordHash: string;
    role?: string;
  }): Promise<UserRecord>;
  updateUserLoginFailure(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null
  ): Promise<void>;
  resetUserLoginFailures(userId: string): Promise<void>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;

  // Devices & Sessions
  upsertDevice(input: {
    id: string;
    userId: string;
    name: string;
    platform: string;
    userAgent: string;
  }): Promise<DeviceRecord>;
  listDevices(userId: string): Promise<DeviceRecord[]>;
  updateDeviceCursor(userId: string, deviceId: string, cursor: number): Promise<void>;

  createSession(input: {
    userId: string;
    deviceId: string | null;
    tokenHash: string;
    csrfToken: string;
    ipAddress: string;
    userAgent: string;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  touchSession(sessionId: string): Promise<void>;
  listUserSessions(userId: string): Promise<SessionRecord[]>;
  revokeSession(userId: string, sessionId: string): Promise<boolean>;
  revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<number>;

  // Generic Domain Entity Operations (strictly scoped by userId)
  listEntities(
    userId: string,
    entityType: SyncEntityType,
    options?: { date?: string; includeDeleted?: boolean; limit?: number; offset?: number }
  ): Promise<Record<string, unknown>[]>;
  getEntity(
    userId: string,
    entityType: SyncEntityType,
    entityId: string
  ): Promise<Record<string, unknown> | null>;

  // Transactional Sync Engine
  applySyncMutation(
    userId: string,
    deviceId: string | null,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResult>;
  pullSyncEvents(
    userId: string,
    afterSeq: number,
    limit: number
  ): Promise<{ events: SyncEventRecord[]; nextCursor: number; hasMore: boolean }>;

  // Private Voice Recording Metadata
  saveVoiceRecordingMeta(meta: VoiceRecordingMeta): Promise<VoiceRecordingMeta>;
  getVoiceRecordingMeta(userId: string, id: string): Promise<VoiceRecordingMeta | null>;
  deleteVoiceRecordingMeta(userId: string, id: string): Promise<boolean>;
  listVoiceRecordingsMeta(userId: string): Promise<VoiceRecordingMeta[]>;

  // Full Export Snapshot for authenticated user
  exportUserSnapshot(userId: string): Promise<Record<string, unknown>>;
}
