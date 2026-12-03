# Spec: Setup, hooks and tests

Part of the [Accountable spec](../spec.md). Setting up and running the app, the commands, the hooks, the subagents, signing in and the tests. How the app itself is built is in [technical.md](technical.md), and where it's hosted in [deployment.md](deployment.md).

## Setup and commands

**One-time setup:**

1. Install Node.js (24 or later) and uv, then run `npm install` in the project folder. uv installs Python 3.12 and the backend's packages by itself the first time.
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the team's Supabase project ([deployment.md](deployment.md#settings)), and `SUPABASE_TEST_PASSWORD` from the repository's owner. Only `npm run dev:supabase`, `npm run start` and `npm run seed` need them. `npm run dev`, the checks and the tests don't. `.env` wins over a setting of the same name in the shell, so a `DATABASE_URL` left in the shell for something else can't send the app to another database. Test mode never opens `.env`, so a broken one can't stop the tests or `npm run dev`.
3. For your own account on Supabase, ask a teammate to add you in Supabase's dashboard. Until then, the test accounts work ([Signing in](#signing-in)).

| Command | What it does |
|---|---|
| `npm run dev` | Starts both servers in test mode, with a local SQLite file of fresh sample data (`data/dev.db`, git-ignored) and the test sign-in, and opens the dashboard in the browser. Needs no settings and no internet, and never touches Supabase. For trying the app and changes safely, and for ui-check. Ctrl+C stops both. If port 8000 is taken, such as by another `npm run dev`, it stops before deleting anything, so the running one keeps its data |
| `npm run dev:supabase` | Starts both servers on the same ports against the team's Supabase and opens the dashboard in the browser. You sign in with a Supabase account and work on the team's real data. Ctrl+C stops both. Stops at once, naming what's missing, if a setting isn't in `.env` |
| `npm run start` | Builds the frontend, runs the migrations and serves the built app and the API from one server at http://localhost:8000, the way Render does, against the team's Supabase |
| `npm run seed` | Fills the team's Supabase with sample data, only if it's empty. Refuses otherwise, and ends with an error code ([sample-data.md](sample-data.md#reset)) |
| `npm test` | Runs pytest, Vitest and Playwright at the same time, and fails if any of them fails |
| `npm run check` | Runs formatting, lint, complexity, type and secret checks, then `npm test` with at least 80% unit test coverage, and fails if any fails |
| `npm run check:quick` | The same without the end-to-end tests |
| `npm run check:supabase` | Signs in to the team's Supabase as each of the three test accounts. It checks that the app's token check gives the right email and display name, and that the public test-mode password opens none of them. It signs out only the sessions it started, never the developers signed in with the same accounts. It also checks that sign-ups and anonymous sign-ins are off ([deployment.md](deployment.md#supabase-project-settings)). It isn't part of `npm run check`, because it needs the internet and the settings in `.env`, including `SUPABASE_TEST_PASSWORD`. Run it by hand after changing the test accounts. It changes no data |
| `npm run format` | Fixes the formatting with Prettier and ruff |

The secret check needs [gitleaks](https://github.com/gitleaks/gitleaks) installed.

**Hooks:**

- **Git pre-commit (lefthook, `lefthook.yml`):** `npm install` installs it. It formats the staged files with Prettier and ruff format and stages the fixes, then runs ESLint and ruff check on the staged files, the type checks on the whole project, and gitleaks on the staged changes. It skips the tests so a commit stays quick, about 2 seconds. It refuses every commit if gitleaks isn't installed, and says how to install it.
- **Coding agent, end of turn (`scripts/hooks/check-on-stop.mjs`):** when Claude Code finishes a turn with changes in the working tree, it runs `npm run check:quick` and sends any failure back to the agent to fix. It blocks once per turn, then lets the agent stop.
- **Coding agent, `.env` (`scripts/hooks/protect-env.mjs`):** Claude Code can't edit a file named `.env`, or run any shell command that names it. `.env.example` is allowed.
- **Reviewer subagent, read-only shell (`scripts/hooks/reviewer-read-only.mjs`):** set in `.claude/agents/reviewer.md`. The reviewer's shell runs only commands that read, such as `git diff`, `git log`, `git show` and `grep`. Anything else, output to a file other than `/dev/null`, and commands run inside another (`$(...)`, backticks) are blocked.

**Subagents (`.claude/agents/`, both on Sonnet):**

- **reviewer:** reviews a branch's changes against `docs/REVIEW.md` and reports findings by severity. It changes nothing.
- **ui-check:** opens each page of the app started with `npm run dev`, with the Playwright MCP server. It signs in with the test sign-in as a made-up person, never with a real password, and never against Supabase. It checks the sign-in screen and every page in light and dark mode, switched in the user menu, opens the search results and the user menu, saves a screenshot in `.playwright-mcp/` (git-ignored) and reports anything broken, off-brand or different from the spec. It changes no code and no data.

## Signing in

- **`npm run dev` (test mode):** sign in as one of three made-up people, all with the password `test-password`:
  - Jane Park, `jane.park@example.com`
  - Sam Lee, `sam.lee@example.com`
  - `alex.morgan@example.com`, who has no display name, so the email shows

  This password is public: it's written in this repository and in its tests. It opens only the local test mode, on the local sample database. The test sign-in doesn't exist on Supabase. The made-up teammates who added and changed the sample records, such as Riley Chen ([sample-data.md](sample-data.md)), can't sign in.
- **`npm run dev:supabase` and `npm start` (Supabase):** sign in with your own Supabase account, or with a test account. The test accounts have the same three emails. Their password is `SUPABASE_TEST_PASSWORD` in your `.env`. The repository is public, so it's never written there: ask the repository's owner. Anyone with it can sign in to the live app on Render, like with any other account.
- **Never give a Supabase account `test-password`,** or any other password written in this repository. Anyone could then sign in to the live app with it.
- **Adding the test accounts to a Supabase project,** once:
  1. In Supabase's dashboard, open Authentication > Users > Add user > Create new user. Add each of the three emails with the password from `SUPABASE_TEST_PASSWORD`, and keep Auto Confirm User ticked, since example.com can't receive the confirmation email.
  2. In the SQL Editor, give Jane and Sam their display names:

     ```sql
     update auth.users
     set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('display_name', v.name)
     from (values ('jane.park@example.com', 'Jane Park'), ('sam.lee@example.com', 'Sam Lee')) as v(email, name)
     where auth.users.email = v.email;
     ```

  3. Put the password in your `.env` as `SUPABASE_TEST_PASSWORD`, then run `npm run check:supabase` to check all three accounts.

- **Changing the test accounts' password,** all three at once: run this in the SQL Editor, update `SUPABASE_TEST_PASSWORD` in your `.env`, run `npm run check:supabase`, and tell the other developers.

  ```sql
  update auth.users
  set encrypted_password = extensions.crypt('<the new password>', extensions.gen_salt('bf'))
  where email in ('jane.park@example.com', 'sam.lee@example.com', 'alex.morgan@example.com');
  ```

## Tests

- **No Supabase, no internet, no secrets:** every test runs in test mode on SQLite files of its own, signing in with tokens from the fixed test key. `npm run check` passes the same with or without the settings in `.env`, and CI has no secrets.
- **The one exception, run by hand:** `npm run check:supabase` (`backend/supabase_checks/`) signs in to the real Supabase as the test accounts. It isn't part of `npm run check` or CI. It needs the internet and the private password, and Supabase allows only about 30 sign-ins every 5 minutes. A failure never prints the password.
- **Quick unit tests:** every unit test, old and new, runs in under a second on the development computer, because CI's machine is much slower.
- **Backend (pytest, `backend/tests/`):** unit tests of the pure rules (stages, periods, figures, the sample data, names, the search text), and integration tests of each area through the API on a real SQLite file. They include: every route the app serves but `/health` and `/config` refuses a missing, expired, altered or foreign token, and FastAPI's docs pages aren't served; a Supabase outage gets a 503, not a 401; who added and last changed each record is the person in the token; each record's history lists every save that changed it, by whom and which fields, and a save that changes nothing adds nothing; the migrations build the schema from nothing; `npm run seed` refuses a database with data in it; test mode refuses to start on anything but SQLite.
- **Frontend (Vitest, beside the code):** tests of the helpers (initials, the search highlight and the history's wording among them), the board's logic, the session and the components.
- **End to end (Playwright, `e2e/`):** the app in Google Chrome, with its own servers and database. Each test signs in as a made-up person with the test sign-in. The tests cover the sign-in screen (signed out, every page shows it, and a wrong password shows its message), signing out, every screen, the table and board actions, the record pages with who added and last changed them and their history, a move on the board naming who made it, the dashboard figures (worked out again from the deals and compared with the screen), search (by part of a name, in any case, with the keyboard and `/`), the keyboard, the no-server banner, and the theme in the user menu, including that the choice is still there after a reload and that System follows the device's setting. Screenshots are taken of each screen and the sign-in screen, and of the dashboard and the pipeline in dark mode too.
- **Running them:** `npm test` runs all three at the same time, even when one fails, and ends with tables: a summary of how many checks and test suites passed and failed, with the total time, then the checks, the tests (duration as hh:mm:ss, result, passed, failed and skipped) and the coverage of the unit tests, read from the JSON reports pytest and Vitest write to `coverage/`. The end-to-end tests measure no coverage. Playwright builds the app once (`vite build`, under a second), then runs on 4 workers, each with its own API server, `vite preview` serving the built app, and database. The built app is what Render serves, and loads in about 0.2 s against 0.8 s from the dev server, which sends each source file on its own. In CI (`.github/workflows/ci.yml`, on every push: gitleaks first, then `npm run check`) the suites run one after another and Playwright uses 2 workers. It fails if any test is left with `.only`, or if pytest or Vitest covers less than 80% of the code (lines, branches, and for Vitest also statements and functions).
