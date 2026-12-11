// Runs focused browser interactions against the local development server.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.pw.ts',
  testIgnore: '**/recovery-offline.pw.ts',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1000, height: 700 },
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    },
  },
  webServer: {
    command:
      'npm run dev -- --no-open --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
  },
});
