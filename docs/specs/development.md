# Spec: Setup, hooks and tests

Part of the [Accountable spec](../spec.md). Setting up and running the app, the commands, the hooks, the subagents and the tests. How the app itself is built is in [technical.md](technical.md).

## Setup and commands

**One-time setup:** install Node.js (24 or later) and uv, then run `npm install` in the project folder. uv installs Python 3.12 and the backend's packages by itself the first time.

| Command | What it does |
|---|---|
| `npm run dev` | Starts both servers and opens the dashboard in the browser. Ctrl+C stops both |
| `npm run seed` | Resets the database to fresh sample data |
| `npm test` | Runs pytest, Vitest and Playwright at the same time, and fails if any of them fails |
| `npm run check` | Runs formatting, lint, complexity, type and secret checks, then `npm test` with at least 80% unit test coverage, and fails if any fails |
| `npm run check:quick` | The same without the end-to-end tests |
| `npm run format` | Fixes the formatting with Prettier and ruff |

The secret check needs [gitleaks](https://github.com/gitleaks/gitleaks) installed.

**Hooks:**

- **Git pre-commit (lefthook, `lefthook.yml`):** `npm install` installs it. It formats the staged files with Prettier and ruff format and stages the fixes, then runs ESLint and ruff check on the staged files, the type checks on the whole project, and gitleaks on the staged changes. It skips the tests so a commit stays quick, about 2 seconds. It refuses every commit if gitleaks isn't installed, and says how to install it.
- **Coding agent, end of turn (`scripts/hooks/check-on-stop.mjs`):** when Claude Code finishes a turn with changes in the working tree, it runs `npm run check:quick` and sends any failure back to the agent to fix. It blocks once per turn, then lets the agent stop.
- **Coding agent, `.env` (`scripts/hooks/protect-env.mjs`):** Claude Code can't edit a file named `.env`, or run any shell command that names it. `.env.example` is allowed.
- **Reviewer subagent, read-only shell (`scripts/hooks/reviewer-read-only.mjs`):** set in `.claude/agents/reviewer.md`. The reviewer's shell runs only commands that read, such as `git diff`, `git log`, `git show` and `grep`. Anything else, output to a file other than `/dev/null`, and commands run inside another (`$(...)`, backticks) are blocked.

**Subagents (`.claude/agents/`, both on Sonnet):**

- **reviewer:** reviews a branch's changes against `docs/REVIEW.md` and reports findings by severity. It changes nothing.
- **ui-check:** opens each page of the running app with the Playwright MCP server, in light and dark mode, saves a screenshot in `.playwright-mcp/` (git-ignored) and reports anything broken, off-brand or different from the spec. It changes no code and no data.

## Tests

- **Backend (pytest, `backend/tests/`):** unit tests of the pure rules (stages, periods, figures, the sample data), and integration tests of each area through the API on a real SQLite file.
- **Frontend (Vitest, beside the code):** tests of the helpers, the board's logic and the components.
- **End to end (Playwright, `e2e/`):** the app in Google Chrome, with its own servers and database. The tests cover every screen, the table and board actions, the record pages, the dashboard figures (worked out again from the deals and compared with the screen), the keyboard, the no-server banner, and the mode toggle, including that the choice is still there after a reload. Screenshots are taken of each screen, and of the dashboard and the pipeline in dark mode too.
- **Running them:** `npm test` runs all three at the same time, even when one fails, and ends with tables: a summary of how many checks and test suites passed and failed, with the total time, then the checks, the tests (duration as hh:mm:ss, result, passed, failed and skipped) and the coverage of the unit tests, read from the JSON reports pytest and Vitest write to `coverage/`. The end-to-end tests measure no coverage. Playwright runs on 4 workers, each with its own API server, Vite server and database. In CI (`.github/workflows/ci.yml`, on every push: gitleaks first, then `npm run check`) the suites run one after another, Playwright uses 2 workers, and each worker serves the built app with `vite preview` instead of the dev server. It fails if any test is left with `.only`, or if pytest or Vitest covers less than 80% of the code (lines, branches, and for Vitest also statements and functions).
