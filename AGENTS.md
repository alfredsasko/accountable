# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: the whole product as it stands today. Read this first
- `docs/changes/<branch name>/`: one folder per change, named after its branch, with:
  - `intent.md`: what the change is for
  - `plan.md`: how it's built, in phases

  Only read the folder of the change you're working on. The others are history.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards for code written here

## Tests

`npm test` runs every test, in this order, and fails if any test fails:

1. pytest: backend unit and integration tests (`backend/tests/`)
2. a type check, then Vitest: frontend unit and component tests (`*.test.ts(x)` beside the code)
3. Playwright in Google Chrome: end-to-end tests (`e2e/`). They start their own servers and database

All three always run, so one run shows every failure. A table at the end gives each one's exit code. A test left with `.only` fails the run. Run `npm test` before you call a piece of work done.

Update `docs/STATUS.md` when you finish a piece of work. When a change alters what the product does, update `docs/spec.md` to match.
