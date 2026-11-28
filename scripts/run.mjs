// Runs the checks, then the test suites, each group in parallel, and ends with
// tables of results: a summary, then the checks, the tests and the coverage.
// Every step runs even if another fails, and the run fails if any step fails.
//
//   node scripts/run.mjs test | check | check:quick
import { spawn } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { stripVTControlCharacters } from 'node:util'

const CHECKS = [
  { name: 'format', script: 'check:format' },
  { name: 'lint', script: 'check:lint' },
  { name: 'types', script: 'check:types' },
  { name: 'secrets', script: 'check:secrets' },
]
const BACKEND = { name: 'backend', script: 'test:backend' }
const FRONTEND = { name: 'frontend', script: 'test:frontend' }
const E2E = { name: 'e2e', script: 'test:e2e' }

const MODES = {
  test: { checks: [], tests: [BACKEND, FRONTEND, E2E] },
  check: { checks: CHECKS, tests: [BACKEND, FRONTEND, E2E] },
  'check:quick': { checks: CHECKS, tests: [BACKEND, FRONTEND] },
}

const MIN_COVERAGE = 80

// CI's runners have 4 cores, too few to run the suites side by side: everything
// slows down and the end-to-end tests' one-second load check fails. So in CI
// the suites run one after another. Locally they run side by side.
const IN_TURN = !!process.env.CI

// Each suite's summary line(s), where the test counts are.
const SUMMARIES = {
  backend: /^=+ .* in [\d.]+s\b.*$/gm,
  frontend: /^\s*Tests\s.*$/gm,
  e2e: /^\s+\d+ (passed|failed|flaky|skipped|did not run|interrupted)\b.*$/gm,
}

// The JSON coverage reports the unit test suites write (see package.json and
// frontend/vite.config.ts). The end-to-end tests measure no coverage.
const COVERAGE_REPORTS = {
  backend: 'coverage/backend.json',
  frontend: 'frontend/coverage/coverage-summary.json',
}

/** Runs `npm run <script>`, printing its output with the step's name in front. */
function run({ name, script }) {
  const started = Date.now()
  return new Promise((resolve) => {
    const child = spawn(`npm run ${script}`, {
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '1', PY_COLORS: '1' },
    })
    const lines = []
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on('line', (line) => {
        lines.push(line)
        console.log(`[${name}] ${line}`)
      })
    }
    child.on('close', (code) => {
      const output = stripVTControlCharacters(lines.join('\n'))
      resolve({ name, script, started, code: code ?? 1, ms: Date.now() - started, output })
    })
  })
}

/** Runs the steps one after another, each even if an earlier one failed. */
async function runInTurn(steps) {
  const results = []
  for (const step of steps) results.push(await run(step))
  return results
}

/** Passed, failed and skipped tests, from a suite's summary lines. */
function counts(result) {
  const lines = [...result.output.matchAll(SUMMARIES[result.name])].map((match) => match[0])
  // pytest prints its summary last; Vitest and Playwright print theirs once.
  const summary = result.name === 'backend' ? lines.slice(-1).join('\n') : lines.join('\n')
  if (!summary) return null
  const sum = (pattern) => [...summary.matchAll(pattern)].reduce((total, match) => total + Number(match[1]), 0)
  return {
    passed: sum(/(\d+) (passed|flaky)/g),
    failed: sum(/(\d+) (failed|errors?|interrupted)/g),
    skipped: sum(/(\d+) (skipped|todo|did not run)/g),
  }
}

const percent = (covered, all) => (all ? (100 * covered) / all : 100)

function backendCoverage({ totals }) {
  return {
    statements: percent(totals.covered_lines, totals.num_statements),
    branches: percent(totals.covered_branches, totals.num_branches),
    functions: null,
    lines: null,
    // pytest's 80% rule checks statements and branches together.
    met: totals.percent_covered >= MIN_COVERAGE,
  }
}

function frontendCoverage({ total }) {
  const metrics = {
    statements: total.statements.pct,
    branches: total.branches.pct,
    functions: total.functions.pct,
    lines: total.lines.pct,
  }
  return { ...metrics, met: Object.values(metrics).every((pct) => pct >= MIN_COVERAGE) }
}

