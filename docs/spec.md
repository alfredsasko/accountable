# Spec: Accountable

This spec describes the whole product as it stands today. Read it first. Each change to the product has its own folder in `docs/changes/` with its intent and plan.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a sales CRM for one person, running on their own computer. It keeps organizations, contacts, deals and activities in one place, with a pipeline board and a dashboard that show how sales are going. It should feel sharp, modern and professional, and be a pleasure to use.

It's built to grow into a wider business system later. Today it covers sales only. Section 4 lists what's left out.

---

## 1. Requirements

### 1.1 Who and where

- **User:** one salesperson, using Google Chrome on their own computer.
- **Screens:** laptop and desktop, designed at 1440×900 and working down to 1280×800.
- **Light and dark mode:** light by default. A toggle on every page switches to dark and back (section 2.2). The choice is remembered in this browser, not in the data, and the saved mode is in place before the page draws, so there's no light flash on load.
- **Runs locally:** no internet needed. Data lives in a SQLite file.
- **Saving:** every change saves as it's made, with no Save-all button. Changes survive a refresh and a restart.

### 1.2 Records

**Organization**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Website | text | Optional. Shown as a link, with `https://` added if it's missing |
| Industry | text | Optional. Suggests industries already in use |
| Notes | long text | Optional |

**Contact**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required. One field for the full name |
| Email | text | Optional. Must look like an email address |
| Phone | text | Optional. Any format |
| Job title | text | Optional |
| Organization | link | Optional. A lead can exist without one |
| Status | Lead, Qualified or Customer | Required. New contacts start as Lead |

**Deal**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Organization | link | Required. Left empty only when the organization is deleted (see 1.3) |
| Main contact | link | Optional. The picker lists the organization's contacts first, then everyone else |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | Required. New deals start at New, or at the stage of the column they're added in |
| Value | whole US dollars, 0 or more | Required |
| Probability | whole percent, 0 to 100 | Comes from the stage and can be changed on open deals. Fixed at 100% for Won and 0% for Lost |
| Close date | date | Optional while open: the expected date. Once the deal is won or lost, the actual date, and it's required |
| Position | number | The deal's place in its pipeline column. Not shown |

**Activity**

| Field | Type | Rules |
|---|---|---|
| Type | Note, Call or Email | Required. Starts as Note |
| Description | long text | Required |
| Related to | one contact or one deal | Set by where the activity is logged. Never both, never neither |
| When | date and time | Required. Starts as now |
| Follow-up date | date | Optional |
| Done | yes or no | Only applies when there's a follow-up date. Taking the follow-up date away also clears Done |

**Stage change.** The app records one each time a deal changes stage: the deal, the old stage, the new stage and when. Stage changes can't be edited.

Organizations, contacts, deals and activities keep the time they were created and last updated.

A record that links to something that doesn't exist, such as an organization that was never created, is refused.

### 1.3 Rules

**Stages and probability**

- Usual probabilities: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. These are fixed.
- A deal can change stage on the board, on its own page or in the edit form. Whichever way it happens, the app does the same four things:
  1. It sets the probability to the new stage's usual one.
  2. It records a stage change, which appears as "Moved from Proposal to Negotiation".
  3. If the new stage is Won or Lost, it sets the close date to today.
  4. If the new stage is Won and the deal has a main contact who isn't a customer yet, it makes them a customer.
- **In the edit form,** changing the stage fills in the new stage's probability. The user can still change it before saving, and what they save is what's kept.
- **A probability set by hand** is kept through edits and moves within a column, and replaced at the next stage change. When a deal's probability differs from its stage's usual one, it shows "Set by hand".
- **Moving a card within its column** changes only its position. No stage change is recorded.
- **A deal created at Won or Lost:**
  - Its close date is today if none is entered.
  - At Won, its main contact becomes a customer.
  - Creating a deal doesn't record a stage change.
- **Reopening a won or lost deal,** by moving it back to an open stage:
  - its close date stays as it is, and can be edited
  - its contact stays a customer
  - the move is recorded like any other, and the deal takes the new stage's usual probability
- **A won or lost deal always has a close date.** Saving one without a date is refused, so it can't drop out of the Won or Lost figures.
- **A deal with no organization:** when its organization is deleted, the deal stays and shows "No organization". The next time it's edited, the form asks for one.

**Late deals.** A deal is late when it's open (New to Negotiation) and its close date is before today. It shows "Late" and the number of days in the Deals table, on its card and on its page. A deal with no close date is never late.

