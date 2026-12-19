import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DisciplineOSDatabase,
  exportAllData,
  importAllData,
  initializeDatabase,
  resetAllData,
} from '@/db/database';

let testDb: DisciplineOSDatabase | null = null;

afterEach(async () => {
  if (testDb) {
    await testDb.delete();
    testDb = null;
  }
});

describe('IndexedDB persistence, MeroPharma default, export & import', () => {
  it('replaces stale queued uploads with restored data and deletion tombstones', async () => {
    testDb = new DisciplineOSDatabase(`RestoreQueue_${crypto.randomUUID()}`);
    const database = testDb;
    await initializeDatabase(database);
    const task = {
      id: 'restore_task', title: 'Backed-up title', category: 'coding' as const,
      date: '2026-12-01', completed: false, completedAt: null, important: false,
      notes: '', createdAt: '2026-12-01T00:00:00Z',
    };
    await database.tasks.put(task);
    const backup = await exportAllData(database);
    await database.entityVersions.put({
      key: 'tasks:restore_task', entityType: 'tasks', entityId: task.id,
      version: 3, updatedAt: task.createdAt,
    });
    await database.tasks.update(task.id, { title: 'Stale pending edit' });
    await database.tasks.put({ ...task, id: 'removed_task', title: 'Remove on restore' });
    await database.activeTimer.update('current-timer', { status: 'paused', accumulatedSeconds: 120 });
    await vi.waitFor(async () => {
      const pending = await database.syncQueue.where('entityType').equals('tasks').toArray();
      expect(pending).toHaveLength(2);
      expect(pending.find((item) => item.entityId === task.id)?.payload?.title).toBe('Stale pending edit');
      expect(await database.syncQueue.where('entityType').equals('activeTimer').count()).toBe(1);
    });
    const oldIds = (await database.syncQueue.where('entityType').equals('tasks').toArray()).map((item) => item.id);
    const timerMutation = await database.syncQueue.where('entityType').equals('activeTimer').first();

    await importAllData(backup, database);

    expect((await database.tasks.get(task.id))?.title).toBe('Backed-up title');
    expect(await database.tasks.get('removed_task')).toBeUndefined();
    const queued = await database.syncQueue.where('entityType').equals('tasks').toArray();
    expect(queued).toHaveLength(2);
    const restored = queued.find((item) => item.entityId === task.id);
    expect(restored?.operation).toBe('upsert');
    expect(restored?.payload?.title).toBe('Backed-up title');
    expect(restored?.baseVersion).toBe(3);
    expect(queued.find((item) => item.entityId === 'removed_task')?.operation).toBe('delete');
    expect(queued.every((item) => !oldIds.includes(item.id))).toBe(true);
    expect(await database.syncQueue.where('entityType').equals('activeTimer').first()).toEqual(timerMutation);
  });

  it('initializes settings (Asia/Kathmandu, NPR) and MeroPharma default project', async () => {
    testDb = new DisciplineOSDatabase(`TestDB_${Date.now()}_1`);
    await initializeDatabase(testDb);

    const settings = await testDb.settings.get('app-settings');
    expect(settings?.timezone).toBe('Asia/Kathmandu');
    expect(settings?.currency).toBe('NPR');

    const projects = await testDb.codingProjects.toArray();
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe('MeroPharma');
    expect(projects[0].isDefault).toBe(true);
  });

  it('exports, resets, and restores full JSON backup cleanly', async () => {
    testDb = new DisciplineOSDatabase(`TestDB_${Date.now()}_2`);
    await initializeDatabase(testDb);

    await testDb.salesLeads.put({
      id: 'lead_1',
      pharmacyName: 'Kathmandu Care Pharmacy',
      contactPerson: 'Suman Shrestha',
      phone: '9841000000',
      location: 'Baneshwor',
      stage: 'paying_customer',
      estimatedValueNpr: 24000,
      followUpDate: '',
      lastContactedDate: '2026-11-29',
      demoCompleted: true,
      notes: 'Annual plan',
      createdAt: '2026-11-29T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
    });

    const exported = await exportAllData(testDb);
    expect(exported.salesLeads).toHaveLength(1);

    await resetAllData(testDb);
    expect(await testDb.salesLeads.count()).toBe(0);

    await importAllData(exported, testDb);
    const restored = await testDb.salesLeads.get('lead_1');
    expect(restored?.pharmacyName).toBe('Kathmandu Care Pharmacy');
    expect(restored?.estimatedValueNpr).toBe(24000);
  });

  it('rejects malformed backup JSON safely', async () => {
    testDb = new DisciplineOSDatabase(`TestDB_${Date.now()}_3`);
    await initializeDatabase(testDb);

    await expect(importAllData({ app: 'WrongApp' }, testDb)).rejects.toThrow(
      /Invalid backup file/
    );
  });

  it('rejects malformed records and impossible dates before replacing local data', async () => {
    testDb = new DisciplineOSDatabase(`TestDB_${Date.now()}_invalid_records`);
    await initializeDatabase(testDb);
    const backup = await exportAllData(testDb);
    for (const invalid of [
      { ...backup, codingLogs: [{ id: 'broken', durationMinutes: 'oops' }] },
      { ...backup, tasks: [null] },
      { ...backup, settings: { ...backup.settings, challengeStartDate: '2026-02-30' } },
    ]) {
      await expect(importAllData(invalid, testDb)).rejects.toThrow(/Invalid backup file/);
      expect(await testDb.codingProjects.count()).toBe(1);
      expect((await testDb.settings.get('app-settings'))?.challengeStartDate).toBe(backup.settings.challengeStartDate);
    }
  });
});
