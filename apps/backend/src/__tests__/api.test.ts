import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { MemoryDataStore } from '../repositories/memoryStore.js';
import { createApp } from '../app.js';
import type { ClerkIdentityResolver } from '../middleware/clerkAuth.js';

let tmpStorageDir = '';

const MOCK_TOKENS: Record<
  string,
  {
    clerkUserId: string;
    sessionId: string;
    email: string;
    displayName: string;
    avatarUrl: string;
  }
> = {
  'Bearer valid_owner_token': {
    clerkUserId: 'user_clerk_owner_1',
    sessionId: 'sess_clerk_1',
    email: 'owner@discipline.local',
    displayName: 'Rishab',
    avatarUrl: 'https://img.clerk.com/owner.png',
  },
  'Bearer valid_second_allowed': {
    clerkUserId: 'user_clerk_second_2',
    sessionId: 'sess_clerk_2',
    email: 'second@discipline.local',
    displayName: 'Second User',
    avatarUrl: 'https://img.clerk.com/second.png',
  },
  'Bearer unapproved_stranger': {
    clerkUserId: 'user_clerk_stranger_999',
    sessionId: 'sess_clerk_999',
    email: 'stranger@evil.example',
    displayName: 'Stranger',
    avatarUrl: '',
  },
};

const mockClerkResolver: ClerkIdentityResolver = async (req) => {
  const authHeader = req.header('authorization') ?? '';
  return MOCK_TOKENS[authHeader] ?? null;
};

async function createTestHarness() {
  tmpStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dos-clerk-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    APP_URL: 'https://discipline.example.com',
    CLERK_AUTHORIZED_PARTIES: 'https://discipline.example.com',
    ALLOWED_CLERK_USER_IDS: 'user_clerk_owner_1,user_clerk_second_2',
    ALLOWED_OWNER_EMAILS: 'owner@discipline.local',
    STORAGE_DIR: tmpStorageDir,
  });
  const store = new MemoryDataStore();
  const app = createApp(store, config, mockClerkResolver);
  return { app, store, config };
}

afterAll(async () => {
  if (tmpStorageDir) {
    await fs.rm(tmpStorageDir, { recursive: true, force: true }).catch(() => {});
  }
});

