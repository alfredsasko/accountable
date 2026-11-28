import { defineConfig } from '@playwright/test'

// The end-to-end tests start their own servers on their own ports, with their
// own database, so they never touch the dev servers or your data.
export const API_PORT = 8010
export const WEB_PORT = 5183
export const NOW = '2026-11-19T14:30:00'

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `uv run uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT}`,
      // Waits for uvicorn's log line rather than a URL. Under WSL's mirrored
      // networking a connection to a closed 127.0.0.1 port hangs for about two
      // minutes, and Playwright checks a URL before it starts the server.
      wait: { stderr: /Application startup complete/ },
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        ACCOUNTABLE_DB: 'data/e2e.db',
        ACCOUNTABLE_NOW: NOW,
        ACCOUNTABLE_TEST: '1',
      },
    },
    {
      // Its own Vite mode, so Vite 8's one-server-per-project lock doesn't stop
      // the tests while `npm run dev` is running.
      command: 'npm run dev --workspace frontend -- --mode e2e',
      wait: { stdout: /Local:\s+http:\/\/127\.0\.0\.1/ },
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
        ACCOUNTABLE_API_PORT: String(API_PORT),
        ACCOUNTABLE_NO_OPEN: '1',
      },
    },
  ],
})
