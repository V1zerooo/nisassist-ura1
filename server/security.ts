import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_RATE_LIMIT_SECRET = crypto.randomBytes(32).toString('hex');

export const DEVICE_COOKIE_NAME = 'nis_device_id';
export const ADMIN_SESSION_COOKIE_NAME = 'nis_admin_session';
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export function getEnvSecretStatus(): {
  databaseUrl: boolean;
  moderatorPassword: boolean;
  sessionSecret: boolean;
  rateLimitSecret: boolean;
} {
  return {
    databaseUrl: (process.env.DATABASE_URL ?? '').trim().length > 0,
    moderatorPassword: (process.env.MODERATOR_PASSWORD ?? '').trim().length > 0,
    sessionSecret: (process.env.SESSION_SECRET ?? '').trim().length > 0,
    rateLimitSecret: (process.env.RATE_LIMIT_SECRET ?? '').trim().length > 0,
  };
}

function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET ?? '').trim();
  return configured || EPHEMERAL_SESSION_SECRET;
}

function getRateLimitSecret(): string {
  const configured = (process.env.RATE_LIMIT_SECRET ?? '').trim();
  return configured || EPHEMERAL_RATE_LIMIT_SECRET;
}

export function generatePublicCode(): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    part2 += CODE_ALPHABET[bytes[i + 4] % CODE_ALPHABET.length];
  }
  return `URA-${part1}-${part2}`;
}

export function generateDeviceId(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function isValidDeviceIdFormat(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{24,64}$/.test(value);
}

export function hashDeviceId(deviceId: string): string {
  return crypto
    .createHmac('sha256', getRateLimitSecret())
    .update(deviceId)
    .digest('hex');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createAdminSessionToken(): {
  token: string;
  tokenHash: string;
  expiresAtMs: number;
} {
  const expiresAtMs = Date.now() + ADMIN_SESSION_TTL_MS;
  const nonce = crypto.randomBytes(24).toString('base64url');
  const payload = `${expiresAtMs}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const token = `${payload}.${sig}`;
  return {
    token,
    tokenHash: hashSessionToken(token),
    expiresAtMs,
  };
}

export function verifyAdminSessionSignature(token: unknown): {
  valid: boolean;
  tokenHash?: string;
} {
  if (typeof token !== 'string') {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false };
  }
  const [expiresAtStr, nonce, sig] = parts;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || !nonce || !sig) {
    return { valid: false };
  }
  const payload = `${expiresAtStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) {
    return { valid: false };
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }
  return { valid: true, tokenHash: hashSessionToken(token) };
}

export function hashPasswordScrypt(password: string): { salt: string; passwordHash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, passwordHash: derived };
}

export function verifyScryptPassword(password: string, salt: string, storedHash: string): boolean {
  if (!password || !salt || !storedHash) {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function verifyConstantTimePassword(input: string, expected: string): boolean {
  if (!input || !expected) {
    return false;
  }
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  if (req.secure) {
    return true;
  }
  return process.env.NODE_ENV === 'production';
}

export function setSecureCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  maxAgeMs: number
): void {
  const secure = isHttpsRequest(req);
  const maxAgeSeconds = Math.floor(maxAgeMs / 1000);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSecureCookie(req: Request, res: Response, name: string): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${name}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}
