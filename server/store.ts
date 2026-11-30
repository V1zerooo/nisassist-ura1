import { neonConfig, Pool } from '@neondatabase/serverless';
import {
  RATE_LIMIT_MAX_SUBMISSIONS,
  RATE_LIMIT_WINDOW_MS,
  validateModeratorUpdateInput,
  type RequestCategory,
  type RequestStatus,
  type StatusHistoryEntry,
  type SupportRequest,
} from '../shared/types.ts';
import { generatePublicCode } from './security.ts';
import { buildSeedRequests } from './seedData.ts';

if (typeof globalThis.WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

export class StoreError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, statusCode: number, code: string, retryAfterSeconds?: number) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface AdminCredentialRecord {
  passwordHash: string;
  salt: string;
}

export interface RequestStore {
  checkHealth(): Promise<{ ok: boolean; errorCode?: string; message?: string }>;
  seedIfEmpty(): Promise<void>;
  submitRequestWithRateLimit(params: {
    deviceHash: string;
    category: RequestCategory;
    description: string;
    room: string | null;
  }): Promise<SupportRequest>;
  getRequestByCode(publicCode: string): Promise<SupportRequest | null>;
  listAllRequests(): Promise<SupportRequest[]>;
  updateRequestByModerator(params: {
    publicCode: string;
    status?: RequestStatus;
    moderatorReply?: string | null;
    rejectionReason?: string | null;
  }): Promise<SupportRequest>;
  getAdminCredential(): Promise<AdminCredentialRecord | null>;
  createAdminCredentialOnce(record: AdminCredentialRecord): Promise<void>;
  saveAdminSession(tokenHash: string, expiresAtMs: number): Promise<void>;
  hasValidAdminSession(tokenHash: string): Promise<boolean>;
  deleteAdminSession(tokenHash: string): Promise<void>;
  close?(): Promise<void>;
}

export interface PostgresQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount?: number | null;
}

export interface PostgresClientLike {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<PostgresQueryResult<T>>;
  release(err?: Error | boolean): void;
}

export interface PostgresPoolLike {
  connect(): Promise<PostgresClientLike>;
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<PostgresQueryResult<T>>;
  end(): Promise<void>;
  on?(event: 'error', listener: (err: Error) => void): unknown;
}

interface RequestRow {
  public_code: string;
  category: string;
  description: string;
  room: string | null;
  status: string;
  moderator_reply: string | null;
  rejection_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  status_history: unknown;
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return new Date().toISOString();
}

function mapPostgresRow(row: RequestRow): SupportRequest {
  const rawHistory = Array.isArray(row.status_history) ? row.status_history : [];
  const statusHistory: StatusHistoryEntry[] = rawHistory.map((item) => {
    const entry = (item ?? {}) as Record<string, unknown>;
    const mapped: StatusHistoryEntry = {
      status: entry.status as RequestStatus,
      timestamp: toIsoString(entry.timestamp),
    };
    if (typeof entry.note === 'string' && entry.note.trim().length > 0) {
      mapped.note = entry.note;
    }
    return mapped;
  });

  return {
    publicCode: String(row.public_code),
    category: row.category as RequestCategory,
    description: String(row.description),
    room: typeof row.room === 'string' && row.room.length > 0 ? row.room : null,
    status: row.status as RequestStatus,
    moderatorReply:
      typeof row.moderator_reply === 'string' && row.moderator_reply.length > 0
        ? row.moderator_reply
        : null,
    rejectionReason:
      typeof row.rejection_reason === 'string' && row.rejection_reason.length > 0
        ? row.rejection_reason
        : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    statusHistory,
  };
}

function mapPostgresError(err: unknown): StoreError {
  if (err instanceof StoreError) {
    return err;
  }
  const message = err instanceof Error ? err.message : String(err);
  const pgCode = (err as { code?: unknown })?.code;
  if (
    message.includes('DATABASE_URL is not configured') ||
    message.includes('Invalid connection string')
  ) {
    return new StoreError(
      'DATABASE_URL is not configured in server environment secrets. Please set your Neon PostgreSQL connection string.',
      503,
      'DATABASE_NOT_CONFIGURED'
    );
  }
  if (pgCode === '28P01' || pgCode === '28000' || message.includes('password authentication failed')) {
    return new StoreError(
      'Database authentication failed. Please check the DATABASE_URL secret.',
      503,
      'DATABASE_AUTH_FAILED'
    );
  }
  if (pgCode === '53300' || message.includes('quota') || message.includes('compute time quota')) {
    return new StoreError(
      'Database usage limit reached. Please try again later.',
      503,
      'DATABASE_QUOTA_EXCEEDED'
    );
  }
  return new StoreError(
    'Database service is currently unavailable. Please try again shortly.',
    503,
    'DATABASE_UNAVAILABLE'
  );
}

