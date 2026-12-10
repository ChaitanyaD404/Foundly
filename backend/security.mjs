import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'foundly_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LEGACY_SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const SCRYPT_PARAMS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const HASH_PREFIX = 's2:';

function derive(password, salt, params) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, params, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey.toString('hex'));
    });
  });
}

export async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: HASH_PREFIX + await derive(password, salt, SCRYPT_PARAMS) };
}

export function needsPasswordUpgrade(hash) {
  return !hash.startsWith(HASH_PREFIX);
}

export async function verifyPassword(password, salt, expectedHashHex) {
  const legacy = needsPasswordUpgrade(expectedHashHex);
  const expected = legacy ? expectedHashHex : expectedHashHex.slice(HASH_PREFIX.length);
  const actualBuf = Buffer.from(await derive(password, salt, legacy ? LEGACY_SCRYPT_PARAMS : SCRYPT_PARAMS), 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function isHttpsRequest(req, forceSecure = false) {
  if (forceSecure) return true;
  if (req.socket?.encrypted) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function buildSessionCookie(token, maxAgeSeconds, secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function isSameOriginMutation(req, allowedOrigins = []) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const host = req.headers.host;
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (!host) return false;

  const checkOrigin = (candidateUrl) => {
    try {
      const parsed = new URL(candidateUrl);
      if (allowedOrigins.length > 0) return allowedOrigins.includes(parsed.origin);
      return ['http:', 'https:'].includes(parsed.protocol) && parsed.host === host;
    } catch {
      return false;
    }
  };

  if (typeof originHeader === 'string' && originHeader.length > 0) {
    return checkOrigin(originHeader);
  }
  if (typeof refererHeader === 'string' && refererHeader.length > 0) {
    return checkOrigin(refererHeader);
  }

  // Reject browser mutations lacking Origin/Referer
  return false;
}

export function createRateLimiter({ windowMs, maxRequests }) {
  const buckets = new Map();
  let nextCleanup = 0;
  return function checkLimit(key) {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [bucket, entry] of buckets) {
        if (now >= entry.resetAt) buckets.delete(bucket);
      }
      nextCleanup = now + Math.min(windowMs, 60_000);
    }
    const entry = buckets.get(key);
    if (!entry && buckets.size >= 10_000) return { allowed: false, retryAfterSeconds: 60 };
    if (!entry || now >= entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (entry.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }
    entry.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  };
}

export function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}
