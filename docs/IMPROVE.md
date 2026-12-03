# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught.
   - Where to look: this change's entries in docs/STATUS.md (reviews, differences from the plan, changes after review), the "Changes while building" section of its `plan.md`, which gives each change after the plan with why, and `git log main..HEAD`.
   - "Twice" counts across changes too, so read the review entries of earlier changes in docs/STATUS.md. A finding that came back in a later review also counts.
   - The checks' failures aren't saved anywhere. If docs/STATUS.md doesn't say what they caught, ask the person instead of guessing.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
   - Try a new check on the old, wrong code to prove it catches the mistake, and run it on the current code to prove it passes.
   - For a backend test, copy `backend/` and `pyproject.toml` to the scratchpad, put the old file in with `git show <commit>:<path>`, and run pytest there with `PYTHONPATH` set to the copy's `backend/`. Without it the venv imports the real `backend/app`, and the test passes for the wrong reason.
   - Keep each correction to a line or two, with the reason, so the files stay short.
3. Remove anything out of date.
4. Record what changed in docs/STATUS.md under this change, and tell the person what you only suggested. Leave the commits to the person.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.
