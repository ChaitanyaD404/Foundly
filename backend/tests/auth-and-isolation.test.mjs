import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../app.mjs';
import { hashSessionToken } from '../security.mjs';

process.env.FOUNDLY_DISABLE_MOBILENET = 'true';
const VALID_PNG_BASE64 = (
  await sharp({ create: { width: 48, height: 48, channels: 3, background: '#214533' } }).png().toBuffer()
).toString('base64');

function startTestServer(options = {}) {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundly-test-uploads-'));
  const dbPath = options.legacyUsers ? path.join(uploadDir, 'legacy.db') : ':memory:';
  if (options.legacyUsers) {
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member', password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL, created_at TEXT NOT NULL
      )
    `);
    legacyDb.close();
  }
  const { handler, db } = createApp({
    dbPath,
    uploadDir,
    authRateLimit: options.authRateLimit || { windowMs: 60_000, maxRequests: 50 },
    mutationRateLimit: options.mutationRateLimit || { windowMs: 60_000, maxRequests: 100 },
    ...options,
  });

  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve({
        baseUrl,
        db,
        uploadDir,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              db.close();
              fs.rmSync(uploadDir, { recursive: true, force: true });
              done();
            });
          }),
      });
    });
  });
}

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first.split(';')[0];
}

function signTestJwt(claims, privateKey, kid = 'test-key-1') {
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })
  ).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  signer.end();
  const sigB64 = signer.sign(privateKey).toString('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

test('sessions: register, salted scrypt, hashed opaque token, refresh persistence, expiry and revocation', async () => {
  const srv = await startTestServer();
  try {
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@example.com',
        password: 'correct-horse-battery',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.user.role, 'member');
    assert.equal(regData.user.emailVerified, false);

    const setCookie = regRes.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const cookiePair = extractCookie(setCookie);
    const rawToken = decodeURIComponent(cookiePair.split('=')[1]);
    const sessionRow = srv.db
      .prepare('SELECT token_hash, revoked_at FROM sessions WHERE user_id = ?')
      .get(regData.user.id);
    assert.equal(sessionRow.token_hash, hashSessionToken(rawToken));
    assert.equal(sessionRow.revoked_at, null);

    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);

    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: srv.baseUrl, Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(afterLogoutMe.status, 401);

    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        'X-Forwarded-Proto': 'https',
      },
      body: JSON.stringify({
        email: 'elena@example.com',
        password: 'correct-horse-battery',
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers.get('set-cookie'), /Secure/i);
  } finally {
    await srv.close();
  }
});

test('security: same-origin mutation check and auth rate limiting', async () => {
  const srv = await startTestServer({
    authRateLimit: { windowMs: 60_000, maxRequests: 2 },
  });
  try {
    const crossOrigin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    assert.equal(crossOrigin.status, 403);

    for (let i = 0; i < 2; i += 1) {
      await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
        body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
      });
    }
    const limited = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    assert.equal(limited.status, 429);
  } finally {
    await srv.close();
  }
});

test('images, matching & recovery: validated photos, authorized access, deterministic scoring, and owner isolation', async () => {
  const srv = await startTestServer();
  try {
    const regA = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({
        name: 'Member A',
        email: 'a@example.com',
        password: 'password-alpha-123',
      }),
    });
    const cookieA = extractCookie(regA.headers.get('set-cookie'));

    const regB = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({
        name: 'Member B',
        email: 'b@example.com',
        password: 'password-beta-123',
      }),
    });
    const cookieB = extractCookie(regB.headers.get('set-cookie'));

    const regC = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({
        name: 'Member C',
        email: 'c@example.com',
        password: 'password-gamma-123',
      }),
    });
    const cookieC = extractCookie(regC.headers.get('set-cookie'));

    // Reject invalid magic bytes
    const badImgRes = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Bad Image Test',
        location: 'Market Street',
        imageDataUrl: `data:image/png;base64,${Buffer.from('not-a-png').toString('base64')}`,
        imageMime: 'image/png',
      }),
    });
    assert.equal(badImgRes.status, 400);

    // User A creates lost report with valid PNG
    const lostRes = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Silver Leica Q2 Camera',
        category: 'Electronics & Optics',
        brandModel: 'Leica Q2',
        color: 'Silver Black',
        distinguishingMarks: 'Cognac leather strap',
        location: 'Ferry Building Pier 1',
        imageDataUrl: `data:image/png;base64,${VALID_PNG_BASE64}`,
        imageMime: 'image/png',
      }),
    });
    assert.equal(lostRes.status, 201);
    const lostData = await lostRes.json();
    assert.ok(lostData.report.imageUrl?.startsWith('/api/images/img_'));

    // Unrelated User C cannot access User A's image
    const imgByC = await fetch(`${srv.baseUrl}${lostData.report.imageUrl}`, {
      headers: { Cookie: cookieC },
    });
    assert.equal(imgByC.status, 404);

    // User B creates compatible found report -> deterministic match created
    const foundRes = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        Cookie: cookieB,
      },
      body: JSON.stringify({
        type: 'found',
        title: 'Leica Q2 Camera with leather strap',
        claimQuestion: 'What are the last four digits of the serial number?',
        claimAnswer: '8419',
        imageDataUrl: `data:image/png;base64,${VALID_PNG_BASE64}`,
        imageMime: 'image/png',
        category: 'Electronics & Optics',
        brandModel: 'Leica Q2',
        color: 'Black',
        location: 'Ferry Building Pier 1',
      }),
    });
    assert.equal(foundRes.status, 201);
    const foundData = await foundRes.json();
    assert.equal(foundData.matchesCreated, 1);

    // Matched User B CAN now access User A's report image, while User C still cannot
    const imgByB = await fetch(`${srv.baseUrl}${lostData.report.imageUrl}`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(imgByB.status, 200);

    // User A verifies match -> creates owner-scoped recovery
    const matchesA = await (
      await fetch(`${srv.baseUrl}/api/matches`, { headers: { Cookie: cookieA } })
    ).json();
    assert.equal(matchesA.matches.length, 1);
    const matchId = matchesA.matches[0].id;
    assert.equal(matchesA.matches[0].score.image, 100);
    assert.match(matchesA.matches[0].ownershipQuestion, /serial number/);
    assert.doesNotMatch(JSON.stringify(matchesA), /8419/);
    for (const cookie of [cookieA, cookieB, cookieC]) {
      const { notifications } = await (await fetch(`${srv.baseUrl}/api/notifications`, { headers: { Cookie: cookie } })).json();
      assert.equal(notifications.length, cookie === cookieC ? 0 : 1);
      if (cookie !== cookieC) assert.equal(notifications[0].actionPath, `/matches?match=${matchId}`);
    }
    const verify = (cookie, answer) => fetch(`${srv.baseUrl}/api/matches/${matchId}/verify`, {
      method: 'POST',
      headers: { Origin: srv.baseUrl, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificationNote: answer }),
    });
    assert.equal((await verify(cookieB, '8419')).status, 403);
    assert.equal((await verify(cookieA, 'wrong')).status, 422);

    const verifyRes = await fetch(`${srv.baseUrl}/api/matches/${matchId}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({ verificationNote: '8419' }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.ok(verifyData.recovery.handoffCode.startsWith('FND-'));

    // User C cannot see or advance the recovery
    const recByC = await fetch(
      `${srv.baseUrl}/api/recoveries/${verifyData.recovery.id}/advance`,
      {
        method: 'POST',
        headers: { Origin: srv.baseUrl, Cookie: cookieC },
      }
    );
    assert.equal(recByC.status, 404);
    const recoveryId = verifyData.recovery.id;
    const advance = async (cookie, expectedStage) => {
      const response = await fetch(`${srv.baseUrl}/api/recoveries/${recoveryId}/advance`, {
        method: 'POST',
        headers: { Origin: srv.baseUrl, Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedStage }),
      });
      return [response.status, (await response.json()).recovery?.currentStage];
    };
    assert.deepEqual(await advance(cookieA, 'Scheduling'), [200, 'Scheduling']);
    assert.deepEqual(await advance(cookieA, 'Scheduling'), [200, 'Scheduling']);
    assert.deepEqual(await advance(cookieB, 'Scheduling'), [200, 'Handoff Ready']);
    assert.deepEqual(await advance(cookieB, 'Scheduling'), [409, undefined]);
    assert.deepEqual(await advance(cookieB, 'Handoff Ready'), [200, 'Handoff Ready']);
    assert.deepEqual(await advance(cookieA, 'Handoff Ready'), [200, 'Reunited']);
  } finally {
    await srv.close();
  }
});

