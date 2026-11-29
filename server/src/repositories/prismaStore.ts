import { Prisma, type PrismaClient } from '@prisma/client';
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

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function toJsonInput(v: unknown): Prisma.InputJsonValue {
  return (v ?? []) as Prisma.InputJsonValue;
}

function serializePrismaRecord(
  entityType: SyncEntityType,
  row: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === 'userId') continue;
    if (v instanceof Date) {
      out[k] = v.toISOString();
    } else if (typeof v === 'bigint') {
      out[k] = Number(v);
    } else if (v && typeof v === 'object' && 'toNumber' in v && typeof (v as { toNumber: unknown }).toNumber === 'function') {
      out[k] = (v as { toNumber: () => number }).toNumber();
    } else {
      out[k] = v;
    }
  }
  if (entityType === 'settings') out.id = 'app-settings';
  if (entityType === 'activeTimer') out.id = 'current-timer';
  return out;
}

export class PrismaDataStore implements DataStore {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async createUser(input: {
    email: string;
    passwordHash: string;
    role?: string;
  }): Promise<UserRecord> {
    return this.prisma.user.create({
      data: {
        email: input.email.trim().toLowerCase(),
        passwordHash: input.passwordHash,
        role: input.role ?? 'owner',
      },
    });
  }

  async updateUserLoginFailure(
    userId: string,
    failedAttempts: number,
    lockedUntil: Date | null
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: failedAttempts, lockedUntil },
    });
  }

  async resetUserLoginFailures(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  async upsertDevice(input: {
    id: string;
    userId: string;
    name: string;
    platform: string;
    userAgent: string;
  }): Promise<DeviceRecord> {
    const existing = await this.prisma.device.findFirst({
      where: { id: input.id, userId: input.userId },
    });
    const row = existing
      ? await this.prisma.device.update({
          where: { id: existing.id },
          data: {
            name: input.name || existing.name,
            platform: input.platform || existing.platform,
            userAgent: input.userAgent || existing.userAgent,
            lastSeenAt: new Date(),
          },
        })
      : await this.prisma.device.create({
          data: {
            id: input.id,
            userId: input.userId,
            name: input.name,
            platform: input.platform,
            userAgent: input.userAgent,
          },
        });
    return { ...row, syncCursor: Number(row.syncCursor) };
  }

  async listDevices(userId: string): Promise<DeviceRecord[]> {
    const rows = await this.prisma.device.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
    });
    return rows.map((r) => ({ ...r, syncCursor: Number(r.syncCursor) }));
  }

  async updateDeviceCursor(userId: string, deviceId: string, cursor: number): Promise<void> {
    await this.prisma.device.updateMany({
      where: { id: deviceId, userId },
      data: { syncCursor: BigInt(cursor), lastSeenAt: new Date() },
    });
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
    return this.prisma.session.create({ data: input });
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { tokenHash } });
  }

  async touchSession(sessionId: string): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { lastActiveAt: new Date() },
    });
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    return this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const res = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return res.count > 0;
  }

  async revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<number> {
    const res = await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return res.count;
  }

  private async fetchRawRecord(
    tx: Prisma.TransactionClient,
    userId: string,
    entityType: SyncEntityType,
    entityId: string
  ): Promise<Record<string, unknown> | null> {
    switch (entityType) {
      case 'settings':
        return (await tx.userSettings.findUnique({ where: { userId } })) as Record<string, unknown> | null;
      case 'activeTimer':
        return (await tx.activeTimerState.findUnique({ where: { userId } })) as Record<string, unknown> | null;
      case 'tasks':
        return (await tx.dailyTask.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'focusSessions':
        return (await tx.focusSession.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'fitnessLogs':
        return (await tx.fitnessLog.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'bodyMetrics':
        return (await tx.bodyMetric.findFirst({ where: { userId, OR: [{ id: entityId }, { date: entityId }] } })) as Record<string, unknown> | null;
      case 'englishLogs':
        return (await tx.englishLog.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'vocabulary':
        return (await tx.vocabularyItem.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'ieltsMocks':
        return (await tx.ieltsMockTest.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'codingProjects':
        return (await tx.codingProject.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'codingLogs':
        return (await tx.codingLog.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'salesLeads':
        return (await tx.salesLead.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'salesActivities':
        return (await tx.salesActivity.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
      case 'disciplineLogs':
        return (await tx.disciplineLog.findFirst({ where: { userId, OR: [{ id: entityId }, { date: entityId }] } })) as Record<string, unknown> | null;
      case 'journalEntries':
        return (await tx.journalEntry.findFirst({ where: { userId, OR: [{ id: entityId }, { date: entityId }] } })) as Record<string, unknown> | null;
      case 'voiceRecordings':
        return (await tx.voiceRecording.findFirst({ where: { id: entityId, userId } })) as Record<string, unknown> | null;
    }
  }

  private async upsertRawRecord(
    tx: Prisma.TransactionClient,
    userId: string,
    entityType: SyncEntityType,
    entityId: string,
    payload: Record<string, unknown>,
    nextVersion: number
  ): Promise<Record<string, unknown>> {
    switch (entityType) {
      case 'settings': {
        const data = {
          userName: str(payload.userName),
          theme: str(payload.theme, 'dark'),
          timezone: str(payload.timezone, 'Asia/Kathmandu'),
          currency: str(payload.currency, 'NPR'),
          challengeStartDate: str(payload.challengeStartDate),
          challengeLength: num(payload.challengeLength, 30),
          ieltsExamDate: str(payload.ieltsExamDate),
          targetWeightKg: nullableNum(payload.targetWeightKg),
          dailyWaterGoalMl: num(payload.dailyWaterGoalMl, 2500),
          dailySleepGoalHours: num(payload.dailySleepGoalHours, 7.5),
          englishWeeklyGoalMinutes: num(payload.englishWeeklyGoalMinutes, 420),
          dailyTargets: toJsonInput(payload.dailyTargets),
          weeklyWorkoutSchedule: toJsonInput(payload.weeklyWorkoutSchedule),
          dailyRoutine: toJsonInput(payload.dailyRoutine),
          lastBackupAt: payload.lastBackupAt ? new Date(String(payload.lastBackupAt)) : null,
          schemaVersion: num(payload.schemaVersion, 1),
          version: nextVersion,
        };
        const row = await tx.userSettings.upsert({
          where: { userId },
          create: { id: `settings_${userId}`, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('settings', row as unknown as Record<string, unknown>);
      }
      case 'activeTimer': {
        const data = {
          status: str(payload.status, 'idle'),
          category: str(payload.category, 'coding'),
          mode: str(payload.mode, 'deep_50'),
          plannedSeconds: num(payload.plannedSeconds, 3000),
          startedAtMs: payload.startedAtMs != null ? BigInt(Math.floor(num(payload.startedAtMs))) : null,
          accumulatedSeconds: num(payload.accumulatedSeconds, 0),
          sessionStartedIso: typeof payload.sessionStartedIso === 'string' ? payload.sessionStartedIso : null,
          breakPlannedSeconds: num(payload.breakPlannedSeconds, 600),
          breakStartedAtMs: payload.breakStartedAtMs != null ? BigInt(Math.floor(num(payload.breakStartedAtMs))) : null,
          breakAccumulatedSeconds: num(payload.breakAccumulatedSeconds, 0),
          distractionFree: bool(payload.distractionFree, true),
          version: nextVersion,
        };
        const row = await tx.activeTimerState.upsert({
          where: { userId },
          create: { id: `timer_${userId}`, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('activeTimer', row as unknown as Record<string, unknown>);
      }
      case 'tasks': {
        const data = {
          title: str(payload.title),
          category: str(payload.category, 'coding'),
          date: str(payload.date),
          completed: bool(payload.completed),
          completedAt: payload.completedAt ? new Date(String(payload.completedAt)) : null,
          important: bool(payload.important),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.dailyTask.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('tasks', row as unknown as Record<string, unknown>);
      }
      case 'focusSessions': {
        const data = {
          date: str(payload.date),
          category: str(payload.category, 'coding'),
          mode: str(payload.mode, 'deep_50'),
          plannedMinutes: num(payload.plannedMinutes, 25),
          actualMinutes: num(payload.actualMinutes, 0),
          startedAt: payload.startedAt ? new Date(String(payload.startedAt)) : new Date(),
          endedAt: payload.endedAt ? new Date(String(payload.endedAt)) : new Date(),
          completed: bool(payload.completed, true),
          distractionFree: bool(payload.distractionFree, true),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.focusSession.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('focusSessions', row as unknown as Record<string, unknown>);
      }
      case 'fitnessLogs': {
        const data = {
          date: str(payload.date),
          type: str(payload.type, 'run'),
          title: str(payload.title),
          durationMinutes: num(payload.durationMinutes, 0),
          distanceKm: num(payload.distanceKm, 0),
          exercisesCompleted: toJsonInput(payload.exercisesCompleted),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.fitnessLog.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('fitnessLogs', row as unknown as Record<string, unknown>);
      }
      case 'bodyMetrics': {
        const date = str(payload.date, entityId);
        const data = {
          date,
          weightKg: nullableNum(payload.weightKg),
          waterMl: num(payload.waterMl, 0),
          sleepHours: nullableNum(payload.sleepHours),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.bodyMetric.upsert({
          where: { userId_date: { userId, date } },
          create: { id: `${userId}_${date}`, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('bodyMetrics', { ...row, id: date } as unknown as Record<string, unknown>);
      }
      case 'englishLogs': {
        const data = {
          date: str(payload.date),
          skill: str(payload.skill, 'speaking'),
          durationMinutes: num(payload.durationMinutes, 0),
          topic: str(payload.topic),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.englishLog.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('englishLogs', row as unknown as Record<string, unknown>);
      }
      case 'vocabulary': {
        const data = {
          date: str(payload.date),
          word: str(payload.word),
          meaning: str(payload.meaning),
          example: str(payload.example),
          mastered: bool(payload.mastered),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.vocabularyItem.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('vocabulary', row as unknown as Record<string, unknown>);
      }
      case 'ieltsMocks': {
        const data = {
          date: str(payload.date),
          listening: num(payload.listening, 0),
          reading: num(payload.reading, 0),
          writing: num(payload.writing, 0),
          speaking: num(payload.speaking, 0),
          overall: num(payload.overall, 0),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.ieltsMockTest.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('ieltsMocks', row as unknown as Record<string, unknown>);
      }
      case 'codingProjects': {
        const data = {
          name: str(payload.name),
          description: str(payload.description),
          status: str(payload.status, 'active'),
          isDefault: bool(payload.isDefault),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.codingProject.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('codingProjects', row as unknown as Record<string, unknown>);
      }
      case 'codingLogs': {
        const rawProjectId = typeof payload.projectId === 'string' && payload.projectId ? payload.projectId : null;
        const projExists = rawProjectId
          ? await tx.codingProject.findFirst({ where: { id: rawProjectId, userId } })
          : null;
        const data = {
          projectId: projExists ? projExists.id : null,
          date: str(payload.date),
          durationMinutes: num(payload.durationMinutes, 0),
          objective: str(payload.objective),
          featuresCompleted: toJsonInput(payload.featuresCompleted),
          bugsResolved: toJsonInput(payload.bugsResolved),
          skillsLearned: toJsonInput(payload.skillsLearned),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.codingLog.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('codingLogs', row as unknown as Record<string, unknown>);
      }
      case 'salesLeads': {
        const data = {
          pharmacyName: str(payload.pharmacyName),
          contactPerson: str(payload.contactPerson),
          phone: str(payload.phone),
          location: str(payload.location),
          stage: str(payload.stage, 'new_lead'),
          estimatedValueNpr: num(payload.estimatedValueNpr, 0),
          followUpDate: str(payload.followUpDate),
          lastContactedDate: str(payload.lastContactedDate),
          demoCompleted: bool(payload.demoCompleted),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.salesLead.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('salesLeads', row as unknown as Record<string, unknown>);
      }
      case 'salesActivities': {
        const rawLeadId = typeof payload.leadId === 'string' && payload.leadId ? payload.leadId : null;
        const leadExists = rawLeadId
          ? await tx.salesLead.findFirst({ where: { id: rawLeadId, userId } })
          : null;
        const data = {
          leadId: leadExists ? leadExists.id : null,
          date: str(payload.date),
          pharmacyName: str(payload.pharmacyName),
          type: str(payload.type, 'outreach'),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.salesActivity.upsert({
          where: { id: entityId },
          create: { id: entityId, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('salesActivities', row as unknown as Record<string, unknown>);
      }
      case 'disciplineLogs': {
        const date = str(payload.date, entityId);
        const data = {
          date,
          reelsMinutes: payload.reelsMinutes === null || payload.reelsMinutes === undefined ? null : num(payload.reelsMinutes),
          limitMinutes: num(payload.limitMinutes, 30),
          urgesResisted: num(payload.urgesResisted, 0),
          distractions: toJsonInput(payload.distractions),
          notes: str(payload.notes),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.disciplineLog.upsert({
          where: { userId_date: { userId, date } },
          create: { id: `${userId}_${date}`, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('disciplineLogs', { ...row, id: date } as unknown as Record<string, unknown>);
      }
      case 'journalEntries': {
        const date = str(payload.date, entityId);
        const data = {
          date,
          accomplished: str(payload.accomplished),
          distracted: str(payload.distracted),
          avoided: str(payload.avoided),
          learned: str(payload.learned),
          tomorrowPriority: str(payload.tomorrowPriority),
          version: nextVersion,
          deletedAt: null,
        };
        const row = await tx.journalEntry.upsert({
          where: { userId_date: { userId, date } },
          create: { id: `${userId}_${date}`, userId, ...data },
          update: data,
        });
        return serializePrismaRecord('journalEntries', { ...row, id: date } as unknown as Record<string, unknown>);
      }
      case 'voiceRecordings':
        throw new Error('Voice recordings must be uploaded via /api/v1/files/voice');
    }
  }

  private async softDeleteRawRecord(
    tx: Prisma.TransactionClient,
    userId: string,
    entityType: SyncEntityType,
    entityId: string,
    nextVersion: number
  ): Promise<void> {
    const deletedAt = new Date();
    switch (entityType) {
      case 'tasks':
        await tx.dailyTask.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'focusSessions':
        await tx.focusSession.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'fitnessLogs':
        await tx.fitnessLog.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'bodyMetrics':
        await tx.bodyMetric.updateMany({ where: { userId, OR: [{ id: entityId }, { date: entityId }] }, data: { deletedAt, version: nextVersion } });
        break;
      case 'englishLogs':
        await tx.englishLog.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'vocabulary':
        await tx.vocabularyItem.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'ieltsMocks':
        await tx.ieltsMockTest.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'codingProjects':
        await tx.codingProject.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'codingLogs':
        await tx.codingLog.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'salesLeads':
        await tx.salesLead.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'salesActivities':
        await tx.salesActivity.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'disciplineLogs':
        await tx.disciplineLog.updateMany({ where: { userId, OR: [{ id: entityId }, { date: entityId }] }, data: { deletedAt, version: nextVersion } });
        break;
      case 'journalEntries':
        await tx.journalEntry.updateMany({ where: { userId, OR: [{ id: entityId }, { date: entityId }] }, data: { deletedAt, version: nextVersion } });
        break;
      case 'voiceRecordings':
        await tx.voiceRecording.updateMany({ where: { id: entityId, userId }, data: { deletedAt, version: nextVersion } });
        break;
      case 'settings':
      case 'activeTimer':
        break;
    }
  }

  async listEntities(
    userId: string,
    entityType: SyncEntityType,
    options?: { date?: string; includeDeleted?: boolean; limit?: number; offset?: number }
  ): Promise<Record<string, unknown>[]> {
    const baseWhere: Record<string, unknown> = { userId };
    if (!options?.includeDeleted && entityType !== 'settings' && entityType !== 'activeTimer') {
      baseWhere.deletedAt = null;
    }
    if (options?.date && entityType !== 'settings' && entityType !== 'activeTimer' && entityType !== 'codingProjects' && entityType !== 'salesLeads') {
      baseWhere.date = options.date;
    }

    const pagination = {
      ...(options?.limit ? { take: options.limit } : {}),
      ...(options?.offset ? { skip: options.offset } : {}),
    };

    let rows: unknown[] = [];
    switch (entityType) {
      case 'settings':
        rows = await this.prisma.userSettings.findMany({ where: { userId } });
        break;
      case 'activeTimer':
        rows = await this.prisma.activeTimerState.findMany({ where: { userId } });
        break;
      case 'tasks':
        rows = await this.prisma.dailyTask.findMany({ where: baseWhere, ...pagination });
        break;
      case 'focusSessions':
        rows = await this.prisma.focusSession.findMany({ where: baseWhere, ...pagination });
        break;
      case 'fitnessLogs':
        rows = await this.prisma.fitnessLog.findMany({ where: baseWhere, ...pagination });
        break;
      case 'bodyMetrics':
        rows = await this.prisma.bodyMetric.findMany({ where: baseWhere, ...pagination });
        break;
      case 'englishLogs':
        rows = await this.prisma.englishLog.findMany({ where: baseWhere, ...pagination });
        break;
      case 'vocabulary':
        rows = await this.prisma.vocabularyItem.findMany({ where: baseWhere, ...pagination });
        break;
      case 'ieltsMocks':
        rows = await this.prisma.ieltsMockTest.findMany({ where: baseWhere, ...pagination });
        break;
      case 'codingProjects':
        rows = await this.prisma.codingProject.findMany({ where: baseWhere, ...pagination });
        break;
      case 'codingLogs':
        rows = await this.prisma.codingLog.findMany({ where: baseWhere, ...pagination });
        break;
      case 'salesLeads':
        rows = await this.prisma.salesLead.findMany({ where: baseWhere, ...pagination });
        break;
      case 'salesActivities':
        rows = await this.prisma.salesActivity.findMany({ where: baseWhere, ...pagination });
        break;
      case 'disciplineLogs':
        rows = await this.prisma.disciplineLog.findMany({ where: baseWhere, ...pagination });
        break;
      case 'journalEntries':
        rows = await this.prisma.journalEntry.findMany({ where: baseWhere, ...pagination });
        break;
      case 'voiceRecordings':
        rows = await this.prisma.voiceRecording.findMany({ where: baseWhere, ...pagination });
        break;
    }

    return rows.map((r) => serializePrismaRecord(entityType, r as Record<string, unknown>));
  }

  async getEntity(
    userId: string,
    entityType: SyncEntityType,
    entityId: string
  ): Promise<Record<string, unknown> | null> {
    const raw = await this.fetchRawRecord(this.prisma, userId, entityType, entityId);
    if (!raw || raw.deletedAt) return null;
    return serializePrismaRecord(entityType, raw);
  }

  async applySyncMutation(
    userId: string,
    deviceId: string | null,
    mutation: SyncMutationInput
  ): Promise<SyncMutationResult> {
    return this.prisma.$transaction(async (tx) => {
      const existingOp = await tx.syncOperation.findUnique({
        where: { userId_clientMutationId: { userId, clientMutationId: mutation.clientMutationId } },
      });

      if (existingOp) {
        const snapshot = (existingOp.responseSnapshot ?? {}) as Partial<SyncMutationResult>;
        return {
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: mutation.operation,
          status: 'duplicate',
          version: existingOp.resultVersion,
          serverSeq: Number(existingOp.serverSeq),
          serverRecord: snapshot.serverRecord ?? null,
        };
      }

      const existingRaw = await this.fetchRawRecord(
        tx,
        userId,
        mutation.entityType,
        mutation.entityId
      );
      const existingVersion = existingRaw ? num(existingRaw.version, 1) : 0;

      // Version conflict check
      if (existingRaw && mutation.baseVersion > 0 && mutation.baseVersion < existingVersion) {
        const serializedExisting = serializePrismaRecord(mutation.entityType, existingRaw);

        if (
          mutation.entityType === 'journalEntries' &&
          mutation.operation === 'upsert' &&
          mutation.payload &&
          !existingRaw.deletedAt
        ) {
          const mergedPayload = mergeJournalFields(serializedExisting, mutation.payload);
          const nextVersion = existingVersion + 1;
          const saved = await this.upsertRawRecord(
            tx,
            userId,
            'journalEntries',
            mutation.entityId,
            mergedPayload,
            nextVersion
          );
          const ev = await tx.syncEvent.create({
            data: {
              userId,
              entityType: 'journalEntries',
              entityId: mutation.entityId,
              operation: 'upsert',
              version: nextVersion,
              payload: toJsonInput(saved),
            },
          });
          const result: SyncMutationResult = {
            clientMutationId: mutation.clientMutationId,
            entityType: 'journalEntries',
            entityId: mutation.entityId,
            operation: 'upsert',
            status: 'merged',
            version: nextVersion,
            serverSeq: Number(ev.seq),
            serverRecord: saved,
          };
          await tx.syncOperation.create({
            data: {
              userId,
              deviceId,
              clientMutationId: mutation.clientMutationId,
              entityType: mutation.entityType,
              entityId: mutation.entityId,
              operation: mutation.operation,
              baseVersion: mutation.baseVersion,
              resultVersion: nextVersion,
              status: 'merged',
              serverSeq: ev.seq,
              responseSnapshot: toJsonInput(result),
            },
          });
          return result;
        }

        const latestEv = await tx.syncEvent.findFirst({
          where: { userId },
          orderBy: { seq: 'desc' },
        });
        const conflict: SyncMutationResult = {
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: mutation.operation,
          status: 'conflict',
          version: existingVersion,
          serverSeq: latestEv ? Number(latestEv.seq) : 0,
          serverRecord: existingRaw.deletedAt ? null : serializedExisting,
          conflictReason: `Version conflict: client baseVersion ${mutation.baseVersion} < server version ${existingVersion}`,
        };
        await tx.syncOperation.create({
          data: {
            userId,
            deviceId,
            clientMutationId: mutation.clientMutationId,
            entityType: mutation.entityType,
            entityId: mutation.entityId,
            operation: mutation.operation,
            baseVersion: mutation.baseVersion,
            resultVersion: existingVersion,
            status: 'conflict',
            serverSeq: latestEv?.seq ?? BigInt(0),
            responseSnapshot: toJsonInput(conflict),
          },
        });
        return conflict;
      }

      const nextVersion = existingVersion + 1;

      if (mutation.operation === 'delete') {
        await this.softDeleteRawRecord(
          tx,
          userId,
          mutation.entityType,
          mutation.entityId,
          nextVersion
        );
        const ev = await tx.syncEvent.create({
          data: {
            userId,
            entityType: mutation.entityType,
            entityId: mutation.entityId,
            operation: 'delete',
            version: nextVersion,
            deletedAt: new Date(),
          },
        });
        const result: SyncMutationResult = {
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: 'delete',
          status: 'applied',
          version: nextVersion,
          serverSeq: Number(ev.seq),
          serverRecord: null,
        };
        await tx.syncOperation.create({
          data: {
            userId,
            deviceId,
            clientMutationId: mutation.clientMutationId,
            entityType: mutation.entityType,
            entityId: mutation.entityId,
            operation: 'delete',
            baseVersion: mutation.baseVersion,
            resultVersion: nextVersion,
            status: 'applied',
            serverSeq: ev.seq,
            responseSnapshot: toJsonInput(result),
          },
        });
        return result;
      }

      const saved = await this.upsertRawRecord(
        tx,
        userId,
        mutation.entityType,
        mutation.entityId,
        mutation.payload ?? {},
        nextVersion
      );
      const ev = await tx.syncEvent.create({
        data: {
          userId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: 'upsert',
          version: nextVersion,
          payload: toJsonInput(saved),
        },
      });

      const result: SyncMutationResult = {
        clientMutationId: mutation.clientMutationId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        operation: 'upsert',
        status: 'applied',
        version: nextVersion,
        serverSeq: Number(ev.seq),
        serverRecord: saved,
      };
      await tx.syncOperation.create({
        data: {
          userId,
          deviceId,
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: 'upsert',
          baseVersion: mutation.baseVersion,
          resultVersion: nextVersion,
          status: 'applied',
          serverSeq: ev.seq,
          responseSnapshot: toJsonInput(result),
        },
      });
      return result;
    });
  }

  async pullSyncEvents(
    userId: string,
    afterSeq: number,
    limit: number
  ): Promise<{ events: SyncEventRecord[]; nextCursor: number; hasMore: boolean }> {
    const rows = await this.prisma.syncEvent.findMany({
      where: { userId, seq: { gt: BigInt(afterSeq) } },
      orderBy: { seq: 'asc' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const nextCursor = page.length > 0 ? Number(page[page.length - 1].seq) : afterSeq;

    return {
      events: page.map((r) => ({
        seq: Number(r.seq),
        entityType: r.entityType as SyncEntityType,
        entityId: r.entityId,
        operation: r.operation as 'upsert' | 'delete',
        version: r.version,
        payload: (r.payload as Record<string, unknown> | null) ?? null,
        deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor,
      hasMore,
    };
  }

  async saveVoiceRecordingMeta(meta: VoiceRecordingMeta): Promise<VoiceRecordingMeta> {
    const row = await this.prisma.voiceRecording.create({
      data: {
        id: meta.id,
        userId: meta.userId,
        date: meta.date,
        title: meta.title,
        prompt: meta.prompt,
        durationSeconds: meta.durationSeconds,
        mimeType: meta.mimeType,
        fileSizeBytes: meta.fileSizeBytes,
        storageKey: meta.storageKey,
        sha256: meta.sha256,
        version: meta.version,
      },
    });
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    };
  }

  async getVoiceRecordingMeta(
    userId: string,
    id: string
  ): Promise<VoiceRecordingMeta | null> {
    const row = await this.prisma.voiceRecording.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!row) return null;
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: null,
    };
  }

  async deleteVoiceRecordingMeta(userId: string, id: string): Promise<boolean> {
    const res = await this.prisma.voiceRecording.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return res.count > 0;
  }

  async listVoiceRecordingsMeta(userId: string): Promise<VoiceRecordingMeta[]> {
    const rows = await this.prisma.voiceRecording.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: null,
    }));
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
      snapshot[t] = t === 'settings' || t === 'activeTimer' ? rows[0] ?? null : rows;
    }
    return snapshot;
  }
}