**Timelines** (newest first; ties are broken by id, so the order never changes between loads)

- **A deal's timeline:** its activities and stage changes.
- **A contact's timeline:** their own activities, plus the activities and stage changes of every deal they're the main contact on. Each deal entry is labeled with the deal's name.
- **Main contact changes:** a deal's history moves with it. Its entries show on the new main contact's timeline and no longer on the old one.
- **Organizations** have no timeline. Their page lists their contacts and deals.

**Follow-ups**

- An activity with a follow-up date that isn't done is an open follow-up.
- It's overdue when its date is before today. A follow-up due today counts as upcoming and shows "Today".
- It can be marked done on the dashboard or on a timeline, and marked not done again on the timeline. Marking one done needs a follow-up date.

**Deleting**

| Deleting | Kept, but unlinked | Deleted with it |
|---|---|---|
| Organization | Its contacts and deals, which are left with no organization | Nothing else |
| Contact | The deals they're the main contact on, which are left with no main contact | Their own activities. Their deals' activities stay |
| Deal | Its organization and main contact | Its activities and stage changes |
| Activity | Nothing | Nothing else |

The confirmation gives the real counts (section 2.4). A delete can't be undone.

### 1.4 Dashboard figures

**"Today"** is the computer's date. Fiscal years and quarters are calendar years and quarters.

**Periods**

| Period | From | To |
|---|---|---|
| Quarter to date (the default) | First day of this quarter | Today |
| Year to date | January 1 | Today |
| Last quarter | First day of last quarter | Last day of last quarter |
| Last year | January 1 last year | December 31 last year |

**Won figures** follow the period picker:

| Figure | How it's worked out |
|---|---|
| Revenue won | Total value of Won deals whose close date is in the period |
| Deals won | How many of those deals there are |
| Win rate | Deals won ÷ deals won or lost with a close date in the period, as a whole percent, half up. Shows "–" when there are none |
| Revenue won chart (line) | Running total through the period. One point a week for quarters, one a month for years. In a to-date period the line stops at today, but the axis runs to the end of the period, so you can see how far through it you are |
| Deals won chart (bars) | Deals won in each week or month |

Weeks run Monday to Sunday. The first and last weeks of a period are cut off at the period's edges. Each week is labeled with its first day, such as `11-16`. Each month is labeled `2026-01`.

**Open figures** always show what's open today:

| Figure | How it's worked out |
|---|---|
| Open pipeline | Total value of open deals, and how many there are |
| Expected revenue | Sum of value × probability across open deals, rounded to whole dollars once, at the end. Rounding is half up |
| Funnel | For each open stage: its value, deal count and expected revenue |

**Recent activity** shows the 10 latest activities and stage changes up to now, across all records, newest first.

**Follow-ups** shows every overdue follow-up first, then the upcoming ones up to the end of the range the follow-up picker sets: this week (to Sunday), this month or this quarter. Both groups are sorted by date.

### 1.5 Tables

Organizations, Contacts and Deals all behave the same way:

- **Search:** filters as you type, ignores case, and matches the text of any column shown. Typing "proposal" finds deals at Proposal. The search is kept in the address as `?q=`.
- **Sort:** click a heading to sort by it. The first click sorts ascending, for numbers too. Click again to reverse. An arrow shows the direction.
- **Count:** the table shows how many rows there are, such as "60 contacts", or "12 of 60 contacts" while filtered.
- **Add:** a "New organization", "New contact" or "New deal" button.
- **Edit and delete:** buttons on every row. Clicking anywhere else on the row opens the record.
- **One page:** all rows are on one page, and the headings stay in view while scrolling. There's no pagination.

| Table | Columns | Starts sorted by |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, A to Z |
| Contacts | Name, Status, Organization, Job title, Email, Phone | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Close date, soonest first, with undated deals last |

Contacts also have a status filter: All, Lead, Qualified or Customer, each with its count. It works together with the search.

### 1.6 Sample data

Accountable comes with sample data, so every screen has figures the first time it starts.

- **Dates:** from January 1 of last year, or from 15 months back if that's earlier, up to today. Every date counts back from the day the data is created.
- **Size:** 25 organizations in several industries, with 2 to 4 contacts each, plus 5 contacts with no organization (80 contacts in all). 140 deals (about 40 open, 70 won and 30 lost) and 350 activities.
- **Wins:** rise over time, to about one a week in recent quarters. Most weeks of this quarter and every month of last year have wins. Quarter to date always has at least one win, even on the first day of a quarter.
- **Every case appears:**
  - every contact status and every deal stage
  - a few open deals running late
  - a few probabilities set by hand
  - three open deals with no main contact
