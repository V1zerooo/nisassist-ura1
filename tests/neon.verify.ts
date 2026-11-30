import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { neonConfig, Pool } from '@neondatabase/serverless';
import { createApp } from '../server/app.ts';
import { hashDeviceId, hashSessionToken } from '../server/security.ts';
import { NeonRequestStore } from '../server/store.ts';
import type { SupportRequest } from '../shared/types.ts';

if (typeof globalThis.WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

function extractCookies(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function main(): Promise<void> {
  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  const moderatorPassword = (process.env.MODERATOR_PASSWORD ?? '').trim();

  if (!databaseUrl) {
    console.error('FAIL: DATABASE_URL is not configured in server environment secrets.');
    process.exit(1);
  }
  if (!moderatorPassword) {
    console.error('FAIL: MODERATOR_PASSWORD is required to verify live moderator authentication.');
    process.exit(1);
  }

  const createdCodes: string[] = [];
  const usedDeviceHashes: string[] = [];
  const usedAdminTokenHashes: string[] = [];

  const store1 = new NeonRequestStore(databaseUrl);
  const health = await store1.checkHealth();
  assert.equal(health.ok, true, `Database health failed: ${health.errorCode} ${health.message}`);
  console.log('PASS: Connected to live Neon PostgreSQL database and verified schema.');

  await store1.seedIfEmpty();
  const seeded = await store1.listAllRequests();
  assert(seeded.length >= 10, `Expected at least 10 seeded requests, found ${seeded.length}`);
  console.log(`PASS: Verified requests table contains ${seeded.length} records (seed verified).`);

  const app1 = createApp(store1);
  const s1 = http.createServer(app1);
  await new Promise<void>((resolve) => s1.listen(0, '127.0.0.1', () => resolve()));
  const url1 = `http://127.0.0.1:${(s1.address() as { port: number }).port}`;

  let adminCookie = '';
  let deviceCookie = '';
  let testCode = '';

  try {
    // 1. Real student submission
    const res1 = await fetch(`${url1}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({
        category: 'Equipment',
        description: `Live Neon verification request ${crypto.randomUUID()}`,
        room: 'Verify-101',
      }),
    });
    assert.equal(res1.status, 201, `Expected 201 on first submission, got ${res1.status}`);
    const body1 = (await res1.json()) as { request: SupportRequest };
    testCode = body1.request.publicCode;
    createdCodes.push(testCode);
    deviceCookie = extractCookies(res1);

    const rawDeviceId = deviceCookie
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('nis_device_id='))
      ?.split('=')[1];
    if (rawDeviceId) {
      usedDeviceHashes.push(hashDeviceId(decodeURIComponent(rawDeviceId)));
    }

    // 2. Concurrent burst (5 simultaneous requests from same device -> only 2 more succeed)
    const burst = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        fetch(`${url1}/api/requests`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'NISAssist',
            Cookie: deviceCookie,
          },
          body: JSON.stringify({
            category: 'Idea',
            description: `Live Neon concurrent rate limit test #${i}`,
          }),
        })
      )
    );
    const burstOk = burst.filter((r) => r.status === 201);
    const burstBlocked = burst.filter((r) => r.status === 429);
    for (const okRes of burstOk) {
      const okJson = (await okRes.json()) as { request: SupportRequest };
      createdCodes.push(okJson.request.publicCode);
    }
    assert.equal(burstOk.length, 2, `Expected 2 successes in burst, got ${burstOk.length}`);
    assert.equal(burstBlocked.length, 3, `Expected 3 rate-limited in burst, got ${burstBlocked.length}`);
    console.log('PASS: Concurrent PostgreSQL SELECT FOR UPDATE rate limit enforced (3 max, 429 on excess).');

    // 3. Moderator authentication & status transitions
    const loginRes = await fetch(`${url1}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ password: moderatorPassword }),
    });
    assert.equal(loginRes.status, 200, `Moderator login failed with status ${loginRes.status}`);
    adminCookie = extractCookies(loginRes);
    const rawSessionToken = adminCookie
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('nis_admin_session='))
      ?.split('=')[1];
    if (rawSessionToken) {
      usedAdminTokenHashes.push(hashSessionToken(decodeURIComponent(rawSessionToken)));
    }

    const inProgRes = await fetch(`${url1}/api/admin/requests/${testCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
        moderatorReply: 'Live Neon moderator reply verification.',
      }),
    });
    assert.equal(inProgRes.status, 200);

    const rejectFail = await fetch(`${url1}/api/admin/requests/${testCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: 'REJECTED', rejectionReason: '' }),
    });
    assert.equal(rejectFail.status, 400);

    const resolveRes = await fetch(`${url1}/api/admin/requests/${testCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        moderatorReply: 'Verified live in Neon PostgreSQL.',
      }),
    });
    assert.equal(resolveRes.status, 200);
    console.log('PASS: Moderator auth, reply, mandatory rejection reason guard, and status transitions verified live.');
  } finally {
    await new Promise<void>((resolve, reject) => s1.close((e) => (e ? reject(e) : resolve())));
    await store1.close();
  }

  // 4. Restart simulation (new NeonRequestStore + new Express server)
  const store2 = new NeonRequestStore(databaseUrl);
  const app2 = createApp(store2);
  const s2 = http.createServer(app2);
  await new Promise<void>((resolve) => s2.listen(0, '127.0.0.1', () => resolve()));
  const url2 = `http://127.0.0.1:${(s2.address() as { port: number }).port}`;

  try {
    // Track from another device (no cookies)
    const trackRes = await fetch(`${url2}/api/requests/track/${testCode}`);
    assert.equal(trackRes.status, 200);
    const trackJson = (await trackRes.json()) as { request: SupportRequest };
    assert.equal(trackJson.request.status, 'RESOLVED');
    console.log('PASS: Tracking lookup from a separate device persisted after server restart.');

    // Session cookie still valid across restart
    const adminListRes = await fetch(`${url2}/api/admin/requests`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminListRes.status, 200);
    console.log('PASS: Moderator session persisted in PostgreSQL across server restart.');

    // Rate limit still enforced across restart
    const blockedRes = await fetch(`${url2}/api/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: deviceCookie,
      },
      body: JSON.stringify({ category: 'Other', description: 'Should be blocked after restart' }),
    });
    assert.equal(blockedRes.status, 429);
    console.log('PASS: 3/hour rate limit persisted in PostgreSQL across server restart.');

    // Logout revocation
    const logoutRes = await fetch(`${url2}/api/admin/logout`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'NISAssist', Cookie: adminCookie },
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${url2}/api/admin/requests`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(afterLogout.status, 401);
    console.log('PASS: Logout revoked moderator session in PostgreSQL.');
  } finally {
    await new Promise<void>((resolve, reject) => s2.close((e) => (e ? reject(e) : resolve())));
    await store2.close();

    // Cleanup synthetic verification records without touching the 10 seed requests
    const cleanupPool = new Pool({ connectionString: databaseUrl });
    try {
      for (const code of createdCodes) {
        await cleanupPool.query('DELETE FROM requests WHERE public_code = $1', [code]);
      }
      for (const devHash of usedDeviceHashes) {
        await cleanupPool.query('DELETE FROM rate_limits WHERE device_hash = $1', [devHash]);
      }
      for (const tokHash of usedAdminTokenHashes) {
        await cleanupPool.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokHash]);
      }
      console.log('PASS: Cleaned up synthetic verification rows; 10 seed requests preserved.');
    } finally {
      await cleanupPool.end();
    }
  }
}

main().catch((err) => {
  console.error('Live Neon verification failed:', err);
  process.exit(1);
});
