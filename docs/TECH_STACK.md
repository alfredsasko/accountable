This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in Postgres on Supabase, using SQLAlchemy Core with no raw SQL, with Alembic migrations that run when the app starts. Supabase Auth signs people in, and the backend checks their tokens with PyJWT. The tests use SQLite files instead, in a test mode that never talks to Supabase.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

The app is deployed to Render as one web service (`render.yaml`), which serves the built frontend and the API.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together in test mode, on a local sample database, and never touches Supabase; `npm run dev:supabase` does the same against Supabase
- `npm run start` serves the built app the way Render does
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` fills an empty database with the sample data, and refuses one with data in it
- `npm run check` runs the code checks and `npm test`; `npm run check:quick` skips the end-to-end tests; `npm run format` fixes the formatting

Code checks: Prettier and ESLint for the frontend, ruff for the backend, tsc and ty for types, gitleaks for secrets. lefthook runs the git pre-commit hook; Claude Code's hooks are set in `.claude/settings.json`. ESLint parses with TypeScript 6 (installed at the repo root) because typescript-eslint doesn't support TypeScript 7 yet; the frontend itself builds and type-checks with TypeScript 7.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
