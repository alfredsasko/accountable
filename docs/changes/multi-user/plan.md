# Plan: sign-in, search and a user menu

Builds `intent.md` as `docs/spec.md` and its area files describe it: mostly `accounts.md`, `search.md`, `technical.md`, `deployment.md`, `development.md`, `records.md` and `app.md`, plus the "Added ... by ..." line on the organization, contact and deal pages and on activities.

**What the code does today, and why it matters here**

- **One SQLite file**, named by `ACCOUNTABLE_DB`. `make_engine()` only knows SQLite, and `Conn` lets one request at a time use the database.
- **No migrations.** `create_tables()` runs `metadata.create_all`, and a new database fills itself with sample data on start. Both go: migrations build the schema, and only test mode fills a new database.
- **`main.py` builds the app on import** (`app = create_app()`), which reads the settings. Once the Supabase settings are required, importing it in pytest without a `.env` would fail. Uvicorn will call `create_app` as a factory instead.
- **No route knows who's asking.** Services take `(conn, ...)`, and they set `updated_at` in about 15 places, some as side effects: a contact made a customer when their deal is won, contacts and deals unlinked when an organization is deleted. Each of those must set `updated_by` too.
- **The seed inserts rows with their own ids.** On Postgres the id sequences don't move with them, so the first new record would clash with id 1.
- **One check constraint is SQLite-only:** `follow_up_done = 0` compares a boolean with a number, which Postgres refuses.
- **`lib/api.ts` is the frontend's only way to the API,** so the token header and the 401 handling go in one place.
- **The mode** is saved under `accountable-mode` as `light` or `dark`, by `lib/mode.ts` and the script in `index.html`. System becomes a third value, so choices already saved keep working.

**Decided here**

New dependencies, with the case for each (the intent asks for it):

| Dependency | Where | Why |
|---|---|---|
| `psycopg[binary]` | backend | SQLAlchemy needs a Postgres driver. psycopg 3 is the one SQLAlchemy recommends, and the binary build needs no compiler on Render |
| `pyjwt[crypto]` | backend | Checks the token's signature, expiry, audience and issuer, and fetches and caches Supabase's public keys (`PyJWKClient`). Writing signature checks by hand is how sign-in bugs happen |
| `alembic` | backend | The spec asks for migrations that run on start, on Postgres and SQLite alike. Alembic is SQLAlchemy's own migration tool and reads `tables.py` |
| `@supabase/auth-js` | frontend | Signs in, keeps the session in local storage, and renews it in the background. It's only the sign-in part of Supabase's client, so no database code ships to the browser. Calling Supabase's REST API directly would mean writing the renewal ourselves |

Nothing else is added. The search box is a small hand-built combobox, and the user menu uses Radix's `DropdownMenu`, already in `radix-ui`.

Signing in:

- **Checking a token:** against the Supabase project's public signing keys at `SUPABASE_URL/auth/v1/.well-known/jwks.json`, fetched on the first signed-in request and cached, so starting the app never needs Supabase Auth. Only ES256 and RS256, audience `authenticated`, issuer `SUPABASE_URL/auth/v1`. No secret in the settings. This needs the project to use Supabase's JWT signing keys, not the old shared secret: checked in phase 1.
- **Expiry** is checked against the real time, not the app's clock (`clock.py`), which the tests move to 2026-11-19.
- **The person:** `sub` is the id, then `email`, and `user_metadata.display_name` is the name. Phase 1 checks which field Supabase's dashboard writes.
- **Test mode** (`ACCOUNTABLE_TEST=1`): tokens are HS256, signed with a fixed key written in `core/auth.py` and marked as test-only. Test mode accepts only HS256 and Supabase mode only ES256 and RS256, so a test token can never pass on Render. Test mode refuses to start unless `DATABASE_URL` starts with `sqlite`.
- **Test sign-in:** `POST /api/test/sign-in` takes `{email, password}` and returns a test token for one of three made-up people: Jane Park (`jane.park@example.com`), Sam Lee (`sam.lee@example.com`), and `alex.morgan@example.com` with no display name, for the email fallback. The password is `test-password` for all three. Anything else gets a 401. It exists only in test mode, like `/test/reset`, and is added to the API table in `technical.md`.
- **The frontend's choice:** `GET /api/config` returns `{"mode": "supabase", "url", "publishable_key"}` or `{"mode": "test"}`. The frontend then uses auth-js, or a small test client with the same functions that keeps its session in local storage under `accountable-test-session`.
- **On each request** the frontend takes the token from the session just before sending, so an expired one is renewed first. A 401 ends the session in this browser, clears the cached data and shows the sign-in screen with "You've been signed out. Sign in again."
- **On the server:** one dependency, `current_user`, on every router except `/health`, `/config` and `/test/*`. It checks the token and saves the person in `users` if their email or name changed. The save runs in a savepoint, so two first requests at once can't fail each other.

The database:

