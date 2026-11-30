import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  isValidPublicCode,
  normalizePublicCode,
  validateSubmissionInput,
  type RequestCounts,
  type SupportRequest,
} from '../shared/types.ts';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_TTL_MS,
  clearSecureCookie,
  createAdminSessionToken,
  DEVICE_COOKIE_NAME,
  generateDeviceId,
  getEnvSecretStatus,
  hashDeviceId,
  hashPasswordScrypt,
  hashSessionToken,
  isValidDeviceIdFormat,
  setSecureCookie,
  verifyAdminSessionSignature,
  verifyConstantTimePassword,
  verifyScryptPassword,
} from './security.ts';
import { StoreError, type RequestStore } from './store.ts';

const DEVICE_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function computeCounts(requests: SupportRequest[]): RequestCounts {
  return requests.reduce<RequestCounts>(
    (acc, req) => {
      acc.total += 1;
      if (req.status === 'NEW') acc.new += 1;
      if (req.status === 'IN_PROGRESS') acc.inProgress += 1;
      if (req.status === 'RESOLVED') acc.resolved += 1;
      if (req.status === 'REJECTED') acc.rejected += 1;
      return acc;
    },
    { total: 0, new: 0, inProgress: 0, resolved: 0, rejected: 0 }
  );
}

function getEnvModeratorPassword(): string {
  return (process.env.MODERATOR_PASSWORD ?? '').trim();
}

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'NISAssist') {
    return true;
  }
  return !origin;
}