export class NeonRequestStore implements RequestStore {
  private readonly connectionString: string;
  private pool: PostgresPoolLike | null = null;
  private schemaReadyPromise: Promise<void> | null = null;
  private seeded = false;

  constructor(connectionString?: string, customPool?: PostgresPoolLike) {
    this.connectionString = (connectionString ?? '').trim();
    if (customPool) {
      this.pool = customPool;
      return;
    }
    if (this.connectionString.length > 0) {
      const neonPool = new Pool({
        connectionString: this.connectionString,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
      neonPool.on('error', (err: Error) => {
        console.error('Unexpected Neon PostgreSQL pool error:', err.message);
      });
      this.pool = neonPool as unknown as PostgresPoolLike;
    }
  }

  private getPoolOrThrow(): PostgresPoolLike {
    if (!this.pool) {
      throw new StoreError(
        'DATABASE_URL is not configured in server environment secrets. Please set your Neon PostgreSQL connection string.',
        503,
        'DATABASE_NOT_CONFIGURED'
      );
    }
    return this.pool;
  }

  private async ensureSchema(): Promise<void> {
    const pool = this.getPoolOrThrow();
    if (this.schemaReadyPromise) {
      return this.schemaReadyPromise;
    }

    const initPromise = (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(286900)');

        await client.query(`
          CREATE TABLE IF NOT EXISTS requests (
            public_code TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            room TEXT,
            status TEXT NOT NULL,
            moderator_reply TEXT,
            rejection_reason TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            status_history JSONB NOT NULL DEFAULT '[]'::jsonb
          )
        `);

        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_requests_created_at
          ON requests (created_at DESC)
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS rate_limits (
            device_hash TEXT PRIMARY KEY,
            timestamps JSONB NOT NULL DEFAULT '[]'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS admin_sessions (
            token_hash TEXT PRIMARY KEY,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            expires_at TIMESTAMPTZ NOT NULL
          )
        `);

        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at
          ON admin_sessions (expires_at)
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS admin_config (
            id TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    })();

    this.schemaReadyPromise = initPromise.catch((err) => {
      this.schemaReadyPromise = null;
      throw err;
    });

    return this.schemaReadyPromise;
  }

  async checkHealth(): Promise<{ ok: boolean; errorCode?: string; message?: string }> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      await pool.query('SELECT 1 AS ok');
      return { ok: true };
    } catch (err) {
      const mapped = mapPostgresError(err);
      return { ok: false, errorCode: mapped.code, message: mapped.message };
    }
  }

  async seedIfEmpty(): Promise<void> {
    if (this.seeded) {
      return;
    }

    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(286901)');

        const existingRes = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM requests) AS exists'
        );

        if (!existingRes.rows[0]?.exists) {
          const seedItems = buildSeedRequests();
          for (const item of seedItems) {
            await client.query(
              `INSERT INTO requests (
                public_code,
                category,
                description,
                room,
                status,
                moderator_reply,
                rejection_reason,
                created_at,
                updated_at,
                status_history
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10::jsonb)
              ON CONFLICT (public_code) DO NOTHING`,
              [
                item.publicCode,
                item.category,
                item.description,
                item.room,
                item.status,
                item.moderatorReply,
                item.rejectionReason,
                item.createdAt,
                item.updatedAt,
                JSON.stringify(item.statusHistory),
              ]
            );
          }
        }

        await client.query('COMMIT');
        this.seeded = true;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async submitRequestWithRateLimit(params: {
    deviceHash: string;
    category: RequestCategory;
    description: string;
    room: string | null;
  }): Promise<SupportRequest> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const nowMs = Date.now();
        const cutoffMs = nowMs - RATE_LIMIT_WINDOW_MS;

        // Materialize row first so FOR UPDATE locks even the first request burst from a new device
        await client.query(
          `INSERT INTO rate_limits (device_hash, timestamps, updated_at)
           VALUES ($1, '[]'::jsonb, NOW())
           ON CONFLICT (device_hash) DO NOTHING`,
          [params.deviceHash]
        );

        const rateRes = await client.query<{ timestamps: unknown }>(
          `SELECT timestamps FROM rate_limits WHERE device_hash = $1 FOR UPDATE`,
          [params.deviceHash]
        );

        const rawTimestamps = Array.isArray(rateRes.rows[0]?.timestamps)
          ? rateRes.rows[0].timestamps
          : [];
        const existingTimestamps = rawTimestamps
          .map((v) => (typeof v === 'number' ? v : Number(v)))
          .filter((v) => Number.isFinite(v) && v > cutoffMs);

        if (existingTimestamps.length >= RATE_LIMIT_MAX_SUBMISSIONS) {
          const oldestActive = Math.min(...existingTimestamps);
          const retryAfterMs = Math.max(1000, oldestActive + RATE_LIMIT_WINDOW_MS - nowMs);
          const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
          const retryAfterMinutes = Math.ceil(retryAfterSeconds / 60);
          throw new StoreError(
            `You have reached the limit of ${RATE_LIMIT_MAX_SUBMISSIONS} requests per hour. Please try again in ${retryAfterMinutes} minute${retryAfterMinutes === 1 ? '' : 's'}.`,
            429,
            'RATE_LIMIT_EXCEEDED',
            retryAfterSeconds
          );
        }

        // Allocate a collision-free random tracking code inside the same transaction
        let publicCode = generatePublicCode();
        let allocated = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          const existsRes = await client.query<{ exists: boolean }>(
            'SELECT EXISTS (SELECT 1 FROM requests WHERE public_code = $1) AS exists',
            [publicCode]
          );
          if (!existsRes.rows[0]?.exists) {
            allocated = true;
            break;
          }
          publicCode = generatePublicCode();
        }
        if (!allocated) {
          throw new StoreError(
            'Could not allocate unique tracking code. Please retry.',
            503,
            'CODE_COLLISION'
          );
        }

        const nextTimestamps = [...existingTimestamps, nowMs];
        await client.query(
          `UPDATE rate_limits
           SET timestamps = $2::jsonb, updated_at = NOW()
           WHERE device_hash = $1`,
          [params.deviceHash, JSON.stringify(nextTimestamps)]
        );

        const nowIso = new Date(nowMs).toISOString();
        const statusHistory: StatusHistoryEntry[] = [
          {
            status: 'NEW',
            timestamp: nowIso,
            note: 'Request submitted by student.',
          },
        ];

        const insertRes = await client.query<RequestRow>(
          `INSERT INTO requests (
            public_code,
            category,
            description,
            room,
            status,
            moderator_reply,
            rejection_reason,
            created_at,
            updated_at,
            status_history
          ) VALUES ($1, $2, $3, $4, 'NEW', NULL, NULL, $5::timestamptz, $5::timestamptz, $6::jsonb)
          RETURNING public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history`,
          [
            publicCode,
            params.category,
            params.description,
            params.room,
            nowIso,
            JSON.stringify(statusHistory),
          ]
        );

        await client.query('COMMIT');
        return mapPostgresRow(insertRes.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async getRequestByCode(publicCode: string): Promise<SupportRequest | null> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      const res = await pool.query<RequestRow>(
        `SELECT public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history
         FROM requests
         WHERE public_code = $1`,
        [publicCode]
      );
      if (res.rows.length === 0) {
        return null;
      }
      return mapPostgresRow(res.rows[0]);
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async listAllRequests(): Promise<SupportRequest[]> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      const res = await pool.query<RequestRow>(
        `SELECT public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history
         FROM requests
         ORDER BY created_at DESC`
      );
      return res.rows.map((row) => mapPostgresRow(row));
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async updateRequestByModerator(params: {
    publicCode: string;
    status?: RequestStatus;
    moderatorReply?: string | null;
    rejectionReason?: string | null;
  }): Promise<SupportRequest> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const existingRes = await client.query<RequestRow>(
          `SELECT public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history
           FROM requests
           WHERE public_code = $1
           FOR UPDATE`,
          [params.publicCode]
        );

        if (existingRes.rows.length === 0) {
          throw new StoreError('Request not found.', 404, 'NOT_FOUND');
        }

        const current = mapPostgresRow(existingRes.rows[0]);
        const validation = validateModeratorUpdateInput(current.status, {
          status: params.status ?? current.status,
          moderatorReply:
            params.moderatorReply !== undefined ? params.moderatorReply : current.moderatorReply,
          rejectionReason:
            params.rejectionReason !== undefined ? params.rejectionReason : current.rejectionReason,
        });

        if (!validation.ok) {
          throw new StoreError(validation.error, 400, 'INVALID_TRANSITION');
        }

        const nowIso = new Date().toISOString();
        const history = [...current.statusHistory];
        if (validation.data.status !== current.status) {
          const note =
            validation.data.status === 'IN_PROGRESS'
              ? 'Request moved to in-progress review by moderator.'
              : validation.data.status === 'RESOLVED'
                ? 'Request marked as resolved by moderator.'
                : `Request rejected: ${validation.data.rejectionReason}`;

          history.push({
            status: validation.data.status,
            timestamp: nowIso,
            note,
          });
        } else if (
          validation.data.moderatorReply !== current.moderatorReply &&
          validation.data.moderatorReply
        ) {
          history.push({
            status: current.status,
            timestamp: nowIso,
            note: 'Moderator updated response.',
          });
        }

        const updateRes = await client.query<RequestRow>(
          `UPDATE requests
           SET status = $2,
               moderator_reply = $3,
               rejection_reason = $4,
               updated_at = $5::timestamptz,
               status_history = $6::jsonb
           WHERE public_code = $1
           RETURNING public_code, category, description, room, status, moderator_reply, rejection_reason, created_at, updated_at, status_history`,
          [
            params.publicCode,
            validation.data.status,
            validation.data.moderatorReply,
            validation.data.rejectionReason,
            nowIso,
            JSON.stringify(history),
          ]
        );

        await client.query('COMMIT');
        return mapPostgresRow(updateRes.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async getAdminCredential(): Promise<AdminCredentialRecord | null> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      const res = await pool.query<{ password_hash: string; salt: string }>(
        `SELECT password_hash, salt FROM admin_config WHERE id = 'moderator'`
      );
      if (res.rows.length === 0) {
        return null;
      }
      const row = res.rows[0];
      if (typeof row.password_hash === 'string' && typeof row.salt === 'string') {
        return { passwordHash: row.password_hash, salt: row.salt };
      }
      return null;
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async createAdminCredentialOnce(record: AdminCredentialRecord): Promise<void> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      const res = await pool.query<{ id: string }>(
        `INSERT INTO admin_config (id, password_hash, salt, updated_at)
         VALUES ('moderator', $1, $2, NOW())
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [record.passwordHash, record.salt]
      );
      if (res.rows.length === 0) {
        throw new StoreError(
          'Moderator password has already been configured.',
          409,
          'ALREADY_CONFIGURED'
        );
      }
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async saveAdminSession(tokenHash: string, expiresAtMs: number): Promise<void> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      await pool.query(`DELETE FROM admin_sessions WHERE expires_at <= NOW()`);
      await pool.query(
        `INSERT INTO admin_sessions (token_hash, created_at, expires_at)
         VALUES ($1, NOW(), $2::timestamptz)
         ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
        [tokenHash, new Date(expiresAtMs).toISOString()]
      );
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async hasValidAdminSession(tokenHash: string): Promise<boolean> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      const res = await pool.query<{ expires_at: Date | string }>(
        `SELECT expires_at FROM admin_sessions WHERE token_hash = $1`,
        [tokenHash]
      );
      if (res.rows.length === 0) {
        return false;
      }
      const expMs = new Date(res.rows[0].expires_at).getTime();
      if (!Number.isFinite(expMs) || expMs <= Date.now()) {
        await pool.query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [tokenHash]).catch(
          () => undefined
        );
        return false;
      }
      return true;
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async deleteAdminSession(tokenHash: string): Promise<void> {
    try {
      const pool = this.getPoolOrThrow();
      await this.ensureSchema();
      await pool.query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [tokenHash]);
    } catch (err) {
      throw mapPostgresError(err);
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}

/**
 * Isolated in-memory store used strictly by automated unit/integration tests
 * to verify concurrency, rate limiting, validation, and workflow rules offline.
 */
export class InMemoryTestStore implements RequestStore {
  private readonly requests = new Map<string, SupportRequest>();
  private readonly rateLimits = new Map<string, number[]>();
  private readonly adminSessions = new Map<string, number>();
  private adminCred: AdminCredentialRecord | null = null;
  private txChain: Promise<unknown> = Promise.resolve();

  async checkHealth(): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async seedIfEmpty(): Promise<void> {
    if (this.requests.size > 0) {
      return;
    }
    for (const item of buildSeedRequests()) {
      this.requests.set(item.publicCode, structuredClone(item));
    }
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.txChain.then(fn, fn);
    this.txChain = next.catch(() => undefined);
    return next;
  }

  async submitRequestWithRateLimit(params: {
    deviceHash: string;
    category: RequestCategory;
    description: string;
    room: string | null;
  }): Promise<SupportRequest> {
    return this.runSerialized(async () => {
      const nowMs = Date.now();
      const cutoffMs = nowMs - RATE_LIMIT_WINDOW_MS;
      const existing = (this.rateLimits.get(params.deviceHash) ?? []).filter((ts) => ts > cutoffMs);

      if (existing.length >= RATE_LIMIT_MAX_SUBMISSIONS) {
        const oldestActive = Math.min(...existing);
        const retryAfterSeconds = Math.ceil(
          Math.max(1000, oldestActive + RATE_LIMIT_WINDOW_MS - nowMs) / 1000
        );
        const retryAfterMinutes = Math.ceil(retryAfterSeconds / 60);
        throw new StoreError(
          `You have reached the limit of ${RATE_LIMIT_MAX_SUBMISSIONS} requests per hour. Please try again in ${retryAfterMinutes} minute${retryAfterMinutes === 1 ? '' : 's'}.`,
          429,
          'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds
        );
      }

      let publicCode = generatePublicCode();
      while (this.requests.has(publicCode)) {
        publicCode = generatePublicCode();
      }

      const nowIso = new Date(nowMs).toISOString();
      this.rateLimits.set(params.deviceHash, [...existing, nowMs]);

      const record: SupportRequest = {
        publicCode,
        category: params.category,
        description: params.description,
        room: params.room,
        status: 'NEW',
        moderatorReply: null,
        rejectionReason: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          {
            status: 'NEW',
            timestamp: nowIso,
            note: 'Request submitted by student.',
          },
        ],
      };
      this.requests.set(publicCode, record);
      return structuredClone(record);
    });
  }

  async getRequestByCode(publicCode: string): Promise<SupportRequest | null> {
    const found = this.requests.get(publicCode);
    return found ? structuredClone(found) : null;
  }

  async listAllRequests(): Promise<SupportRequest[]> {
    return Array.from(this.requests.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((item) => structuredClone(item));
  }

  async updateRequestByModerator(params: {
    publicCode: string;
    status?: RequestStatus;
    moderatorReply?: string | null;
    rejectionReason?: string | null;
  }): Promise<SupportRequest> {
    return this.runSerialized(async () => {
      const current = this.requests.get(params.publicCode);
      if (!current) {
        throw new StoreError('Request not found.', 404, 'NOT_FOUND');
      }

      const validation = validateModeratorUpdateInput(current.status, {
        status: params.status ?? current.status,
        moderatorReply:
          params.moderatorReply !== undefined ? params.moderatorReply : current.moderatorReply,
        rejectionReason:
          params.rejectionReason !== undefined ? params.rejectionReason : current.rejectionReason,
      });

      if (!validation.ok) {
        throw new StoreError(validation.error, 400, 'INVALID_TRANSITION');
      }

      const nowIso = new Date().toISOString();
      const history = [...current.statusHistory];
      if (validation.data.status !== current.status) {
        history.push({
          status: validation.data.status,
          timestamp: nowIso,
          note:
            validation.data.status === 'IN_PROGRESS'
              ? 'Request moved to in-progress review by moderator.'
              : validation.data.status === 'RESOLVED'
                ? 'Request marked as resolved by moderator.'
                : `Request rejected: ${validation.data.rejectionReason}`,
        });
      } else if (
        validation.data.moderatorReply !== current.moderatorReply &&
        validation.data.moderatorReply
      ) {
        history.push({
          status: current.status,
          timestamp: nowIso,
          note: 'Moderator updated response.',
        });
      }

      const updated: SupportRequest = {
        ...current,
        status: validation.data.status,
        moderatorReply: validation.data.moderatorReply,
        rejectionReason: validation.data.rejectionReason,
        updatedAt: nowIso,
        statusHistory: history,
      };
      this.requests.set(params.publicCode, updated);
      return structuredClone(updated);
    });
  }

  async getAdminCredential(): Promise<AdminCredentialRecord | null> {
    return this.adminCred ? { ...this.adminCred } : null;
  }

  async createAdminCredentialOnce(record: AdminCredentialRecord): Promise<void> {
    if (this.adminCred) {
      throw new StoreError('Moderator password has already been configured.', 409, 'ALREADY_CONFIGURED');
    }
    this.adminCred = { ...record };
  }

  async saveAdminSession(tokenHash: string, expiresAtMs: number): Promise<void> {
    this.adminSessions.set(tokenHash, expiresAtMs);
  }

  async hasValidAdminSession(tokenHash: string): Promise<boolean> {
    const exp = this.adminSessions.get(tokenHash);
    if (!exp || exp <= Date.now()) {
      this.adminSessions.delete(tokenHash);
      return false;
    }
    return true;
  }

  async deleteAdminSession(tokenHash: string): Promise<void> {
    this.adminSessions.delete(tokenHash);
  }
}