- **Consistent with the rules:** the main contact of every won deal is a customer.
- **History:** each deal has stage changes leading up to its current stage, so timelines and recent activity show moves.
- **Follow-ups:**
  - some overdue
  - at least one due today
  - some due later this week, later this month and later this quarter, wherever the calendar leaves room
  - some already done
- **Today's events:** events on today's date happen no later than ten minutes before the current hour, so nothing is in the future.
- **Names:** all companies and people are made up.
- **Repeatable:** the data is generated with a fixed random seed, so the same day always gives the same data, and tests can rely on it.
- **Reset:** `npm run seed` wipes the database and refills it. A new database fills itself the first time the app starts.

### 1.7 Formats and quality

- **Dates:** `2026-11-19`. Date and time: `2026-11-19 14:30`, on a 24-hour clock.
- **Money:** `$12,500`, in whole dollars. Chart axes may shorten it to `$150k`; everywhere else it's written out in full.
- **Percentages:** `25%`.
- **Errors:** none in Chrome's console on any screen. A warning counts as an error.
- **Speed:** every screen loads with the sample data in under a second on an ordinary laptop.
- **Keyboard:** forms and dialogs work from the keyboard. Escape closes a dialog. Cards can be moved with the keyboard as well as the mouse.
- **No server:** if the server isn't running, the page says so in plain words (section 2.4).

---

## 2. Design

### 2.1 Brand applied

The brand is set out in the `brand` skill (`.claude/skills/brand/`). This section records how it's applied here.

**Fonts.** The three brand fonts are installed as npm packages (Fontsource) and served with the app, so the app works offline and doesn't load fonts from Google.

| Font | Used for |
|---|---|
| Instrument Sans | All interface text |
| JetBrains Mono | Money, dates, percentages and counts, in tables, cards and figures |
| Instrument Serif | Sparingly: the dashboard greeting and empty-state messages |

**Colors**

Every color is a token, defined once for each mode. Light mode is the default.

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `#F0F4F5` | `#04232E` | Page background, and the fill of inputs |
| `panel` | `#FFFFFF` | `#011A22` | Panels, cards, dialogs, tables and messages |
| `ink` | Midnight `#073B4C` | Sea Mist `#CDD8DB` | Text and headings |
| `ink-muted` | `#4F6D77` | `#8FA7AE` | Labels and secondary text |
| `midnight` | `#073B4C` | same | The sidebar, tooltips, and text on bright fills |
| `sea-green` | `#06D6A0`, Midnight text | same | Main buttons, active navigation, the revenue chart tint |
| `sea-green-text` | `#05775A` | `#06D6A0` | Sea Green as text or links, and the revenue line |
| `marigold` | `#FFC145`, Midnight text | same | Qualified stage and status |
| `marigold-text` | `#8A5D00` | `#FFC145` | Marigold as text |
| `coral` | `#F78C6B`, Midnight text | same | Proposal stage |
| `coral-text` | `#B44A2A` | `#F78C6B` | Coral as text |
| `cerulean` | `#118AB2`, white text at 16px bold or larger | same | Negotiation stage |
| `cerulean-text` | `#0B6E8F` | `#5BBFE0` | Cerulean as text |
| `cerulean-fill` | `#0B6E8F`, white text | same | Cerulean behind small white text |
| `raspberry` | `#EF476F` | same | Alerts: Late, Overdue |
| `raspberry-text` | `#C42850` | `#F47A96` | Alert text |
| `raspberry-fill` | `#C42850`, white text | same | Delete buttons |
| `won` | Midnight `#073B4C`, white text | Sea Mist `#CDD8DB`, Midnight text | Won stage, the Deals won bars |
| `quiet` | Sea Mist `#CDD8DB`, Midnight text | `#3A5560`, Sea Mist text | Lost stage, Lead status, quiet fills |

