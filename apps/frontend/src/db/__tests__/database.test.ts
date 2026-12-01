import { afterEach, describe, expect, it } from 'vitest';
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
