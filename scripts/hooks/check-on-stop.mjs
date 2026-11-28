// Claude Code Stop hook: runs `npm run check:quick` when the agent finishes a
// turn and, if it fails, sends the failures back so the agent fixes them.
// It blocks once: when the agent is already continuing because of this hook
// (`stop_hook_active`), it lets the agent stop, so it can't loop forever.
import { spawnSync } from 'node:child_process'
import { stripVTControlCharacters } from 'node:util'

// Enough of the output to show the failing step's errors and the tables at the end.
const MAX_LINES = 200

const input = JSON.parse(await new Response(process.stdin).text())
if (input.stop_hook_active) process.exit(0)

// A turn that changed nothing, such as answering a question, has nothing to check.
const changes = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' })
if (changes.status === 0 && changes.stdout.trim() === '') process.exit(0)

const check = spawnSync('npm', ['run', 'check:quick'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, FORCE_COLOR: '0' },
})
if (check.status === 0) process.exit(0)

const lines = stripVTControlCharacters(`${check.stdout}${check.stderr}`).split('\n')
const failed = failedSteps(lines)
// Keep the failing steps' own lines (each starts with `[step]`) and the tables.
const kept = lines.filter((line) => !/^\[\w+\] /.test(line) || failed.some((name) => line.startsWith(`[${name}] `)))
const reason = [
  '`npm run check:quick` failed. Fix the cause, without weakening a rule, then run it again.',
  '',
  ...kept.slice(-MAX_LINES),
].join('\n')
console.log(JSON.stringify({ decision: 'block', reason }))

/** The names of the steps whose row in the tables says they failed. */
function failedSteps(output) {
  return output.map((line) => line.match(/^│ (\w+)\s+│[^│]+│ fail/)?.[1]).filter(Boolean)
}
