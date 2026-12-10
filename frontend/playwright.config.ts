import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:4177', browserName: 'chromium' },
  webServer: {
    command: 'node ../backend/server.mjs',
    url: 'http://127.0.0.1:4177/api/health',
    env: {
      PORT: '4177', HOST: '127.0.0.1', SERVE_STATIC: 'true',
      COOKIE_SECURE: 'false', DATA_DIR: mkdtempSync(join(tmpdir(), 'foundly-e2e-')),
      FOUNDLY_DISABLE_MOBILENET: 'true',
    },
  },
});