- **Settings:** `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, with no prefix, from the environment or `.env`. `ACCOUNTABLE_TEST` and `ACCOUNTABLE_NOW` keep theirs. `ACCOUNTABLE_DB` goes. Outside test mode, missing settings stop the app at once with their names.
- **Supabase's address:** `postgresql://` is rewritten to `postgresql+psycopg://`. `.env.example` says to use Supabase's session pooler string, because the direct address is IPv6 only and Render can't reach it.
- **One migration,** `0001_initial`, builds the whole schema from nothing, with `users` and the who columns. Migrations run as the app starts, before it answers, and in `npm run seed`. The old local file isn't moved (intent).
- **Side by side:** Postgres gets a connection pool and handles requests side by side. SQLite keeps one request at a time.
- **Portable SQL:** `follow_up_done = 0` becomes `follow_up_done = false`. The seed moves Postgres's id sequences past the highest id after loading. A pipeline move locks the rows of the columns it touches (`with_for_update()`, which SQLite ignores), so two moves at once can't share a position.
- **Who:** services take the person's id as `by` and set `created_by` and `updated_by` beside every `created_at` and `updated_at`, side effects included. The API sends `{id, name}` or `null`. The name is worked out in the query: the display name, or the email if it's empty.

Search:

- **The query:** `lower(name)` contains `lower(q)`, with `%` and `_` escaped (SQLAlchemy's `autoescape`). SQLite's own `lower()` only folds A to Z, so the SQLite engine replaces it with Python's `str.lower` on connect. "ÄGIR" then finds "Ägir" on both databases.
- **Order:** names that start with the text first, then the rest, each by `lower(name)` then id. Up to 5 of each kind, one query per kind. Text that's empty after trimming returns empty groups without a query.
- **Each result:** an organization's industry, a contact's organization name, a deal's organization name and stage.
- **In the browser:** a combobox with the ARIA pattern (Radix has none). TanStack Query keys each search by its text, so a slow answer to an old text is never shown, and `placeholderData: keepPreviousData` keeps the last results until new ones arrive. No delay between keystrokes: one small request each is fine for a small team.

The user menu and the theme:

- **Menu:** Radix `DropdownMenu`. The theme is a `DropdownMenu.RadioGroup` drawn as the segmented control, so the arrows move through Light, Dark, System and Sign out the menu's own way. Choosing a theme keeps the menu open.
- **Theme:** `accountable-mode` gains `system`. The `index.html` script resolves System with `matchMedia('(prefers-color-scheme: dark)')` before the page draws. `mode.ts` adds `useTheme()` (the choice) for the menu, and keeps `useMode()` returning the light or dark on screen, so the messages in `App.tsx` don't change. While System is chosen, a listener switches the page when the device does.
- **Initials** are worked out in the frontend, since only the menu shows them. Its name and email come from the session. `development.md` moves the initials tests from pytest to Vitest.

Commands:

- `npm run dev:supabase` (`npm run dev` until the hand check, section 5): uvicorn with `--factory app.main:create_app`, reading `.env`.
- `npm run dev` (`npm run dev:test` until the hand check, section 5): `scripts/dev.mjs` deletes `data/dev.db`, then starts both servers with `ACCOUNTABLE_TEST=1` and `DATABASE_URL=sqlite:///data/dev.db`. A Node script, so it works on Windows too. In test mode a new database fills itself with sample data, as today.
- `npm run start`: builds the frontend, then starts uvicorn on `$PORT`, or 8000. FastAPI serves `frontend/dist`, with `index.html` for any address that isn't under `/api` and isn't a file.
- `npm run seed`: runs the migrations, then fills the database only if it's empty.

Spec files this plan updates: `technical.md` (`POST /test/sign-in`, the libraries chosen) and `development.md` (initials tested in Vitest).

---

## 1. Files that change

Grouped into eight parts. Each file belongs to one part only, so each part can go to a different agent. Where a part needs another's work, it uses the agreed names under [Between the parts](#between-the-parts).

### Part A: backend platform and sign-in

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | `psycopg[binary]`, `pyjwt[crypto]`, `alembic`. Description no longer says "one person, running locally" |
| `alembic.ini` (new) | Points at `backend/migrations`, so a later change can make a migration with `uv run alembic revision` |
| `backend/migrations/env.py`, `script.py.mako`, `versions/0001_initial.py` (new) | The first migration: the whole schema from nothing |
| `backend/app/core/config.py` | The three settings, `.env`, `RENDER_EXTERNAL_HOSTNAME` in the allowed hosts, missing settings named, test mode only on SQLite |
| `backend/app/core/db.py` | One engine for Postgres and SQLite, the URL rewrite, SQLite's foreign keys and `lower()`, the pool. `create_tables()` goes |
| `backend/app/core/migrate.py` (new) | Runs the migrations on an engine |
| `backend/app/core/auth.py` (new) | Token checks for both modes, the test key, `current_user` and `CurrentUser`, saving the person in `users` |
| `backend/app/tables.py` | `users` table, `created_by` and `updated_by` on four tables, `follow_up_done = false` |
| `backend/app/main.py` | `create_app` as a factory, `current_user` on every router, `/health`, `/config`, serving `frontend/dist`, mounting the search router (phase 2) |
| `backend/app/testing.py` | `POST /test/sign-in` and the three made-up people |
| `backend/app/seed/__main__.py`, `seed/generate.py` | Fill only an empty database, the refusal message, the id sequences, no author on sample rows. Wiping only through `/test/reset` |
| `.env.example` (new) | The three settings, empty, with a note to use the session pooler string |
| `.gitleaks.toml` | Allows the test key in `core/auth.py` by path, if gitleaks flags it |
| `render.yaml` (new) | Build, start, health check, the three settings by name only |
| `backend/tests/conftest.py` (new) | Tests build `Settings(_env_file=None, ...)`, so a `.env` is never read |
| `backend/tests/integration/conftest.py` | A template database built once by the migrations and copied for each test. `Api` sends a test token, and `api.as_person(...)` switches person |
| `backend/tests/unit/test_auth.py`, `test_config.py` (new) | See Proof |
| `backend/tests/integration/test_auth.py`, `test_migrations.py`, `test_seed_command.py` (new), `test_app.py` | See Proof |

### Part B: backend, who added and changed each record

| File | Change |
|---|---|
| `backend/app/core/people.py` (new) | The `{id, name}` columns joined from `users`, and the name rule |
| `backend/app/organizations/`, `contacts/`, `deals/`, `activities/`: `router.py`, `service.py`, `schemas.py` | `CurrentUser` on every write, `by` through the services and their side effects, `created_by` and `updated_by` in every answer. The pipeline move locks its rows |
| `backend/tests/unit/test_people.py` (new) | The name rule |
| `backend/tests/integration/test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_activities.py`, `test_pipeline.py` | Who added and last changed, for every write |

### Part C: backend search

| File | Change |
|---|---|
| `backend/app/search/__init__.py`, `router.py`, `schemas.py`, `service.py` (new) | `GET /api/search?q=` |
| `backend/tests/unit/test_search.py`, `backend/tests/integration/test_search.py` (new) | See Proof |

### Part D: frontend sign-in and session

| File | Change |
|---|---|
| `frontend/package.json`, `package-lock.json` | `@supabase/auth-js` |
| `frontend/src/features/auth/config.ts` (new) | Reads `GET /api/config` once |
| `frontend/src/features/auth/session.ts` (new) | `useSession()`, `signIn()`, `signOut()`, `getAccessToken()`, on auth-js or the test client |
| `frontend/src/features/auth/testClient.ts` (new) | The test sign-in, through `POST /api/test/sign-in` |
| `frontend/src/features/auth/SignInPage.tsx`, `.module.css` (new) | The sign-in screen and its three messages |
| `frontend/src/features/auth/AuthGate.tsx` (new) | Loading, signed out (sign-in screen, address kept) or signed in |
| `frontend/src/lib/api.ts` | The `Authorization` header, and a signed-out listener called on a 401 |
| `frontend/src/app/queryClient.ts` | The focus comment no longer says "one person". Behaviour unchanged |
| Tests: `features/auth/session.test.ts`, `SignInPage.test.tsx`, `AuthGate.test.tsx` (new), `lib/api.test.ts` | See Proof |
| `e2e/sign-in.spec.ts` (new) | See Proof |

### Part E: frontend shell, user menu and theme

| File | Change |
|---|---|
| `frontend/src/app/App.tsx` | `AuthGate` around the routes (phase 1) |
| `frontend/src/app/App.test.tsx` | Renders signed in. The toggle cases give way to top bar and menu cases |
| `frontend/src/app/Shell.tsx`, `Shell.module.css` | The top bar above the page. No toggle in the rail |
| `frontend/src/app/TopBar.tsx`, `TopBar.module.css` (new) | `SearchBox` on the left, `UserMenu` on the right, sticky, no fill |
| `frontend/src/app/ModeToggle.tsx`, `ModeToggle.test.tsx` | Deleted |
| `frontend/src/features/account/UserMenu.tsx`, `.module.css`, `initials.ts` (new) | The initials button and its menu |
| `frontend/src/lib/mode.ts`, `mode.test.ts` | Light, Dark or System, `useTheme()`, the device listener |
| `frontend/index.html` | The script resolves System |
| Tests: `features/account/UserMenu.test.tsx`, `initials.test.ts` (new) | See Proof |
| `e2e/menu.spec.ts` (new), `e2e/mode.spec.ts` (deleted) | The menu, the theme and signing out. The dark-color and no-flash checks move over from `mode.spec.ts` |

### Part F: frontend search

| File | Change |
|---|---|
| `frontend/src/features/search/SearchBox.tsx`, `.module.css`, `api.ts`, `types.ts`, `highlight.ts` (new) | The box, the results, the keyboard and `/` |
| Tests: `SearchBox.test.tsx`, `highlight.test.ts` (new) | See Proof |
| `e2e/search.spec.ts` (new) | See Proof |

### Part G: frontend, "Added ... by ..."

| File | Change |
|---|---|
| `frontend/src/lib/people.ts` (new) | The `Person` type, and "Sample data" for `null` |
| `frontend/src/components/AddedLine.tsx`, `.module.css`, `AddedLine.test.tsx` (new) | "Added 2026-11-19 by Jane Park · Changed 2026-12-01 by Sam Lee" |
| `frontend/src/features/organizations/types.ts`, `OrganizationPage.tsx`, `OrganizationPage.test.tsx` | The who fields and the line under the header |
| `frontend/src/features/contacts/types.ts`, `ContactPage.tsx`, `ContactPage.test.tsx` | The same |
| `frontend/src/features/deals/types.ts`, `DealPage.tsx`, `DealPage.test.tsx` | The same |
| `frontend/src/features/activities/types.ts`, `Timeline.tsx`, `Timeline.test.tsx` | The author after an activity's date and time |
| `e2e/records.spec.ts` | Who added and changed, as two people |

### Part H: test harness, commands and agents

| File | Change |
|---|---|
| `package.json` (root) | `dev`, `dev:supabase` (factory), `start`, `seed` |
| `scripts/dev.mjs` (new) | Starts both servers in test mode on a fresh `data/dev.db`, or with `--supabase` against Supabase |
| `e2e/servers.ts` | `DATABASE_URL` for each worker's file, test mode, the factory |
| `e2e/fixtures.ts` | Signed in as Jane Park by default: a test session put in local storage before the page loads, and the `api` client sends its token. `test.use({ signedIn: false })` turns it off |
| `e2e/app.spec.ts` | A screenshot of the sign-in screen, the top bar in the 1280 fit check, no requests leaving the computer (so no Supabase) |
| `.claude/agents/ui-check.md` | Start `npm run dev`, sign in as Jane Park with the test password, switch the theme in the menu, open the search results and the menu |
| `AGENTS.md` | ui-check needs `npm run dev` (test mode), not `npm run dev:supabase` |

The lead agent, not a part, updates `docs/specs/technical.md`, `docs/specs/development.md` and `docs/STATUS.md` at the end of each phase.

### Between the parts

- **Backend person:** `from app.core.auth import CurrentUser`, an `Annotated` dependency giving `User(id: str, email: str, name: str)`. Services take it as `by: str`, the person's id.
- **Search router:** `app.search.router.router`. Part A mounts it in `main.py`.
- **Who in the API:** `created_by` and `updated_by`, each `{"id": str, "name": str}` or `null`.
- **Frontend session:** `features/auth/session.ts` exports `useSession()` (`{id, email, name} | null`), `signIn(email, password)`, `signOut()` and `getAccessToken()`. `AuthGate` is its default export, taking `children`.
- **Top bar pieces:** `features/search/SearchBox` and `features/account/UserMenu`, default exports with no props.
- **Test session in the browser:** local storage key `accountable-test-session`, holding `{access_token, user: {id, email, name}}`. Parts D and H both use it.

---

## 2. Order of work

Each phase ends with `npm run check` passing and `docs/STATUS.md` updated.

**Phase 1: sign-in and the database**

1. **Part A first**, since everything leans on it: settings, engine, `tables.py` and the first migration, `core/auth.py`, the test sign-in, the factory, and the pytest fixtures with test tokens. The existing backend tests pass, now signed in.
2. **Then side by side:**
   - **B:** who added and changed, through every service and answer.
   - **D:** the sign-in screen, the session and the token on every request.
   - **E:** `AuthGate` in `App.tsx`, and `App.test.tsx` signed in.
   - **G:** the "Added ... by ..." line and the authors on timelines.
   - **H:** `servers.ts`, `fixtures.ts` signed in by default, and the commands. The existing end-to-end tests pass.
3. **Part A finishes:** `npm run seed` only on an empty database, `/health`, `/config`, serving the built app, `npm run start` and `render.yaml`.
4. **Checked by hand against Supabase,** with the person, who holds the `.env` and the real account:
   - the project uses JWT signing keys, and the dashboard's display name lands in `user_metadata.display_name`
   - `npm run seed` fills the empty Supabase, then refuses a second time
   - `npm run dev` and `npm run start` sign in with a real account (success criterion 6)

**Phase 2: search**

1. **Side by side:**
   - **C:** `GET /api/search`, with its tests.
   - **F:** `SearchBox`, built and tested on its own with a mocked API.
   - **E:** the top bar in the shell with the search box. The theme toggle stays in the rail until phase 3.
2. **Part A** mounts the search router.
3. **Part F** adds `e2e/search.spec.ts`. **Part H** adds the top bar to the fit check in `app.spec.ts`.

**Phase 3: the user menu**

1. **E:** `initials.ts`, `mode.ts` with System, the `index.html` script, `UserMenu`, then the menu in the top bar. The toggle goes from the rail. `e2e/menu.spec.ts` replaces `mode.spec.ts`.
2. **H:** `ui-check.md` and `AGENTS.md`.
3. **Finish:**
   - run ui-check on `npm run dev:test`, light and dark
   - run `npm run check` with no `.env`, and with a `.env` of made-up values that lead nowhere (success criterion 1)
   - update `technical.md`, `development.md` and `docs/STATUS.md`
   - the first deploy to Render is the person's call, since it puts the app on the web

---

## 3. Risks

| Risk | What could happen | How it's handled |
|---|---|---|
| A test token passes on Render | Anyone could sign in with the key in the repository | Test mode accepts only HS256 and refuses to start on anything but SQLite. Supabase mode accepts only ES256 and RS256. `render.yaml` never sets `ACCOUNTABLE_TEST`. A pytest test sends a test token to an app outside test mode and gets a 401 |
| A test reaches Supabase | Tests change the team's data, or fail without internet and in CI | Tests build `Settings(_env_file=None)`, test mode ignores the Supabase settings, and keys are fetched only on the first Supabase sign-in. The end-to-end check that no request leaves the computer. `npm run check` run with no `.env` and with made-up values |
| The project still uses Supabase's shared secret | There are no public keys to check against, so every request gets a 401 | Checked in phase 1. Switching to JWT signing keys is a setting in Supabase's dashboard, done by the person |
| Render can't reach Supabase | The app doesn't start on Render | Supabase's direct address is IPv6 only, so `.env.example` and `deployment.md` say to use the session pooler string. `npm run start` in phase 1 uses the same string |
| Postgres and SQLite behave differently | The tests pass, but the team gets errors or a different order | Known differences fixed in the plan: the boolean check, `lower()`, the id sequences, row locks. Search and its order use `lower(name)` on both. Phase 1's hand check runs the migrations, the seed and every screen on Supabase. Other lists already sort in the browser |
| Migrations slow the tests | Unit tests go over a second, and CI gets slower | The migrations build one template database per run, and each test copies it |
| Two people move cards at once | Two cards get the same position | The move locks its columns' rows inside its transaction |
| Two first requests from a new person | One fails on a duplicate `users` row | The save runs in a savepoint, and a duplicate becomes an update |
| Signed out halfway through work | A token runs out while the laptop sleeps, and the person is sent to sign in | The token is taken just before each request, so auth-js renews it first. Only a refused renewal signs out |
| The last person's data shows to the next | Signing out leaves cached screens behind | `signOut()` clears TanStack Query's cache before the sign-in screen shows. An end-to-end test signs out, signs in as another person, and checks the first person's name never shows |
| A flash of the wrong theme | With System on a dark device, the page draws light first | The `index.html` script resolves System before the page draws. An end-to-end test blocks the app's bundle with the device set to dark |
| The menu and the segmented control fight over the arrows | The keyboard gets stuck in the theme control | The theme is a radio group inside the Radix menu, so the menu handles the arrows |
| `/` fires while typing | Typing "a/b" in a form jumps to the search box | Ignored while the focus is in a field or a dialog is open. Unit and end-to-end tests |
| `main.py` fails on import | pytest can't import the app without the settings | `create_app` is a factory. Nothing reads the settings on import |
| gitleaks flags the test key | `npm run check` and CI fail | The test key's file is allowed by path in `.gitleaks.toml`, with a comment saying why. The real keys are never in the repository |
| The top bar moves things | Pages no longer fit at 1280, or drag tests miss | The fit check and the screenshots in `app.spec.ts`. Drag tests find cards by element, not by fixed points |
| Render's build lacks Node or uv | The build fails on Render | `render.yaml` installs what's missing. Found on the first deploy, before the merge |
| `npm run seed` wipes the team's data | Records are lost | The command only fills an empty database. Wiping exists only as `/test/reset`, which only test mode mounts |

---

## 4. Proof

Every unit test, old and new, runs in under a second. Checked with `pytest --durations=10` and Vitest's slowest tests at the end of each phase.

### Unit tests

**pytest (`backend/tests/unit/`)**

- `test_auth.py`:
  - a valid test token gives its person
  - refused: expired, altered signature, wrong audience, wrong issuer, no `sub`, signed with another key
  - refused: an HS256 token when checking Supabase's keys
  - the name is the display name, or empty when there isn't one
- `test_config.py`:
  - missing settings are named
  - test mode refuses a Postgres `DATABASE_URL`
  - `postgresql://` becomes `postgresql+psycopg://`
- `test_people.py`: the name is the display name, or the email when it's empty.
- `test_search.py`: the text is trimmed, and empty text means no search.
- `test_seed.py` (existing): every sample row has no author.

**Vitest (beside the code)**

- `initials.test.ts`: "Jane Park" gives JP, "Jane" gives J, "jane.park@example.com" gives JP, "jane@example.com" gives J, "anne-marie_lee" gives AL.
- `mode.test.ts`:
  - Light, Dark and System are saved and applied
  - System follows the device, and switches when it changes
  - a device change does nothing when Light or Dark is chosen
  - junk in storage means Light, and old saved values still work
  - the real `index.html` script, with System on a dark device
- `highlight.test.ts`: the matched part in any case, at the start, in the middle, and with `%` and `_`.
- `api.test.ts`:
  - the token goes in the header, and there's no header without a session
  - a 401 calls the signed-out listener
- `session.test.ts`, with the test client:
  - signing in saves the session
  - signing out removes it and clears the query cache

### Integration tests

**pytest (`backend/tests/integration/`, on SQLite)**

- `test_auth.py`:
  - every route except `/health` and `/config` refuses a missing, expired, altered or foreign token with `{"detail": "Not signed in"}`. It walks the app's own route list, so a new route can't be missed
  - the person is saved in `users`, and a changed name is saved
  - outside test mode, `/test/reset` and `/test/sign-in` don't exist, and a test token gets a 401
  - the test sign-in, with the right and the wrong password
- `test_migrations.py`:
  - from nothing, the schema matches `tables.py` (Alembic's comparison finds no difference)
  - running them again changes nothing
- `test_seed_command.py`:
  - it fills an empty database
  - it refuses one with data, with the spec's message, and changes nothing
- `test_app.py`:
  - `/health` and `/config` in both modes
  - `/deals/12` returns `index.html`, while an unknown `/api` address returns a JSON 404
  - `RENDER_EXTERNAL_HOSTNAME` is allowed
- The area tests, for organizations, contacts, deals and activities:
  - `created_by` and `updated_by` are the token's person, on creating and on each kind of change
  - side effects count as the person's: a won deal's contact, an organization's unlinked contacts and deals, a move, a ticked follow-up
  - sample records have `null`
- `test_search.py`:
  - part of a name, in any case, Ä and ä included
  - `%` and `_` match as plain characters, and spaces at the ends are ignored
  - 5 of each at most, names starting with the text first, then A to Z
  - each result has the fields its row shows
  - a record added a moment ago is found

**Vitest components**

- `SignInPage.test.tsx`:
  - the email field has the focus, and Sign in stays disabled until both fields are filled
  - "Signing in…" while it works
  - "Wrong email or password.", the can't-reach message, and the signed-out message
  - Enter signs in
- `AuthGate.test.tsx`: signed out shows the sign-in screen at any address. After signing in, the page that was asked for opens.
- `SearchBox.test.tsx`:
  - the three groups, with empty ones left out
  - "Searching…", "No matches for 'xyz'." and "Couldn't search. Try again."
  - the arrows move across groups and Enter opens a record
  - Escape closes, a second Escape clears
  - opening a record clears the box
  - a combobox that announces "7 results"
  - `/` focuses it, except from a field or with a dialog open
- `UserMenu.test.tsx`:
  - the initials, and "Account menu for Jane Park"
  - the name and email, or the email once
  - choosing a theme keeps the menu open
  - Sign out signs out
- `AddedLine.test.tsx`:
  - the "Changed" part only after a change
  - "Sample data" for no person
- `Timeline.test.tsx`: an activity shows its author after the time. Stage changes show none.
- `App.test.tsx`: the top bar on every page, and no toggle in the rail.
- The organization, contact and deal page tests: the line under the header.

### End-to-end tests (Playwright, test mode, no Supabase)

- `sign-in.spec.ts` (signed out):
  - all eight addresses show the sign-in screen, and the API refuses a request with no token
  - a wrong password shows its message
  - signing in, with the button or Enter, opens the page that was asked for
  - after a reload the person is still signed in
  - a token the server refuses leads to the sign-in screen with "You've been signed out. Sign in again."
- `menu.spec.ts`:
  - the initials JP, the name and the email
  - Light, Dark and System each stay after a reload
  - System follows the device, switched while the page is open, without a reload
  - no flash with System on a dark device, the bundle blocked
  - the dark colors moved from `mode.spec.ts`: rail, Won and Lost pills, Lead pill, bars, dialog and message
  - the keyboard: Enter opens, the arrows move, Escape closes and the focus goes back to the button
  - signing out shows the sign-in screen. Signing in as Sam Lee never shows Jane Park's name
- `search.spec.ts`:
  - finds an organization, a contact and a deal by part of a name, in another case
  - `/` focuses the box, but not while typing in a form
  - the arrows and Enter open a record, and so does a click
  - Escape twice clears, and a search with no results says so
  - a deal added a moment ago is found
- `records.spec.ts`:
  - an organization added as Jane Park shows "Added 2026-11-19 by Jane Park"
  - edited as Sam Lee, it adds "Changed 2026-11-19 by Sam Lee"
  - an activity logged as Sam Lee shows that name on the timeline
  - a sample record shows "Sample data"
- `app.spec.ts`:
  - a screenshot of the sign-in screen beside the other screens
  - every screen with its top bar fits at 1280, loads within a second, and sends no request off the computer
- All the existing end-to-end tests still pass, signed in by default.

### Success criteria

| Criterion | Proved by |
|---|---|
| 1. `npm run check` passes and never touches Supabase | The test-mode guards, the "no requests leave the computer" check, and two runs, with no `.env` and with made-up values |
| 2. Signed out, every page and route refuses | `test_auth.py` (every route) and `sign-in.spec.ts` (every page) |
| 3. Every record and activity shows who added it | The area tests, `records.spec.ts`, `AddedLine.test.tsx`, `Timeline.test.tsx` |
| 4. Search finds by part of a name, in any case | `test_search.py` and `search.spec.ts` |
| 5. The theme is remembered, and System follows the device | `mode.test.ts` and `menu.spec.ts` |
| 6. The built app runs locally the way Render runs it | The hand check with `npm run start` against Supabase in phase 1 |

## 5. Changes while building

What differs from the plan above, and why. The spec files are updated to match.

- **Row level security on Postgres.** `0001_initial` switches it on for every table, `alembic_version` included, with no policies. Supabase offers the public schema through its Data API to anyone with the publishable key, and every browser gets that key from `/api/config`. Without it, anyone could read or change the data around the app. The app connects as the tables' owner, so it isn't affected. Recorded in `technical.md` and `deployment.md`.
- **`features/auth/client.ts`** (new): the sign-in client types and the Supabase client sit in their own file, so `session.ts` and `testClient.ts` don't import each other.
- **`app/NoServerBanner.tsx`** polls `GET /api/health` instead of `/api/meta`, which now needs a sign-in. Its text follows `app.md`: "Can't reach Accountable. Check your internet connection."
- **`npm run start`** serves on port 8000, fixed, because `$PORT` doesn't work in a Windows shell. `render.yaml` passes Render's `$PORT` itself.
- **`postgresql://` becomes `postgresql+psycopg://`** in `core/config.py`, where the settings are read, not in `core/db.py`.
- **`npm run seed` ends with exit code 1** when it refuses, so a script that runs it can tell.
- **SQLite waits its turn without a thread:** the one-request-at-a-time gate is an async lock, so requests waiting for SQLite don't hold threads.
- **"Changed" on the added line** also shows when the last change was by someone else in the same second as the record was added, since times are kept to the second.
- **`useMode()`** returns the mode alone, not a pair with a setter, so `App.tsx`'s one line changed (`const mode = useMode()`). The setter moved to `useTheme()`.
- **`/api` addresses that don't exist** return a 404 when the built app is served, never the frontend's page. A POST to one may return 405, from the catch-all GET route.
- **The top bar is sticky with the page color behind it,** so it still reads as no fill while the page scrolls under it unseen. ui-check flagged the spec's "no fill" wording, so `app.md` and `design.md` now say this. ui-check also found that the page-header search boxes are filled with `panel`, as on `main` since the MVP; `design.md` said only the top bar's was, so it now names both.
- **A pipeline end-to-end test waits for the board** before reading the Won column. The sign-in check before the data loads made its race show up in a clean-copy run.
- **A database that can't be reached stops the app with one message** (`check_connection` in `core/db.py`, called by `create_app` before uvicorn starts it, and by `npm run seed`). The first `npm start` against Supabase failed on a wrong password with a 150-line traceback. Postgres connections also give up after 10 seconds.
- **`.gitleaks.toml`** isn't changed: gitleaks doesn't flag the test key in `core/auth.py`.
- **The user menu's keyboard test waits for each arrow key's move** before the next key. Radix moves the focus just after the key, so two quick presses while the page repainted for dark mode both started from the same item. It failed about once in 20 runs, and passed 100 of 100 after.
- **`.env` wins over the shell** (`settings_customise_sources` in `core/config.py`). A `DATABASE_URL` left in the person's shell made `npm start` fail with a wrong password while `.env` was right. Render has no `.env`, so it still uses its own settings. Test mode never reads `.env`, so the tests and `npm run dev:test` never see the team's settings.
- **A history on every record page, and who made each stage change.** At the hand check, the person couldn't see who had edited their records: the "Changed … by …" line was the only place, and a move on the board showed on the timeline with no name. At their request (success criterion 3, read as "who added and changed it"):
  - migration `0002_history` adds `stage_changes.changed_by` and a `changes` table, one row per save that changed an organization, contact or deal, with who, when and which fields. Row level security is on for it, as for the others. On SQLite the stage changes table is rebuilt to add the linked column.
  - `app/history/` keeps the rows (`snapshot`, `differing`, `add`, `note`, `forget`) and serves `GET /{organizations,contacts,deals}/{id}/history`. The areas call it in the same transaction as each save, including the changes a save makes as a result (a won deal's contact, the records a delete unlinks).
  - a save that changes no value is no longer a change: before, sending an unchanged value moved "last changed" to the sender.
  - the frontend's `features/history/History.tsx` is a History panel at the bottom of the left column on each record page. Timeline stage changes show who made them.
  - the sample data comes from five made-up teammates (`TEAM` in `seed/generate.py`), only in the app's `users` table, never in Supabase Auth, replacing "Sample data" as the author. They draw from a random sequence of their own, so the records themselves are unchanged. Supabase was emptied and reseeded with it, at the person's request.
  - the intent's "Sample records show 'Sample data' as their author" and the spec's "Not in the product: a full history" changed with it.
- **`npm run dev` is the local mode, and `npm run dev:supabase` the Supabase one.** At the hand check, the person followed the course's steps and expected `npm run dev` to run on local sample data with the made-up people, but it signed in against Supabase.
  - `dev:test` became `dev` (`scripts/dev.mjs`, on `data/dev.db`), and the old `dev` became `dev:supabase` (`scripts/dev.mjs --supabase`). A plain `npm run dev` can no longer touch the team's data.
  - the three test people also get accounts in the team's Supabase, which the person adds in the dashboard, so `npm start` and `dev:supabase` can be tried as someone else. The repository is public, so their password isn't `test-password` and isn't written in it. It's `SUPABASE_TEST_PASSWORD` in each developer's `.env`, and `.env.example` says to ask the repository's owner. The app doesn't read it.
  - the intent's "Local development" decision changed with it. `development.md` has a new Signing in part.
  - the person first gave the Supabase test accounts `test-password`, which is public. They now get a private one, and `development.md` says never to give a Supabase account `test-password`, with the SQL to change the test accounts' password. `test-password` stays for local test mode only.
- **`npm run check:supabase`,** at the person's request: tests that sign in to the real Supabase as the three test accounts (`backend/supabase_checks/`). It's kept out of `npm run check`, because it needs the internet and the private password, which CI doesn't have, and Supabase limits sign-ins.
- **The Supabase token check allows 30 seconds of clock difference** (`CLOCK_LEEWAY` in `core/auth.py`). `check:supabase` found that a token used at once could be refused as "not yet valid", because Supabase writes the issue time in whole seconds by its own clock. A person who had just signed in could be sent back to the sign-in screen.
- **Review fixes (reviewer at Deploy, 2026-12-03):**
  - **A Supabase outage no longer signs anyone out.** When Supabase's keys can't be fetched, `core/auth.py` raises `KeysUnavailable` and the request gets a 503 instead of a 401, which the browser treats as "signed out". Recorded in `technical.md` and `accounts.md`.
  - **FastAPI's `/docs`, `/redoc` and `/openapi.json` are off** (`main.py`). They answered without a sign-in. The test that every route refuses a bad token now walks every route the app serves (`iter_route_contexts`), not only the API's schema, so it would catch them.
  - **More token tests against a Supabase-shaped key set:** RS256 accepted, and expired, no expiry, wrong audience, altered, another key, an unknown key id and an unsigned (`none`) token refused. Keys that can't be fetched give `KeysUnavailable`, not `BadToken`.
  - **Supabase project settings written down** in `deployment.md`: sign-ups and anonymous sign-ins off, the email provider on, asymmetric JWT signing keys, and the session pooler string. `npm run check:supabase` now checks that sign-ups and anonymous sign-ins are off.
- **Independent review fixes (`docs/INDEPENDENT_REVIEW.md`, 2026-12-04):** the 13 Important findings, fixed as below. Recorded in `accounts.md`, `technical.md`, `deals.md` and `development.md`.
  - **A withdrawn Supabase key stops being trusted** (`core/auth.py`). PyJWT's single-key cache kept a key until restart, past the 5-minute key set. Only the key set is kept now.
  - **A settings error never prints a setting's value** (`hide_input_in_errors` in `core/config.py`). With only `DATABASE_URL` set, the error printed it, password included.
  - **The browser follows the other tabs** (`onChange` in both sign-in clients, `features/auth/session.ts`). Signing out in one tab signs out the others, and signing in as someone else moves them to that person, with their data and open forms dropped (`AuthGate` mounts the app afresh for each person).
  - **Each request belongs to its session** (`RequestSession` in `lib/api.ts`). An answer that arrives after its session ended is dropped: it never settles, so no message, cache write or sign-out from it reaches the next person. A late 401 to an old session no longer signs out a new one, and a save started as one person is never sent with another's token.
  - **A renewal that fails for now doesn't sign anyone out** (`SessionUnavailable` in `features/auth/client.ts`). Supabase keeps the session but answers with none, so the app sent the request without a token and signed the person out on the 401. Now nothing is sent, and the request fails as a 503 that loading tries again.
  - **Messages go with the session:** they're dismissed when the person changes, and the toaster is inside the sign-in gate (`app/App.tsx`).
  - **Deal saves take turns on Postgres** (`lock_deals` in `core/db.py`, an advisory lock). Creating, editing and moving a deal, and deleting an organization or contact take it first, then lock the deal they change before reading it (`deals/service.py`). Two cards moved into an empty column no longer both get position 0, and an edit can't credit someone with another person's change or clear a won deal's close date. Organization and contact deletes take it too, so they can't deadlock with winning a deal, which locks the deal and then the contact.
  - **Deletes lock the organization or contact first,** and write history only for the records the unlink update returns (`organizations/service.py`, `contacts/service.py`).
  - **An unchanged activity save keeps who last changed it** (`activities/service.py`), as `records.md` already said.
  - **`check:supabase` signs out only its own sessions** (`logout?scope=local`), and checks the sign-out worked.
  - **`npm run dev` checks the API's port before deleting `data/dev.db`** (`scripts/dev.mjs`), and stops if it's taken.
  - **A deal's value can't go past 2,147,483,647** in the form and the API, the most Postgres's `integer` column holds. No migration: the column stays as it is, since no real deal comes near it, and the limit now matches it on both databases. The review suggested a wider column, and the person agreed to the limit instead.
- **Independent review, Should fix findings (2026-12-04),** at the person's request. Recorded in `development.md` and `search.md`.
  - **Test mode never opens `.env`:** `Settings.__init__` switches the file off in test mode (`core/config.py`). Dropping its source in `settings_customise_sources` came too late, because pydantic-settings had already read the file, so a broken `.env` could stop the tests and `npm run dev`.
  - **Reopening the search list searches again** (`SearchBox.tsx`), so a record deleted or renamed while the list was closed doesn't linger. The last results stay until the answer arrives.
- **End-to-end tests on the built app locally too (2026-12-04),** after the one-second load check failed again in the person's run. As in CI: `vite build` once, then `vite preview` per worker. The dev server's separate files took most of the second. The limit is unchanged. Recorded in `development.md` and `AGENTS.md`.
