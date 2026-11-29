import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { hashPassword } from '../lib/crypto.js';
import { MemoryDataStore } from '../repositories/memoryStore.js';
import { createApp } from '../app.js';

let tmpStorageDir = '';

async function createTestHarness() {
  tmpStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dos-storage-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    SESSION_SECRET: 'test_secret_at_least_32_characters_long_123456',
    STORAGE_DIR: tmpStorageDir,
    LOGIN_MAX_ATTEMPTS: '3',
    LOGIN_LOCKOUT_MINUTES: '15',
  });
  const store = new MemoryDataStore();
  const app = createApp(store, config);

  const hashA = await hashPassword('StrongOwnerPass!2026');
  const userA = await store.createUser({ email: 'owner@discipline.local', passwordHash: hashA });

  const hashB = await hashPassword('SecondUserPass!2026');
  const userB = await store.createUser({ email: 'other@discipline.local', passwordHash: hashB });

  return { app, store, config, userA, userB };
}

async function loginAgent(
  app: import('express').Express,
  email: string,
  password: string,
  deviceId = 'dev_laptop_1'
) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({
    email,
    password,
    deviceId,
    deviceName: deviceId,
    platform: 'web',
  });
  return { agent, res, csrf: res.body.csrfToken as string };
}

afterAll(async () => {
  if (tmpStorageDir) {
    await fs.rm(tmpStorageDir, { recursive: true, force: true }).catch(() => {});
  }
});

