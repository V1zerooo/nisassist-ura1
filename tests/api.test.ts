import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { DIRTY_DOZEN_PAYLOADS } from '../firestore.rules.test.ts';
import { createApp } from '../server/app.ts';
import {
  InMemoryTestStore,
  NeonRequestStore,
  type PostgresClientLike,
  type PostgresPoolLike,
  type PostgresQueryResult,
} from '../server/store.ts';
import { PUBLIC_CODE_REGEX, type SupportRequest } from '../shared/types.ts';

interface TestServer {
  baseUrl: string;
  store: InMemoryTestStore;
  close: () => Promise<void>;
}

async function startTestServer(): Promise<TestServer> {
  const store = new InMemoryTestStore();
  await store.seedIfEmpty();
  const app = createApp(store);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    store,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

/**
 * Simulates a WebSocket PostgreSQL Pool with real async row locking (FOR UPDATE),
 * advisory locks, and BEGIN/COMMIT/ROLLBACK rollback isolation to test
 * NeonRequestStore's SQL parameterization and concurrency safety offline.
 */
function createTransactionalPostgresTestPool(): PostgresPoolLike & {
  queries: Array<{ sql: string; params?: unknown[] }>;
  tablesCreated: Set<string>;
} {
  type Row = Record<string, unknown>;
  const tables = {
    requests: new Map<string, Row>(),
    rate_limits: new Map<string, Row>(),
    admin_sessions: new Map<string, Row>(),
    admin_config: new Map<string, Row>(),
  };
  const tablesCreated = new Set<string>();
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const lockChains = new Map<string, Promise<void>>();

  type TxState = {
    requests: Map<string, Row>;
    rate_limits: Map<string, Row>;
    admin_sessions: Map<string, Row>;
    admin_config: Map<string, Row>;
    dirtyRequests: Set<string>;
    dirtyRateLimits: Set<string>;
    dirtyAdminSessions: Set<string>;
    dirtyAdminConfig: Set<string>;
  };

  async function acquireLock(
    key: string,
    heldLocks: Map<string, () => void>,
    txState: TxState | null
  ): Promise<void> {
    if (heldLocks.has(key)) {
      return;
    }
    const prev = lockChains.get(key) ?? Promise.resolve();
    let releaseFn!: () => void;
    const next = new Promise<void>((resolve) => {
      releaseFn = resolve;
    });
    lockChains.set(key, prev.then(() => next));
    await prev;
    heldLocks.set(key, releaseFn);

    // Refresh the newly locked row from committed state (Read Committed / FOR UPDATE)
    if (txState) {
      if (key.startsWith('rate_limits:')) {
        const k = key.slice('rate_limits:'.length);
        const committed = tables.rate_limits.get(k);
        if (committed) txState.rate_limits.set(k, structuredClone(committed));
      } else if (key.startsWith('requests:')) {
        const k = key.slice('requests:'.length);
        const committed = tables.requests.get(k);
        if (committed) txState.requests.set(k, structuredClone(committed));
      } else if (key.startsWith('advisory:')) {
        txState.requests = new Map(
          Array.from(tables.requests.entries()).map(([k, v]) => [k, structuredClone(v)])
        );
      }
    }
  }

  function releaseAllLocks(heldLocks: Map<string, () => void>): void {
    for (const releaseFn of heldLocks.values()) {
      releaseFn();
    }
    heldLocks.clear();
  }

  function cloneState(): TxState {
    return {
      requests: new Map(
        Array.from(tables.requests.entries()).map(([k, v]) => [k, structuredClone(v)])
      ),
      rate_limits: new Map(
        Array.from(tables.rate_limits.entries()).map(([k, v]) => [k, structuredClone(v)])
      ),
      admin_sessions: new Map(
        Array.from(tables.admin_sessions.entries()).map(([k, v]) => [k, structuredClone(v)])
      ),
      admin_config: new Map(
        Array.from(tables.admin_config.entries()).map(([k, v]) => [k, structuredClone(v)])
      ),
      dirtyRequests: new Set<string>(),
      dirtyRateLimits: new Set<string>(),
      dirtyAdminSessions: new Set<string>(),
      dirtyAdminConfig: new Set<string>(),
    };
  }

  async function executeSql<T = Row>(
    sqlRaw: string,
    params: unknown[] = [],
    txState: TxState | null,
    heldLocks: Map<string, () => void> | null
  ): Promise<PostgresQueryResult<T>> {
    const sql = sqlRaw.replace(/\s+/g, ' ').trim();
    queries.push({ sql, params });
    const db = txState ?? tables;

    // Yield a microtask so concurrent Promise.all callers overlap realistically
    await Promise.resolve();

    if (sql.startsWith('SELECT pg_advisory_xact_lock(')) {
      assert(heldLocks, 'Advisory lock requires active transaction');
      const lockId = sql.slice('SELECT pg_advisory_xact_lock('.length, -1);
      await acquireLock(`advisory:${lockId}`, heldLocks, txState);
      return { rows: [] };
    }

    if (sql.startsWith('CREATE TABLE IF NOT EXISTS ')) {
      const name = sql.split(' ')[5];
      tablesCreated.add(name);
      return { rows: [] };
    }

    if (sql.startsWith('CREATE INDEX IF NOT EXISTS ')) {
      return { rows: [] };
    }

    if (sql === 'SELECT 1 AS ok') {
      return { rows: [{ ok: 1 } as unknown as T] };
    }

    if (sql === 'SELECT EXISTS (SELECT 1 FROM requests) AS exists') {
      return { rows: [{ exists: db.requests.size > 0 } as unknown as T] };
    }

    if (sql === 'SELECT EXISTS (SELECT 1 FROM requests WHERE public_code = $1) AS exists') {
      const code = String(params[0]);
      return { rows: [{ exists: db.requests.has(code) } as unknown as T] };
    }

    if (sql.startsWith('INSERT INTO rate_limits')) {
      const deviceHash = String(params[0]);
      if (heldLocks) {
        await acquireLock(`rate_limits:${deviceHash}`, heldLocks, txState);
      }
      if (!db.rate_limits.has(deviceHash)) {
        db.rate_limits.set(deviceHash, {
          device_hash: deviceHash,
          timestamps: [],
          updated_at: new Date(),
        });
        txState?.dirtyRateLimits.add(deviceHash);
      }
      return { rows: [], rowCount: 1 };
    }

    if (sql.startsWith('SELECT timestamps FROM rate_limits WHERE device_hash = $1 FOR UPDATE')) {
      const deviceHash = String(params[0]);
      if (heldLocks) {
        await acquireLock(`rate_limits:${deviceHash}`, heldLocks, txState);
      }
      const row = db.rate_limits.get(deviceHash);
      return { rows: row ? ([structuredClone(row)] as unknown as T[]) : [] };
    }

    if (sql.startsWith('UPDATE rate_limits SET timestamps = $2::jsonb')) {
      const deviceHash = String(params[0]);
      const timestamps = JSON.parse(String(params[1])) as number[];
      db.rate_limits.set(deviceHash, {
        device_hash: deviceHash,
        timestamps,
        updated_at: new Date(),
      });
      txState?.dirtyRateLimits.add(deviceHash);
      return { rows: [], rowCount: 1 };
    }

    if (sql.startsWith('INSERT INTO requests')) {
      const publicCode = String(params[0]);
      const exists = db.requests.has(publicCode);
      if (sql.includes('ON CONFLICT (public_code) DO NOTHING') && exists) {
        return { rows: [], rowCount: 0 };
      }
      assert(!exists, `Duplicate public_code ${publicCode}`);
      const row: Row = {
        public_code: publicCode,
        category: String(params[1]),
        description: String(params[2]),
        room: params[3] === null ? null : String(params[3]),
        status: params.length === 10 ? String(params[4]) : 'NEW',
        moderator_reply:
          params.length === 10 ? (params[5] === null ? null : String(params[5])) : null,
        rejection_reason:
          params.length === 10 ? (params[6] === null ? null : String(params[6])) : null,
        created_at:
          params.length === 10 ? new Date(String(params[7])) : new Date(String(params[4])),
        updated_at:
          params.length === 10 ? new Date(String(params[8])) : new Date(String(params[4])),
        status_history: JSON.parse(String(params.length === 10 ? params[9] : params[5])),
      };
      db.requests.set(publicCode, row);
      txState?.dirtyRequests.add(publicCode);
      return {
        rows: sql.includes('RETURNING') ? ([structuredClone(row)] as unknown as T[]) : [],
        rowCount: 1,
      };
    }

    if (
      sql.startsWith(
        'SELECT public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history FROM requests WHERE public_code = $1'
      )
    ) {
      const publicCode = String(params[0]);
      if (sql.includes('FOR UPDATE') && heldLocks) {
        await acquireLock(`requests:${publicCode}`, heldLocks, txState);
      }
      const row = db.requests.get(publicCode);
      return { rows: row ? ([structuredClone(row)] as unknown as T[]) : [] };
    }

    if (
      sql.startsWith(
        'SELECT public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history FROM requests ORDER BY created_at DESC'
      )
    ) {
      const all = Array.from(db.requests.values())
        .sort(
          (a, b) =>
            new Date(b.created_at as Date).getTime() - new Date(a.created_at as Date).getTime()
        )
        .map((r) => structuredClone(r) as unknown as T);
      return { rows: all };
    }

    if (sql.startsWith('UPDATE requests SET status = $2')) {
      const publicCode = String(params[0]);
      const current = db.requests.get(publicCode);
      assert(current, 'Request must exist for update');
      const updated: Row = {
        ...current,
        status: String(params[1]),
        moderator_reply: params[2] === null ? null : String(params[2]),
        rejection_reason: params[3] === null ? null : String(params[3]),
        updated_at: new Date(String(params[4])),
        status_history: JSON.parse(String(params[5])),
      };
      db.requests.set(publicCode, updated);
      txState?.dirtyRequests.add(publicCode);
      return { rows: [structuredClone(updated) as unknown as T], rowCount: 1 };
    }

    if (sql.startsWith("SELECT password_hash, salt FROM admin_config WHERE id = 'moderator'")) {
      const row = db.admin_config.get('moderator');
      return { rows: row ? ([structuredClone(row)] as unknown as T[]) : [] };
    }

    if (sql.startsWith('INSERT INTO admin_config')) {
      if (db.admin_config.has('moderator')) {
        return { rows: [], rowCount: 0 };
      }
      db.admin_config.set('moderator', {
        id: 'moderator',
        password_hash: String(params[0]),
        salt: String(params[1]),
        updated_at: new Date(),
      });
      txState?.dirtyAdminConfig.add('moderator');
      return { rows: [{ id: 'moderator' } as unknown as T], rowCount: 1 };
    }

    if (sql === 'DELETE FROM admin_sessions WHERE expires_at <= NOW()') {
      const now = Date.now();
      for (const [k, v] of db.admin_sessions.entries()) {
        if (new Date(v.expires_at as Date).getTime() <= now) {
          db.admin_sessions.delete(k);
        }
      }
      return { rows: [] };
    }

    if (sql.startsWith('INSERT INTO admin_sessions')) {
      const tokenHash = String(params[0]);
      db.admin_sessions.set(tokenHash, {
        token_hash: tokenHash,
        created_at: new Date(),
        expires_at: new Date(String(params[1])),
      });
      txState?.dirtyAdminSessions.add(tokenHash);
      return { rows: [], rowCount: 1 };
    }

    if (sql === 'SELECT expires_at FROM admin_sessions WHERE token_hash = $1') {
      const row = db.admin_sessions.get(String(params[0]));
      return { rows: row ? ([structuredClone(row)] as unknown as T[]) : [] };
    }

    if (sql === 'DELETE FROM admin_sessions WHERE token_hash = $1') {
      db.admin_sessions.delete(String(params[0]));
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unhandled SQL in test pool: ${sql}`);
  }

  return {
    queries,
    tablesCreated,
    async connect(): Promise<PostgresClientLike> {
      let inTx = false;
      let txSnapshot: TxState | null = null;
      const heldLocks = new Map<string, () => void>();

      return {
        async query<T = Row>(sqlRaw: string, params: unknown[] = []): Promise<PostgresQueryResult<T>> {
          const sql = sqlRaw.replace(/\s+/g, ' ').trim();
          if (sql === 'BEGIN') {
            inTx = true;
            txSnapshot = cloneState();
            return { rows: [] };
          }
          if (sql === 'COMMIT') {
            if (inTx && txSnapshot) {
              for (const k of txSnapshot.dirtyRequests) {
                const v = txSnapshot.requests.get(k);
                if (v) tables.requests.set(k, v);
              }
              for (const k of txSnapshot.dirtyRateLimits) {
                const v = txSnapshot.rate_limits.get(k);
                if (v) tables.rate_limits.set(k, v);
              }
              for (const k of txSnapshot.dirtyAdminSessions) {
                const v = txSnapshot.admin_sessions.get(k);
                if (v) tables.admin_sessions.set(k, v);
              }
              for (const k of txSnapshot.dirtyAdminConfig) {
                const v = txSnapshot.admin_config.get(k);
                if (v) tables.admin_config.set(k, v);
              }
            }
            inTx = false;
            txSnapshot = null;
            releaseAllLocks(heldLocks);
            return { rows: [] };
          }
          if (sql === 'ROLLBACK') {
            inTx = false;
            txSnapshot = null;
            releaseAllLocks(heldLocks);
            return { rows: [] };
          }
          return executeSql<T>(sqlRaw, params, inTx ? txSnapshot : null, inTx ? heldLocks : null);
        },
        release() {
          if (inTx) {
            inTx = false;
            txSnapshot = null;
          }
          releaseAllLocks(heldLocks);
        },
      };
    },
    async query<T = Row>(sqlRaw: string, params: unknown[] = []): Promise<PostgresQueryResult<T>> {
      return executeSql<T>(sqlRaw, params, null, null);
    },
    async end(): Promise<void> {},
  };
}

function extractCookies(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

test('Seed dataset contains exactly 10 fictional requests with required status distribution', async () => {
  const srv = await startTestServer();
  try {
    const all = await srv.store.listAllRequests();
    assert.equal(all.length, 10);
    assert.equal(all.filter((r) => r.status === 'NEW').length, 3);
    assert.equal(all.filter((r) => r.status === 'IN_PROGRESS').length, 3);
    assert.equal(all.filter((r) => r.status === 'RESOLVED').length, 2);
    assert.equal(all.filter((r) => r.status === 'REJECTED').length, 2);
  } finally {
    await srv.close();
  }
});

test('Student submission validates input, persists request, and generates random tracking code', async () => {
  const srv = await startTestServer();
  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ category: 'Equipment', description: '   ', room: '204' }),
    });
    assert.equal(emptyRes.status, 400);

    const longRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ category: 'Equipment', description: 'a'.repeat(1001) }),
    });
    assert.equal(longRes.status, 400);

    const badCatRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ category: 'UnauthorizedCategory', description: 'Valid text' }),
    });
    assert.equal(badCatRes.status, 400);

    const okRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({
        category: 'Classroom',
        description: 'Projector cable in Room 105 is frayed.',
        room: 'Room 105',
      }),
    });
    assert.equal(okRes.status, 201);
    const body = (await okRes.json()) as { request: SupportRequest };
    assert.match(body.request.publicCode, PUBLIC_CODE_REGEX);
    assert.equal(body.request.status, 'NEW');
    assert.equal(body.request.room, 'Room 105');

    const setCookies = okRes.headers.getSetCookie?.() ?? [];
    assert(setCookies.some((c) => c.startsWith('nis_device_id=') && c.includes('HttpOnly')));

    const trackRes = await fetch(
      `${srv.baseUrl}/api/requests/track/${body.request.publicCode.toLowerCase()}`
    );
    assert.equal(trackRes.status, 200);
    const tracked = (await trackRes.json()) as { request: SupportRequest };
    assert.equal(tracked.request.publicCode, body.request.publicCode);
    assert.equal(tracked.request.description, 'Projector cable in Room 105 is frayed.');
  } finally {
    await srv.close();
  }
});

test('Tracking lookup handles invalid codes and missing codes cleanly', async () => {
  const srv = await startTestServer();
  try {
    const invalidRes = await fetch(`${srv.baseUrl}/api/requests/track/BAD-CODE`);
    assert.equal(invalidRes.status, 400);

    const notFoundRes = await fetch(`${srv.baseUrl}/api/requests/track/URA-AAAA-BBBB`);
    assert.equal(notFoundRes.status, 404);
  } finally {
    await srv.close();
  }
});

test('Rate limiting enforces max 3 submissions per device and withstands concurrent requests', async () => {
  const srv = await startTestServer();
  try {
    const firstRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ category: 'Idea', description: 'First submission' }),
    });
    assert.equal(firstRes.status, 201);
    const deviceCookie = extractCookies(firstRes);
    assert(deviceCookie.includes('nis_device_id='));

    const concurrentResponses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        fetch(`${srv.baseUrl}/api/requests`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'NISAssist',
            Cookie: deviceCookie,
          },
          body: JSON.stringify({ category: 'Idea', description: `Concurrent attempt ${idx}` }),
        })
      )
    );

    const succeeded = concurrentResponses.filter((r) => r.status === 201);
    const rateLimited = concurrentResponses.filter((r) => r.status === 429);
    assert.equal(succeeded.length, 2);
    assert.equal(rateLimited.length, 3);

    const otherDeviceRes = await fetch(`${srv.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ category: 'Other', description: 'Different student device' }),
    });
    assert.equal(otherDeviceRes.status, 201);
  } finally {
    await srv.close();
  }
});