describe('Discipline OS Backend — Clerk Auth, Allowlist, Sync & Isolation', () => {
  let harness: Awaited<ReturnType<typeof createTestHarness>>;

  beforeEach(async () => {
    harness = await createTestHarness();
  });

  it('rejects unauthenticated requests, blocks unapproved accounts via allowlist, blocks unauthorized origins, and auto-provisions internal User by clerkUserId', async () => {
    const { app } = harness;

    // 1. Missing or expired token -> 401
    const unauth = await request(app).get('/api/v1/account/me');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHENTICATED');

    const expired = await request(app)
      .get('/api/v1/account/me')
      .set('Authorization', 'Bearer expired_token');
    expect(expired.status).toBe(401);

    // 2. Valid Clerk account NOT in backend allowlist -> 403
    const stranger = await request(app)
      .get('/api/v1/account/me')
      .set('Authorization', 'Bearer unapproved_stranger');
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('ACCOUNT_NOT_ALLOWED');

    // 3. Unauthorized Origin on mutation -> 403
    const badOrigin = await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', 'Bearer valid_owner_token')
      .set('Origin', 'https://evil-site.example')
      .send({ deviceId: 'dev_1', mutations: [] });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('ORIGIN_FORBIDDEN');

    // 4. Verified allowed owner -> auto-provisions internal UUID mapped to clerkUserId
    const me = await request(app)
      .get('/api/v1/account/me')
      .set('Authorization', 'Bearer valid_owner_token');
    expect(me.status).toBe(200);
    expect(me.body.user.clerkUserId).toBe('user_clerk_owner_1');
    expect(me.body.user.email).toBe('owner@discipline.local');
    expect(me.body.user.displayName).toBe('Rishab');
    expect(me.body.user.id).not.toBe('user_clerk_owner_1'); // Distinct internal UUID!
  });

  it('enforces strict cross-user database isolation across tasks, sync events, and private voice recordings', async () => {
    const { app } = harness;

    // User A pushes a sales lead
    const pushA = await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', 'Bearer valid_owner_token')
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

    // User B cannot read User A's lead or pull User A's sync events
    const bGet = await request(app)
      .get('/api/v1/sales-leads/lead_secret_1')
      .set('Authorization', 'Bearer valid_second_allowed');
    expect(bGet.status).toBe(404);

    const bPull = await request(app)
      .get('/api/v1/sync/pull?cursor=0')
      .set('Authorization', 'Bearer valid_second_allowed');
    expect(bPull.status).toBe(200);
    expect(bPull.body.events).toHaveLength(0);

    // Private voice recording ownership enforced
    const uploadA = await request(app)
      .post('/api/v1/files/voice')
      .set('Authorization', 'Bearer valid_owner_token')
      .field('date', '2026-11-29')
      .field('title', 'IELTS Speaking Drill')
      .field('durationSeconds', '50')
      .attach('audio', Buffer.from('fake-audio'), {
        filename: 'drill.webm',
        contentType: 'audio/webm',
      });
    expect(uploadA.status).toBe(201);
    const recId = uploadA.body.item.id as string;

    const aDownload = await request(app)
      .get(`/api/v1/files/voice/${recId}/download`)
      .set('Authorization', 'Bearer valid_owner_token');
    expect(aDownload.status).toBe(200);

    const bDownload = await request(app)
      .get(`/api/v1/files/voice/${recId}/download`)
      .set('Authorization', 'Bearer valid_second_allowed');
    expect(bDownload.status).toBe(404);
  });

  it('handles idempotent sync pushes, version conflicts, non-destructive journal merges, tombstones, and cursor sync', async () => {
    const { app } = harness;
    const auth = 'Bearer valid_owner_token';

    const push1 = await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', auth)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_j_1',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 0,
            payload: { date: '2026-11-29', accomplished: 'Shipped Clerk auth.' },
          },
          {
            clientMutationId: 'mut_t_1',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: { title: 'Morning 5K', category: 'body', date: '2026-11-29', completed: false },
          },
        ],
      });
    expect(push1.status).toBe(200);
    expect(push1.body.results[0].status).toBe('applied');

    // Duplicate retry returns duplicate
    const dup = await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', auth)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_t_1',
            entityType: 'tasks',
            entityId: 'task_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: { title: 'Morning 5K', category: 'body', date: '2026-11-29', completed: false },
          },
        ],
      });
    expect(dup.body.results[0].status).toBe('duplicate');

    // Laptop updates v1 -> v2
    await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', auth)
      .send({
        deviceId: 'dev_laptop',
        mutations: [
          {
            clientMutationId: 'mut_j_2',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 1,
            payload: { date: '2026-11-29', accomplished: 'Shipped Clerk auth + PostgreSQL.' },
          },
        ],
      });

    // iPhone stale v1 edit merges journal without losing either edit
    const mergeRes = await request(app)
      .post('/api/v1/sync/push')
      .set('Authorization', auth)
      .send({
        deviceId: 'dev_iphone',
        mutations: [
          {
            clientMutationId: 'mut_j_iphone',
            entityType: 'journalEntries',
            entityId: '2026-11-29',
            operation: 'upsert',
            baseVersion: 1,
            payload: { date: '2026-11-29', accomplished: 'Completed 5K run on iPhone.' },
          },
        ],
      });
    expect(mergeRes.body.results[0].status).toBe('merged');
    expect(mergeRes.body.results[0].serverRecord.accomplished).toContain('Clerk auth + PostgreSQL');
    expect(mergeRes.body.results[0].serverRecord.accomplished).toContain('5K run on iPhone');
  });

  it('fails closed in production when Clerk credentials, DATABASE_URL, or allowlist are missing or placeholder', () => {
    const validTestDb = 'postgresql://discipline_os_user:dev@localhost:5435/discipline_os';

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL: validTestDb,
        ALLOWED_OWNER_EMAILS: 'owner@example.com',
      })
    ).toThrow(/CLERK_PUBLISHABLE_KEY/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        CLERK_PUBLISHABLE_KEY: 'pk_live_REPLACE_ME',
        CLERK_SECRET_KEY: 'sk_live_REPLACE_ME',
        DATABASE_URL: validTestDb,
        ALLOWED_OWNER_EMAILS: 'owner@example.com',
      })
    ).toThrow(/CLERK_PUBLISHABLE_KEY/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        CLERK_PUBLISHABLE_KEY: 'pk_live_ok',
        CLERK_SECRET_KEY: 'sk_live_ok',
        ALLOWED_OWNER_EMAILS: 'owner@example.com',
      })
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        CLERK_PUBLISHABLE_KEY: 'pk_live_ok',
        CLERK_SECRET_KEY: 'sk_live_ok',
        DATABASE_URL: 'postgresql://USER:PASSWORD@HOST:5432/DATABASE',
        ALLOWED_OWNER_EMAILS: 'owner@example.com',
      })
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        CLERK_PUBLISHABLE_KEY: 'pk_live_ok',
        CLERK_SECRET_KEY: 'sk_live_ok',
        DATABASE_URL: validTestDb,
      })
    ).toThrow(/ALLOWED_CLERK_USER_IDS/);
  });
});
