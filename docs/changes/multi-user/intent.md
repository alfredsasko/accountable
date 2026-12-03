# Intent: sign-in, search and a user menu

## Problem

Accountable runs on one computer for one person. A team can't share it, nobody signs in, and there's no quick way to find a record.

## Proposed outcome

A small team shares one Accountable on the web. Everyone signs in and works on the same organizations, contacts and deals, and each record shows who added it. A search box in the top bar finds any organization, contact or deal. A menu under your initials holds the theme, light, dark or system, and signing out.

## Constraints

- The data lives in Postgres on Supabase, still through SQLAlchemy Core. The tests keep their own SQLite databases.
- Sign-in uses Supabase Auth with an email and password. The browser holds only the publishable key. The backend checks the token on every request and takes the user from it, never from the request.
- There's no sign-up page. People are added in Supabase's dashboard.
- The settings live in .env as DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
- Each organization, contact, deal and activity records who added it and who last changed it.
- The end-to-end tests and ui-check sign in without anyone's real password and never touch Supabase. CI needs no secrets.
- Search ignores case and works the same on SQLite and Postgres.
- The theme moves from the dark mode button into the menu. System follows the device's setting.
- Accountable now needs an internet connection, for Supabase. The tests still run without one.
- The app deploys to Render's free plan as one web service: FastAPI serves the built frontend and the API, migrations run when it starts, and it answers at its onrender.com address. A render.yaml describes it, with the Supabase settings entered in Render, not written in the file.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **Names:** "who added it" and the menu's initials use the display name set on the user in Supabase's dashboard, or the email if there isn't one. Initials come from the name, or from the part of the email before the @. Sample records are added and changed by made-up teammates, who exist only in the app and can't sign in (changed at the hand check; first "Sample data").
- **Local development:** `npm run dev` runs on this computer in test mode, with local sample data and the test sign-in, and never touches Supabase. `npm run dev:supabase` signs in against the same Supabase that Render uses (changed at the hand check; first `npm run dev` was the Supabase one). The three test people also have Supabase accounts, whose password is kept out of the public repository. `npm run seed` fills Supabase only when it's empty and refuses to wipe it, so it can't erase the team's data.
- **Search:** a thin top bar above every page's header row, with search on the left and the initials menu on the right. Results drop down as you type, grouped under Organizations, Contacts and Deals, up to 5 each. Arrow keys and Enter open one, and `/` focuses the box.

## Not in this change

- Roles and permissions: everyone can do everything.
- Moving the data in the local SQLite file to Supabase. Supabase starts with the sample data.
- Signing in with Google, magic links or a password reset.

## Success criteria

1. npm run check passes and never touches Supabase, with or without the settings in .env.
2. Signed out, every page shows the sign-in screen and every API route refuses. Signed in, everything works as before.
3. Every record and activity shows who added it, and every organization, contact and deal shows who changed it, in a history of its changes (widened at the hand check).
4. Search finds an organization, a contact and a deal by part of a name, in any case.
5. The menu's theme choice is remembered, and System follows the device's setting.
6. The built app runs on this computer the way Render runs it, signed in against Supabase.
