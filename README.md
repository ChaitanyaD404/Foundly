# Foundly

## Try Foundly Assistant

Open the [public assistant walkthrough](https://foundly-nine-rose.vercel.app/assistant). It starts with an example match, requires no sign-in, and lets you switch between a new report, a candidate match, and a handoff awaiting the other member. Choose **Continue as guest** to try the live workflow with your own reports. Guest workspaces stay in the browser for the session and require no email, password, or social account.

To evaluate the decision engine directly with Node.js 24, run these commands from the repository root:

```sh
npm run agent --prefix frontend -- match "Check my matches"
npm run agent --prefix frontend -- waiting "What should I do next?"
```

The assistant interprets workflow intents and recommends an action from the current workspace. In live mode, the recommendations link to the specific report, match, or case. A person still answers the ownership question and confirms the handoff. MobileNet provides the photo similarity signal used by the backend; the assistant itself uses explicit workflow rules.


Lost. Matched. Reunited.

Foundly is a single-origin Lost & Found web application with member authentication, validated photo uploads, deterministic item matching, and owner-scoped recovery timelines backed by local SQLite.

## Runtime Requirements

- **Node.js `>= 22.5`** (tested on Node `v24.21.0`) for built-in `node:sqlite` (`DatabaseSync`), `node:crypto`, `node:http`, and `node:test`.
- Run `npm ci` in both `backend` and `frontend` to install dependencies.

## Local Development

Vite mounts the same-origin Node API handler directly via `configureServer` (persisting SQLite + uploads in `backend/data/`, excluded from Git):

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm run dev --prefix frontend
```

Open `http://localhost:5173/`. Guest access, email/password registration, sign-in, camera/file photo uploads, matching, and recovery work locally without any secrets.

## Automated Tests

```sh
node --test backend/tests/*.test.mjs
npm test --prefix frontend
```

## Optional Google OpenID Connect

Google sign-in is disabled by default and only enabled when all three environment variables are set (see `.env.example`):
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI` (exact match: `http://localhost:5173/api/auth/google/callback` for local dev, or `https://<your-domain>/api/auth/google/callback` in production)

Existing password accounts are never silently linked by email.

## Production Release

- **Single-origin server**: Build `frontend/` (`npm run build`) and run `SERVE_STATIC=true NODE_ENV=production node backend/server.mjs` (or use the included `Dockerfile`).
- **Persistent volume**: Mount a persistent volume at `/data` (`DATA_DIR=/data`) for `foundly.db` and `uploads/`.
- **Health check**: `GET /api/health` verifies SQLite connectivity and returns `{ ok, service, db, googleOidcEnabled }`.
- **HTTPS**: Terminate TLS at a reverse proxy forwarding `X-Forwarded-Proto: https` and `Host`, set `COOKIE_SECURE=true`, set `ALLOWED_ORIGINS=https://<your-domain>`, and enable HSTS.


### Social sign-in on the public site

- Deploy the Dockerfile as a single HTTPS web service with a persistent writable volume mounted at `/data` and health path `/api/health`. Set `ALLOWED_ORIGINS` to the exact HTTPS site origin and keep `COOKIE_SECURE=true`.
- Google: create an OAuth web client and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI=https://YOUR-HOST/api/auth/google/callback`.
- Facebook: configure Facebook Login in Meta for Developers and set `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, and `FACEBOOK_REDIRECT_URI=https://YOUR-HOST/api/auth/facebook/callback`. Register that exact URI with Meta and make the app available to your intended users. Use `FACEBOOK_GRAPH_VERSION` to match the version configured for your Meta app.
- Store secrets only in your deployment environment. The API at `/api/auth/providers` reports which providers are enabled. Test both with a new account before sharing the site.
- Email and password work independently of social sign-in. Password sign-up does not send email verification. Social providers never automatically merge existing accounts by email.


### Matching and recovery

Run `npm ci --prefix backend` before running the frontend development server without Docker. Foundly computes image embeddings locally with pretrained MobileNet and also compares perceptual hashes. The server may download model weights from TensorFlow’s model host on first use; uploaded photos stay on the Foundly server. If the model cannot load, the perceptual score still contributes. Photo similarity suggests candidates and does not establish ownership.

The finder sets a private question and answer on a found report. The owner must answer correctly to start recovery. Both participants confirm readiness, then both confirm the exchange to close the case. Match and recovery alerts appear in the signed-in notification drawer. Older found reports without a private question cannot be automatically verified.


### Firebase browser alerts

Set the public Firebase Web app configuration and public Web Push VAPID key on the frontend build. Enable Firebase Cloud Messaging and give the backend credentials permission to send messages. Keep the service-account private key in the backend host's secret settings, never in frontend variables. The notification drawer offers browser alerts only when both sides are configured. Push alerts use generic text, and in-app alerts continue to work without Firebase.

Set `TRUSTED_PROXY_HOPS` only behind a proxy that replaces or appends the client address, and set `ALLOWED_ORIGINS` to the exact public HTTPS origin. CI runs lint, the production build, backend tests, and Chromium workflow and accessibility checks. To exercise them locally after building, install Chromium with Playwright and run `npm run test:e2e --prefix frontend`.


### Code layout

| Area | Entry points |
| --- | --- |
| Frontend routes and screens | `frontend/src/App.tsx`, `frontend/src/pages/` |
| Member session and workspace state | `frontend/src/context/AuthContext.tsx` |
| API routes and persistence | `backend/app.mjs`, `backend/db.mjs` |
| Routing responses and static assets | `backend/http.mjs`, `backend/server.mjs` |
| Matching and photo scoring | `backend/report-matcher.mjs`, `backend/matching.mjs`, `backend/visual.mjs` |
| Recovery transitions | `backend/recovery.mjs` |
| Assistant decisions | `frontend/src/assistant/recoveryAssistant.ts` |
| Alerts | `backend/notifications.mjs`, `backend/push.mjs` |
| Automated checks | `backend/tests/`, `frontend/tests/`, `frontend/e2e/`, `.github/workflows/quality.yml` |
