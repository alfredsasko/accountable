# Status

## MVP (branch `mvp`)

- **Plan: done.** `docs/intent.md` updated after an interview. Added: stage probabilities, the rule for deleting linked records, timeline sharing, what happens on Won/Lost, required fields, dashboard period and follow-up pickers, sample data size, date format, Chrome only, and who does the final check.
- **Design: spec done.** `docs/spec.md` has the requirements and the design. All eight concerns at the top were agreed as recommended.
- **Design: mockups made.** Three mockups of the dashboard and pipeline are in `docs/mockups/`, each an HTML file with two screenshots beside it. They share their sample data in `mock.js`.
- **Design: look chosen.** The sidebar and Pipeline come from mockup 3 and the Dashboard from mockup 1. They're combined in `docs/mockups/4-chosen.html`, the reference for the build. `docs/spec.md` sections 2.2, 2.3 and 5 describe the design.
- Google Chrome 158 is installed in WSL for the end-to-end tests (concern 9 in the spec).
- **Build: plan written.** `docs/plan.md` has the files that change, nine phases of work, the risks and the tests. Section 2.1 settles details the spec left open, such as the test date, ports, API fields and message wording. Section 5 maps every spec item to the phase that builds it and the test that proves it.
- **Build: code layout set.** Section 1.6 of the plan groups the backend by business area (`backend/app/<area>/` with a router, schemas and a service) and the frontend by feature (`frontend/src/features/<feature>/`), with unit, integration and end-to-end tests kept apart. Spec 3.1 now says the rules live in the service layer, and spec 3.2 adds pydantic-settings.
- **Build: phase 1 done.** The skeleton and the three commands work: `npm run dev` starts FastAPI on 8000 and Vite on 5173, `/api/meta` answers through Vite, and Ctrl+C stops both. `npm test` runs pytest, Vitest and Playwright (in Chrome), with one test of each.
- **Build: phase 2 done.** The database and the five business areas (organizations, contacts, deals, activities, dashboard) work through the API, with every rule from spec 1.3 and 1.4. `change_stage()` in `backend/app/deals/service.py` is the only code that changes a stage. 103 backend tests pass: unit tests for stages and periods, and integration tests for each area.
- **Build: phase 3 done.** Sample data: 25 organizations, 80 contacts, 140 deals and 350 activities, counted back from today, with a fixed seed. A new database fills itself on first start, and `npm run seed` wipes and refills it. `test_seed.py` checks the promises in spec 1.6 on eight awkward dates. Every GET call answers in under 10 ms with the sample data.
- **Build: phase 4 done.** The frontend foundation: the brand tokens and fonts (served locally), the 84px icon rail from mockup 4, a route and empty page for each section, the API wrapper, formatting helpers, shared components (dialog, select, segmented control, skeletons) and messages at the bottom right. The no-server banner shows as soon as a call can't reach the API and clears itself once it's back.
- **Build: phase 5 done.** Organizations, Contacts and Deals tables, on TanStack Table: search (kept in the address as `?q=`), sorting with arrows, counts such as "12 of 60 contacts", sticky headings, and edit and delete on each row. Forms in dialogs (React Hook Form with Zod), with the server's field errors under the fields. The contacts status filter, the deal form's contact picker (the organization's contacts first) and stage defaults, and delete confirmations with the real counts. `tables.spec.ts` covers spec 1.5 end to end.
- **Build: phase 6 done.** The Pipeline: six stage-tinted columns with their totals, the summary panel with the split bar, compact cards (probability set by hand, Late badges, "No organization"), search that keeps the totals, and "+" in each column. Dragging uses dnd-kit with the mouse or the keyboard (Space, arrows, Space; Enter opens the deal). A card moves at once and goes back with a message if the save fails. `board.ts` holds the move, the totals and the index mapping as pure functions. `pipeline.spec.ts` drags with the mouse and the keyboard and passes three runs in a row.
- **Build: phase 7 done.** Organization, contact and deal pages with skeletons while they load. The deal page has the stage bar with Mark won and Mark lost. Timelines show activities and stage changes newest first, with "on deal: X" on contact timelines, follow-up checkboxes that tick and untick, and an edit and delete menu on activities. The Log activity box starts as a Note at the current time. `records.spec.ts` covers spec 1.3's timeline rules.
- **Build: phase 8 done.** The dashboard from mockup 4: the greeting, the Won group with its period picker, three tiles, the Revenue won line (Recharts, a flat Sea Green tint and a labeled end point) and the Deals won bars, the Open today tiles and the funnel, follow-ups with their range picker (ticking one marks it done), and the 10 latest entries in recent activity. `dashboard.spec.ts` works out the figures itself from the deals for each period and compares them with the screen.
- **Build: phase 9 done.** `app.spec.ts` checks every screen at 1440×900 and 1280×800 (screenshots in `test-results/screens/`), no sideways scroll at 1280, content within a second, no requests leaving the computer, Escape and the keyboard in dialogs, and the no-server banner. The agent's own pass with `npm run dev` at the real date went through every section and action and found two bugs, both fixed with tests: deleting a record from its own page logged two 404s, and a background refetch could reset an open edit form. `npm test` passes in a fresh copy after `npm install`: 206 backend tests, 63 Vitest tests and 36 end-to-end tests.
- **Next: Test stage.** Compare the screens with mockup 4, then the user's own pass in Chrome and sign-off (success criterion 8).

## How to run it

**One-time setup:** install Node.js (24 or later) and [uv](https://docs.astral.sh/uv/), then run `npm install` in this folder. uv installs Python 3.12 and the backend's packages by itself the first time.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API (port 8000) and the app (port 5173), and opens the dashboard in the browser. If no browser opens, go to http://localhost:5173. Ctrl+C stops both |
| `npm run seed` | Wipes `data/accountable.db` and refills it with fresh sample data. A new database fills itself on first start |
| `npm test` | Runs pytest, then Vitest, then Playwright in Google Chrome. The end-to-end tests start their own servers on ports 8010 and 5183, with their own database (`data/e2e.db`), so they don't touch your data and can run while `npm run dev` is running |

**Known points for the Test stage:**
- Date pickers in forms are Chrome's own, so they show dates in the browser's language format (such as 11/19/2026), while everything else shows 2026-11-19.
- Sample data made just after midnight puts today's events at 00:00, because nothing can be later than now.