export function createApp(store: RequestStore): express.Express {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  // Enforce same-origin / custom header guard on state-changing API requests
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT' || req.method === 'DELETE') {
      if (!isSameOriginMutation(req)) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    }
    next();
  });

  function ensureDeviceCookie(req: Request, res: Response): string {
    const existing = req.cookies?.[DEVICE_COOKIE_NAME];
    if (isValidDeviceIdFormat(existing)) {
      return existing;
    }
    const created = generateDeviceId();
    setSecureCookie(req, res, DEVICE_COOKIE_NAME, created, DEVICE_COOKIE_TTL_MS);
    return created;
  }

  async function isAuthenticatedModerator(req: Request): Promise<boolean> {
    const sessionToken = req.cookies?.[ADMIN_SESSION_COOKIE_NAME];
    const sigCheck = verifyAdminSessionSignature(sessionToken);
    if (!sigCheck.valid || !sigCheck.tokenHash) {
      return false;
    }
    return store.hasValidAdminSession(sigCheck.tokenHash);
  }

  async function requireModerator(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const valid = await isAuthenticatedModerator(req);
      if (!valid) {
        res.status(401).json({ error: 'Moderator authentication required.' });
        return;
      }
      next();
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Authentication verification unavailable.' });
    }
  }

  // Health & non-sensitive environment configuration check
  app.get('/api/health', async (_req: Request, res: Response) => {
    const health = await store.checkHealth();
    const envConfigured = getEnvSecretStatus();
    if (!health.ok) {
      res.status(503).json({
        ok: false,
        code: health.errorCode || 'SERVICE_UNAVAILABLE',
        error: health.message || 'Database unavailable.',
        envConfigured,
      });
      return;
    }
    res.json({ ok: true, envConfigured });
  });

  // Student submission endpoint (server validation + atomic rate limiting + DB write)
  app.post('/api/requests', async (req: Request, res: Response) => {
    const validation = validateSubmissionInput(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error, field: validation.field });
      return;
    }

    const deviceId = ensureDeviceCookie(req, res);
    const deviceHash = hashDeviceId(deviceId);

    try {
      const created = await store.submitRequestWithRateLimit({
        deviceHash,
        category: validation.data.category,
        description: validation.data.description,
        room: validation.data.room,
      });

      res.status(201).json({ request: created });
    } catch (err) {
      if (err instanceof StoreError) {
        if (err.retryAfterSeconds) {
          res.setHeader('Retry-After', String(err.retryAfterSeconds));
        }
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          ...(err.retryAfterSeconds
            ? {
                retryAfterSeconds: err.retryAfterSeconds,
                retryAfterMinutes: Math.ceil(err.retryAfterSeconds / 60),
              }
            : {}),
        });
        return;
      }
      res.status(503).json({ error: 'Unable to save request right now. Please try again later.' });
    }
  });

  // Student single-request tracking lookup
  app.get('/api/requests/track/:code', async (req: Request, res: Response) => {
    const rawCode = req.params.code;
    if (!isValidPublicCode(rawCode)) {
      res.status(400).json({
        error: 'Invalid tracking code format. Expected format like URA-4K8M-9P2X.',
        code: 'INVALID_CODE_FORMAT',
      });
      return;
    }

    const code = normalizePublicCode(rawCode);
    try {
      await store.seedIfEmpty();
      const found = await store.getRequestByCode(code);
      if (!found) {
        res.status(404).json({
          error: 'No request matches that tracking code. Please verify the code and try again.',
          code: 'NOT_FOUND',
        });
        return;
      }
      res.json({ request: found });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Tracking service unavailable.', code: 'SERVICE_UNAVAILABLE' });
    }
  });

  // Check moderator session & auth setup status
  app.get('/api/admin/session', async (req: Request, res: Response) => {
    const envPassword = getEnvModeratorPassword();

    try {
      const authenticated = await isAuthenticatedModerator(req);
      if (envPassword.length > 0) {
        res.json({
          authenticated,
          authMode: 'env',
          needsSetup: false,
        });
        return;
      }

      const claimed = await store.getAdminCredential();
      res.json({
        authenticated,
        authMode: 'claimed',
        needsSetup: claimed === null,
      });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({
          authenticated: false,
          authMode: envPassword.length > 0 ? 'env' : 'claimed',
          needsSetup: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      res.status(503).json({ authenticated: false, error: 'Database unavailable.' });
    }
  });

  // One-time first-run moderator password setup (locked once MODERATOR_PASSWORD env or claimed hash exists)
  app.post('/api/admin/setup', async (req: Request, res: Response) => {
    if (getEnvModeratorPassword().length > 0) {
      res.status(409).json({ error: 'Moderator password is already configured in environment secrets.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    try {
      const hashed = hashPasswordScrypt(password);
      await store.createAdminCredentialOnce(hashed);
      const session = createAdminSessionToken();
      await store.saveAdminSession(session.tokenHash, session.expiresAtMs);
      setSecureCookie(req, res, ADMIN_SESSION_COOKIE_NAME, session.token, ADMIN_SESSION_TTL_MS);
      res.status(201).json({ authenticated: true });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Could not configure moderator password.' });
    }
  });

  // Moderator login
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    try {
      const envPassword = getEnvModeratorPassword();
      if (envPassword.length > 0) {
        if (!verifyConstantTimePassword(password, envPassword)) {
          res.status(401).json({ error: 'Incorrect moderator password.' });
          return;
        }
        const session = createAdminSessionToken();
        await store.saveAdminSession(session.tokenHash, session.expiresAtMs);
        setSecureCookie(req, res, ADMIN_SESSION_COOKIE_NAME, session.token, ADMIN_SESSION_TTL_MS);
        res.json({ authenticated: true });
        return;
      }

      const claimed = await store.getAdminCredential();
      if (!claimed) {
        res.status(409).json({
          error: 'No moderator password configured yet. Please complete first-run setup.',
          code: 'SETUP_REQUIRED',
        });
        return;
      }

      if (!verifyScryptPassword(password, claimed.salt, claimed.passwordHash)) {
        res.status(401).json({ error: 'Incorrect moderator password.' });
        return;
      }

      const session = createAdminSessionToken();
      await store.saveAdminSession(session.tokenHash, session.expiresAtMs);
      setSecureCookie(req, res, ADMIN_SESSION_COOKIE_NAME, session.token, ADMIN_SESSION_TTL_MS);
      res.json({ authenticated: true });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Authentication service unavailable.' });
    }
  });

  // Moderator logout (revokes session in Firestore + clears cookie)
  app.post('/api/admin/logout', async (req: Request, res: Response) => {
    const token = req.cookies?.[ADMIN_SESSION_COOKIE_NAME];
    if (typeof token === 'string' && token.length > 0) {
      await store.deleteAdminSession(hashSessionToken(token)).catch(() => undefined);
    }
    clearSecureCookie(req, res, ADMIN_SESSION_COOKIE_NAME);
    res.json({ authenticated: false });
  });

  // Protected: List all requests + counts
  app.get('/api/admin/requests', requireModerator, async (_req: Request, res: Response) => {
    try {
      await store.seedIfEmpty();
      const requests = await store.listAllRequests();
      const counts = computeCounts(requests);
      res.json({ requests, counts });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Unable to load requests.' });
    }
  });

  // Protected: Update request status / moderator reply / rejection reason
  app.patch('/api/admin/requests/:code', requireModerator, async (req: Request, res: Response) => {
    const rawCode = req.params.code;
    if (!isValidPublicCode(rawCode)) {
      res.status(400).json({ error: 'Invalid tracking code format.' });
      return;
    }
    const code = normalizePublicCode(rawCode);

    try {
      const updated = await store.updateRequestByModerator({
        publicCode: code,
        status: req.body?.status,
        moderatorReply: req.body?.moderatorReply,
        rejectionReason: req.body?.rejectionReason,
      });
      res.json({ request: updated });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(503).json({ error: 'Unable to update request.' });
    }
  });

  return app;
}
