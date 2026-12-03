# Spec: Deals

Part of the [Accountable spec](../spec.md). The deal record, stages and probability, late deals, the deal page and the stage change messages. The board is in [pipeline.md](pipeline.md). The Deals table, the form and deleting are in [records.md](records.md).

## Records

**Deal**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Organization | link | Required. Left empty only when the organization is deleted (see [Stages and probability](#stages-and-probability)) |
| Main contact | link | Optional. The picker lists the organization's contacts first, then everyone else |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | Required. New deals start at New, or at the stage of the column they're added in |
| Value | whole US dollars, from 0 to 2,147,483,647, the most the database's whole-number column holds | Required |
| Probability | whole percent, 0 to 100 | Comes from the stage and can be changed on open deals. Fixed at 100% for Won and 0% for Lost |
| Close date | date | Optional while open: the expected date. Once the deal is won or lost, the actual date, and it's required |
| Position | number | The deal's place in its pipeline column. Not shown |

**Stage change.** The app records one each time a deal changes stage: the deal, the old stage, the new stage, when, and who made it. Stage changes can't be edited. Stage changes from before people were recorded have nobody.

## Stages and probability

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

## Late deals

A deal is late when it's open (New to Negotiation) and its close date is before today. It shows "Late" and the number of days in the Deals table, on its card and on its page. A deal with no close date is never late.

## Deal page

- **Header:** the name, stage pill and "Late" if it applies, with Edit and Delete. Under it, who added it and who last changed it ([records.md](records.md#shared-record-rules)).
- **Stage bar:** six steps, the current one filled. Clicking a step moves the deal there. "Mark won" and "Mark lost" sit beside it.
- **Facts:** value, probability ("Set by hand" when it applies), expected revenue, close date, organization link and main contact link.
- **History:** under the facts, every save that changed the deal and who made it, then who added it ([records.md](records.md#shared-record-rules)). A move on the board or the stage bar is a save like any other: "Changed stage and probability".
- **Timeline:** with a "Log activity" box, the same as on the [contact page](contacts.md#contact-page).

## Stage change messages

- **Stage changes:** a message confirms the move:
  - "Acme renewal moved to Negotiation."
  - Won: "Acme renewal won. Close date set to 2026-11-19. Jane Park is now a customer." The last sentence appears only if their status actually changed.
  - Lost: "Acme renewal lost. Close date set to 2026-11-19."
  - The board and the deal page show the message for any move. The edit form shows it only when a deal is won or lost.
