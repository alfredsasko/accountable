# Coding standards

The six rules that matter most for code written here, in priority order.

- Keep changes clean and focused. Change only what the task needs, and delete code that's no longer used. Don't tidy unrelated files in the same change.
- Don't overengineer. Build the simplest thing that meets the spec today. Add no abstraction, option, config or layer until a real need shows up. Three similar lines are better than a helper nobody needs yet.
- Write readable code first. Use clear names, short functions and one job per function. The code should say what it does, so a reader rarely needs a comment to follow it.
- Comment only the why. Explain a reason, a constraint or a decision that the code can't show, such as why a rule exists. Don't restate what the code does. Update or delete a comment when the code changes.
- Separate abstractions with clear speration of concerns, but don't abstrac before it's needed.
- Avoid birttle tests that are tied to impelemntation specifics
