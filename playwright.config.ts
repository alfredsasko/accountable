import { defineConfig } from '@playwright/test'

// Each worker starts its own servers (e2e/servers.ts) on the first ports plus its
// index, with its own database, so they never touch the dev servers, your data
// or each other.
export const API_PORT = 8010
export const WEB_PORT = 5183
export const NOW = '2026-11-19T14:30:00'

// In CI the tests run against the built app, as is usual there: the dev server
// sends each source file on its own (about 150 for the dashboard), which on
// GitHub's runner takes longer than the one-second load check allows. Locally
// they run against the dev server, as `npm run dev` does.
export const BUILT = !!process.env.CI

export default defineConfig({
  testDir: 'e2e',
  globalSetup: BUILT ? './e2e/build.ts' : undefined,
  // CI's runners have 4 cores, and each worker runs two servers and Chrome.
  workers: process.env.CI ? 2 : 4,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI also writes an HTML report, with the traces of failed tests, to upload.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
})
