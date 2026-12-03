# Spec: Dashboard

Part of the [Accountable spec](../spec.md). The dashboard's figures, how each is worked out, and the screen.

## Dashboard figures

**"Today"** is the server's date. The greeting uses the time on the person's own computer. Fiscal years and quarters are calendar years and quarters.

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

## Dashboard screen

```
+----+-------------------------------------------------------------------------+
| A  | [Q Search organizations, contacts and deals   /]                  (JP)  |
|    | THURSDAY 2026-11-19                                                     |
|[##]| Good afternoon                                                          |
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
- **Top bar:** above the greeting, as on every page ([app.md](app.md#app-shell)).
- **Recent activity:** each row has a round icon for the type, the description or "Moved from X to Y", then the record as a link and the date and time. Stage changes have a Sea Green tinted icon.
