# Spec: Pipeline

Part of the [Accountable spec](../spec.md). The Pipeline board: its summary, columns, cards and drag and drop. What a stage change does is in [deals.md](deals.md#stages-and-probability).

## Pipeline screen

```
+----+-------------------------------------------------------------------------+
| A  | [Q Search organizations, contacts and deals   /]                  (JP)  |
|    | Pipeline [39 open deals]                     [Search deals] [+ New deal]|
|Dash| +---------------------------------------------------------------------+ |
|    | | Open pipeline  Expected revenue  Running late  ======|=====|====|=== | |
|[##]| | $1,346,500     $470,300          4             New 32% Qualified 26% ..| |
|Pipe| +---------------------------------------------------------------------+ |
|    | +----------+ +----------+ +----------+ +-----------+ +--------+ +------+ |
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

- **Header row:** under the top bar ([app.md](app.md#app-shell)): the title, a chip with the number of open deals, a search box and the New deal button.
- **Search:** this box only filters the board. Finding any record is the top bar's job ([search.md](search.md)). It filters the cards by deal name, organization or contact as you type. The totals still count every deal, and a line under the summary says so: "Showing 5 of 50 deals. Totals include all of them."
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

## Drag and drop

- **Drag and drop:** the card moves at once and the totals update. The save happens in the background. If it fails, the card goes back and the message "Couldn't move Acme renewal. It's back where it was." appears.
