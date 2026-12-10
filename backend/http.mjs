import fs from 'node:fs';
import path from 'node:path';
import { isIP } from 'node:net';

const PAGE_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://images.unsplash.com",
    "connect-src 'self' https://*.googleapis.com https://fcmregistrations.googleapis.com",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; '),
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

export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

export function sendRedirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end();
}

export function getClientIp(req, trustedProxyHops) {
  const forwarded = req.headers['x-forwarded-for'];
  if (trustedProxyHops > 0 && typeof forwarded === 'string') {
    const client = forwarded.split(',').at(-trustedProxyHops)?.trim();
    if (client && isIP(client)) return client;
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export function serveStaticPage(res, staticDir, pathname) {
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
      return true;
    }

    const fallbackIndex = path.join(staticDir, 'index.html');
    if (fs.existsSync(fallbackIndex)) {
      res.writeHead(200, {
        ...PAGE_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(fallbackIndex).pipe(res);
      return true;
    }
  }
  return false;
}
