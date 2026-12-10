import crypto from 'node:crypto';
import { describePhoto } from './visual.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { isIP } from 'node:net';
import { initDatabase } from './db.mjs';
import { createPush } from './push.mjs';
import { resolveSafeUploadPath, validateAndStoreImage } from './images.mjs';
import { computeDeterministicMatch } from './matching.mjs';
import {
  buildGoogleAuthUrl,
  buildOAuthStateCookie,
  exchangeGoogleCodeForTokens,
  generatePkcePair,
  getGoogleOidcConfig,
  OAUTH_STATE_COOKIE,
  FACEBOOK_STATE_COOKIE,
  getFacebookConfig,
  buildFacebookAuthUrl,
  fetchFacebookIdentity,
  verifyGoogleIdToken,
} from './oidc.mjs';
import {
  buildSessionCookie,
  createRateLimiter,
  generateSessionToken,
  hashPassword,
  needsPasswordUpgrade,
  hashSessionToken,
  isHttpsRequest,
  isSameOriginMutation,
  parseCookies,
  readJsonBody,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  verifyPassword,
} from './security.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MATCH_THRESHOLD = 58;
const CLAIM_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;
function normalizeAnswer(answer) {
  return answer.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
}

async function verifyClaim(answer, salt, hash) {
  const normalized = normalizeAnswer(answer);
  if (hash.startsWith('s2:')) return verifyPassword(normalized, salt, hash);
  const legacy = crypto.createHash('sha256').update(salt + ':' + normalized).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(legacy), Buffer.from(hash));
}

const PAGE_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://images.unsplash.com; connect-src 'self' https://*.googleapis.com https://fcmregistrations.googleapis.com; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'X-Content-Type-Options': 'nosniff',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end();
}