test('Moderator authentication, workflow transitions, and rejection reason enforcement', async () => {
  const prevPassword = process.env.MODERATOR_PASSWORD;
  process.env.MODERATOR_PASSWORD = 'NisUralskTestSecret2026!';
  const srv = await startTestServer();

  try {
    const unauthList = await fetch(`${srv.baseUrl}/api/admin/requests`);
    assert.equal(unauthList.status, 401);

    const unauthPatch = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });
    assert.equal(unauthPatch.status, 401);

    const badLogin = await fetch(`${srv.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${srv.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ password: 'NisUralskTestSecret2026!' }),
    });
    assert.equal(goodLogin.status, 200);
    const adminCookie = extractCookies(goodLogin);
    assert(adminCookie.includes('nis_admin_session='));

    const skipRes = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: 'RESOLVED' }),
    });
    assert.equal(skipRes.status, 400);

    const inProgRes = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
        moderatorReply: 'Technician assigned for Tuesday check.',
      }),
    });
    assert.equal(inProgRes.status, 200);

    const emptyRejectRes = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'REJECTED',
        rejectionReason: '   ',
      }),
    });
    assert.equal(emptyRejectRes.status, 400);

    const resolvedRes = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        moderatorReply: 'HDMI adapter replaced and tested.',
      }),
    });
    assert.equal(resolvedRes.status, 200);
    const resolvedBody = (await resolvedRes.json()) as { request: SupportRequest };
    assert.equal(resolvedBody.request.status, 'RESOLVED');
    assert.equal(resolvedBody.request.statusHistory.length, 3);

    const reopenRes = await fetch(`${srv.baseUrl}/api/admin/requests/URA-4K8M-9P2X`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });
    assert.equal(reopenRes.status, 400);

    const logoutRes = await fetch(`${srv.baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'NISAssist', Cookie: adminCookie },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${srv.baseUrl}/api/admin/requests`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    if (prevPassword === undefined) {
      delete process.env.MODERATOR_PASSWORD;
    } else {
      process.env.MODERATOR_PASSWORD = prevPassword;
    }
    await srv.close();
  }
});

test('Moderator sessions and rate limits persist across server restarts when env secrets are configured', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevMod = process.env.MODERATOR_PASSWORD;
  const prevSess = process.env.SESSION_SECRET;
  const prevRate = process.env.RATE_LIMIT_SECRET;

  delete process.env.DATABASE_URL;
  process.env.MODERATOR_PASSWORD = 'RestartTestPassword2026!';
  process.env.SESSION_SECRET = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  process.env.RATE_LIMIT_SECRET = '0f9e8d7c6b5a4938271605142332415069788796a5b4c3d2e1f0011223344556';

  const sharedStore = new InMemoryTestStore();
  await sharedStore.seedIfEmpty();

  const app1 = createApp(sharedStore);
  const s1 = http.createServer(app1);
  await new Promise<void>((resolve) => s1.listen(0, '127.0.0.1', () => resolve()));
  const port1 = (s1.address() as { port: number }).port;
  const url1 = `http://127.0.0.1:${port1}`;

  let adminCookie = '';
  let deviceCookie = '';

  try {
    const healthRes = await fetch(`${url1}/api/health`);
    const healthBody = (await healthRes.json()) as {
      ok: boolean;
      envConfigured: {
        databaseUrl: boolean;
        moderatorPassword: boolean;
        sessionSecret: boolean;
        rateLimitSecret: boolean;
      };
    };
    assert.equal(healthBody.ok, true);
    assert.deepEqual(healthBody.envConfigured, {
      databaseUrl: false,
      moderatorPassword: true,
      sessionSecret: true,
      rateLimitSecret: true,
    });

    const loginRes = await fetch(`${url1}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ password: 'RestartTestPassword2026!' }),
    });
    assert.equal(loginRes.status, 200);
    adminCookie = extractCookies(loginRes);

    for (let i = 0; i < 3; i++) {
      const subRes = await fetch(`${url1}/api/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'NISAssist',
          ...(deviceCookie ? { Cookie: deviceCookie } : {}),
        },
        body: JSON.stringify({ category: 'Idea', description: `Restart test ${i}` }),
      });
      assert.equal(subRes.status, 201);
      if (!deviceCookie) {
        deviceCookie = extractCookies(subRes);
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => s1.close((e) => (e ? reject(e) : resolve())));
  }

  const app2 = createApp(sharedStore);
  const s2 = http.createServer(app2);
  await new Promise<void>((resolve) => s2.listen(0, '127.0.0.1', () => resolve()));
  const port2 = (s2.address() as { port: number }).port;
  const url2 = `http://127.0.0.1:${port2}`;

  try {
    const adminCheck = await fetch(`${url2}/api/admin/requests`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminCheck.status, 200);

    const fourthRes = await fetch(`${url2}/api/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: deviceCookie,
      },
      body: JSON.stringify({ category: 'Idea', description: '4th attempt after restart' }),
    });
    assert.equal(fourthRes.status, 429);
  } finally {
    await new Promise<void>((resolve, reject) => s2.close((e) => (e ? reject(e) : resolve())));
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevMod === undefined) delete process.env.MODERATOR_PASSWORD;
    else process.env.MODERATOR_PASSWORD = prevMod;
    if (prevSess === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSess;
    if (prevRate === undefined) delete process.env.RATE_LIMIT_SECRET;
    else process.env.RATE_LIMIT_SECRET = prevRate;
  }
});

test('NeonRequestStore returns DATABASE_NOT_CONFIGURED when DATABASE_URL is absent', async () => {
  const store = new NeonRequestStore('');
  const health = await store.checkHealth();
  assert.equal(health.ok, false);
  assert.equal(health.errorCode, 'DATABASE_NOT_CONFIGURED');

  const app = createApp(store);
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const port = (srv.address() as { port: number }).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 503);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'DATABASE_NOT_CONFIGURED');
  } finally {
    await new Promise<void>((resolve, reject) => srv.close((e) => (e ? reject(e) : resolve())));
  }
});

test('NeonRequestStore initializes tables, seeds 10 requests once, enforces atomic row-locked rate limits, and persists sessions across restarts', async () => {
  const prevMod = process.env.MODERATOR_PASSWORD;
  const prevSess = process.env.SESSION_SECRET;
  const prevRate = process.env.RATE_LIMIT_SECRET;
  process.env.MODERATOR_PASSWORD = 'NeonStoreTestPassword2026!';
  process.env.SESSION_SECRET = '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff';
  process.env.RATE_LIMIT_SECRET = 'ffeeddccbbaa00998877665544332211ffeeddccbbaa00998877665544332211';

  const pool = createTransactionalPostgresTestPool();
  const store1 = new NeonRequestStore('postgresql://test:test@localhost/neondb', pool);
  await Promise.all([store1.seedIfEmpty(), store1.seedIfEmpty()]);

  assert(pool.tablesCreated.has('requests'));
  assert(pool.tablesCreated.has('rate_limits'));
  assert(pool.tablesCreated.has('admin_sessions'));
  assert(pool.tablesCreated.has('admin_config'));

  const seededList = await store1.listAllRequests();
  assert.equal(seededList.length, 10);

  const app1 = createApp(store1);
  const s1 = http.createServer(app1);
  await new Promise<void>((resolve) => s1.listen(0, '127.0.0.1', () => resolve()));
  const url1 = `http://127.0.0.1:${(s1.address() as { port: number }).port}`;

  let adminCookie = '';
  let deviceCookie = '';
  let createdCode = '';

  try {
    // 1. Concurrent submissions from a brand-new device sharing the same device cookie
    const first = await fetch(`${url1}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({
        category: 'Equipment',
        description: 'Library scanner is offline.',
        room: 'Library',
      }),
    });
    assert.equal(first.status, 201);
    const firstJson = (await first.json()) as { request: SupportRequest };
    createdCode = firstJson.request.publicCode;
    deviceCookie = extractCookies(first);

    const burst = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        fetch(`${url1}/api/requests`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'NISAssist',
            Cookie: deviceCookie,
          },
          body: JSON.stringify({ category: 'Idea', description: `Postgres burst ${idx}` }),
        })
      )
    );
    assert.equal(burst.filter((r) => r.status === 201).length, 2);
    assert.equal(burst.filter((r) => r.status === 429).length, 3);

    // 2. Moderator login & workflow update + mandatory rejection reason
    const login = await fetch(`${url1}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'NISAssist' },
      body: JSON.stringify({ password: 'NeonStoreTestPassword2026!' }),
    });
    assert.equal(login.status, 200);
    adminCookie = extractCookies(login);

    const toInProg = await fetch(`${url1}/api/admin/requests/${createdCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
        moderatorReply: 'Checking scanner USB cable.',
      }),
    });
    assert.equal(toInProg.status, 200);

    const rejectMissingReason = await fetch(`${url1}/api/admin/requests/${createdCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: 'REJECTED', rejectionReason: '' }),
    });
    assert.equal(rejectMissingReason.status, 400);

    const rejectValid = await fetch(`${url1}/api/admin/requests/${createdCode}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        status: 'REJECTED',
        rejectionReason: 'Duplicate report already resolved today.',
      }),
    });
    assert.equal(rejectValid.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) => s1.close((e) => (e ? reject(e) : resolve())));
  }

  // Simulate full server restart with a fresh NeonRequestStore sharing the same Postgres DB
  const store2 = new NeonRequestStore('postgresql://test:test@localhost/neondb', pool);
  await store2.seedIfEmpty();
  assert.equal((await store2.listAllRequests()).length, 13); // 10 seed + 3 student submissions

  const app2 = createApp(store2);
  const s2 = http.createServer(app2);
  await new Promise<void>((resolve) => s2.listen(0, '127.0.0.1', () => resolve()));
  const url2 = `http://127.0.0.1:${(s2.address() as { port: number }).port}`;

  try {
    // Tracking from a completely separate device (no cookies) sees rejected status & reason
    const track = await fetch(`${url2}/api/requests/track/${createdCode}`);
    assert.equal(track.status, 200);
    const trackedJson = (await track.json()) as { request: SupportRequest };
    assert.equal(trackedJson.request.status, 'REJECTED');
    assert.equal(
      trackedJson.request.rejectionReason,
      'Duplicate report already resolved today.'
    );

    // Moderator session still valid across server restart
    const adminCheck = await fetch(`${url2}/api/admin/requests`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminCheck.status, 200);

    // Rate limit still blocks 4th request across server restart
    const blockedAfterRestart = await fetch(`${url2}/api/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NISAssist',
        Cookie: deviceCookie,
      },
      body: JSON.stringify({ category: 'Idea', description: 'Blocked after restart' }),
    });
    assert.equal(blockedAfterRestart.status, 429);

    // Ensure SQL statements never interpolated raw user input directly
    for (const q of pool.queries) {
      assert(!q.sql.includes('Library scanner is offline.'));
      assert(!q.sql.includes('Duplicate report already resolved today.'));
    }
  } finally {
    await new Promise<void>((resolve, reject) => s2.close((e) => (e ? reject(e) : resolve())));
    if (prevMod === undefined) delete process.env.MODERATOR_PASSWORD;
    else process.env.MODERATOR_PASSWORD = prevMod;
    if (prevSess === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSess;
    if (prevRate === undefined) delete process.env.RATE_LIMIT_SECRET;
    else process.env.RATE_LIMIT_SECRET = prevRate;
  }
});

test('Firestore rules enforce default-deny across all Dirty Dozen collections', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /match \/requests\/\{publicCode\}/);
  assert.match(rulesText, /match \/rateLimits\/\{deviceHash\}/);
  assert.match(rulesText, /match \/adminConfig\/\{docId\}/);
  assert.match(rulesText, /match \/adminSessions\/\{sessionHash\}/);
  assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
});
