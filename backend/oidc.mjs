import crypto from 'node:crypto';

export const OAUTH_STATE_COOKIE = 'foundly_oauth_state';
export const FACEBOOK_STATE_COOKIE = 'foundly_facebook_state';

export function getFacebookConfig(overrides = {}) {
  const clientId = (overrides.clientId ?? process.env.FACEBOOK_APP_ID ?? '').trim();
  const clientSecret = (overrides.clientSecret ?? process.env.FACEBOOK_APP_SECRET ?? '').trim();
  const redirectUri = (overrides.redirectUri ?? process.env.FACEBOOK_REDIRECT_URI ?? '').trim();
  const version = (overrides.version ?? process.env.FACEBOOK_GRAPH_VERSION ?? 'v25.0').trim();
  const enabled = Boolean(clientId && clientSecret && redirectUri && /^v\d+\.0$/.test(version));
  return { enabled, clientId, clientSecret, redirectUri, version };
}

export function buildFacebookAuthUrl(config, state) {
  const url = new URL(`https://www.facebook.com/${config.version}/dialog/oauth`);
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri,
    response_type: 'code', scope: 'email,public_profile', state,
  }).toString();
  return url.toString();
}

export async function fetchFacebookIdentity(config, code, fetchImpl = fetch) {
  const tokenUrl = new URL(`https://graph.facebook.com/${config.version}/oauth/access_token`);
  tokenUrl.search = new URLSearchParams({
    client_id: config.clientId, client_secret: config.clientSecret,
    redirect_uri: config.redirectUri, code,
  }).toString();
  const tokenResponse = await fetchImpl(tokenUrl, { signal: AbortSignal.timeout(10_000) });
  if (!tokenResponse.ok) throw new Error('Facebook code exchange failed.');
  const { access_token: token } = await tokenResponse.json();
  if (typeof token !== 'string' || !token) throw new Error('Missing Facebook access token.');

  const profileUrl = new URL(`https://graph.facebook.com/${config.version}/me`);
  profileUrl.search = new URLSearchParams({
    fields: 'id,email,name',
    appsecret_proof: crypto.createHmac('sha256', config.clientSecret).update(token).digest('hex'),
  }).toString();
  const profileResponse = await fetchImpl(profileUrl, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!profileResponse.ok) throw new Error('Facebook profile request failed.');
  const { id, email, name } = await profileResponse.json();
  if (typeof id !== 'string' || !/^\d{1,40}$/.test(id)) throw new Error('Invalid Facebook identity.');
  return {
    sub: id,
    email: typeof email === 'string' ? email.trim().toLowerCase() : '',
    name: typeof name === 'string' ? name.trim() : '',
    emailVerified: false,
  };
}

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URI = 'https://www.googleapis.com/oauth2/v3/certs';

let cachedJwks = { keys: [], expiresAt: 0 };

export function getGoogleOidcConfig(overrides = {}) {
  const clientId =
    (overrides.clientId ?? process.env.GOOGLE_CLIENT_ID ?? '').trim();
  const clientSecret =
    (overrides.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? '').trim();
  const redirectUri =
    (overrides.redirectUri ?? process.env.GOOGLE_REDIRECT_URI ?? '').trim();

  const enabled = Boolean(clientId && clientSecret && redirectUri);
  return { enabled, clientId, clientSecret, redirectUri };
}

export function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildGoogleAuthUrl({
  clientId,
  redirectUri,
  state,
  nonce,
  codeChallenge,
}) {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export function buildOAuthStateCookie(state, maxAgeSeconds, secure, provider = 'google') {
  const parts = [
    `${provider === 'facebook' ? FACEBOOK_STATE_COOKIE : OAUTH_STATE_COOKIE}=${encodeURIComponent(state)}`,
    `Path=/api/auth/${provider}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function decodeBase64UrlJson(segment) {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json);
}

async function fetchGoogleJwks(fetchImpl = fetch) {
  const now = Date.now();
  if (cachedJwks.keys.length > 0 && now < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }

  const res = await fetchImpl(GOOGLE_JWKS_URI);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google JWKS (${res.status}).`);
  }
  const body = await res.json();
  const keys = Array.isArray(body.keys) ? body.keys : [];
  const cc = res.headers?.get?.('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;
  cachedJwks = { keys, expiresAt: now + ttlMs };
  return keys;
}

export async function verifyGoogleIdToken({
  idToken,
  clientId,
  expectedNonce,
  fetchImpl = fetch,
  jwksOverride = null,
}) {
  if (typeof idToken !== 'string') {
    throw new Error('Missing ID token.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed ID token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const claims = decodeBase64UrlJson(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported ID token algorithm.');
  }

  const keys = jwksOverride || (await fetchGoogleJwks(fetchImpl));
  const jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) {
    throw new Error('Matching Google signing key not found.');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = Buffer.from(sigB64, 'base64url');
  const validSig = verifier.verify(publicKey, signature);
  if (!validSig) {
    throw new Error('Invalid ID token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    claims.iss !== 'https://accounts.google.com' &&
    claims.iss !== 'accounts.google.com'
  ) {
    throw new Error('Invalid ID token issuer.');
  }
  if (claims.aud !== clientId) {
    throw new Error('Invalid ID token audience.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('ID token has expired.');
  }
  if (typeof claims.nonce !== 'string' || claims.nonce !== expectedNonce) {
    throw new Error('Invalid ID token nonce.');
  }
  if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
    throw new Error('ID token missing subject.');
  }

  return {
    sub: claims.sub,
    email: typeof claims.email === 'string' ? claims.email.toLowerCase() : '',
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name.trim() : 'Google Member',
  };
}

export async function exchangeGoogleCodeForTokens({
  code,
  clientId,
  clientSecret,
  redirectUri,
  codeVerifier,
  fetchImpl = fetch,
}) {
  const params = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: codeVerifier,
  });

  const res = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id_token) {
    throw new Error(
      typeof data.error_description === 'string'
        ? data.error_description
        : 'Google token exchange failed.'
    );
  }
  return data;
}
