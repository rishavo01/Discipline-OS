import crypto from 'node:crypto';
import type {
  DataStore,
  DeviceRecord,
  UserRecord,
  VoiceRecordingMeta,
} from './store.js';
import {
  mergeJournalFields,
  SYNC_ENTITY_TYPES,
  type SyncEntityType,
  type SyncEventRecord,
  type SyncMutationInput,
  type SyncMutationResult,
} from './syncTypes.js';

interface StoredEntity {
  id: string;
  userId: string;
  version: number;
  deletedAt: string | null;
  updatedAt: string;
  data: Record<string, unknown>;
}

export class MemoryDataStore implements DataStore {
  private users = new Map<string, UserRecord>();
  private devices = new Map<string, DeviceRecord>();
  private entities = new Map<string, StoredEntity>();
  private syncOps = new Map<string, SyncMutationResult>();
  private syncEvents: (SyncEventRecord & { userId: string })[] = [];
  private seqCounter = 0;
  private voiceMeta = new Map<string, VoiceRecordingMeta>();

  private entityKey(userId: string, entityType: SyncEntityType, id: string): string {
    return `${userId}:${entityType}:${id}`;
  }

  async findUserByClerkId(clerkUserId: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.clerkUserId === clerkUserId) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async upsertUserByClerkId(input: {
    clerkUserId: string;
    email: string;
    displayName: string;
    avatarUrl: string;
    timezone?: string;
  }): Promise<UserRecord> {
    const existing = await this.findUserByClerkId(input.clerkUserId);
    const now = new Date();
    if (existing) {
      existing.email = input.email.toLowerCase();
      existing.displayName = input.displayName || existing.displayName;
      existing.avatarUrl = input.avatarUrl || existing.avatarUrl;
      if (input.timezone) existing.timezone = input.timezone;
      existing.updatedAt = now;
      return existing;
    }

    const created: UserRecord = {
      id: crypto.randomUUID(),
      clerkUserId: input.clerkUserId,
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      avatarUrl: input.avatarUrl,
      timezone: input.timezone ?? 'Asia/Kathmandu',
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(created.id, created);
    return created;
  }

  async upsertDevice(input: {
    id: string;
    userId: string;
    name: string;
    platform: string;
    userAgent: string;
  }): Promise<DeviceRecord> {
    const existing = this.devices.get(`${input.userId}:${input.id}`);
    const now = new Date();
    if (existing) {
      existing.name = input.name || existing.name;
      existing.platform = input.platform || existing.platform;
      existing.userAgent = input.userAgent || existing.userAgent;
      existing.lastSeenAt = now;
      existing.updatedAt = now;
      return existing;
    }
    const created: DeviceRecord = {
      id: input.id,
      userId: input.userId,
      name: input.name,
      platform: input.platform,
      userAgent: input.userAgent,
      syncCursor: 0,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    };
    this.devices.set(`${input.userId}:${input.id}`, created);
    return created;
  }

  async listDevices(userId: string): Promise<DeviceRecord[]> {
    return Array.from(this.devices.values())
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
  }

  async updateDeviceCursor(userId: string, deviceId: string, cursor: number): Promise<void> {
    const d = this.devices.get(`${userId}:${deviceId}`);
    if (d) {
      d.syncCursor = Math.max(d.syncCursor, cursor);
      d.lastSeenAt = new Date();
      d.updatedAt = new Date();
    }
  }

  async listEntities(
    userId: string,
    entityType: SyncEntityType,
    options?: { date?: string; includeDeleted?: boolean; limit?: number; offset?: number }
  ): Promise<Record<string, unknown>[]> {
    const prefix = `${userId}:${entityType}:`;
    let items: Record<string, unknown>[] = [];
    for (const [k, v] of this.entities.entries()) {
      if (!k.startsWith(prefix)) continue;
      if (!options?.includeDeleted && v.deletedAt) continue;
      if (options?.date && v.data.date !== options.date) continue;
      items.push({ ...v.data, id: v.id, version: v.version, deletedAt: v.deletedAt });
    }
    if (options?.offset) items = items.slice(options.offset);
    if (options?.limit) items = items.slice(0, options.limit);
    return items;
  }

  async getEntity(
    userId: string,
    entityType: SyncEntityType,
    entityId: string
  ): Promise<Record<string, unknown> | null> {
    const found = this.entities.get(this.entityKey(userId, entityType, entityId));
    if (!found || found.deletedAt) return null;
    return { ...found.data, id: found.id, version: found.version, deletedAt: found.deletedAt };
  }

  async applySyncMutation(
    userId: string,
    _deviceId: string | null,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResult> {
    const opKey = `${userId}:${mutation.clientMutationId}`;
    const existingOp = this.syncOps.get(opKey);
    if (existingOp) {
      return { ...existingOp, status: 'duplicate' };
    }

    const key = this.entityKey(userId, mutation.entityType, mutation.entityId);
    const existing = this.entities.get(key);
    const nowIso = new Date().toISOString();

    if (existing && mutation.baseVersion > 0 && mutation.baseVersion < existing.version) {
      if (
        mutation.entityType === 'journalEntries' &&
        mutation.operation === 'upsert' &&
        mutation.payload &&
        !existing.deletedAt
      ) {
        const merged = mergeJournalFields(existing.data, mutation.payload);
        const nextVersion = existing.version + 1;
        this.seqCounter += 1;
        const stored: StoredEntity = {
          id: mutation.entityId,
          userId,
          version: nextVersion,
          deletedAt: null,
          updatedAt: nowIso,
          data: { ...merged, id: mutation.entityId },
        };
        this.entities.set(key, stored);
        this.syncEvents.push({
          seq: this.seqCounter,
          userId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: 'upsert',
          version: nextVersion,
          payload: { ...stored.data, version: nextVersion },
          deletedAt: null,
          createdAt: nowIso,
        });
        const result: SyncMutationResult = {
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: 'upsert',
          status: 'merged',
          version: nextVersion,
          serverSeq: this.seqCounter,
          serverRecord: { ...stored.data, version: nextVersion },
        };
        this.syncOps.set(opKey, result);
        return result;
      }

      const conflictResult: SyncMutationResult = {
        clientMutationId: mutation.clientMutationId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        operation: mutation.operation,
        status: 'conflict',
        version: existing.version,
        serverSeq: this.seqCounter,
        serverRecord: existing.deletedAt
          ? null
          : { ...existing.data, id: existing.id, version: existing.version },
        conflictReason: `Version conflict: client baseVersion ${mutation.baseVersion} < server version ${existing.version}`,
      };
      this.syncOps.set(opKey, conflictResult);
      return conflictResult;
    }

    const nextVersion = existing ? existing.version + 1 : 1;
    this.seqCounter += 1;

    if (mutation.operation === 'delete') {
      const tomb: StoredEntity = {
        id: mutation.entityId,
        userId,
        version: nextVersion,
        deletedAt: nowIso,
        updatedAt: nowIso,
        data: existing?.data ?? { id: mutation.entityId },
      };
      this.entities.set(key, tomb);
      this.syncEvents.push({
        seq: this.seqCounter,
        userId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        operation: 'delete',
        version: nextVersion,
        payload: null,
        deletedAt: nowIso,
        createdAt: nowIso,
      });
      const result: SyncMutationResult = {
        clientMutationId: mutation.clientMutationId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        operation: 'delete',
        status: 'applied',
        version: nextVersion,
        serverSeq: this.seqCounter,
        serverRecord: null,
      };
      this.syncOps.set(opKey, result);
      return result;
    }

    const cleanPayload: Record<string, unknown> = {
      ...(mutation.payload ?? {}),
      id: mutation.entityId,
    };
    delete cleanPayload.userId;

    const stored: StoredEntity = {
      id: mutation.entityId,
      userId,
      version: nextVersion,
      deletedAt: null,
      updatedAt: nowIso,
      data: cleanPayload,
    };
    this.entities.set(key, stored);
    this.syncEvents.push({
      seq: this.seqCounter,
      userId,
      entityType: mutation.entityType,
      entityId: mutation.entityId,
      operation: 'upsert',
      version: nextVersion,
      payload: { ...cleanPayload, version: nextVersion },
      deletedAt: null,
      createdAt: nowIso,
    });

    const result: SyncMutationResult = {
      clientMutationId: mutation.clientMutationId,
      entityType: mutation.entityType,
      entityId: mutation.entityId,
      operation: 'upsert',
      status: 'applied',
      version: nextVersion,
      serverSeq: this.seqCounter,
      serverRecord: { ...cleanPayload, version: nextVersion },
    };
    this.syncOps.set(opKey, result);
    return result;
  }

  async pullSyncEvents(
    userId: string,
    afterSeq: number,
    limit: number
  ): Promise<{ events: SyncEventRecord[]; nextCursor: number; hasMore: boolean }> {
    const matching = this.syncEvents.filter((e) => e.userId === userId && e.seq > afterSeq);
    const slice = matching.slice(0, limit);
    const hasMore = matching.length > limit;
    const nextCursor = slice.length > 0 ? slice[slice.length - 1].seq : afterSeq;
    return {
      events: slice.map(({ userId: _u, ...ev }) => ev),
      nextCursor,
      hasMore,
    };
  }

  async saveVoiceRecordingMeta(meta: VoiceRecordingMeta): Promise<VoiceRecordingMeta> {
    this.voiceMeta.set(`${meta.userId}:${meta.id}`, meta);
    return meta;
  }

  async getVoiceRecordingMeta(
    userId: string,
    id: string
  ): Promise<VoiceRecordingMeta | null> {
    const m = this.voiceMeta.get(`${userId}:${id}`);
    return m && !m.deletedAt ? m : null;
  }

  async deleteVoiceRecordingMeta(userId: string, id: string): Promise<boolean> {
    const m = this.voiceMeta.get(`${userId}:${id}`);
    if (!m || m.deletedAt) return false;
    m.deletedAt = new Date().toISOString();
    return true;
  }

  async listVoiceRecordingsMeta(userId: string): Promise<VoiceRecordingMeta[]> {
    return Array.from(this.voiceMeta.values()).filter(
      (m) => m.userId === userId && !m.deletedAt
    );
  }

  async exportUserSnapshot(userId: string): Promise<Record<string, unknown>> {
    const snapshot: Record<string, unknown> = {
      app: 'Discipline OS',
      version: 2,
      exportedAt: new Date().toISOString(),
    };
    for (const t of SYNC_ENTITY_TYPES) {
      if (t === 'voiceRecordings') continue;
      const rows = await this.listEntities(userId, t);
      snapshot[t] = t === 'settings' || t === 'activeTimer' ? rows[0] ?? null : rows;
    }
    return snapshot;
  }
}
