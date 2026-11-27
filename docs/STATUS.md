# Status

## MVP (branch `mvp`)

- **Plan: done.** `docs/intent.md` updated after an interview. Added: stage probabilities, the rule for deleting linked records, timeline sharing, what happens on Won/Lost, required fields, dashboard period and follow-up pickers, sample data size, date format, Chrome only, and who does the final check.
- **Design: spec done.** `docs/spec.md` has the requirements and the design. All eight concerns at the top were agreed as recommended.
- **Design: mockups made.** Three mockups of the dashboard and pipeline are in `docs/mockups/`, each an HTML file with two screenshots beside it. They share their sample data in `mock.js`.
- **Design: look chosen.** The sidebar and Pipeline come from mockup 3 and the Dashboard from mockup 1. They're combined in `docs/mockups/4-chosen.html`, the reference for the build. `docs/spec.md` sections 2.2, 2.3 and 5 describe the design.
- Google Chrome 158 is installed in WSL for the end-to-end tests (concern 9 in the spec).
- **Build: plan written.** `docs/plan.md` has the files that change, nine phases of work, the risks and the tests. Section 2.1 settles details the spec left open, such as the test date, ports, API fields and message wording. Section 5 maps every spec item to the phase that builds it and the test that proves it.
- **Build: code layout set.** Section 1.6 of the plan groups the backend by business area (`backend/app/<area>/` with a router, schemas and a service) and the frontend by feature (`frontend/src/features/<feature>/`), with unit, integration and end-to-end tests kept apart. Spec 3.1 now says the rules live in the service layer, and spec 3.2 adds pydantic-settings.
- Next: question the plan, then build it in a fresh session.

The app hasn't been built yet, so there's nothing to run.
