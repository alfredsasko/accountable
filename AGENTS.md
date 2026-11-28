# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

## Tests

`npm test` runs every test, in this order, and fails if any test fails:

1. pytest: backend unit and integration tests (`backend/tests/`)
2. a type check, then Vitest: frontend unit and component tests (`*.test.ts(x)` beside the code)
3. Playwright in Google Chrome: end-to-end tests (`e2e/`). They start their own servers and database

All three always run, so one run shows every failure. A table at the end gives each one's exit code. A test left with `.only` fails the run. Run `npm test` before you call a piece of work done.

Update `docs/STATUS.md` when you finish a piece of work