- **Contrast:** text meets 4.5:1 in both modes, on the page and on panels. In dark mode the `-text` shades are lighter, so they still read on the dark page and panels. The weakest pair in dark mode is Sea Mist text on the `quiet` grey, at about 5.5:1.
- **Dark panels:** a very dark teal, a small step below the page, not black. Black stood out too sharply on the teal page. The step between page and panel is about 1.1:1 in both modes, so panels separate as gently in dark mode as white does on grey in light mode.
- **Fills don't change:** the colored fills and the text on them are the same in both modes. The two exceptions are `won` and `quiet`. Midnight would vanish on the dark page, so Won turns Sea Mist, and Lost and Lead move to a darker grey, so Won and Lost stay distinct.
- **Small white text:** Cerulean and Raspberry are too light behind it (below 4.5:1), so small text and buttons on those colors use the darker `-fill` shades.
- **The sidebar** stays Midnight in both modes.

**Stage colors.** The four open stages follow the brand's order for things side by side. Raspberry is kept for alerts, so it's never a stage color.

| Stage | Fill | Text |
|---|---|---|
| New | Sea Green | Midnight |
| Qualified | Marigold | Midnight |
| Proposal | Coral | Midnight |
| Negotiation | Cerulean | White |
| Won | `won`: Midnight, or Sea Mist in dark mode | White, or Midnight in dark mode |
| Lost | `quiet`: Sea Mist, or `#3A5560` in dark mode | Midnight, or Sea Mist in dark mode |

**Contact status colors.** Lead is `quiet`, Qualified is Marigold, Customer is Sea Green.

**Charts** follow the mode, tooltips included.

- **Revenue won:** a line in `sea-green-text`, 2.5px wide, over a flat Sea Green tint with no gradient.
- **Deals won:** bars in `won`: Midnight, or Sea Mist in dark mode.
- **Funnel:** stage colors.
- **Gridlines:** faint and horizontal only, pale grey on light and a faint Sea Mist on dark. Axis labels use `ink-muted`.

**Shapes and spacing**

- **Panels:** rounded (12px), with no outline and no shadow. White on the grey page, or dark teal on the dark page, is enough.
- **Cards:** 8px corners. A card lifts with a soft shadow only while it's dragged.
- **Buttons and inputs:** 8px corners. Inputs are filled with the `page` color with no border, and show a 2px Sea Green ring when focused.
- **Spacing:** a 4/8/12/16/24/32px scale.
- **Type sizes:**
  - page titles: 22px semibold. The dashboard has a greeting instead (section 2.3).
  - panel titles: 16px semibold
  - body: 14px. The Pipeline board uses 13px, so more cards fit.
  - small text: 12px
  - headline figures: 30px JetBrains Mono

**Never**

- Borders on one edge, such as a colored stripe on a card or panel, or a line along the top of the page.
- Row dividers in tables. Rows use a faint alternate tint and a hover tint instead.
- Gradient fills.
- Exclamation marks.

**Tone.** Short, plain labels: "New deal", "Log activity", "Mark won", "Mark lost", "Save", "Cancel", "Delete". Money always shows its `$`.

### 2.2 App shell

- **Sidebar:** a narrow icon rail, 84px wide, in Midnight. It's always this width and doesn't collapse or expand.
  - At the top is a 40px Sea Green square with a Midnight "A", standing for Accountable.
  - Each page is an icon with a short label under it, in Sea Mist: Dashboard, Pipeline, Deals, Contacts and Orgs. "Orgs" is short for Organizations, and the full name shows on hover and to screen readers.
  - The current page is a Sea Green rounded square with a Midnight icon and label.
  - **Mode toggle:** pinned to the bottom of the rail, apart from the page links, in the same icon-and-label style. In light mode it shows a moon and "Dark". In dark mode, a sun and "Light". Screen readers hear "Switch to dark mode" or "Switch to light mode". The whole app switches at once, without reloading.
- **Navigation order:** daily use, as above. Icons come from lucide.
- **Content:** 24px padding at the sides. Each page opens with a header row: the title on the left, its actions on the right. There's no top bar.

### 2.3 Screens

The layouts follow the chosen mockup, `docs/mockups/4-chosen.html` (section 5).

**Dashboard**

