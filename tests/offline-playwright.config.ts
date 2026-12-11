// Runs offline recovery checks against the built production app.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  testMatch: 'recovery-offline.pw.ts',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    viewport: { width: 1000, height: 700 },
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/',
    reuseExistingServer: false,
  },
});
