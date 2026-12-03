# Spec: Technical design

Part of the [Accountable spec](../spec.md). How the app fits together, signing in, the libraries, the data model and the API. Where it's hosted is in [deployment.md](deployment.md). Setup, commands, hooks and tests are in [development.md](development.md).

## How it fits together

```
On Render:             Chrome  --  FastAPI (the built React app, and /api)  --  SQLAlchemy Core  --  Postgres on Supabase
                          \-- sign-in --> Supabase Auth

npm run dev:supabase:  Chrome  --  React app (Vite, port 5173)  --/api-->  FastAPI (port 8000)  --  Postgres on Supabase
                          \-- sign-in --> Supabase Auth

npm run dev:           Chrome  --  React app (Vite, port 5173)  --/api-->  FastAPI (test mode, port 8000)  --  SQLite file data/dev.db
                          (test sign-in, no Supabase)

Tests:                 Chrome  --  React app  --/api-->  FastAPI (test mode)  --  SQLite file of their own
                          (test sign-in, no Supabase)
```

- **One service on Render:** FastAPI serves the API under `/api` and the built frontend for every other address, so a refresh on `/deals/12` opens that page. `npm run start` runs it the same way on your own computer ([development.md](development.md#setup-and-commands)).
- **Running both in development:** `npm run dev` and `npm run dev:supabase` start both servers together with `concurrently` (`scripts/dev.mjs`). Vite passes `/api` requests on to FastAPI. Both use fixed ports and stop with an error if a port is taken, rather than move to another. `npm run dev` checks the API's port before it deletes `data/dev.db`, so a second `npm run dev` stops without touching the database the first one is using.
- **Host names:** the API answers only to `localhost`, `127.0.0.1` and the service's own Render address, which Render provides as `RENDER_EXTERNAL_HOSTNAME`. Requests under any other host name are refused, which blocks a web page from reading the data through DNS rebinding.
- **One database layer:** SQLAlchemy Core with no raw SQL, the same code for Postgres and for the tests' SQLite. `DATABASE_URL` picks which.
- **Where the rules live:** every business rule in the area files (the rules in [deals.md](deals.md), [activities.md](activities.md) and [records.md](records.md), and the figures in [dashboard.md](dashboard.md)) is in the backend's service layer, with one service for each area: organizations, contacts, deals, activities and the dashboard. Routes only call their own area's service, and never change the data themselves.
- **One stage function:** a deal's stage only changes through one function in the deals service. The board, the deal page and the edit form all use it, so they behave the same way.
- **Several people at once:** Postgres handles requests side by side. Each change runs in one transaction and is committed before its answer is sent, so a refresh right after a save always sees the change. When two people change the same record, the last save wins. Saves that change deals take turns: creating, editing and moving a deal, and deleting an organization or contact, which unlinks its deals. Each takes one Postgres lock first (an advisory lock, held until it commits), then locks the deal it changes before reading it. So two moves into the same column, even an empty one, can't give two cards the same place, and each save checks, and records in the history, the deal as it really is. Deleting an organization or contact also locks it first, so nothing can be linked to it meanwhile, and the history names only the records the delete really unlinked. SQLite, in the tests and `npm run dev`, takes one request at a time anyway.
- **What the frontend works out:** only formatting and the board's instant totals, using the same formula as the backend. The server's numbers replace them once the save finishes.
- **Server-only figures:** the API returns each deal's expected revenue, days late and "set by hand" flag ready-made, so there's one source of truth.
- **Theme:** a frontend-only setting, Light, Dark or System, kept in the browser's local storage. The backend and the database don't know about it. A small script in `index.html` reads it, checks the device's setting when it's System, and sets the mode on the page before anything draws. The color tokens are CSS variables in one file, with one set for each mode, and the charts read their colors from the same variables.
- **Clock:** only one backend module reads the time. Today is the server's local date. Tests can fix the clock with an environment variable.
- **Search:** one backend query per kind of record, matching part of the name. Case is ignored the same way on Postgres and SQLite, so the tests show what the team gets ([search.md](search.md)).

## Signing in

- **Supabase Auth,** with an email and password. The browser signs in with Supabase directly, using only the publishable key, and keeps the session in local storage.
- **Settings in one place:** the browser gets the Supabase address and publishable key from `GET /api/config`, so they're set once, locally or in Render, and aren't built into the frontend.
- **Every API request** carries the session's access token. The backend checks the token's signature and expiry on every request, and takes the person from it: their id, email and display name. It never takes the person from anything else in the request.
- **Clock difference:** the check allows Supabase's clock and the server's to differ by up to 30 seconds. Supabase writes when a token was issued in whole seconds by its own clock, so without this a person who has just signed in could be refused.
- **Refused:** a request with no token, or a token that's expired, altered or not from this Supabase project, gets a 401. Only `GET /api/health` and `GET /api/config` answer without a sign-in. FastAPI's API description and docs pages (`/openapi.json`, `/docs`, `/redoc`) are switched off.
- **Supabase's keys can't be fetched:** the request gets a 503, "Can't check the sign-in right now. Try again.", not a 401, because a 401 signs the person out in the browser.
- **Supabase's keys are kept for 5 minutes,** as a whole set. Single keys are never kept on their own, so a key Supabase withdraws, such as one that leaked, is refused within 5 minutes of the next request, without a restart.
- **In the browser,** each request belongs to the session it was sent for. Its answer is dropped if that session has ended by the time it arrives: no message, no cached data and no sign-out from it reaches whoever is signed in now. A request is never sent without a token while someone is signed in. If the token has run out and Supabase can't renew it for now, the request isn't sent and fails like a server error, "Can't check the sign-in right now. Try again.", and loading tries again. The tabs of one browser share the session: signing in or out in one moves the others too.
- **People table:** each signed-in request saves the person's id, email and display name in `users`, if they've changed. Records point to `users`, so names show even though the backend can't list Supabase's people.
- **Test mode:** with `ACCOUNTABLE_TEST=1`, the backend accepts tokens signed with a fixed test key kept in the repository, instead of Supabase's, and `GET /api/config` tells the frontend to use a test sign-in for made-up people. Nothing in test mode talks to Supabase. Test mode refuses to start unless `DATABASE_URL` is a SQLite file, so it can never run against the team's data. `render.yaml` never sets it.
- **Settings errors** name the missing or wrong setting, never a setting's value, so the database password in `DATABASE_URL` never shows in the startup or seed output.

## Libraries

| Need | Library |
|---|---|
| Pages and links | React Router |
| Server data, caching and instant updates | TanStack Query |
| Tables (search, sort) | TanStack Table |
| Charts | Recharts |
| Drag and drop, including the keyboard | dnd-kit |
| Forms and validation | React Hook Form with Zod |
| Dialogs, menus, select boxes and popovers | Radix UI primitives |
| Icons | lucide-react |
| Messages | Sonner |
| Dates | date-fns |
| Fonts, served with the app | Fontsource |
| Styling | CSS Modules, with the color tokens for both modes as CSS variables in one file |
| Backend | FastAPI, Pydantic, pydantic-settings, SQLAlchemy Core, Uvicorn |
| Sign-in in the browser | `@supabase/auth-js`, only the sign-in part of Supabase's client: it keeps the session and renews it |
| Postgres driver | psycopg 3 (`psycopg[binary]`) |
| Token checks | PyJWT, which also fetches Supabase's public signing keys and keeps them for 5 minutes |
| Migrations | Alembic, run from the app as it starts |
| Running both servers | concurrently |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test |

## Data model

| Table | Columns |
|---|---|
| `users` | id (Supabase's user id), email, name (empty when there's no display name), updated_at |
| `organizations` | id, name, website, industry, notes, created_at, created_by, updated_at, updated_by |
| `contacts` | id, name, email, phone, job_title, organization_id (set to empty if the organization is deleted), status, created_at, created_by, updated_at, updated_by |
| `deals` | id, name, organization_id (set to empty), main_contact_id (set to empty), stage, value, probability, close_date, position, created_at, created_by, updated_at, updated_by |
| `activities` | id, type, description, occurred_at, follow_up_date, follow_up_done, contact_id or deal_id (exactly one), created_at, created_by, updated_at, updated_by |
| `stage_changes` | id, deal_id, from_stage, to_stage, changed_at, changed_by |
| `changes` | id, record_type (organization, contact or deal), record_id, changed_at, changed_by, fields (the names of the fields a save changed, comma-separated, in the form's order) |

- **Who:** `created_by`, `updated_by` and `changed_by` link to `users`. They're empty only in data from before people were recorded. People are never deleted from `users`. The sample data's made-up teammates are rows there too, and nowhere in Supabase Auth.
- **History:** a record's adding is in the record itself, and each save that changed it is a row in `changes`. The rules modules keep the row in the same transaction as the save, and delete a record's rows with it. A save that changes no value writes nothing.
- **Deletes:** foreign keys are enforced on Postgres and switched on in SQLite. The rules module also does each delete step in one transaction, so the counts in the confirmation are exactly what happens.
- **Indexes:** on every link column, and on `follow_up_date`.
- **Schema:** created and changed by migrations, which run when the app starts, on Postgres and on the tests' SQLite alike ([deployment.md](deployment.md#starting)).
- **Time:** times are stored in UTC and dates as plain dates.
- **Old database file:** `data/accountable.db` is no longer used. Its data isn't moved to Supabase.
- **Locked to the app:** on Postgres, the migrations switch on row level security for every table, with no policies. Supabase offers the public tables through its own Data API to anyone with the publishable key, which every browser has, so without this anyone could read or change the data around the app. The app's own connection owns the tables and isn't affected.

## API

All under `/api`, in JSON. Each call's rules are the ones in the area files. Every call except `/health` and `/config` needs a sign-in. Every organization, contact, deal and activity comes with `created_by` and `updated_by`, each `{id, name}`, or `null` in data from before people were recorded. Timeline stage changes carry who made them in `created_by`.

| Call | What it does |
|---|---|
| `GET /health` | "ok" once the app has started and can reach the database. For Render. No sign-in |
| `GET /config` | The Supabase address and publishable key, or that test mode is on. No sign-in |
| `GET /meta` | The stages with their usual probabilities, and today's date. The frontend takes today from here |
| `GET /organizations` | The list, with the number of contacts, open deals and open value |
| `GET /organizations/{id}` | One organization, with its contacts, deals and value won |
| `POST /organizations`, `PATCH /organizations/{id}` | Create, update |
| `GET /organizations/{id}/delete-preview` | What a delete would keep and remove, as counts |
| `DELETE /organizations/{id}` | Delete, following the rules in [records.md](records.md#deleting) |
| `GET /contacts` | The list. Takes `?status=` |
| `GET /contacts/{id}` | One contact, with their deals |
| `POST /contacts`, `PATCH /contacts/{id}`, `GET /contacts/{id}/delete-preview`, `DELETE /contacts/{id}` | As for organizations |
| `GET /contacts/{id}/timeline` | Their own activities and their deals' activities and stage changes, merged, newest first |
| `GET /deals` | The list, with each deal's organization, main contact, expected revenue, days late and "set by hand" flag |
| `GET /deals/{id}` | One deal |
| `POST /deals`, `PATCH /deals/{id}`, `GET /deals/{id}/delete-preview`, `DELETE /deals/{id}` | As for organizations. `PATCH` with a new stage returns the stage change's effects, for the message |
| `POST /deals/{id}/move` | Takes `{stage, index}`. Changes the stage, the position or both, and returns the effects |
| `GET /deals/{id}/timeline` | The deal's activities and stage changes, merged, newest first |
| `GET /organizations/{id}/history`, `GET /contacts/{id}/history`, `GET /deals/{id}/history` | The record's history, newest first: each save as `{action: "changed", at, by, fields}`, then `{action: "added", at, by, fields: []}` ([records.md](records.md#shared-record-rules)) |
| `GET /pipeline` | The board: six columns in order, each with its cards, count, value and expected revenue, and the summary |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | Log, edit, delete, mark a follow-up done |
| `GET /search?q=` | Up to 5 organizations, 5 contacts and 5 deals whose name contains `q`, each with what the result row shows ([search.md](search.md)) |
| `GET /dashboard?period=qtd\|ytd\|last_quarter\|last_year&follow_ups=week\|month\|quarter` | Everything the dashboard shows, in one call |
| `POST /test/reset` | Wipes the database and refills it. It exists only in test mode, which the end-to-end servers set |
| `POST /test/sign-in` | Takes `{email, password}` and returns `{access_token, user}` for one of three made-up people: Jane Park (`jane.park@example.com`), Sam Lee (`sam.lee@example.com`) and `alex.morgan@example.com`, who has no display name. The password is `test-password`. Anything else gets a 401, "Wrong email or password.". Only in test mode |

Dates are `YYYY-MM-DD`. Times are ISO 8601 in UTC, ending in `Z`. Stages, statuses and activity types are sent as lowercase keys (`new`, `lead`, `note`), and the frontend shows their names.

**Errors:**

- No sign-in, or one that has ended, returns a 401: `{"detail": "Not signed in"}`.
- A bad input returns a 422 with a message for each field: `{"errors": {"field": "message"}}`.
- An address under `/api` that doesn't exist returns a 404, never the frontend's page.
- An unknown id returns a 404: `{"detail": "Deal not found"}`.
- Any other server error returns a 500 as JSON.