```
+----+-------------------------------------------------------------------------+
| A  | THURSDAY 2026-11-19                                                     |
|    | Good afternoon                                                          |
|[##]|                                                                         |
|Dash| WON     [Quarter to date|Year to date|Last quarter|Last year]           |
|    | +--------------+ +------------+ +------------+  +----------------------+ |
|Pipe| | Revenue won  | | Deals won  | | Win rate   |  | Follow-ups           | |
|    | | $291,500     | | 11         | | 69%        |  | [This week|Month|Q]  | |
|Deal| +--------------+ +------------+ +------------+  | ! OVERDUE . 3        | |
|    | +--------------------------------------------+  | [ ] Send the quote   | |
|Cont| | Revenue won: line, running total by week   |  |     Kiln monitoring  | |
|    | +--------------------------------------------+  | DUE BY SUNDAY . 5    | |
|Orgs| | Deals won: bars by week                    |  | [ ] Confirm start    | |
|    | +--------------------------------------------+  +----------------------+ |
|    | OPEN TODAY                   4 deals running late| Recent activity      | |
|    | +---------------------+ +---------------------+  |  (o) Talked through..| |
|    | | Open pipeline       | | Expected revenue    |  |  (>) Moved from ...  | |
|    | | $1,346,500 . 39     | | $470,300            |  |  ...                 | |
|    | +---------------------+ +---------------------+  |                      | |
|    | | Pipeline by stage: centered funnel bars    |  |                      | |
|    | +--------------------------------------------+  +----------------------+ |
+----+-------------------------------------------------------------------------+
```

- **Greeting:** the weekday and date in small JetBrains Mono capitals, then "Good morning", "Good afternoon" or "Good evening" in Instrument Serif, about 40px.
- **Two columns:** the figures and charts on the left. Follow-ups and recent activity on the right, about 400px wide.
- **Two groups on the left,** each under a small grey heading in capitals:
  - **Won** has the period picker on the right of its heading, so it's clear what the picker changes. Below it:
    - three tiles: Revenue won (with the dates the period covers), Deals won (with how many were lost), and Win rate
    - the Revenue won line chart, in its own panel
    - the Deals won bar chart, in its own panel
  - **Open today** has no picker. Its heading says how many deals are running late. Below it:
    - two tiles: Open pipeline (with the number of open deals) and Expected revenue ("Value × probability of close")
    - the funnel
- **Funnel:** a panel titled "Pipeline by stage". Each open stage has a row:
  - on the left: the stage name, its deal count and usual probability
  - in the middle: a centered bar in the stage color, as wide as the stage's share of the largest stage's value
  - on the right: the value, and the expected revenue under it
- **Follow-ups:** the picker sits under the panel title. Then two groups:
  - "Overdue", in `raspberry-text` with an alert icon, with each row showing a Raspberry-tinted chip such as "6 days"
  - "Due by Sunday", "Due by month end" or "Due by quarter end", following the picker, with each row showing its date, or "Today"
  - Each row has a checkbox, the description and the related contact or deal as a link. Rows alternate a faint tint. Ticking a follow-up marks it done, and it leaves the list.
- **Recent activity:** each row has a round icon for the type, the description or "Moved from X to Y", then the record as a link and the date and time. Stage changes have a Sea Green tinted icon.

**Pipeline**

```
+----+-------------------------------------------------------------------------+
| A  | Pipeline [39 open deals]                     [Search deals] [+ New deal]|
|    | +---------------------------------------------------------------------+ |
|Dash| | Open pipeline  Expected revenue  Running late  ======|=====|====|=== | |
|    | | $1,346,500     $470,300          4             New 32% Qualified 26% ..| |
|[##]| +---------------------------------------------------------------------+ |
|Pipe| +----------+ +----------+ +----------+ +-----------+ +--------+ +------+ |
|    | |(New) 14 +| |(Qual) 11 | |(Prop) 8  | |(Negot) 6  | |(Won) 11| |(Lost)| |
|Deal| |$432,000  | |$352,000  | |$339,500  | |$223,000   | |$291,500| |$104k | |
|    | |Exp $43,200 |...       | |...       | |...        | |This qtr| |      | |
|Cont| |+--------+| |          | |          | |           | |+------+| |      | |
|    | ||Name    || |          | |          | |           | ||Name  || |      | |
|Orgs| ||Org     || |          | |          | |           | ||$ date|| |      | |
|    | ||$ 10% date |          | |          | |           | |+------+| |      | |
|    | |+--------+| |          | |          | |           | |See all | |      | |
+----+-------------------------------------------------------------------------+
```

- **Header row:** the title, a chip with the number of open deals, a search box and the New deal button.
- **Search:** filters the cards by deal name, organization or contact as you type. The totals still count every deal, and a line under the summary says so: "Showing 5 of 50 deals. Totals include all of them."
- **Summary panel:** open pipeline, expected revenue and the number of deals running late. Beside them is a thin bar split by stage, with each open stage's share of the pipeline value under it, such as "New 32%".
- **Columns:**
  - six columns sharing the width, at least 150px each. Won and Lost are a little narrower than the open stages. If the screen is too narrow, the board scrolls sideways, and it scrolls on its own while a card is dragged near its edge.
  - each column is tinted with its stage color: New 13%, Qualified 17%, Proposal 15%, Negotiation 12%, and Midnight at 8% for Won and 5% for Lost. In dark mode, Won is Sea Mist at 8% and Lost is the `quiet` grey at 30%. This is a fill, never a border.
  - each column scrolls on its own, so the board always fits the window.
