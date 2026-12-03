# Spec: Sample data

Part of the [Accountable spec](../spec.md). The data the app comes with, and how it's reset.

## Sample data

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