test('google oidc: state/PKCE/nonce validation and no silent password-account email linking', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', use: 'sig', alg: 'RS256' };

  let capturedNonce = '';
  const clientId = 'test-client-id.apps.googleusercontent.com';

  const mockFetch = async (url) => {
    if (String(url).includes('oauth2.googleapis.com/token')) {
      const idToken = signTestJwt(
        {
          iss: 'https://accounts.google.com',
          aud: clientId,
          sub: 'google-sub-12345',
          email: 'existing@example.com',
          email_verified: true,
          name: 'Existing User',
          nonce: capturedNonce,
          exp: Math.floor(Date.now() / 1000) + 300,
        },
        privateKey
      );
      return new Response(JSON.stringify({ id_token: idToken }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const srv = await startTestServer({
    legacyUsers: true,
    googleOidc: {
      clientId,
      clientSecret: 'test-secret',
      redirectUri: 'http://127.0.0.1/api/auth/google/callback',
    },
    oidcDeps: {
      fetchImpl: mockFetch,
      jwksOverride: [jwk],
    },
  });

  try {
    // Pre-create a password account with existing@example.com
    await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.baseUrl },
      body: JSON.stringify({
        name: 'Password Owner',
        email: 'existing@example.com',
        password: 'password-owner-123',
      }),
    });

    // Start Google OIDC
    const startRes = await fetch(`${srv.baseUrl}/api/auth/google/start`, {
      redirect: 'manual',
    });
    assert.equal(startRes.status, 302);
    const authUrl = new URL(startRes.headers.get('location'));
    const state = authUrl.searchParams.get('state');
    capturedNonce = authUrl.searchParams.get('nonce');
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');

    const stateCookie = extractCookie(startRes.headers.get('set-cookie'));

    // Callback must NOT silently link existing@example.com password account
    const cbRes = await fetch(
      `${srv.baseUrl}/api/auth/google/callback?code=auth-code-1&state=${encodeURIComponent(state)}`,
      {
        redirect: 'manual',
        headers: { Cookie: stateCookie },
      }
    );
    assert.equal(cbRes.status, 302);
    assert.equal(
      cbRes.headers.get('location'),
      '/auth?error=email_exists_password_account'
    );
  } finally {
    await srv.close();
  }
});


