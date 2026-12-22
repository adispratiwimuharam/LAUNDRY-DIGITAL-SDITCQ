import crypto from 'node:crypto';
import type { SessionUser } from '../src/shared/types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;

  // Fallback deterministik untuk serverless (Vercel) agar sesi tidak putus antar cold start
  const stableSeed =
    (process.env.DATABASE_URL || '').trim() ||
    (process.env.GAS_WEB_APP_URL || '').trim() ||
    (process.env.ADMIN_PASSWORD || '').trim();
  if (stableSeed) {
    return crypto
      .createHash('sha256')
      .update(`sdit-cahaya-qurani-laundry-session-v1:${stableSeed}`)
      .digest('hex');
  }
  return EPHEMERAL_SECRET;
}

export function hashSecret(raw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(raw: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(raw, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface TokenPayload {
  u: SessionUser;
  exp: number;
  jti: string;
}

const revokedTokenIds = new Map<string, number>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 jam

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSession(user: SessionUser): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomBytes(12).toString('base64url');
  const payload: TokenPayload = { u: user, exp: expiresAt, jti };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  cleanupRevokedTokens();
  return { token: `${payloadB64}.${sig}`, expiresAt };
}

export function verifySessionToken(bearerToken: string | undefined): SessionUser | null {
  if (!bearerToken) return null;
  const parts = bearerToken.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64);
  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }
  if (!payload || !payload.u || typeof payload.exp !== 'number') return null;
  if (payload.exp < Date.now()) return null;
  if (payload.jti && revokedTokenIds.has(payload.jti)) return null;

  return payload.u;
}

export function revokeSessionToken(bearerToken: string | undefined): void {
  if (!bearerToken) return;
  const parts = bearerToken.split('.');
  if (parts.length !== 2) return;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as TokenPayload;
    if (payload?.jti && typeof payload.exp === 'number') {
      revokedTokenIds.set(payload.jti, payload.exp);
    }
  } catch {
    // abaikan token tidak valid
  }
}

function cleanupRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp < now) {
      revokedTokenIds.delete(jti);
    }
  }
}

/**
 * SSRF Guard: Hanya izinkan URL Google Apps Script resmi (https://script.google.com/...)
 */
export function validateGoogleAppsScriptUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'URL Google Apps Script wajib diisi.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format URL tidak valid.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'URL Google Apps Script wajib menggunakan HTTPS.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'docs.google.com') {
    return {
      valid: false,
      error:
        'Itu adalah URL Google Sheets, bukan Web App. Deploy Code.gs dari menu Ekstensi -> Apps Script -> Deploy -> New deployment -> Web app, lalu salin URL script.google.com/macros/s/.../exec.',
    };
  }
  const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
  if (!allowedHosts.has(hostname)) {
    return {
      valid: false,
      error: 'URL harus mengarah ke domain resmi script.google.com.',
    };
  }
  if (!parsed.pathname.includes('/macros/') && hostname === 'script.google.com') {
    return {
      valid: false,
      error: 'Gunakan URL Web App hasil deployment (/macros/s/.../exec).',
    };
  }
  return { valid: true, url: parsed };
}

// Rate limiter sederhana in-memory untuk mencegah brute force login / lookup NIS
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export function generateId(prefix: string): string {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function generateTransactionNumber(existingNumbers: Set<string>): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const prefix = `LDR-${yyyy}${mm}${dd}-`;
  let seq = 1;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const tail = Number(num.slice(prefix.length));
      if (Number.isFinite(tail) && tail >= seq) {
        seq = tail + 1;
      }
    }
  }
  let candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  while (existingNumbers.has(candidate)) {
    seq += 1;
    candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export function generateVerificationCode(): string {
  // Kode 6 karakter mudah dibaca (tanpa O/0/I/1)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}
