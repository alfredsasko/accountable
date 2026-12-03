// `npm run dev` and `npm run dev:supabase`: the API (port 8000) and the app (port 5173)
// together, and the browser opens on the dashboard. Ctrl+C stops both. A Node script,
// so it works on Windows too.
//
// - `npm run dev`: test mode, on a fresh local SQLite file of sample data, with the
//   test sign-in. Needs no settings and no internet, and never touches Supabase: test
//   mode never reads .env.
// - `npm run dev:supabase` (`--supabase`): against the team's Supabase, with the
//   settings in .env, signing in with a Supabase account.
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { createServer } from 'node:net'

const DATABASE = 'data/dev.db'
const API_PORT = 8000
const SERVERS = 'concurrently --kill-others --names api,web "npm:dev:api" "npm:dev:web"'

/** Takes the API's port, or stops if it's taken: another `npm run dev` may be
 *  running on the database this one is about to delete. */
function takeApiPort() {
  return new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => {
      console.error(
        `Port ${API_PORT} is in use, so another npm run dev may be running. Stop it first: ` +
          `starting again would delete its database (${DATABASE}).`,
      )
      process.exit(1)
    })
    server.listen(API_PORT, '127.0.0.1', () => resolve(server))
  })
}

let env = process.env
if (!process.argv.includes('--supabase')) {
  // Held while the database is deleted, and let go just before the API takes it.
  const port = await takeApiPort()
  for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(DATABASE + suffix, { force: true })
  await new Promise((resolve) => port.close(resolve))
  env = { ...process.env, ACCOUNTABLE_TEST: '1', DATABASE_URL: `sqlite:///${DATABASE}` }
}

const child = spawn(SERVERS, { shell: true, stdio: 'inherit', env })
child.on('exit', (code) => process.exit(code ?? 0))
