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

const DATABASE = 'data/dev.db'
const SERVERS = 'concurrently --kill-others --names api,web "npm:dev:api" "npm:dev:web"'

let env = process.env
if (!process.argv.includes('--supabase')) {
  for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(DATABASE + suffix, { force: true })
  env = { ...process.env, ACCOUNTABLE_TEST: '1', DATABASE_URL: `sqlite:///${DATABASE}` }
}

const child = spawn(SERVERS, { shell: true, stdio: 'inherit', env })
child.on('exit', (code) => process.exit(code ?? 0))