describe('Discipline OS Backend — Auth, Security, Sync & Isolation', () => {
  let harness: Awaited<ReturnType<typeof createTestHarness>>;

  beforeEach(async () => {
    harness = await createTestHarness();
  });

  it('disables public registration, enforces HttpOnly cookies, CSRF, brute-force lockout, and session revocation', async () => {
    const { app } = harness;

    // 1. Public registration disabled
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'attacker@example.com',
      password: 'Password123456!',
    });
    expect(reg.status).toBe(403);
    expect(reg.body.error.code).toBe('REGISTRATION_DISABLED');

    // 2. Failed logins lock account after LOGIN_MAX_ATTEMPTS (3)
    for (let i = 0; i < 3; i++) {
      const bad = await request(app).post('/api/v1/auth/login').send({
        email: 'owner@discipline.local',
        password: 'WrongPassword123',
      });
      expect(bad.status).toBe(401);
    }
    const locked = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@discipline.local',
      password: 'StrongOwnerPass!2026',
    });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');

    // Unlock cleanly for valid login test
    await harness.store.resetUserLoginFailures(harness.userA.id);

    const { agent, res, csrf } = await loginAgent(
      app,
      'owner@discipline.local',
      'StrongOwnerPass!2026',
      'dev_iphone_1'
    );
    expect(res.status).toBe(200);
    const setCookies = res.headers['set-cookie'] as unknown as string[];
    expect(setCookies.some((c) => c.includes('dos_session=') && c.includes('HttpOnly'))).toBe(true);

    // 3. Rejects state-changing requests without CSRF header
    const noCsrf = await agent.post('/api/v1/sync/push').send({
      deviceId: 'dev_iphone_1',
      mutations: [],
    });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    // 4. Accepts valid CSRF header
    const withCsrf = await agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', csrf)
      .send({ deviceId: 'dev_iphone_1', mutations: [] });
    expect(withCsrf.status).toBe(200);

    // 5. Lists active sessions & logs out cleanly
    const sessionsRes = await agent.get('/api/v1/auth/sessions');
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.sessions).toHaveLength(1);

    const logoutRes = await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', csrf);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('enforces strict cross-user data isolation on tasks, sync events, and private voice files', async () => {
    const { app } = harness;
    const a = await loginAgent(app, 'owner@discipline.local', 'StrongOwnerPass!2026', 'dev_a');
    const b = await loginAgent(app, 'other@discipline.local', 'SecondUserPass!2026', 'dev_b');

    // User A pushes a sales lead
    const pushA = await a.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', a.csrf)
      .send({
        deviceId: 'dev_a',
        mutations: [
          {
            clientMutationId: 'mut_a_1',
            entityType: 'salesLeads',
            entityId: 'lead_secret_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: { pharmacyName: 'Secret Pharmacy', estimatedValueNpr: 30000 },
          },
        ],
      });
    expect(pushA.status).toBe(200);

    // User B tries to read User A's lead directly and via sync pull
    const bGet = await b.agent.get('/api/v1/sales-leads/lead_secret_1');
    expect(bGet.status).toBe(404);

    const bPull = await b.agent.get('/api/v1/sync/pull?cursor=0');
    expect(bPull.status).toBe(200);
    expect(bPull.body.events).toHaveLength(0);

    // User A uploads private voice recording; User B gets 404 attempting download
    const uploadA = await a.agent
      .post('/api/v1/files/voice')
      .set('X-CSRF-Token', a.csrf)
      .field('date', '2026-11-29')
      .field('title', 'MeroPharma Pitch')
      .field('durationSeconds', '45')
      .attach('audio', Buffer.from('fake-webm-audio-bytes'), {
        filename: 'pitch.webm',
        contentType: 'audio/webm',
      });
    expect(uploadA.status).toBe(201);
    const recId = uploadA.body.item.id as string;

    const aDownload = await a.agent.get(`/api/v1/files/voice/${recId}/download`);
    expect(aDownload.status).toBe(200);

    const bDownload = await b.agent.get(`/api/v1/files/voice/${recId}/download`);
    expect(bDownload.status).toBe(404);
  });

  it('handles idempotent duplicate mutations, version conflicts, non-destructive journal merges, tombstones, and incremental cursor sync between Laptop and iPhone', async () => {
    const { app } = harness;
    const laptop = await loginAgent(app, 'owner@discipline.local', 'StrongOwnerPass!2026', 'dev_laptop');
    const iphone = await loginAgent(app, 'owner@discipline.local', 'StrongOwnerPass!2026', 'dev_iphone');

    // 1. Laptop creates task + journal entry
    const push1 = await laptop.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', laptop.csrf)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_task_1',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: { title: 'Run 5K', category: 'body', date: '2026-11-29', completed: false },
          },
          {
            clientMutationId: 'mut_journal_1',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 0,
            payload: { date: '2026-11-29', accomplished: 'Shipped MeroPharma sync backend.' },
          },
        ],
      });
    expect(push1.status).toBe(200);
    expect(push1.body.results[0].status).toBe('applied');
    expect(push1.body.results[0].version).toBe(1);

    // 2. Duplicate retry of exact same clientMutationId returns duplicate without creating duplicates
    const dupRetry = await laptop.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', laptop.csrf)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_task_1',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: { title: 'Run 5K', category: 'body', date: '2026-11-29', completed: false },
          },
        ],
      });
    expect(dupRetry.body.results[0].status).toBe('duplicate');

    // 3. iPhone pulls incrementally from cursor 0 -> gets both records
    const pullIphone = await iphone.agent.get('/api/v1/sync/pull?cursor=0&deviceId=dev_iphone');
    expect(pullIphone.status).toBe(200);
    expect(pullIphone.body.events).toHaveLength(2);
    const cursorAfterPull = pullIphone.body.nextCursor as number;

    // 4. Laptop updates task (v1 -> v2) and journal (v1 -> v2)
    await laptop.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', laptop.csrf)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_task_2',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 1,
            payload: { title: 'Run 5K', category: 'body', date: '2026-11-29', completed: true },
          },
          {
            clientMutationId: 'mut_journal_2',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 1,
            payload: {
              date: '2026-11-29',
              accomplished: 'Shipped MeroPharma sync backend.',
              learned: 'Monotonic server cursors beat client clocks.',
            },
          },
        ],
      });

    // 5. iPhone (offline, still at baseVersion 1) pushes conflicting edits to task AND journal
    const iphoneConflictPush = await iphone.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', iphone.csrf)
      .send({
        deviceId: 'dev_iphone',
        mutations: [
          {
            clientMutationId: 'mut_iphone_task_conflict',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 1,
            payload: { title: 'Run 10K instead', category: 'body', date: '2026-11-29', completed: false },
          },
          {
            clientMutationId: 'mut_iphone_journal_merge',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 1,
            payload: {
              date: '2026-11-29',
              accomplished: 'Practiced 20m IELTS speaking on iPhone.',
              tomorrowPriority: 'Close 2 pharmacy demos.',
            },
          },
        ],
      });

    // Task returns explicit conflict (no silent blind overwrite!)
    expect(iphoneConflictPush.body.results[0].status).toBe('conflict');
    expect(iphoneConflictPush.body.results[0].serverRecord.completed).toBe(true);

    // Journal merges non-destructively — BOTH Laptop and iPhone prose preserved!
    expect(iphoneConflictPush.body.results[1].status).toBe('merged');
    expect(iphoneConflictPush.body.results[1].serverRecord.accomplished).toContain(
      'Shipped MeroPharma sync backend.'
    );
    expect(iphoneConflictPush.body.results[1].serverRecord.accomplished).toContain(
      'Practiced 20m IELTS speaking on iPhone.'
    );
    expect(iphoneConflictPush.body.results[1].serverRecord.learned).toBe(
      'Monotonic server cursors beat client clocks.'
    );
    expect(iphoneConflictPush.body.results[1].serverRecord.tomorrowPriority).toBe(
      'Close 2 pharmacy demos.'
    );

    // 6. Deletion tombstone syncs cleanly to iPhone
    await laptop.agent
      .post('/api/v1/sync/push')
      .set('X-CSRF-Token', laptop.csrf)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_del_task_1',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'delete',
            baseVersion: 2,
          },
        ],
      });

    const pullDelta = await iphone.agent.get(
      `/api/v1/sync/pull?cursor=${cursorAfterPull}&deviceId=dev_iphone`
    );
    const deleteEvents = (pullDelta.body.events as { operation: string; entityId: string }[]).filter(
      (e) => e.operation === 'delete' && e.entityId === 'task_1'
    );
    expect(deleteEvents).toHaveLength(1);
  });
});
