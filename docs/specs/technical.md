# Spec: Technical design

Part of the [Accountable spec](../spec.md). How the app fits together, the libraries, the data model and the API. Setup, commands, hooks and tests are in [development.md](development.md).

## How it fits together

```
Chrome  --  React app (Vite, port 5173)  --/api-->  FastAPI (port 8000)  --  SQLAlchemy Core  --  SQLite file
```

- **Running both:** `npm run dev` starts both servers together with `concurrently`. Vite passes `/api` requests on to FastAPI. Both use fixed ports and stop with an error if a port is taken, rather than move to another.
- **Local only:** the API answers only to `localhost` and `127.0.0.1`. Requests under any other host name are refused, which blocks a web page from reading the data through DNS rebinding.
- **Where the rules live:** every business rule in the area files (the rules in [deals.md](deals.md), [activities.md](activities.md) and [records.md](records.md), and the figures in [dashboard.md](dashboard.md)) is in the backend's service layer, with one service for each area: organizations, contacts, deals, activities and the dashboard. Routes only call their own area's service, and never change the data themselves.
- **One stage function:** a deal's stage only changes through one function in the deals service. The board, the deal page and the edit form all use it, so they behave the same way.
- **One request at a time:** the database handles one request at a time, and each change is committed before its answer is sent, so a refresh right after a save always sees the change.
- **What the frontend works out:** only formatting and the board's instant totals, using the same formula as the backend. The server's numbers replace them once the save finishes.
- **Server-only figures:** the API returns each deal's expected revenue, days late and "set by hand" flag ready-made, so there's one source of truth.
- **Light or dark mode:** a frontend-only setting, kept in the browser's local storage. The backend and the database don't know about it. A small script in `index.html` reads it and sets the mode on the page before anything draws. The color tokens are CSS variables in one file, with one set for each mode, and the charts read their colors from the same variables.
- **Clock:** only one backend module reads the time. Today is the computer's local date. Tests can fix the clock with an environment variable.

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
| Fonts, served offline | Fontsource |
| Styling | CSS Modules, with the color tokens for both modes as CSS variables in one file |
| Backend | FastAPI, Pydantic, pydantic-settings, SQLAlchemy Core, Uvicorn |
| Running both servers | concurrently |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test |

## Data model

| Table | Columns |
|---|---|
| `organizations` | id, name, website, industry, notes, created_at, updated_at |
| `contacts` | id, name, email, phone, job_title, organization_id (set to empty if the organization is deleted), status, created_at, updated_at |
| `deals` | id, name, organization_id (set to empty), main_contact_id (set to empty), stage, value, probability, close_date, position, created_at, updated_at |
| `activities` | id, type, description, occurred_at, follow_up_date, follow_up_done, contact_id or deal_id (exactly one), created_at, updated_at |
| `stage_changes` | id, deal_id, from_stage, to_stage, changed_at |

- **Deletes:** SQLite's foreign keys are switched on. The rules module also does each delete step in one transaction, so the counts in the confirmation are exactly what happens.
- **Indexes:** on every link column, and on `follow_up_date`.
- **Schema:** the tables are created on startup if they're missing. There's no migration tool yet.
- **Time:** times are stored in UTC and dates as plain dates.
- **Database file:** `data/accountable.db`, which git ignores.

## API

All under `/api`, in JSON. Each call's rules are the ones in the area files.

| Call | What it does |
|---|---|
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
| `GET /pipeline` | The board: six columns in order, each with its cards, count, value and expected revenue, and the summary |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | Log, edit, delete, mark a follow-up done |
| `GET /dashboard?period=qtd\|ytd\|last_quarter\|last_year&follow_ups=week\|month\|quarter` | Everything the dashboard shows, in one call |
| `POST /test/reset` | Wipes the database and refills it. It exists only when `ACCOUNTABLE_TEST=1`, which the end-to-end servers set |

Dates are `YYYY-MM-DD`. Times are ISO 8601 in UTC, ending in `Z`. Stages, statuses and activity types are sent as lowercase keys (`new`, `lead`, `note`), and the frontend shows their names.

**Errors:**

- A bad input returns a 422 with a message for each field: `{"errors": {"field": "message"}}`.
- An unknown id returns a 404: `{"detail": "Deal not found"}`.
- Any other server error returns a 500 as JSON.
