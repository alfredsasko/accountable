# Spec: Contacts

Part of the [Accountable spec](../spec.md). The contact record and its page. The Contacts table and its status filter, the form and deleting are in [records.md](records.md). What a contact's timeline holds is in [activities.md](activities.md#timelines).

## Record

| Field | Type | Rules |
|---|---|---|
| Name | text | Required. One field for the full name |
| Email | text | Optional. Must look like an email address |
| Phone | text | Optional. Any format |
| Job title | text | Optional |
| Organization | link | Optional. A lead can exist without one |
| Status | Lead, Qualified or Customer | Required. New contacts start as Lead |

What winning a deal does to its main contact's status is in [deals.md](deals.md#stages-and-probability).

## Contact page

- **Header:** the name, status pill, job title, organization link, email (a mail link) and phone, with Edit and Delete. Under it, who added it and who last changed it ([records.md](records.md#shared-record-rules)).
- **Left column:** the deals they're the main contact on, and under them the contact's history ([records.md](records.md#shared-record-rules)).
- **Main column:** a "Log activity" box at the top of the timeline. Each entry has:
  - a type icon, the description and the date and time
  - who added the activity or made the stage change, after the date and time: "2026-11-19 14:30 · Jane Park". An activity with nobody shows "Sample data", and a stage change with nobody shows no name
  - "on deal: X" for deal entries
  - its follow-up and a checkbox, if it has one
  - an edit and delete menu on activities. Stage changes are plain and have no menu.