- **Won and Lost show this quarter only,** so the board doesn't fill with every deal ever closed. Each has a "See all in Deals" link. Their column totals cover this quarter too, and say so: "This quarter". The board's summary and the open columns' totals count open deals only.
- **Column headers:** the stage as a filled pill, the deal count, a "+" button, the total value, and the expected revenue.
- **Adding:** the "+" opens the New deal form at that stage. The new card goes to the top of the column. A deal added at Won or Lost with a close date outside this quarter is saved, and the board says it's in Deals instead.
- **Cards** use the `panel` color (white, or dark teal in dark mode), are compact, and have no colored edges.
  - **Open deals:** the name and the organization, each on its own line and cut short with "…" if too long. Then the value, the probability and the close date on one row. A probability set by hand shows a pencil icon and Marigold text, with "Set by hand" on hover. A late deal adds "Late · 5 days" in `raspberry-text` with an alert icon. A deal with no organization shows "No organization".
  - **Won and Lost:** just the name, value and close date.
  - Clicking anywhere on a card opens the deal. The card doesn't link to its organization or contact.
- **Moving a card:** dragging with the mouse, or with the keyboard (Space picks up, arrows move, Space drops, Escape puts it back, Enter opens the deal). A gap shows where the card will land. The totals change the moment it drops. A deal dropped anywhere in a column stays where it was dropped, including higher or lower in its own column.

**Tables** (Organizations, Contacts, Deals)

- **Header row:** the title and count, the search box and the New button. Contacts also have their status filter as a segmented control.
- **Row actions:** pencil and bin icon buttons at the end of each row, labeled for screen readers, such as "Edit Acme Freight".
- **Badges:** stages and statuses show as colored pills.
- **Figures:** money and dates are right-aligned in JetBrains Mono.

**Organization page**

- **Header:** the name, industry, website link and notes, with Edit and Delete.
- **Totals:** open pipeline, and value won to date.
- **Contacts:** name, status, job title and email.
- **Deals:** name, stage, value and close date.
- **Links:** every contact and deal opens its own page.

**Contact page**

- **Header:** the name, status pill, job title, organization link, email (a mail link) and phone, with Edit and Delete.
- **Left column:** the deals they're the main contact on.
- **Main column:** a "Log activity" box at the top of the timeline. Each entry has:
  - a type icon, the description and the date and time
  - "on deal: X" for deal entries
  - its follow-up and a checkbox, if it has one
  - an edit and delete menu on activities. Stage changes are plain and have no menu.

**Deal page**

- **Header:** the name, stage pill and "Late" if it applies, with Edit and Delete.
- **Stage bar:** six steps, the current one filled. Clicking a step moves the deal there. "Mark won" and "Mark lost" sit beside it.
- **Facts:** value, probability ("Set by hand" when it applies), expected revenue, close date, organization link and main contact link.
- **Timeline:** with a "Log activity" box, the same as on the contact page.

**Forms.** Every add and edit form opens in a dialog over the current page.

- **Labels and errors:** labels sit above the fields. Required fields are marked, and errors show under the field. Errors from the server show under the matching field.
- **Saving:** Save stays disabled until the required fields are filled. Saving closes the dialog, and the page updates. Saving a form gives no message, because the change is visible.
- **Filling:** a form fills itself only when its dialog opens, so a refresh in the background doesn't wipe what's being typed.

**Log activity box**

- The type, as three buttons: Note, Call or Email.
- The description.
- When, which starts as now. Once the user types or picks a time, it's saved as they set it. Otherwise it's the moment of saving.
- An optional follow-up date.
- A Save button.

### 2.4 Interactions and messages

- **Drag and drop:** the card moves at once and the totals update. The save happens in the background. If it fails, the card goes back and the message "Couldn't move Acme renewal. It's back where it was." appears.
- **Stage changes:** a message confirms the move:
  - "Acme renewal moved to Negotiation."
  - Won: "Acme renewal won. Close date set to 2026-11-19. Jane Park is now a customer." The last sentence appears only if their status actually changed.
  - Lost: "Acme renewal lost. Close date set to 2026-11-19."
  - The board and the deal page show the message for any move. The edit form shows it only when a deal is won or lost.
