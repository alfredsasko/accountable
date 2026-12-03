# Spec: Organizations

Part of the [Accountable spec](../spec.md). The organization record and its page. The Organizations table, the form and deleting are in [records.md](records.md).

## Record

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Website | text | Optional. Shown as a link, with `https://` added if it's missing |
| Industry | text | Optional. Suggests industries already in use |
| Notes | long text | Optional |

Which records have a timeline is in [activities.md](activities.md#timelines).

## Organization page

- **Header:** the name, industry, website link and notes, with Edit and Delete. Under it, who added it and who last changed it ([records.md](records.md#shared-record-rules)).
- **Totals:** open pipeline, and value won to date.
- **Contacts:** name, status, job title and email. Under them, the organization's history ([records.md](records.md#shared-record-rules)).
- **Deals:** name, stage, value and close date.
- **Links:** every contact and deal opens its own page.
