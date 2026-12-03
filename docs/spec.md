# Spec: Accountable

This spec describes the whole product as it stands today. Read this summary first, then only the area files in `docs/specs/` that the current change touches. Each change to the product has its own folder in `docs/changes/` with its intent and plan.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a sales CRM for a small team, on the web. Everyone signs in and works on the same organizations, contacts, deals and activities, and each record shows who added it, who last changed it and its history of changes. A pipeline board and a dashboard show how sales are going, and a search box in the top bar finds any record. It should feel sharp, modern and professional, and be a pleasure to use.

It's built to grow into a wider business system later. Today it covers sales only. [Not in the product](#not-in-the-product) lists what's left out.

## Areas

Each area file holds the detail for one part of the product. Rules shared by several areas live once, in the shared file, and the area files point to it.

| File | What it covers |
|---|---|
| [specs/app.md](specs/app.md) | Who and where, formats and quality, the app shell (sidebar, top bar), messages, empty states, loading, refreshing, others' changes, the no-server banner |
| [specs/accounts.md](specs/accounts.md) | People, names and initials, the sign-in screen, staying signed in, the user menu, the theme (light, dark or system), signing out |
| [specs/search.md](specs/search.md) | The search box in the top bar: what it finds, its results and the keyboard |
| [specs/design.md](specs/design.md) | The brand applied: fonts, color tokens in both modes, stage and status colors, charts, shapes and spacing, the never-do list, tone, the visual reference (mockups) |
| [specs/records.md](specs/records.md) | What the records share: created and updated times, who added and last changed them, refused links, the Organizations, Contacts and Deals tables, add and edit forms, deleting and its confirmations |
| [specs/organizations.md](specs/organizations.md) | The organization record and its page |
| [specs/contacts.md](specs/contacts.md) | The contact record and its page |
| [specs/deals.md](specs/deals.md) | The deal and stage change records, stages and probability, late deals, the deal page, the stage change messages |
| [specs/pipeline.md](specs/pipeline.md) | The Pipeline board: summary, columns, cards, drag and drop |
| [specs/activities.md](specs/activities.md) | The activity record, timelines, follow-ups, the Log activity box |
| [specs/dashboard.md](specs/dashboard.md) | The dashboard figures and periods, and the dashboard screen |
| [specs/sample-data.md](specs/sample-data.md) | The sample data, and how it fills an empty database |
| [specs/technical.md](specs/technical.md) | How it fits together, signing in and test mode, libraries, the data model, the API |
| [specs/deployment.md](specs/deployment.md) | Render and Supabase, `render.yaml`, the settings, migrations on start |
| [specs/development.md](specs/development.md) | Setup, commands, hooks, subagents and tests |

## Not in the product

Left out of the product today:

- Roles and permissions. Everyone can do everything.
- Signing up in the app, signing in with Google or a magic link, and resetting a password. People are added in Supabase's dashboard.
- What a save changed a field from and to. A record's history names the fields each save changed, not their values. Activities have no history: they keep who added them and who last changed them.
- Live updates while a page is open. Others' changes show when the page fetches its data again.
- A layout for phones.
- AI features.
- Email, calendar and phone integrations, and importing or exporting data.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Moving the data in the old local SQLite file to Supabase.

Also left out, and easy to add later:

- Comparisons with the previous period on the dashboard, such as "+12% vs last quarter".
- Pagination, saved filters, and a stage filter on Deals. Search already matches stage names.
- Undo after a delete, bulk edit and bulk delete.
- Searching by anything but a name, such as an email or a phone number, in the top bar's search.
- Editing the stages' usual probabilities.
- A timeline for organizations.

## Old section numbers

Before the split, this spec was one file with numbered sections. Code comments, `docs/STATUS.md` and older change folders still cite them, such as "spec 2.4". They now live here:

| Old section | Now in |
|---|---|
| 1.1 Who and where | [app.md](specs/app.md#who-and-where) |
| 1.2 Records | [organizations.md](specs/organizations.md), [contacts.md](specs/contacts.md), [deals.md](specs/deals.md), [activities.md](specs/activities.md), and the shared rules in [records.md](specs/records.md#shared-record-rules) |
| 1.3 Rules | Stages, probability and late deals in [deals.md](specs/deals.md), timelines and follow-ups in [activities.md](specs/activities.md), deleting in [records.md](specs/records.md#deleting) |
| 1.4 Dashboard figures | [dashboard.md](specs/dashboard.md#dashboard-figures) |
| 1.5 Tables | [records.md](specs/records.md#tables) |
| 1.6 Sample data | [sample-data.md](specs/sample-data.md) |
| 1.7 Formats and quality | [app.md](specs/app.md#formats-and-quality) |
| 2.1 Brand applied | [design.md](specs/design.md#brand-applied) |
| 2.2 App shell | [app.md](specs/app.md#app-shell) |
| 2.3 Screens | Each screen in its area file. Tables and forms in [records.md](specs/records.md), the Log activity box in [activities.md](specs/activities.md) |
| 2.4 Interactions and messages | [app.md](specs/app.md#messages-and-states), with drag and drop in [pipeline.md](specs/pipeline.md#drag-and-drop), stage changes in [deals.md](specs/deals.md#stage-change-messages), delete confirmations in [records.md](specs/records.md#deleting) |
| 3.1 to 3.4 Technical design | [technical.md](specs/technical.md) |
| 3.5 Setup and commands, 3.6 Tests | [development.md](specs/development.md) |
| 4 Not in the product | [Above](#not-in-the-product) |
| 5 Visual reference | [design.md](specs/design.md#visual-reference) |
