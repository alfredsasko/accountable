# Spec: Deployment

Part of the [Accountable spec](../spec.md). Where Accountable runs for the team, its settings, and how it starts. How the parts fit together is in [technical.md](technical.md). Running it on your own computer is in [development.md](development.md).

## Where it runs

- **The app:** one web service on Render's free plan, at its `onrender.com` address. It serves both the built frontend and the API.
- **The data and the sign-in:** one Supabase project. Its Postgres database holds the data, and Supabase Auth holds the people and their passwords.
- **Region:** the Render service and the Supabase project are in the same region, so each request to the database is quick.
- **Internet:** Accountable needs it, for both. The tests don't ([development.md](development.md#tests)).

## render.yaml

`render.yaml` at the root of the repository describes the service:

- **Build:** install the frontend and backend packages, then build the frontend.
- **Start:** run the database migrations, then start the API server, which also serves the built frontend.
- **Health check:** `GET /api/health`.
- **Settings:** names only. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render's dashboard and never written in the file.

## Settings

| Setting | What it is | Where it's set |
|---|---|---|
| `DATABASE_URL` | Supabase's Postgres connection string | `.env` locally, Render's dashboard |
| `SUPABASE_URL` | The Supabase project's address | `.env` locally, Render's dashboard |
| `SUPABASE_PUBLISHABLE_KEY` | The key the browser uses to sign in. Safe to show in the browser | `.env` locally, Render's dashboard |

`.env.example` lists the three settings with empty values. `.env` is git-ignored. No secret is in the repository or in CI.

## Starting

- **Migrations** run each time the app starts, before it answers. If one fails, the app doesn't start.
- **Missing settings:** the app stops at once and names the missing settings.
- **Sample data** is never added on start. An empty Supabase stays empty until someone runs `npm run seed` ([sample-data.md](sample-data.md#reset)).

## Render's free plan

- **Sleeping:** the service sleeps after 15 minutes with no visits. The next visit wakes it, which takes up to about a minute, and the page loads once it's awake.
