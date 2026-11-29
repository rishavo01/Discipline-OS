import type {
  SyncEntityType,
  SyncEventRecord,
  SyncMutationInput,
  SyncMutationResult,
} from './syncTypes.js';

export interface UserRecord {
  id: string;
  clerkUserId: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  timezone: string;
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
  // Internal application user mapped to verified Clerk user ID
  findUserByClerkId(clerkUserId: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  upsertUserByClerkId(input: {
    clerkUserId: string;
    email: string;
    displayName: string;
    avatarUrl: string;
    timezone?: string;
  }): Promise<UserRecord>;

  // Sync Devices & Cursors
  upsertDevice(input: {
    id: string;
    userId: string;
    name: string;
    platform: string;
    userAgent: string;
  }): Promise<DeviceRecord>;
  listDevices(userId: string): Promise<DeviceRecord[]>;
  updateDeviceCursor(userId: string, deviceId: string, cursor: number): Promise<void>;

  // Domain Entity Operations (strictly scoped by internal userId)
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
