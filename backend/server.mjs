import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createFoundlyHandler(options = {}) {
  const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
  const dbPath =
    options.dbPath ||
    process.env.DB_PATH ||
    path.join(dataDir, 'foundly.db');
  const uploadDir =
    options.uploadDir ||
    process.env.UPLOAD_DIR ||
    path.join(dataDir, 'uploads');
  const cookieSecure =
    options.cookieSecure ?? process.env.COOKIE_SECURE === 'true';
  const allowedOrigins =
    options.allowedOrigins ??
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const staticDir =
    options.staticDir !== undefined
      ? options.staticDir
      : process.env.SERVE_STATIC === 'true' || process.env.NODE_ENV === 'production'
        ? path.resolve(__dirname, '..', 'frontend', 'dist')
        : null;

  const { handler, db } = createApp({
    dbPath,
    uploadDir,
    cookieSecure,
    trustedProxyHops: Math.max(0, Number.parseInt(process.env.TRUSTED_PROXY_HOPS || '0', 10) || 0),
    allowedOrigins,
    staticDir,
    googleOidc: options.googleOidc,
    facebookOauth: options.facebookOauth,
    oidcDeps: options.oidcDeps,
    authRateLimit: options.authRateLimit,
    mutationRateLimit: options.mutationRateLimit,
  });

  const close = () => {
    try {
      db.close();
    } catch {
      // Ignore if already closed
    }
  };

  return { handler, db, close };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const PORT = Number(process.env.PORT || 8787);
  const HOST = process.env.HOST || '127.0.0.1';
  const { handler, db, close } = createFoundlyHandler();

  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      console.error('Unhandled API error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Internal server error.' }));
      }
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`Foundly API listening on http://${HOST}:${PORT}`);
    console.log(`SQLite database: ${db.location?.() ?? 'local file'}`);
  });

  const shutdown = () => {
    server.close(() => {
      close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