- **Other messages:** "Northwind Logistics deleted." for deletes. A failed save shows the server's field errors under the fields, or "Couldn't save. Try again." if there are none. Messages are small notices at the bottom right that close by themselves after 4 seconds.
- **Saving a form** gives no message, except that a won or lost deal's message appears as above.
- **Delete confirmations**, with the real counts:
  - "Delete Northwind Logistics? Its 4 contacts and 3 deals will be kept, with no organization."
  - "Delete Jane Park? Their 2 deals will be kept, with no main contact. Their 6 activities will be deleted."
  - "Delete Acme renewal? Its 5 activities and 3 stage changes will be deleted."
  - Each one ends: "This can't be undone." The buttons are Cancel and "Delete organization", "Delete contact" or "Delete deal", in Raspberry.
- **Empty states:** "No follow-ups due by Sunday.", "No deals won in this period yet.", "No activity yet. Log the first one above.", "No contacts match 'xyz'."
- **Loading:** faint placeholder blocks in the shape of the panels. Every screen shows them while its data loads.
- **Following the mode:** dialogs, menus, messages, the no-server banner and the loading blocks all use the current mode's colors. In dark mode, Chrome's own controls, such as the date picker and the scrollbars, turn dark too.
- **Refreshing:** after any save, everything on screen is fetched again, so no figure goes stale.
- **No server:** a banner reading "Can't reach Accountable. Check that `npm run dev` is still running, then refresh." It goes away by itself once the server answers.

---

## 3. Technical design

### 3.1 How it fits together

```
Chrome  --  React app (Vite, port 5173)  --/api-->  FastAPI (port 8000)  --  SQLAlchemy Core  --  SQLite file
```

- **Running both:** `npm run dev` starts both servers together with `concurrently`. Vite passes `/api` requests on to FastAPI. Both use fixed ports and stop with an error if a port is taken, rather than move to another.
- **Local only:** the API answers only to `localhost` and `127.0.0.1`. Requests under any other host name are refused, which blocks a web page from reading the data through DNS rebinding.
- **Where the rules live:** every business rule in sections 1.3 and 1.4 is in the backend's service layer, with one service for each area: organizations, contacts, deals, activities and the dashboard. Routes only call their own area's service, and never change the data themselves.
- **One stage function:** a deal's stage only changes through one function in the deals service. The board, the deal page and the edit form all use it, so they behave the same way.
- **One request at a time:** the database handles one request at a time, and each change is committed before its answer is sent, so a refresh right after a save always sees the change.
- **What the frontend works out:** only formatting and the board's instant totals, using the same formula as the backend. The server's numbers replace them once the save finishes.
- **Server-only figures:** the API returns each deal's expected revenue, days late and "set by hand" flag ready-made, so there's one source of truth.
- **Light or dark mode:** a frontend-only setting, kept in the browser's local storage. The backend and the database don't know about it. A small script in `index.html` reads it and sets the mode on the page before anything draws. The color tokens are CSS variables in one file, with one set for each mode, and the charts read their colors from the same variables.
- **Clock:** only one backend module reads the time. Today is the computer's local date. Tests can fix the clock with an environment variable.

### 3.2 Libraries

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

### 3.3 Data model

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

### 3.4 API

All under `/api`, in JSON. Each call's rules are the ones in section 1.

| Call | What it does |
|---|---|
| `GET /meta` | The stages with their usual probabilities, and today's date. The frontend takes today from here |
| `GET /organizations` | The list, with the number of contacts, open deals and open value |
| `GET /organizations/{id}` | One organization, with its contacts, deals and value won |
| `POST /organizations`, `PATCH /organizations/{id}` | Create, update |
| `GET /organizations/{id}/delete-preview` | What a delete would keep and remove, as counts |
| `DELETE /organizations/{id}` | Delete, following the rules in 1.3 |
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

### 3.5 Setup and commands

**One-time setup:** install Node.js (24 or later) and uv, then run `npm install` in the project folder. uv installs Python 3.12 and the backend's packages by itself the first time.

| Command | What it does |
|---|---|
| `npm run dev` | Starts both servers and opens the dashboard in the browser. Ctrl+C stops both |
| `npm run seed` | Resets the database to fresh sample data |
| `npm test` | Runs pytest, Vitest and Playwright at the same time, and fails if any of them fails |
| `npm run check` | Runs formatting, lint, complexity, type and secret checks, then `npm test` with at least 80% unit test coverage, and fails if any fails |
| `npm run check:quick` | The same without the end-to-end tests |
| `npm run format` | Fixes the formatting with Prettier and ruff |

