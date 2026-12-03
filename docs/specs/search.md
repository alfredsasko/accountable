# Spec: Search

Part of the [Accountable spec](../spec.md). The search box in the top bar, which finds any organization, contact or deal. The search boxes that filter a table or the Pipeline board are separate, and stay as they are in [records.md](records.md#tables) and [pipeline.md](pipeline.md#pipeline-screen).

## What it finds

- **Organizations, contacts and deals** whose name contains the text typed, anywhere in the name. "acme" finds "Acme Freight" and "Big Acme renewal".
- **Case is ignored:** "ACME", "acme" and "Acme" find the same records. It works the same on the tests' SQLite databases as on Postgres.
- **Spaces** at the start and end are ignored. `%` and `_` are matched as plain characters.
- **Up to 5 of each,** so up to 15 results. Names that start with the text come first, then the rest, each part A to Z.
- **Fresh:** it searches the data as it is now, others' changes included.

## Search box

At the left of the [top bar](app.md#app-shell), on every page.

```
+-------------------------------------------------------------+
| [Q acme                                              [/]]   |
| +---------------------------------------------------------+ |
| | ORGANIZATIONS                                           | |
| |  [#] Acme Freight                    Logistics          | |
| | CONTACTS                                                | |
| |  [o] Dana Acme                       Northwind Logistics| |
| | DEALS                                                   | |
| |  [$] Acme renewal          Acme Freight  (Negotiation)  | |
| |  [$] Acme fleet expansion  Acme Freight  (Won)          | |
| +---------------------------------------------------------+ |
+-------------------------------------------------------------+
```

- **Box:** 400px wide, with a search icon and the placeholder "Search organizations, contacts and deals". It's filled with the `panel` color, since the usual `page` fill would vanish on the page. A small "/" key hint in JetBrains Mono sits at the right while the box is empty and not focused.
- **Results** drop down under the box as you type, starting from the first character. They update as you type, without flicker: the last results stay until the new ones arrive.
- **The list:** a panel as wide as the box, under three small grey headings in capitals: Organizations, Contacts and Deals. A group with no results is left out.
- **Each row:** a lucide icon for the kind of record, the name, and on the right, in `ink-muted`:
  - an organization: its industry
  - a contact: their organization
  - a deal: its organization and its stage as a pill
- **The part that matched** is in semibold.
- **Nothing found:** "No matches for 'xyz'."
- **Loading:** while the first results load, the panel shows "Searching…". If the search fails, it shows "Couldn't search. Try again."

## Using it

- **Mouse:** clicking a row opens that record's page.
- **`/`** anywhere in the app puts the focus in the box, except while typing in another field or with a dialog open.
- **Arrow keys** move through the rows, across the groups. The current row has a faint Sea Green tint. Enter opens it.
- **Escape** closes the list. A second Escape clears the box.
- **After opening a record,** the box clears and the list closes.
- **Clicking outside** closes the list and keeps the text. Focusing the box again opens it.
- **Reopening the list** on the same text, by focusing the box or with an arrow key after Escape, searches again, so a record a teammate deleted or renamed meanwhile doesn't linger. The last results stay until the new ones arrive.
- **Screen readers** hear the box as a combobox, with the number of results, such as "7 results".
