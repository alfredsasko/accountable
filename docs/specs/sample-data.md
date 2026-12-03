# Spec: Sample data

Part of the [Accountable spec](../spec.md). The data the app comes with, and how it's reset.

## Sample data

Accountable comes with sample data, so every screen has figures from the first day. The team's Supabase starts with it, and the team's own records sit alongside it.

- **Dates:** from January 1 of last year, or from 15 months back if that's earlier, up to today. Every date counts back from the day the data is created.
- **Size:** 25 organizations in several industries, with 2 to 4 contacts each, plus 5 contacts with no organization (80 contacts in all). 140 deals (about 40 open, 70 won and 30 lost) and 350 activities.
- **Wins:** rise over time, to about one a week in recent quarters. Most weeks of this quarter and every month of last year have wins. Quarter to date always has at least one win, even on the first day of a quarter.
- **Every case appears:**
  - every contact status and every deal stage
  - a few open deals running late
  - a few probabilities set by hand
  - three open deals with no main contact
- **Consistent with the rules:** the main contact of every won deal is a customer.
- **History:** each deal has stage changes leading up to its current stage, so timelines and recent activity show moves. About 4 in 10 organizations, contacts and deals also have a save or two after they were added, every contact past Lead has the save that changed their status (or the won deal that did), and every probability set by hand has the save that set it, after the deal's last move.
- **Follow-ups:**
  - some overdue
  - at least one due today
  - some due later this week, later this month and later this quarter, wherever the calendar leaves room
  - some already done
- **Today's events:** events on today's date happen no later than ten minutes before the current hour, so nothing is in the future.
- **Names:** all companies and people are made up.
- **Teammates:** five made-up people add, change and move the sample records: Riley Chen, Morgan Adler, Nora Quinn, Ravi Shah, and tom.becker@example.com, who has no display name, so the email shows. Each organization has a teammate who does most of the work on its contacts, deals and activities. They're only in the app's users table, with example.com emails, and never in Supabase Auth, so nobody can sign in as them. A reset keeps them. Who last changed each record is the person of its newest history entry ([records.md](records.md#shared-record-rules)).
- **Repeatable:** the data is generated with a fixed random seed, so the same day always gives the same data, and tests can rely on it.
- **Dates don't move:** in Supabase, the dates are fixed on the day `npm run seed` ran. As time passes, the sample deals age like real ones.

## Reset

- **Supabase:** `npm run seed` fills the database named by `DATABASE_URL` only when it's empty, meaning it has no organizations, contacts, deals or activities. Otherwise it changes nothing and says: "The database already has data. npm run seed only fills an empty database." Nothing in the app or the commands wipes Supabase, so the team's data can't be erased by accident.
- **Starting the app** never adds sample data ([deployment.md](deployment.md#starting)).
- **The tests' databases** are SQLite files of their own. Each fills itself with fresh sample data when it's new, and the end-to-end tests reset theirs between tests ([development.md](development.md#tests)).
