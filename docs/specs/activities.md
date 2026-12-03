# Spec: Activities, timelines and follow-ups

Part of the [Accountable spec](../spec.md). The activity record, the timelines on contact and deal pages, follow-ups and the Log activity box. Follow-ups on the dashboard are in [dashboard.md](dashboard.md).

## Record

| Field | Type | Rules |
|---|---|---|
| Type | Note, Call or Email | Required. Starts as Note |
| Description | long text | Required |
| Related to | one contact or one deal | Set by where the activity is logged. Never both, never neither |
| When | date and time | Required. Starts as now |
| Follow-up date | date | Optional |
| Done | yes or no | Only applies when there's a follow-up date. Taking the follow-up date away also clears Done |

Like every record, an activity keeps who added it and who last changed it ([records.md](records.md#shared-record-rules)). Ticking a follow-up done counts as a change.

## Timelines

Newest first; ties are broken by id, so the order never changes between loads.

- **A deal's timeline:** its activities and stage changes.
- **A contact's timeline:** their own activities, plus the activities and stage changes of every deal they're the main contact on. Each deal entry is labeled with the deal's name.
- **Main contact changes:** a deal's history moves with it. Its entries show on the new main contact's timeline and no longer on the old one.
- **Organizations** have no timeline. Their page lists their contacts and deals.

How timeline entries look is on the [contact page](contacts.md#contact-page).

## Follow-ups

- An activity with a follow-up date that isn't done is an open follow-up.
- It's overdue when its date is before today. A follow-up due today counts as upcoming and shows "Today".
- It can be marked done on the dashboard or on a timeline, and marked not done again on the timeline. Marking one done needs a follow-up date.

## Log activity box

- The type, as three buttons: Note, Call or Email.
- The description.
- When, which starts as now. Once the user types or picks a time, it's saved as they set it. Otherwise it's the moment of saving.
- An optional follow-up date.
- A Save button.