function getClientIp(req, trustedProxyHops) {
  const forwarded = req.headers['x-forwarded-for'];
  if (trustedProxyHops > 0 && typeof forwarded === 'string') {
    const client = forwarded.split(',').at(-trustedProxyHops)?.trim();
    if (client && isIP(client)) return client;
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

function sanitizeString(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function mapUserRow(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    authProvider: row.auth_provider || 'password',
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  };
}

function mapReportRow(row, includeOwnerFields = true) {
  const base = {
    id: row.id,
    type: row.type,
    title: row.title,
    category: row.category,
    brandModel: row.brand_model,
    color: row.color,
    distinguishingMarks: includeOwnerFields ? row.distinguishing_marks : 'Private verification detail',
    location: row.location,
    dateTime: row.date_time,
    status: row.status,
    imageUrl: row.image_key ? `/api/images/${row.image_key}` : null,
    createdAt: row.created_at,
  };
  if (includeOwnerFields) {
    return {
      ...base,
      userId: row.user_id,
      contactPreference: row.contact_preference,
    };
  }
  return base;
}

export function createApp({
  dbPath,
  uploadDir,
  cookieSecure = false,
  trustedProxyHops = 0,
  allowedOrigins = [],
  staticDir = null,
  googleOidc = undefined,
  facebookOauth = undefined,
  oidcDeps = {},
  authRateLimit = { windowMs: 15 * 60 * 1000, maxRequests: 20 },
  mutationRateLimit = { windowMs: 60 * 1000, maxRequests: 60 },
} = {}) {
  const db = initDatabase(dbPath);
  const push = createPush(db);
  const resolvedUploadDir =
    uploadDir ||
    (dbPath === ':memory:'
      ? path.join(process.cwd(), '.tmp-test-uploads')
      : path.join(path.dirname(dbPath), 'uploads'));

  const checkAuthLimit = createRateLimiter(authRateLimit);
  const checkMutationLimit = createRateLimiter(mutationRateLimit);

  // Prepared statements
  const insertPasswordUserStmt = db.prepare(`
    INSERT INTO users (
      id, email, name, role, auth_provider, google_sub, email_verified,
      password_hash, password_salt, created_at
    ) VALUES (?, ?, ?, 'member', 'password', NULL, 0, ?, ?, ?)
  `);
  const insertGoogleUserStmt = db.prepare(`
    INSERT INTO users (
      id, email, name, role, auth_provider, google_sub, email_verified,
      password_hash, password_salt, created_at
    ) VALUES (?, ?, ?, 'member', 'google', ?, ?, '', '', ?)
  `);
  const upgradePassword = db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ? AND password_hash = ?');
  const findUserByEmailStmt = db.prepare(`
    SELECT id, email, name, role, auth_provider, google_sub, email_verified,
           password_hash, password_salt, created_at
    FROM users WHERE email = ?
  `);
  const insertFacebookUserStmt = db.prepare(`
    INSERT INTO users (id, email, name, facebook_id, password_hash, password_salt, created_at)
    VALUES (?, ?, ?, ?, '', '', ?)
  `);
  const findUserByFacebookIdStmt = db.prepare('SELECT id FROM users WHERE facebook_id = ?');
  const findUserByGoogleSubStmt = db.prepare(`
    SELECT id, email, name, role, auth_provider, google_sub, email_verified, created_at
    FROM users WHERE google_sub = ?
  `);

  const insertSessionStmt = db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at, revoked_at, created_at)
    VALUES (?, ?, ?, ?, NULL, ?)
  `);
  const findActiveSessionStmt = db.prepare(`
    SELECT s.id AS session_id, s.expires_at,
           u.id, u.email, u.name, u.role, CASE WHEN u.facebook_id IS NOT NULL THEN 'facebook' ELSE u.auth_provider END AS auth_provider, u.email_verified, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
  `);
  const revokeSessionStmt = db.prepare(`
    UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL
  `);

  const insertOAuthStateStmt = db.prepare(`
    INSERT INTO oauth_states (state_hash, code_verifier, nonce, redirect_after, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const consumeOAuthStateStmt = db.prepare(`
    SELECT state_hash, code_verifier, nonce, redirect_after, expires_at
    FROM oauth_states WHERE state_hash = ?
  `);
  const deleteOAuthStateStmt = db.prepare(`
    DELETE FROM oauth_states WHERE state_hash = ?
  `);

  const listReportsByOwnerStmt = db.prepare(`
    SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC
  `);
  const findReportByIdStmt = db.prepare(`
    SELECT * FROM reports WHERE id = ?
  `);
  const findOppositeReportsStmt = db.prepare(`
    SELECT * FROM reports
    WHERE type = ? AND user_id != ? AND status = 'Active Search'
    ORDER BY created_at DESC
    LIMIT 100
  `);
  const insertReportStmt = db.prepare(`
    INSERT INTO reports (
      id, user_id, type, title, category, brand_model, color,
      distinguishing_marks, location, date_time, status, contact_preference,
      image_key, image_mime, created_at, image_features, claim_question, claim_hash, claim_salt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active Search', ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateReportStatusStmt = db.prepare(`
    UPDATE reports SET status = ? WHERE id = ?
  `);
  const deleteReportByOwnerStmt = db.prepare(`
    DELETE FROM reports WHERE id = ? AND user_id = ?
  `);
  const findAuthorizedImageStmt = db.prepare(`
    SELECT r.image_key, r.image_mime
    FROM reports r
    WHERE r.image_key = ?
      AND (
        r.user_id = ?
        OR EXISTS (
          SELECT 1 FROM matches m
          WHERE (m.lost_report_id = r.id OR m.found_report_id = r.id)
            AND (m.lost_user_id = ? OR m.found_user_id = ?)
            AND m.status != 'Dismissed'
        )
      )
    LIMIT 1
  `);

  const upsertMatchStmt = db.prepare(`
    INSERT INTO matches (
      id, lost_report_id, found_report_id, lost_user_id, found_user_id,
      overall_score, category_score, text_score, location_score, time_score,
      distance_label, time_delta_label, highlights_json, status, created_at, image_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Verification', ?, ?)
    ON CONFLICT(lost_report_id, found_report_id) DO NOTHING
  `);
  const insertNotification = db.prepare(`
    INSERT OR IGNORE INTO notifications (id, user_id, category, title, message, action_path, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const listNotifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100');
  const readNotification = db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL');
  const readAllNotifications = db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL');
  const recordClaimAttempt = db.prepare('UPDATE matches SET claim_attempts = ?, last_claim_attempt = ? WHERE id = ?');

  function notifyParticipants(record, key, category, title, message, actionPath) {
    const now = new Date().toISOString();
    for (const user of [record.lost_user_id, record.found_user_id]) {
      const notification = insertNotification.run(`${key}:${user}`, user, category, title, message, actionPath, now);
      if (notification.changes && push.configured) setImmediate(() => void push.send(user));
    }
  }

  const listMatchesForUserStmt = db.prepare(`
    SELECT * FROM matches
    WHERE (lost_user_id = ? OR found_user_id = ?) AND status != 'Dismissed'
    ORDER BY overall_score DESC, created_at DESC
  `);
  const findMatchForUserStmt = db.prepare(`
    SELECT * FROM matches
    WHERE id = ? AND (lost_user_id = ? OR found_user_id = ?)
  `);
  const verifyMatchStmt = db.prepare(`
    UPDATE matches
    SET status = 'Verified', verification_note = ?, verified_by_user_id = ?, verified_at = ?
    WHERE id = ? AND status = 'Pending Verification'
  `);
  const dismissMatchStmt = db.prepare(`
    UPDATE matches SET status = 'Dismissed' WHERE id = ? AND (lost_user_id = ? OR found_user_id = ?)
  `);

  const listRecoveriesForUserStmt = db.prepare(`
    SELECT * FROM recoveries
    WHERE lost_user_id = ? OR found_user_id = ?
    ORDER BY updated_at DESC
  `);
  const findRecoveryByMatchStmt = db.prepare(`
    SELECT * FROM recoveries WHERE match_id = ?
  `);
  const findRecoveryForUserStmt = db.prepare(`
    SELECT * FROM recoveries
    WHERE id = ? AND (lost_user_id = ? OR found_user_id = ?)
  `);
  const insertRecoveryStmt = db.prepare(`
    INSERT INTO recoveries (
      id, match_id, lost_report_id, found_report_id, lost_user_id, found_user_id,
      handoff_code, custodian_location, current_stage,
      owner_confirmed_at, finder_confirmed_at, steps_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduling', ?, ?, ?, ?, ?)
  `);
  const updateRecoveryStmt = db.prepare(`
    UPDATE recoveries
    SET current_stage = ?, owner_confirmed_at = ?, finder_confirmed_at = ?,
        steps_json = ?, updated_at = ?
    WHERE id = ?
  `);

  function authenticateRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token || typeof token !== 'string' || token.length < 16) {
      return null;
    }
    const tokenHash = hashSessionToken(token);
    const nowIso = new Date().toISOString();
    const row = findActiveSessionStmt.get(tokenHash, nowIso);
    if (!row) return null;
    return {
      sessionId: row.session_id,
      tokenHash,
      user: mapUserRow(row),
    };
  }

  function createSessionForUser(userId) {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
    const sessionId = `ses_${crypto.randomUUID()}`;
    insertSessionStmt.run(sessionId, userId, tokenHash, expiresAt, now.toISOString());
    return { rawToken, expiresAt };
  }

  function runMatchingForReport(newReport) {
    const oppositeType = newReport.type === 'lost' ? 'found' : 'lost';
    const candidates = findOppositeReportsStmt.all(oppositeType, newReport.user_id);

    let createdCount = 0;
    for (const candidate of candidates) {
      const lostReport = newReport.type === 'lost' ? newReport : candidate;
      const foundReport = newReport.type === 'found' ? newReport : candidate;
      const result = computeDeterministicMatch(lostReport, foundReport);

      if (result.eligible && result.overallScore >= MATCH_THRESHOLD) {
        const matchId = `mat_${crypto.randomUUID()}`;
        const insertion = upsertMatchStmt.run(
          matchId,
          lostReport.id,
          foundReport.id,
          lostReport.user_id,
          foundReport.user_id,
          result.overallScore,
          result.categoryScore,
          result.textScore,
          result.locationScore,
          result.timeScore,
          result.distanceLabel,
          result.timeDeltaLabel,
          JSON.stringify(result.highlights),
          new Date().toISOString(),
          result.imageScore
        );
        if (insertion.changes === 0) continue;
        notifyParticipants(
          { lost_user_id: lostReport.user_id, found_user_id: foundReport.user_id },
          matchId, 'match', 'Possible match found',
          'Foundly found a candidate for one of your reports.', `/matches?match=${matchId}`
        );
        createdCount += 1;
      }
    }
    return createdCount;
  }

  function formatMatchForUser(matchRow, currentUserId) {
    const lost = findReportByIdStmt.get(matchRow.lost_report_id);
    const found = findReportByIdStmt.get(matchRow.found_report_id);
    if (!lost || !found) return null;

    const isLostOwner = matchRow.lost_user_id === currentUserId;
    const isFoundOwner = matchRow.found_user_id === currentUserId;

    return {
      id: matchRow.id,
      lostReport: mapReportRow(lost, isLostOwner),
      foundReport: mapReportRow(found, isFoundOwner),
      viewerRole: isLostOwner ? 'lost_owner' : 'found_reporter',
      ownershipQuestion: found.claim_question || null,
      score: {
        overall: matchRow.overall_score,
        category: matchRow.category_score,
        text: matchRow.text_score,
        location: matchRow.location_score,
        time: matchRow.time_score,
        image: matchRow.image_score,
      },
      distanceLabel: matchRow.distance_label,
      timeDeltaLabel: matchRow.time_delta_label,
      highlights: JSON.parse(matchRow.highlights_json || '[]'),
      status: matchRow.status,
      verificationNote: matchRow.verification_note || null,
      createdAt: matchRow.created_at,
    };
  }

  function formatRecoveryForUser(recRow, currentUserId) {
    const lost = findReportByIdStmt.get(recRow.lost_report_id);
    const found = findReportByIdStmt.get(recRow.found_report_id);
    return {
      id: recRow.id,
      matchId: recRow.match_id,
      itemTitle: lost?.title || found?.title || 'Matched Item',
      itemImageUrl: lost?.image_key
        ? `/api/images/${lost.image_key}`
        : found?.image_key
          ? `/api/images/${found.image_key}`
          : null,
      viewerRole:
        recRow.lost_user_id === currentUserId ? 'lost_owner' : 'found_reporter',
      handoffCode: recRow.handoff_code,
      custodianLocation: recRow.custodian_location,
      currentStage: recRow.current_stage,
      ownerConfirmed: Boolean(recRow.owner_confirmed_at),
      finderConfirmed: Boolean(recRow.finder_confirmed_at),
      steps: JSON.parse(recRow.steps_json || '[]'),
      createdAt: recRow.created_at,
      updatedAt: recRow.updated_at,
    };
  }

  async function handler(req, res) {
    if (cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();
    const oidcConfig = getGoogleOidcConfig(googleOidc);
    const facebookConfig = getFacebookConfig(facebookOauth);
    const oauthRoute = /^\/api\/auth\/(google|facebook)\/(start|callback)$/.exec(pathname);
    const [, provider, oauthAction] = oauthRoute ?? [];
    const isFacebook = provider === 'facebook';
    const socialConfig = isFacebook ? facebookConfig : oidcConfig;
    const socialName = isFacebook ? 'Facebook' : 'Google';

    if (pathname.startsWith('/api/')) {
      if (!isSameOriginMutation(req, allowedOrigins)) {
        sendJson(res, 403, { error: 'Cross-origin mutation rejected.' });
        return;
      }

      const clientIp = getClientIp(req, trustedProxyHops);
      if (oauthRoute || (method !== 'GET' && method !== 'HEAD')) {
        const isAuthRoute =
          Boolean(oauthRoute) || pathname === '/api/auth/login' || pathname === '/api/auth/register';
        const limitResult = isAuthRoute
          ? checkAuthLimit(`${clientIp}:${pathname}`)
          : checkMutationLimit(`${clientIp}:mutation`);
        if (!limitResult.allowed) {
          sendJson(
            res,
            429,
            { error: 'Too many requests. Please try again shortly.' },
            { 'Retry-After': String(limitResult.retryAfterSeconds) }
          );
          return;
        }
      }

      // Health check
      if (pathname === '/api/health' && method === 'GET') {
        try {
          db.prepare('SELECT 1 AS ok').get();
          sendJson(res, 200, {
            ok: true,
            service: 'foundly-api',
            db: 'ok',
            googleOidcEnabled: oidcConfig.enabled,
          });
        } catch {
          sendJson(res, 503, { ok: false, service: 'foundly-api', db: 'error' });
        }
        return;
      }

      // Auth providers discovery
      if (pathname === '/api/auth/providers' && method === 'GET') {
        sendJson(res, 200, {
          emailPassword: true,
          google: { enabled: oidcConfig.enabled },
          facebook: { enabled: facebookConfig.enabled },
        });
        return;
      }

      // Social sign-in: start
      if (oauthAction === 'start' && method === 'GET') {
        if (!socialConfig.enabled) {
          sendJson(res, 404, { error: `${socialName} sign-in is not configured.` });
          return;
        }
        const state = crypto.randomBytes(32).toString('base64url');
        const nonce = crypto.randomBytes(32).toString('base64url');
        const { codeVerifier, codeChallenge } = generatePkcePair();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
        const nextParam = sanitizeString(url.searchParams.get('next') || '', 120);
        const redirectAfter =
          /^\/(?:dashboard|report|my-reports|matches|recovery)(?:[?#][^\\]*)?$/.test(nextParam) && !nextParam.includes('\\')
            ? nextParam
            : '/dashboard';

        insertOAuthStateStmt.run(
          hashSessionToken(`${provider}:${state}`),
          codeVerifier,
          nonce,
          redirectAfter,
          expiresAt,
          now.toISOString()
        );

        const secure = isHttpsRequest(req, cookieSecure);
        const stateCookie = buildOAuthStateCookie(state, 600, secure, provider);
        const authUrl = isFacebook ? buildFacebookAuthUrl(facebookConfig, state) : buildGoogleAuthUrl({
          clientId: oidcConfig.clientId,
          redirectUri: oidcConfig.redirectUri,
          state,
          nonce,
          codeChallenge,
        });
        sendRedirect(res, authUrl, { 'Set-Cookie': stateCookie });
        return;
      }

      // Social sign-in: callback
      if (oauthAction === 'callback' && method === 'GET') {
        if (!socialConfig.enabled) {
          sendJson(res, 404, { error: `${socialName} sign-in is not configured.` });
          return;
        }
        const secure = isHttpsRequest(req, cookieSecure);
        const clearStateCookie = buildOAuthStateCookie('', 0, secure, provider);

        const errParam = url.searchParams.get('error');
        if (errParam) {
          sendRedirect(res, `/auth?error=${provider}_cancelled`, {
            'Set-Cookie': clearStateCookie,
          });
          return;
        }

        const code = url.searchParams.get('code') || '';
        const state = url.searchParams.get('state') || '';
        const cookies = parseCookies(req.headers.cookie);
        const cookieState = cookies[isFacebook ? FACEBOOK_STATE_COOKIE : OAUTH_STATE_COOKIE] || '';

        if (
          !code ||
          !state ||
          !cookieState ||
          !/^[A-Za-z0-9_-]{43}$/.test(state) ||
          !/^[A-Za-z0-9_-]{43}$/.test(cookieState) ||
          !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(cookieState))
        ) {
          sendRedirect(res, '/auth?error=invalid_oauth_state', {
            'Set-Cookie': clearStateCookie,
          });
          return;
        }

        const stateHash = hashSessionToken(`${provider}:${state}`);
        const storedState = consumeOAuthStateStmt.get(stateHash);
        deleteOAuthStateStmt.run(stateHash);

        if (!storedState || storedState.expires_at <= new Date().toISOString()) {
          sendRedirect(res, '/auth?error=expired_oauth_state', {
            'Set-Cookie': clearStateCookie,
          });
          return;
        }

        try {
          async function loadGoogleIdentity() {
            const tokenSet = await exchangeGoogleCodeForTokens({
              code,
              clientId: oidcConfig.clientId,
              clientSecret: oidcConfig.clientSecret,
              redirectUri: oidcConfig.redirectUri,
              codeVerifier: storedState.code_verifier,
              fetchImpl: oidcDeps.fetchImpl,
            });
            return verifyGoogleIdToken({
              idToken: tokenSet.id_token,
              clientId: oidcConfig.clientId,
              expectedNonce: storedState.nonce,
              fetchImpl: oidcDeps.fetchImpl,
              jwksOverride: oidcDeps.jwksOverride,
            });
          }
          const claims = isFacebook
            ? await fetchFacebookIdentity(facebookConfig, code, oidcDeps.fetchImpl)
            : await loadGoogleIdentity();
          const findIdentity = isFacebook ? findUserByFacebookIdStmt : findUserByGoogleSubStmt;
          let userRow = findIdentity.get(claims.sub);
          if (!userRow) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email || '') || claims.email.length > 254 || (!isFacebook && !claims.emailVerified)) {
              sendRedirect(res, `/auth?error=${provider}_email_unverified`, {
                'Set-Cookie': clearStateCookie,
              });
              return;
            }

            // NEVER silently link existing password accounts by email
            const existingByEmail = findUserByEmailStmt.get(claims.email);
            if (existingByEmail) {
              sendRedirect(res, '/auth?error=email_exists_password_account', {
                'Set-Cookie': clearStateCookie,
              });
              return;
            }

            const newUserId = `usr_${crypto.randomUUID()}`;
            const createdAt = new Date().toISOString();
            const name = claims.name.slice(0, 80) || `${socialName} Member`;
            if (isFacebook) {
              insertFacebookUserStmt.run(newUserId, claims.email, name, claims.sub, createdAt);
            } else {
              insertGoogleUserStmt.run(newUserId, claims.email, name, claims.sub, 1, createdAt);
            }
            userRow = findIdentity.get(claims.sub);
          }

          const { rawToken } = createSessionForUser(userRow.id);
          const sessionCookie = buildSessionCookie(
            rawToken,
            Math.floor(SESSION_TTL_MS / 1000),
            secure
          );

          sendRedirect(res, storedState.redirect_after || '/dashboard', {
            'Set-Cookie': [clearStateCookie, sessionCookie],
          });
        } catch {
          sendRedirect(res, `/auth?error=${provider}_verification_failed`, {
            'Set-Cookie': clearStateCookie,
          });
        }
        return;
      }

      // Register (Email + Password)
      if (pathname === '/api/auth/register' && method === 'POST') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendJson(res, err.statusCode || 400, { error: err.message });
          return;
        }

        const name = sanitizeString(body.name, 80);
        const email = sanitizeString(body.email, 254).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';

        if (name.length < 1 || name.length > 80) {
          sendJson(res, 400, { error: 'Name must be between 1 and 80 characters.' });
          return;
        }
        if (!EMAIL_RE.test(email) || email.length > 254) {
          sendJson(res, 400, { error: 'Please provide a valid email address.' });
          return;
        }
        if (password.length < 8 || password.length > 128) {
          sendJson(res, 400, { error: 'Password must be between 8 and 128 characters.' });
          return;
        }

        const existing = findUserByEmailStmt.get(email);
        if (existing) {
          sendJson(res, 409, { error: 'An account with this email already exists.' });
          return;
        }

        const { salt, hash } = await hashPassword(password);
        const userId = `usr_${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();
        insertPasswordUserStmt.run(userId, email, name, hash, salt, createdAt);

        const { rawToken } = createSessionForUser(userId);
        const secure = isHttpsRequest(req, cookieSecure);
        const cookie = buildSessionCookie(
          rawToken,
          Math.floor(SESSION_TTL_MS / 1000),
          secure
        );

        sendJson(
          res,
          201,
          {
            user: {
              id: userId,
              email,
              name,
              role: 'member',
              authProvider: 'password',
              emailVerified: false,
              createdAt,
            },
          },
          { 'Set-Cookie': cookie }
        );
        return;
      }

      // Login (Email + Password)
      if (pathname === '/api/auth/login' && method === 'POST') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendJson(res, err.statusCode || 400, { error: err.message });
          return;
        }

        const email = sanitizeString(body.email, 254).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';

        if (!EMAIL_RE.test(email) || password.length < 1 || password.length > 128) {
          sendJson(res, 400, { error: 'Email and password are required.' });
          return;
        }

        const user = findUserByEmailStmt.get(email);
        if (!user || !user.password_hash || !user.password_salt) {
          sendJson(res, 401, { error: 'Invalid email or password.' });
          return;
        }

        const valid = await verifyPassword(
          password,
          user.password_salt,
          user.password_hash
        );
        if (!valid) {
          sendJson(res, 401, { error: 'Invalid email or password.' });
          return;
        }

        if (needsPasswordUpgrade(user.password_hash)) {
          const upgraded = await hashPassword(password);
          upgradePassword.run(upgraded.hash, upgraded.salt, user.id, user.password_hash);
        }
        const { rawToken } = createSessionForUser(user.id);
        const secure = isHttpsRequest(req, cookieSecure);
        const cookie = buildSessionCookie(
          rawToken,
          Math.floor(SESSION_TTL_MS / 1000),
          secure
        );

        sendJson(
          res,
          200,
          { user: mapUserRow(user) },
          { 'Set-Cookie': cookie }
        );
        return;
      }

      // Logout
      if (pathname === '/api/auth/logout' && method === 'POST') {
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies[SESSION_COOKIE_NAME];
        if (token) {
          revokeSessionStmt.run(new Date().toISOString(), hashSessionToken(token));
        }
        const secure = isHttpsRequest(req, cookieSecure);
        const clearedCookie = buildSessionCookie('', 0, secure);
        sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearedCookie });
        return;
      }

      // Session info
      if (pathname === '/api/auth/me' && method === 'GET') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Not authenticated.' });
          return;
        }
        sendJson(res, 200, { user: auth.user });
        return;
      }

      // Authorized private image serving
      if (pathname.startsWith('/api/images/') && method === 'GET') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const key = pathname.slice('/api/images/'.length).trim();
        const filePath = resolveSafeUploadPath(resolvedUploadDir, key);
        if (!filePath) {
          sendJson(res, 404, { error: 'Image not found.' });
          return;
        }
        const authorized = findAuthorizedImageStmt.get(
          key,
          auth.user.id,
          auth.user.id,
          auth.user.id
        );
        if (!authorized || !fs.existsSync(filePath)) {
          sendJson(res, 404, { error: 'Image not found.' });
          return;
        }

        res.writeHead(200, {
          'Content-Type': authorized.image_mime,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      // List owner's reports
      if (pathname === '/api/reports' && method === 'GET') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const rows = listReportsByOwnerStmt.all(auth.user.id);
        sendJson(res, 200, {
          reports: rows.map((r) => mapReportRow(r, true)),
        });
        return;
      }

      if (pathname === '/api/notifications/push' && (method === 'GET' || method === 'POST')) {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        if (method === 'GET') {
          sendJson(res, 200, { enabled: push.configured, webConfig: push.configured ? push.webConfig : null });
          return;
        }
        try {
          const body = await readJsonBody(req, 4096);
          const token = typeof body?.token === 'string' ? body.token : '';
          if (!/^[A-Za-z0-9:_-]{20,2048}$/.test(token)) {
            sendJson(res, 400, { error: 'Invalid device registration.' });
            return;
          }
          if (body.remove === true) push.unregister(token, auth.sessionId);
          else if (push.configured) push.register(token, auth.sessionId);
          else {
            sendJson(res, 503, { error: 'Browser alerts are unavailable.' });
            return;
          }
          sendJson(res, 200, { ok: true });
        } catch (error) {
          sendJson(res, error.statusCode || 400, { error: 'Device registration failed.' });
        }
        return;
      }

      if (pathname === '/api/notifications' && (method === 'GET' || method === 'POST')) {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        if (method === 'POST') {
          let body;
          try {
            body = await readJsonBody(req);
          } catch (error) {
            sendJson(res, error.statusCode || 400, { error: error.message });
            return;
          }
          const now = new Date().toISOString();
          if (body.all === true) readAllNotifications.run(now, auth.user.id);
          else readNotification.run(now, auth.user.id, sanitizeString(body.id, 180));
        }
        const notifications = listNotifications.all(auth.user.id).map((row) => ({
          id: row.id, category: row.category, title: row.title, message: row.message,
          actionPath: row.action_path, timestamp: row.created_at, read: Boolean(row.read_at), isDemo: false,
        }));
        sendJson(res, 200, { notifications });
        return;
      }

      // Create report (with optional validated JPG/PNG/WebP image) + deterministic match scan
      if (pathname === '/api/reports' && method === 'POST') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }

        let body;
        try {
          body = await readJsonBody(req, 8 * 1024 * 1024);
        } catch (err) {
          sendJson(res, err.statusCode || 400, { error: err.message });
          return;
        }

        const type =
          body.type === 'found' ? 'found' : body.type === 'lost' ? 'lost' : null;
        const title = sanitizeString(body.title, 120);
        const category = sanitizeString(body.category, 60) || 'Other Personal Items';
        const brandModel = sanitizeString(body.brandModel, 80) || 'Unspecified';
        const color = sanitizeString(body.color, 60) || 'Unspecified';
        const distinguishingMarks =
          sanitizeString(body.distinguishingMarks, 1000) ||
          'No additional marks provided.';
        const location = sanitizeString(body.location, 160);
        const dateTime = sanitizeString(body.dateTime, 60) || 'Unspecified';
        const contactPreference =
          sanitizeString(body.contactPreference, 80) ||
          'In-app relay (privacy-first)';

        if (!type) {
          sendJson(res, 400, { error: 'Report type must be "lost" or "found".' });
          return;
        }
        if (title.length < 2) {
          sendJson(res, 400, { error: 'Title must be at least 2 characters.' });
          return;
        }
        if (location.length < 2) {
          sendJson(res, 400, { error: 'Location must be at least 2 characters.' });
          return;
        }

        const claimQuestion = type === 'found' ? sanitizeString(body.claimQuestion, 160) : '';
        const claimAnswer = type === 'found' ? sanitizeString(body.claimAnswer, 160) : '';
        if (type === 'found' && (claimQuestion.length < 8 || claimAnswer.length < 3)) {
          sendJson(res, 400, { error: 'Add an ownership question and a private answer for the found item.' });
          return;
        }
        const claim = claimAnswer ? await hashPassword(normalizeAnswer(claimAnswer)) : null;
        let imageFeatures = null;
        let storedImage = null;
        if (body.imageDataUrl) {
          try {
            storedImage = validateAndStoreImage(
              body.imageDataUrl,
              body.imageMime,
              resolvedUploadDir
            );
            imageFeatures = await describePhoto(resolveSafeUploadPath(resolvedUploadDir, storedImage.key));
          } catch (err) {
            if (storedImage) fs.rmSync(resolveSafeUploadPath(resolvedUploadDir, storedImage.key), { force: true });
            sendJson(res, err.statusCode || 400, { error: err.statusCode ? err.message : 'This photo could not be decoded.' });
            return;
          }
        }

        const reportId = `rpt_${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();
        let insertedRow;
        let matchesCreated;
        db.exec('BEGIN');
        try {
          insertReportStmt.run(
            reportId,
            auth.user.id,
            type,
            title,
            category,
            brandModel,
            color,
            distinguishingMarks,
            location,
            dateTime,
            contactPreference,
            storedImage ? storedImage.key : null,
            storedImage ? storedImage.mime : null,
            createdAt,
            imageFeatures ? JSON.stringify(imageFeatures) : null,
            claimQuestion || null,
            claim?.hash ?? null,
            claim?.salt ?? null
          );

          insertedRow = findReportByIdStmt.get(reportId);
          matchesCreated = runMatchingForReport(insertedRow);
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          if (storedImage) fs.rmSync(resolveSafeUploadPath(resolvedUploadDir, storedImage.key), { force: true });
          throw error;
        }

        sendJson(res, 201, {
          report: mapReportRow(insertedRow, true),
          matchesCreated,
        });
        return;
      }

      // Delete owner's report
      if (pathname.startsWith('/api/reports/') && method === 'DELETE') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }

        const reportId = pathname.slice('/api/reports/'.length).trim();
        if (!reportId || reportId.length > 80 || reportId.includes('/')) {
          sendJson(res, 400, { error: 'Invalid report ID.' });
          return;
        }

        const existing = findReportByIdStmt.get(reportId);
        if (!existing || existing.user_id !== auth.user.id) {
          sendJson(res, 404, { error: 'Report not found.' });
          return;
        }

        const result = deleteReportByOwnerStmt.run(reportId, auth.user.id);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Report not found.' });
          return;
        }

        if (existing.image_key) {
          const filePath = resolveSafeUploadPath(
            resolvedUploadDir,
            existing.image_key
          );
          if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        }

        sendJson(res, 200, { deleted: true, id: reportId });
        return;
      }

      // List owner-scoped matches
      if (pathname === '/api/matches' && method === 'GET') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const rows = listMatchesForUserStmt.all(auth.user.id, auth.user.id);
        const formatted = rows
          .map((row) => formatMatchForUser(row, auth.user.id))
          .filter(Boolean);
        sendJson(res, 200, { matches: formatted });
        return;
      }

      // Verify match -> initiate owner-scoped recovery
      if (
        pathname.startsWith('/api/matches/') &&
        pathname.endsWith('/verify') &&
        method === 'POST'
      ) {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }

        const matchId = pathname
          .slice('/api/matches/'.length, -'/verify'.length)
          .trim();
        const matchRow = findMatchForUserStmt.get(
          matchId,
          auth.user.id,
          auth.user.id
        );
        if (!matchRow) {
          sendJson(res, 404, { error: 'Match not found.' });
          return;
        }

        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendJson(res, err.statusCode || 400, { error: err.message });
          return;
        }

        if (matchRow.lost_user_id !== auth.user.id || matchRow.status !== 'Pending Verification') {
          sendJson(res, 403, { error: 'Only the lost-item reporter can answer an open ownership question.' });
          return;
        }
        const foundProof = findReportByIdStmt.get(matchRow.found_report_id);
        if (!foundProof?.claim_hash) {
          sendJson(res, 409, { error: 'This older found report has no ownership question. Ask the finder to submit a report with a question.' });
          return;
        }
        const answer = sanitizeString(body.verificationNote, 160);
        const nowIso = new Date().toISOString();
        const recentAttempt = Date.now() - Date.parse(matchRow.last_claim_attempt) < CLAIM_ATTEMPT_WINDOW_MS;
        const attempts = recentAttempt ? matchRow.claim_attempts : 0;
        if (attempts >= 5) {
          sendJson(res, 429, { error: 'Too many guesses. Try again later.' });
          return;
        }
        recordClaimAttempt.run(attempts + 1, nowIso, matchId);
        if (!(await verifyClaim(answer, foundProof.claim_salt, foundProof.claim_hash))) {
          sendJson(res, 422, { error: 'That answer did not match the finder’s private answer.' });
          return;
        }
        const verified = verifyMatchStmt.run('Ownership answer confirmed', auth.user.id, nowIso, matchId);
        if (verified.changes === 0) {
          sendJson(res, 409, { error: 'The match is no longer awaiting verification.' });
          return;
        }
        updateReportStatusStmt.run('In Recovery', matchRow.lost_report_id);
        updateReportStatusStmt.run('In Recovery', matchRow.found_report_id);

        let recRow = findRecoveryByMatchStmt.get(matchId);
        if (!recRow) {
          const foundReport = findReportByIdStmt.get(matchRow.found_report_id);
          const handoffCode = `FND-${crypto.randomInt(1000, 9999)}`;
          const recId = `rec_${crypto.randomUUID()}`;
          const isLostOwner = matchRow.lost_user_id === auth.user.id;
          const steps = [
            {
              id: 's-1',
              title: 'Candidate Match Detected',
              description: `Matched at ${matchRow.overall_score}% confidence (${matchRow.distance_label}, ${matchRow.time_delta_label}).`,
              actor: 'Foundly Engine',
              timestamp: matchRow.created_at,
              status: 'completed',
            },
            {
              id: 's-2',
              title: 'Ownership Proof Submitted',
              description: 'The owner answered the finder’s private ownership question correctly.',
              actor: isLostOwner ? 'Owner' : 'Finder',
              timestamp: nowIso,
              status: 'completed',
            },
            {
              id: 's-3',
              title: 'Pickup & Handoff Scheduling',
              description: `Coordinate safe handoff at ${foundReport?.location || 'designated meetup point'} using code ${handoffCode}.`,
              actor: 'Recovery Coordinator',
              timestamp: 'In progress',
              status: 'active',
            },
            {
              id: 's-4',
              title: 'Handoff Ready & Token Check',
              description: `Confirm handoff readiness and inspect item with token ${handoffCode}.`,
              actor: 'Custodian / Finder',
              timestamp: 'Pending',
              status: 'pending',
            },
            {
              id: 's-5',
              title: 'Reunited & Case Closed',
              description: 'Confirm item receipt to mark both reports Reunited.',
              actor: 'Owner',
              timestamp: 'Pending',
              status: 'pending',
            },
          ];

          insertRecoveryStmt.run(
            recId,
            matchId,
            matchRow.lost_report_id,
            matchRow.found_report_id,
            matchRow.lost_user_id,
            matchRow.found_user_id,
            handoffCode,
            foundReport?.location || 'Agreed Handoff Location',
            null,
            null,
            JSON.stringify(steps),
            nowIso,
            nowIso
          );
          recRow = findRecoveryByMatchStmt.get(matchId);
          notifyParticipants(matchRow, recId, 'recovery', 'Ownership verified',
            'A recovery case is open. Both participants must confirm the handoff.', '/recovery');
        }

        sendJson(res, 200, {
          recovery: formatRecoveryForUser(recRow, auth.user.id),
        });
        return;
      }

      // Dismiss match
      if (
        pathname.startsWith('/api/matches/') &&
        pathname.endsWith('/dismiss') &&
        method === 'POST'
      ) {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const matchId = pathname
          .slice('/api/matches/'.length, -'/dismiss'.length)
          .trim();
        const result = dismissMatchStmt.run(matchId, auth.user.id, auth.user.id);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Match not found.' });
          return;
        }
        sendJson(res, 200, { dismissed: true, id: matchId });
        return;
      }

      // List owner-scoped recoveries
      if (pathname === '/api/recoveries' && method === 'GET') {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const rows = listRecoveriesForUserStmt.all(auth.user.id, auth.user.id);
        sendJson(res, 200, {
          recoveries: rows.map((r) => formatRecoveryForUser(r, auth.user.id)),
        });
        return;
      }

      // Advance recovery stage (owner-scoped)
      if (
        pathname.startsWith('/api/recoveries/') &&
        pathname.endsWith('/advance') &&
        method === 'POST'
      ) {
        const auth = authenticateRequest(req);
        if (!auth) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }

        const recId = pathname
          .slice('/api/recoveries/'.length, -'/advance'.length)
          .trim();
        const recRow = findRecoveryForUserStmt.get(
          recId,
          auth.user.id,
          auth.user.id
        );
        if (!recRow) {
          sendJson(res, 404, { error: 'Recovery case not found.' });
          return;
        }

        if (recRow.current_stage === 'Reunited') {
          sendJson(res, 200, {
            recovery: formatRecoveryForUser(recRow, auth.user.id),
          });
          return;
        }

        let confirmation;
        try {
          confirmation = await readJsonBody(req);
        } catch (error) {
          sendJson(res, error.statusCode || 400, { error: error.message });
          return;
        }
        const current = findRecoveryForUserStmt.get(recId, auth.user.id, auth.user.id);
        if (!current || confirmation.expectedStage !== current.current_stage) {
          sendJson(res, 409, { error: 'The recovery stage has changed. Refresh and confirm the current step.' });
          return;
        }
        const nowIso = new Date().toISOString();
        const ownerConfirmedAt = current.lost_user_id === auth.user.id
          ? current.owner_confirmed_at || nowIso : current.owner_confirmed_at;
        const finderConfirmedAt = current.found_user_id === auth.user.id
          ? current.finder_confirmed_at || nowIso : current.finder_confirmed_at;
        const ready = Boolean(ownerConfirmedAt && finderConfirmedAt);
        const completed = ready && current.current_stage === 'Handoff Ready';
        const nextStage = completed ? 'Reunited' : ready ? 'Handoff Ready' : current.current_stage;
        const steps = JSON.parse(current.steps_json || '[]');
        const updatedSteps = steps.map((step, idx) => {
          if (!ready || idx < 2) return step;
          if (completed || idx === 2) return { ...step, status: 'completed', timestamp: nowIso };
          if (idx === 3) return { ...step, status: 'active', timestamp: 'In progress' };
          return step;
        });

        updateRecoveryStmt.run(
          nextStage,
          ready && !completed ? null : ownerConfirmedAt,
          ready && !completed ? null : finderConfirmedAt,
          JSON.stringify(updatedSteps),
          nowIso,
          recId
        );

        if (ready) notifyParticipants(recRow, `${recId}:${nextStage}`, 'recovery',
          completed ? 'Item reunited' : 'Handoff ready',
          completed ? 'Both participants confirmed receipt.' : 'Both participants confirmed readiness. Confirm once the item has changed hands.',
          '/recovery');
        if (completed) {
          updateReportStatusStmt.run('Reunited', recRow.lost_report_id);
          updateReportStatusStmt.run('Reunited', recRow.found_report_id);
        }

        const refreshed = findRecoveryForUserStmt.get(
          recId,
          auth.user.id,
          auth.user.id
        );
        sendJson(res, 200, {
          recovery: formatRecoveryForUser(refreshed, auth.user.id),
        });
        return;
      }

      sendJson(res, 404, { error: 'API endpoint not found.' });
      return;
    }

    // Single-origin static SPA serving for production
    if (staticDir && fs.existsSync(staticDir)) {
      const requestedPath = pathname === '/' ? '/index.html' : pathname;
      const resolved = path.resolve(staticDir, `.${requestedPath}`);
      if (
        resolved.startsWith(path.resolve(staticDir) + path.sep) &&
        fs.existsSync(resolved) &&
        fs.statSync(resolved).isFile()
      ) {
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, {
          ...PAGE_HEADERS,
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': requestedPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        });
        fs.createReadStream(resolved).pipe(res);
        return;
      }

      const fallbackIndex = path.join(staticDir, 'index.html');
      if (fs.existsSync(fallbackIndex)) {
        res.writeHead(200, {
          ...PAGE_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(fallbackIndex).pipe(res);
        return;
      }
    }

    sendJson(res, 404, { error: 'Not found.' });
  }

  return { handler, db, uploadDir: resolvedUploadDir };
}
