// `npm run dev:test`: both servers in test mode, on a fresh local SQLite file of
// sample data, with the test sign-in. Needs no settings and no internet, and never
// touches Supabase. For ui-check and for trying changes safely. A Node script, so
// it works on Windows too.
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'

const DATABASE = 'data/dev-test.db'

for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(DATABASE + suffix, { force: true })

const child = spawn('npm run dev', {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, ACCOUNTABLE_TEST: '1', DATABASE_URL: `sqlite:///${DATABASE}` },
})
child.on('exit', (code) => process.exit(code ?? 0))
