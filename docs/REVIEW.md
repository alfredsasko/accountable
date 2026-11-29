# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and the change's plan.md:** the change does what those documents say, with nothing missing and nothing extra.
- **Spec coverage:** flag any code that spec.md doesn't describe, so the spec keeps describing the whole product.
- **Standards:** the change follows the rules in `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## After the review

Each finding ends fixed, or kept with a reason the person agreed to, written in `docs/STATUS.md`. Don't leave a finding "open": the next review only finds it again.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
