import { defineConfig } from '@playwright/test'

// Each worker starts its own servers (e2e/servers.ts) on the first ports plus its
// index, with its own database, so they never touch the dev servers, your data
// or each other.
export const API_PORT = 8010
export const WEB_PORT = 5183
export const NOW = '2026-11-19T14:30:00'

export default defineConfig({
  testDir: 'e2e',
  workers: 4,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
})
