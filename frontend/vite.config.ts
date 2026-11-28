/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import type { ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173)
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8000)

export default defineConfig({
  plugins: [react()],
  // Each end-to-end worker runs its own dev server, with its own cache.
  cacheDir: process.env.ACCOUNTABLE_VITE_CACHE,
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    open: !process.env.ACCOUNTABLE_NO_OPEN,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        // Under WSL's mirrored networking, a connection to a stopped API hangs
        // rather than failing, so give up after a few seconds.
        proxyTimeout: 5000,
        configure(proxy) {
          // When the API isn't running, answer 503 with a header the app looks for,
          // so it can show the no-server banner.
          proxy.on('error', (_err, _req, res) => {
            const response = res as ServerResponse
            if ('req' in response && !response.headersSent && !response.writableEnded) {
              response
                .writeHead(503, { 'Content-Type': 'application/json', 'x-accountable-unreachable': '1' })
                .end(JSON.stringify({ detail: "Can't reach the Accountable server." }))
            }
          })
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      // json-summary is what scripts/run.mjs reads for the coverage table.
      reporter: ['text', 'html', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
})