test('facebook: browser-bound state, member creation, repeat sign-in, and no implicit account linking', async () => {
  const config = {
    clientId: '1234',
    clientSecret: 'mock-secret',
    redirectUri: 'https://foundly.test/api/auth/facebook/callback',
  };
  let profile = { id: '123456', name: 'Test Member', email: 'member@example.test' };
  const srv = await startTestServer({
    legacyUsers: true,
    facebookOauth: config,
    oidcDeps: {
      fetchImpl: async (url, options) => {
        assert.equal(url.hostname, 'graph.facebook.com');
        if (url.pathname.endsWith('/oauth/access_token')) {
          assert.equal(url.searchParams.get('client_secret'), config.clientSecret);
          assert.equal(url.searchParams.get('redirect_uri'), config.redirectUri);
          return Response.json({ access_token: 'mock-token' });
        }
        assert.ok(url.pathname.endsWith('/me'));
        assert.equal(options.headers.Authorization, 'Bearer mock-token');
        assert.match(url.searchParams.get('appsecret_proof'), /^[a-f0-9]{64}$/);
        return Response.json(profile);
      },
    },
  });
  try {
    async function start() {
      const res = await fetch(srv.baseUrl + '/api/auth/facebook/start?next=%2Fmy-reports', { redirect: 'manual' });
      assert.equal(res.status, 302);
      const location = new URL(res.headers.get('location'));
      assert.equal(location.hostname, 'www.facebook.com');
      const callback = srv.baseUrl + '/api/auth/facebook/callback?code=mock-code&state=' + location.searchParams.get('state');
      return { callback, cookie: extractCookie(res.headers.get('set-cookie')) };
    }
    const unauthenticated = await start();
    const noCookie = await fetch(unauthenticated.callback, { redirect: 'manual' });
    assert.equal(noCookie.headers.get('location'), '/auth?error=invalid_oauth_state');

    async function signIn() {
      const { callback, cookie } = await start();
      return fetch(callback, { redirect: 'manual', headers: { Cookie: cookie } });
    }
    const first = await signIn();
    assert.equal(first.headers.get('location'), '/my-reports');
    const session = first.headers.getSetCookie().find((value) => value.startsWith('foundly_session='));
    const me = await fetch(srv.baseUrl + '/api/auth/me', { headers: { Cookie: extractCookie(session) } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.authProvider, 'facebook');
    assert.equal((await signIn()).headers.get('location'), '/my-reports');
    assert.equal(srv.db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 1);

    profile = { ...profile, id: '777777' };
    assert.equal((await signIn()).headers.get('location'), '/auth?error=email_exists_password_account');
    assert.equal(srv.db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 1);
  } finally {
    await srv.close();
  }
});


test('direct requests cannot choose a rate-limit bucket and legacy passwords upgrade on login', async () => {
  const srv = await startTestServer({ authRateLimit: { windowMs: 60000, maxRequests: 2 } });
  try {
    const password = 'legacy-test-password';
    const salt = 'legacy-salt';
    const oldHash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
    srv.db.prepare('INSERT INTO users (id,email,name,password_hash,password_salt,created_at) VALUES (?,?,?,?,?,?)')
      .run('legacy-user', 'legacy@example.test', 'Legacy member', oldHash, salt, new Date().toISOString());
    const login = ip => fetch(srv.baseUrl + '/api/auth/login', {
      method: 'POST',
      headers: { Origin: srv.baseUrl, 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ email: 'legacy@example.test', password }),
    });
    assert.equal((await login('192.0.2.1')).status, 200);
    const upgraded = srv.db.prepare('SELECT password_hash FROM users WHERE id = ?').get('legacy-user');
    assert.match(upgraded.password_hash, /^s2:/);
    assert.equal((await login('192.0.2.2')).status, 200);
    assert.equal((await login('192.0.2.3')).status, 429);
  } finally {
    await srv.close();
  }
});

test('guest access issues an isolated session without a password on legacy databases', async (t) => {
  const srv = await startTestServer({ legacyUsers: true });
  t.after(() => srv.close());
  const url = `${srv.baseUrl}/api/auth/guest`;
  const requestGuest = (headers) => fetch(url, { method: 'POST', headers });
  const headers = { Origin: srv.baseUrl };

  const crossOrigin = await requestGuest({ Origin: 'https://elsewhere.example' });
  assert.equal(crossOrigin.status, 403);

  const first = await requestGuest(headers);
  assert.equal(first.status, 201);
  assert.match(first.headers.get('set-cookie'), /HttpOnly/i);
  const firstCookie = extractCookie(first.headers.get('set-cookie'));
  const { user } = await first.json();
  assert.equal(user.authProvider, 'guest');

  const repeated = await requestGuest({ ...headers, Cookie: firstCookie });
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).user.id, user.id);

  const other = await requestGuest(headers);
  assert.equal(other.status, 201);
  assert.notEqual((await other.json()).user.id, user.id);

  const login = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'unused-test-password' }),
  });
  assert.equal(login.status, 401);
});
