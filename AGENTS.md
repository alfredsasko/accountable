# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: a short summary of the whole product as it stands today, with an index of the area files. Read this first
- `docs/specs/<area>.md`: the detail of the spec, one file per product area, such as `docs/specs/deals.md`. After `docs/spec.md`, read only the area files the current change touches
- `docs/changes/<branch name>/`: one folder per change, named after its branch, with:
  - `intent.md`: what the change is for
  - `plan.md`: how it's built, in phases

  Only read the folder of the change you're working on. The others are history.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards for code written here
- `docs/IMPROVE.md`: at Deploy, after the review fixes and before the merge, follow it to improve the harness

## Tests

`npm test` runs every test suite at the same time and fails if any test fails:

1. pytest: backend unit and integration tests (`backend/tests/`)
2. a type check, then Vitest: frontend unit and component tests (`*.test.ts(x)` beside the code)
3. Playwright in Google Chrome: end-to-end tests (`e2e/`), on 4 workers. Each worker starts its own servers and database (`e2e/servers.ts`), so tests must not depend on each other

Vitest can't check how things look: it empties CSS imports, and jsdom doesn't apply CSS variables. Check colors and layout in the end-to-end tests, from what Chrome draws. In Vitest, don't assert style strings, token names or a library's internal attributes. ESLint refuses `var(--…)` strings in frontend tests.

All three always run, so one run shows every failure. The run ends with four tables: a summary (how many checks and test suites passed and failed, and the total time), the checks, the tests (duration, result, passed, failed and skipped) and the unit test coverage. A test left with `.only` fails the run.

Test mode stands in for Supabase, so code that runs only against Supabase (the token check, fetching its keys) needs tests of its own with a stand-in key set, as in `backend/tests/unit/test_auth.py`. Twice a bug hid there: Supabase's clock difference, and an outage that signed everyone out.

In an end-to-end test, wait for what you act on to be ready (the board loaded, the focus moved) before the next step, and run a new or changed test 20 times: `npm run test:e2e -- <file> --repeat-each=20`. Two tests failed about 1 run in 20 without this.

## Checks

`npm run check` runs the checks at the same time, then the tests, and fails if any fails. `scripts/run.mjs` runs both commands:

- Formatting: Prettier (frontend, `e2e/`) and ruff format (backend)
- Linting: ESLint with the recommended TypeScript, React Hooks and accessibility rules, and ruff check. Both cap cyclomatic complexity at 15 per function
- Types: tsc (frontend) and ty (backend)
- Secrets: gitleaks over the git history and the working tree. The git-ignored `.env` is allowed
- `npm test`, with unit test coverage of at least 80% for both pytest and Vitest

`npm run check:quick` runs the same without the end-to-end tests. `npm run check:supabase` checks the three test accounts, and that sign-ups are off, on the real Supabase. Run it only by hand: it needs the internet and the settings in `.env`, and Supabase limits sign-ins. When the app relies on something set in Supabase's dashboard, list it in `docs/specs/deployment.md` (Supabase project settings), and check it in `check:supabase` if Supabase's API shows it. Twice that was wrong or unrecorded: the test accounts had the public password, and sign-ups being off wasn't written down. `npm run format` fixes the formatting. Don't weaken a rule to make a check pass: fix the code, or ask first.

Run `npm run check` before you call a piece of work done.

## Hooks

- Git pre-commit (lefthook): formats the staged files, then runs lint, types and gitleaks. No tests
- Claude Code, end of turn: runs `npm run check:quick` when the working tree has changes and sends failures back once
- Claude Code: blocks edits to `.env` and any shell command that names it. The user edits `.env`
- Claude Code, reviewer subagent: its shell runs only commands that read (`scripts/hooks/reviewer-read-only.mjs`)

## Subagents

In `.claude/agents/`, both on Sonnet:

- `reviewer`: reviews the branch against `docs/REVIEW.md` and reports findings by severity. Use it at Deploy
- `ui-check`: screenshots each page of the running app (start `npm run dev` first: test mode, its own sample database, and the test sign-in for Jane Park) into `.playwright-mcp/` and reports anything broken, off-brand or off-spec
- GitHub Actions (`.github/workflows/ci.yml`): on every push, gitleaks first, then `npm run check`. A failed run uploads the Playwright report. With `CI` set, the test suites run one after another, Playwright uses 2 workers, and the end-to-end tests run against the built app (`vite build` once, then `vite preview` per worker) instead of the dev server, because GitHub's 4-core runner is much slower than the local machine

Update `docs/STATUS.md` when you finish a piece of work. When a change alters what the product does, update every area file in `docs/specs/` that it affects, in the same change. Update `docs/spec.md` too when the summary or the index changes, such as a new area file or something leaving "Not in the product". When something changes after `plan.md` is agreed, such as the person's correction or a review fix, update `plan.md` and the affected spec files in the same step and say why in `docs/STATUS.md`.
