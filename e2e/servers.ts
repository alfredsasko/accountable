import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { API_PORT, BUILT, NOW, WEB_PORT } from '../playwright.config'

export type Servers = { apiUrl: string; webUrl: string; stop: () => Promise<void> }

/**
 * Starts an API server and a Vite server for one Playwright worker, on ports and
 * a database of its own, so workers run in parallel without sharing data. The API
 * runs in test mode: the test sign-in, on SQLite, never touching Supabase.
 */
export async function startServers(index: number): Promise<Servers> {
  const apiPort = API_PORT + index
  const webPort = WEB_PORT + index
  // A new database each run, which the migrations build and the sample data fills.
  const database = `data/e2e-${index}.db`
  for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(database + suffix, { force: true })
  const api = await start(
    'uv',
    ['run', 'uvicorn', '--factory', 'app.main:create_app', '--host', '127.0.0.1', '--port', String(apiPort)],
    {
      env: { ...process.env, DATABASE_URL: `sqlite:///${database}`, ACCOUNTABLE_NOW: NOW, ACCOUNTABLE_TEST: '1' },
    },
    /Application startup complete/,
  )
  // In CI, `vite preview` serves the app built by e2e/build.ts, with the same
  // proxy to the API. Otherwise it's the dev server: Vite allows one per project
  // unless the lock is bypassed, and each gets its own cache so they don't
  // rebuild the same files at once.
  const vite = path.resolve('node_modules/vite/bin/vite.js')
  const web = await start(
    process.execPath,
    BUILT ? [vite, 'preview', '--port', String(webPort)] : [vite, '--mode', 'e2e', '--bypass-lock'],
    {
      cwd: 'frontend',
      env: {
        ...process.env,
        ACCOUNTABLE_WEB_PORT: String(webPort),
        ACCOUNTABLE_API_PORT: String(apiPort),
        ACCOUNTABLE_NO_OPEN: '1',
        ACCOUNTABLE_VITE_CACHE: `node_modules/.vite-e2e-${index}`,
      },
    },
    /Local:\s+http:\/\/127\.0\.0\.1/,
  )
  return {
    apiUrl: `http://127.0.0.1:${apiPort}/api/`,
    webUrl: `http://127.0.0.1:${webPort}`,
    stop: async () => {
      await Promise.all([stop(web), stop(api)])
    },
  }
}

/**
 * Starts a server and waits for its "ready" log line rather than polling a URL:
 * under WSL's mirrored networking a connection to a closed port hangs for
 * about two minutes instead of failing.
 */
function start(command: string, args: string[], options: SpawnOptions, ready: RegExp): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    let started = false
    const read = (chunk: Buffer) => {
      if (started) return
      log += chunk.toString()
      if (ready.test(stripVTControlCharacters(log))) {
        started = true
        resolve(child)
      }
    }
    child.stdout?.on('data', read)
    child.stderr?.on('data', read)
    child.on('error', reject)
    child.on('exit', (code) => {
      if (!started) reject(new Error(`${command} stopped with code ${code} before it was ready:\n${log}`))
    })
  })
}

function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return Promise.resolve()
  return new Promise((resolve) => {
    child.once('exit', () => resolve())
    child.kill()
  })
}
