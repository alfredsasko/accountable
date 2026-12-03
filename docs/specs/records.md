# Spec: Records, tables, forms and deleting

Part of the [Accountable spec](../spec.md). What organizations, contacts, deals and activities have in common: the shared record rules, the three tables, the add and edit forms, and deleting.

Each record's own fields are in its area file: [organizations.md](organizations.md), [contacts.md](contacts.md), [deals.md](deals.md) and [activities.md](activities.md).

## Shared record rules

Organizations, contacts, deals and activities keep the time they were created and last updated, and who did each.

- **Who added it:** the person signed in when the record was created. It never changes.
- **Who last changed it:** the person whose save last changed the record. Changes the app makes as a result count as that person's, such as a contact who becomes a customer when someone wins their deal, a deal moved on the board, or the contacts and deals left with no organization when it's deleted.
- **A save that changes nothing** isn't a change: who last changed the record and when stay as they were, and its history gets no entry.
- **Sample records** are added and changed by made-up teammates ([sample-data.md](sample-data.md)). A record with no person, from before people were recorded, shows "Sample data" instead.
- **Names** are shown as set out in [accounts.md](accounts.md#names-and-initials).

**On record pages.** Organization, contact and deal pages show a line under the header in 12px `ink-muted`: "Added 2026-11-19 by Jane Park · Changed 2026-12-01 by Sam Lee". The second part shows only when the record has been changed since it was added: its last change has a later time, or was made by someone else. Activities show who added them, and stage changes who made them, on their timeline entry ([contacts.md](contacts.md#contact-page)). The tables don't show who added a record.

**History.** Organization, contact and deal pages have a History panel at the bottom of the left column. It lists every save that changed the record, newest first, then the record's adding as the last line:

- each line: what happened, such as "Changed stage, probability and close date" or "Added", with the date and time and the person under it in 12px `ink-muted`: "2026-12-03 14:48 · Sam Lee"
- the fields are named as the form names them, in the form's order, in lower case after "Changed"
- one save is one line, however many fields it changed, including the changes it makes as a result, such as the probability and close date a new stage sets
- a deal's place in its column isn't shown, so reordering a column adds nothing
- the panel's corner shows the number of changes, such as "3 changes", or "No changes"
- the lines have banded rows, like the timeline
- a record's history is deleted with it
- activities have no history panel. Their timeline entry shows who added them

A record that links to something that doesn't exist, such as an organization that was never created, is refused.

## Tables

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

**On screen**

- **Header row:** the title and count, the search box and the New button. Contacts also have their status filter as a segmented control.
- **Row actions:** pencil and bin icon buttons at the end of each row, labeled for screen readers, such as "Edit Acme Freight".
- **Badges:** stages and statuses show as colored pills.
- **Figures:** money and dates are right-aligned in JetBrains Mono.

## Forms

Every add and edit form opens in a dialog over the current page.

- **Labels and errors:** labels sit above the fields. Required fields are marked, and errors show under the field. Errors from the server show under the matching field.
- **Saving:** Save stays disabled until the required fields are filled. Saving closes the dialog, and the page updates. Saving a form gives no message, because the change is visible.
- **Filling:** a form fills itself only when its dialog opens, so a refresh in the background doesn't wipe what's being typed.

## Deleting

| Deleting | Kept, but unlinked | Deleted with it |
|---|---|---|
| Organization | Its contacts and deals, which are left with no organization | Nothing else |
| Contact | The deals they're the main contact on, which are left with no main contact | Their own activities. Their deals' activities stay |
| Deal | Its organization and main contact | Its activities and stage changes |
| Activity | Nothing | Nothing else |

The confirmation gives the real counts (below). A delete can't be undone.

**Delete confirmations**, with the real counts:

- "Delete Northwind Logistics? Its 4 contacts and 3 deals will be kept, with no organization."
- "Delete Jane Park? Their 2 deals will be kept, with no main contact. Their 6 activities will be deleted."
- "Delete Acme renewal? Its 5 activities and 3 stage changes will be deleted."
- Each one ends: "This can't be undone." The buttons are Cancel and "Delete organization", "Delete contact" or "Delete deal", in Raspberry.
