import crypto from 'node:crypto';
import type {
  DataStore,
  DeviceRecord,
  SessionRecord,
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

/**
 * Transactional in-memory implementation of DataStore preserving the exact
 * ownership, unique constraints, idempotency, monotonic cursor, tombstone,
 * and conflict semantics of PrismaDataStore for deterministic unit/API testing.
 */
export class MemoryDataStore implements DataStore {
  private users = new Map<string, UserRecord>();
  private devices = new Map<string, DeviceRecord>();
  private sessions = new Map<string, SessionRecord>();
  private entities = new Map<string, StoredEntity>(); // key: `${userId}:${entityType}:${id}`
  private syncOps = new Map<string, SyncMutationResult>(); // key: `${userId}:${clientMutationId}`
  private syncEvents: (SyncEventRecord & { userId: string })[] = [];
  private seqCounter = 0;
  private voiceMeta = new Map<string, VoiceRecordingMeta>();

  private entityKey(userId: string, entityType: SyncEntityType, id: string): string {
    return `${userId}:${entityType}:${id}`;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === normalized) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUser(input: {
    email: string;
    passwordHash: string;
    role?: string;
  }): Promise<UserRecord> {
    const normalized = input.email.trim().toLowerCase();
    const existing = await this.findUserByEmail(normalized);
    if (existing) throw new Error('User email already exists');
    const now = new Date();
    const record: UserRecord = {
      id: crypto.randomUUID(),
      email: normalized,
      passwordHash: input.passwordHash,
      role: input.role ?? 'owner',
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return record;
  }

  async updateUserLoginFailure(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null
  ): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    u.failedLoginAttempts = failedAttempts;
    u.lockedUntil = lockedUntil;
    u.updatedAt = new Date();
  }

  async resetUserLoginFailures(userId: string): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    u.failedLoginAttempts = 0;
    u.lockedUntil = null;
    u.updatedAt = new Date();
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    u.passwordHash = passwordHash;
    u.failedLoginAttempts = 0;
    u.lockedUntil = null;
    u.updatedAt = new Date();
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

  async createSession(input: {
    userId: string;
    deviceId: string | null;
    tokenHash: string;
    csrfToken: string;
    ipAddress: string;
    userAgent: string;
    expiresAt: Date;
  }): Promise<SessionRecord> {
    const now = new Date();
    const session: SessionRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      deviceId: input.deviceId,
      tokenHash: input.tokenHash,
      csrfToken: input.csrfToken,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      expiresAt: input.expiresAt,
      revokedAt: null,
      lastActiveAt: now,
      createdAt: now,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash) return s;
    }
    return null;
  }

  async touchSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) s.lastActiveAt = new Date();
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const now = Date.now();
    return Array.from(this.sessions.values())
      .filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt.getTime() > now)
      .sort((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime());
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const s = this.sessions.get(sessionId);
    if (!s || s.userId !== userId || s.revokedAt) return false;
    s.revokedAt = new Date();
    return true;
  }

  async revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt && s.id !== exceptSessionId) {
        s.revokedAt = now;
        count++;
      }
    }
    return count;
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

    // Check optimistic concurrency version conflict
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
      version: 1,
      exportedAt: new Date().toISOString(),
    };
    for (const t of SYNC_ENTITY_TYPES) {
      if (t === 'voiceRecordings') continue;
      const rows = await this.listEntities(userId, t);
      if (t === 'settings' || t === 'activeTimer') {
        snapshot[t] = rows[0] ?? null;
      } else {
        snapshot[t] = rows;
      }
    }
    return snapshot;
  }
}