The secret check needs [gitleaks](https://github.com/gitleaks/gitleaks) installed.

**Hooks:**

- **Git pre-commit (lefthook, `lefthook.yml`):** `npm install` installs it. It formats the staged files with Prettier and ruff format and stages the fixes, then runs ESLint and ruff check on the staged files, the type checks on the whole project, and gitleaks on the staged changes. It skips the tests so a commit stays quick, about 2 seconds. It refuses every commit if gitleaks isn't installed, and says how to install it.
- **Coding agent, end of turn (`scripts/hooks/check-on-stop.mjs`):** when Claude Code finishes a turn with changes in the working tree, it runs `npm run check:quick` and sends any failure back to the agent to fix. It blocks once per turn, then lets the agent stop.
- **Coding agent, `.env` (`scripts/hooks/protect-env.mjs`):** Claude Code can't edit a file named `.env`, or run any shell command that names it. `.env.example` is allowed.
- **Reviewer subagent, read-only shell (`scripts/hooks/reviewer-read-only.mjs`):** set in `.claude/agents/reviewer.md`. The reviewer's shell runs only commands that read, such as `git diff`, `git log`, `git show` and `grep`. Anything else, output to a file other than `/dev/null`, and commands run inside another (`$(...)`, backticks) are blocked.

**Subagents (`.claude/agents/`, both on Sonnet):**

- **reviewer:** reviews a branch's changes against `docs/REVIEW.md` and reports findings by severity. It changes nothing.
- **ui-check:** opens each page of the running app with the Playwright MCP server, in light and dark mode, saves a screenshot in `.playwright-mcp/` (git-ignored) and reports anything broken, off-brand or different from this spec. It changes no code and no data.

### 3.6 Tests

- **Backend (pytest, `backend/tests/`):** unit tests of the pure rules (stages, periods, figures, the sample data), and integration tests of each area through the API on a real SQLite file.
- **Frontend (Vitest, beside the code):** tests of the helpers, the board's logic and the components.
- **End to end (Playwright, `e2e/`):** the app in Google Chrome, with its own servers and database. The tests cover every screen, the table and board actions, the record pages, the dashboard figures (worked out again from the deals and compared with the screen), the keyboard, the no-server banner, and the mode toggle, including that the choice is still there after a reload. Screenshots are taken of each screen, and of the dashboard and the pipeline in dark mode too.
- **Running them:** `npm test` runs all three at the same time, even when one fails, and ends with tables: a summary of how many checks and test suites passed and failed, with the total time, then the checks, the tests (duration as hh:mm:ss, result, passed, failed and skipped) and the coverage of the unit tests, read from the JSON reports pytest and Vitest write to `coverage/`. The end-to-end tests measure no coverage. Playwright runs on 4 workers, each with its own API server, Vite server and database. In CI (`.github/workflows/ci.yml`, on every push: gitleaks first, then `npm run check`) the suites run one after another, Playwright uses 2 workers, and each worker serves the built app with `vite preview` instead of the dev server. It fails if any test is left with `.only`, or if pytest or Vitest covers less than 80% of the code (lines, branches, and for Vitest also statements and functions).

---

## 4. Not in the product

Left out of the product today:

- Sign-in, user accounts and several users. Several people sharing the same data, and a record of who did what.
- A layout for phones.
- AI features.
- Email, calendar and phone integrations, and importing or exporting data.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Making Accountable available to people beyond the computer it runs on.

Also left out, and easy to add later:

- Comparisons with the previous period on the dashboard, such as "+12% vs last quarter".
- Pagination, saved filters, and a stage filter on Deals. Search already matches stage names.
- Undo after a delete, bulk edit and bulk delete.
- A search across the whole app.
- Editing the stages' usual probabilities.
- A timeline for organizations.
- A database migration tool.
- Following the device's own light or dark setting. The app's own toggle decides.

## 5. Visual reference

The look follows `docs/mockups/4-chosen.html`, with screenshots beside it (`4-chosen-dashboard.png` and `4-chosen-pipeline.png`). It's the reference for comparing the app with the design. The first three mockups stay in `docs/mockups/` as the record of the options. Dark mode has no mockup. It follows the dark colors in section 2.1.
