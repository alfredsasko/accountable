# Spec: Deployment

Part of the [Accountable spec](../spec.md). Where Accountable runs for the team, its settings, and how it starts. How the parts fit together is in [technical.md](technical.md). Running it on your own computer is in [development.md](development.md).

## Where it runs

- **The app:** one web service on Render's free plan, at its `onrender.com` address. It serves both the built frontend and the API.
- **The data and the sign-in:** one Supabase project. Its Postgres database holds the data, and Supabase Auth holds the people and their passwords.
- **Region:** the Render service and the Supabase project are in the same region, so each request to the database is quick.
- **Internet:** Accountable needs it, for both. The tests don't ([development.md](development.md#tests)).

## render.yaml

`render.yaml` at the root of the repository describes the service:

- **Build:** install uv, then the backend packages with it, then the frontend packages, then build the frontend. Python's version comes from `.python-version`, Node's from the file.
- **Start:** start the API server on Render's port. It runs the database migrations before it answers, and also serves the built frontend.
- **Health check:** `GET /api/health`.
- **Settings:** names only. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render's dashboard and never written in the file.

## Settings

| Setting | What it is | Where it's set |
|---|---|---|
| `DATABASE_URL` | Supabase's Postgres connection string | `.env` locally, Render's dashboard |
| `SUPABASE_URL` | The Supabase project's address | `.env` locally, Render's dashboard |
| `SUPABASE_PUBLISHABLE_KEY` | The key the browser uses to sign in. Safe to show in the browser | `.env` locally, Render's dashboard |

`DATABASE_URL` is Supabase's "Session pooler" string: the direct address is IPv6 only, which Render can't reach.

`.env.example` lists the three settings with empty values. It also lists `SUPABASE_TEST_PASSWORD`, the test accounts' password, with a note to ask the repository's owner for it ([development.md](development.md#signing-in)). The app doesn't read that one, and Render doesn't need it. `.env` is git-ignored. No secret is in the repository or in CI. Where both have a setting, `.env` wins over the environment. Render has no `.env`, so it uses its dashboard's settings.

## Supabase project settings

Set in Supabase's dashboard. The app can't set them, and relies on them.

| Setting | Value | Why |
|---|---|---|
| Allow new users to sign up | Off | The app takes anyone with a token from this project as a teammate. Every browser gets the publishable key from `GET /api/config`, so with sign-ups on, anyone could make an account and see all the data |
| Anonymous sign-ins | Off | An anonymous sign-in also gets a token the app would take |
| Email provider | On | People sign in with an email and a password |
| JWT signing keys | Asymmetric (ES256), not the legacy shared secret | The backend accepts only ES256 or RS256 tokens, checked against the project's public keys |
| Leaked password protection | Off | Only on Supabase's Pro plan. People are added in the dashboard by a teammate, who sets their password |

`npm run check:supabase` checks the first two from Supabase's public auth settings ([development.md](development.md#setup-and-commands)).

## Starting

- **Migrations** run each time the app starts, before it answers. If one fails, the app doesn't start.
- **Missing settings:** the app stops at once and names the missing settings.
- **A database it can't reach,** such as a wrong password in `DATABASE_URL`: the app and `npm run seed` stop with one message giving the database's reason and what to check, instead of a long error. A wrong address gives up after 10 seconds.
- **Row level security** is switched on for every table by the migration that adds it, so Supabase's Data API can't reach the data with the publishable key ([technical.md](technical.md#data-model)).
- **Sample data** is never added on start. An empty Supabase stays empty until someone runs `npm run seed` ([sample-data.md](sample-data.md#reset)).

## Render's free plan

- **Sleeping:** the service sleeps after 15 minutes with no visits. The next visit wakes it, which takes up to about a minute, and the page loads once it's awake.