/** Coverage percentages from the suite's JSON report, or null when this run wrote none. */
async function coverage(result) {
  const file = COVERAGE_REPORTS[result.name]
  try {
    // A report older than this run is left over from an earlier one, such as
    // when Vitest skips its report because a test failed.
    if ((await stat(file)).mtimeMs < result.started) return null
    const report = JSON.parse(await readFile(file, 'utf8'))
    return result.name === 'backend' ? backendCoverage(report) : frontendCoverage(report)
  } catch {
    return null
  }
}

function hms(ms) {
  const seconds = Math.round(ms / 1000)
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

function table(headers, rows) {
  const cells = rows.map((row) => row.map(String))
  const widths = headers.map((header, i) => Math.max(header.length, ...cells.map((row) => row[i].length)))
  const rule = (left, middle, right) => left + widths.map((width) => '─'.repeat(width + 2)).join(middle) + right
  const line = (row) => '│' + row.map((cell, i) => ` ${cell.padEnd(widths[i])} `).join('│') + '│'
  return [rule('┌', '┬', '┐'), line(headers), rule('├', '┼', '┤'), ...cells.map(line), rule('└', '┴', '┘')].join('\n')
}

const outcome = (code) => (code === 0 ? 'pass' : `fail (exit ${code})`)
const passedAll = (results) => results.every((result) => result.code === 0)

/** How many checks and test suites passed, and how many failed. */
function summaryTable(checks, tests) {
  const passed = (results) => results.filter((result) => result.code === 0).length
  const failed = (results) => results.length - passed(results)
  return table(
    ['result', 'checks', 'test suites'],
    [
      ['passed', passed(checks), passed(tests)],
      ['failed', failed(checks), failed(tests)],
    ],
  )
}

function checksTable(checks) {
  const rows = checks.map((result) => [result.name, hms(result.ms), outcome(result.code), `npm run ${result.script}`])
  return table(['check', 'duration', 'result', 'command'], rows)
}

function testsTable(tests) {
  const all = tests.map(counts)
  const rows = tests.map((result, i) => [
    result.name,
    hms(result.ms),
    outcome(result.code),
    all[i]?.passed ?? '-',
    all[i]?.failed ?? '-',
    all[i]?.skipped ?? '-',
    `npm run ${result.script}`,
  ])
  // Side by side, the total time is the slowest suite's; in turn, their sum.
  const total = (key) => (all.every(Boolean) ? all.reduce((sum, n) => sum + n[key], 0) : '-')
  const times = tests.map((result) => result.ms)
  const ms = IN_TURN ? times.reduce((sum, t) => sum + t, 0) : Math.max(...times)
  rows.push([
    'total',
    hms(ms),
    passedAll(tests) ? 'pass' : 'fail',
    total('passed'),
    total('failed'),
    total('skipped'),
    '',
  ])
  return table(['suite', 'duration', 'result', 'passed', 'failed', 'skipped', 'command'], rows)
}

async function coverageTable(tests) {
  const shown = (pct) => (pct == null ? '-' : `${pct.toFixed(1)}%`)
  const unit = tests.filter((result) => COVERAGE_REPORTS[result.name])
  const rows = await Promise.all(
    unit.map(async (result) => {
      const pcts = await coverage(result)
      if (!pcts) return [result.name, '-', '-', '-', '-', 'not measured']
      const { statements, branches, functions, lines, met } = pcts
      return [result.name, shown(statements), shown(branches), shown(functions), shown(lines), met ? 'pass' : 'fail']
    }),
  )
  return table(['suite', 'statements', 'branches', 'functions', 'lines', 'result'], rows)
}

const mode = MODES[process.argv[2]]
if (!mode) {
  console.error(`Usage: node scripts/run.mjs ${Object.keys(MODES).join(' | ')}`)
  process.exit(2)
}

// The checks go first: the frontend tests type-check too, and two type checks at
// once would write the same build info file.
const started = Date.now()
const checks = await Promise.all(mode.checks.map(run))
const tests = IN_TURN ? await runInTurn(mode.tests) : await Promise.all(mode.tests.map(run))
const totalTime = hms(Date.now() - started)

console.log('\nSummary:')
console.log(summaryTable(checks, tests))
console.log(`Total time: ${totalTime}`)
if (checks.length) {
  console.log('\nChecks:')
  console.log(checksTable(checks))
}
console.log('\nTests:')
console.log(testsTable(tests))
console.log(`\nCoverage (unit tests, at least ${MIN_COVERAGE}%):`)
console.log(await coverageTable(tests))

process.exitCode = passedAll([...checks, ...tests]) ? 0 : 1
