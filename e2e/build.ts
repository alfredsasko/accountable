import { execFileSync } from 'node:child_process'
import path from 'node:path'

/**
 * Builds the app once before the end-to-end tests in CI, for the workers to
 * serve with `vite preview` (see e2e/servers.ts).
 */
export default function build() {
  execFileSync(process.execPath, [path.resolve('node_modules/vite/bin/vite.js'), 'build'], {
    cwd: 'frontend',
    stdio: 'inherit',
  })
}
