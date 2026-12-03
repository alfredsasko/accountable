# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't. Check what the frameworks serve or accept by default: twice a default left the API open (any Host header in the MVP, FastAPI's `/docs` in multi-user).
- **Matches the spec and the change's plan.md:** the change does what `docs/spec.md`, the area files in `docs/specs/` it touches and plan.md say, with nothing missing and nothing extra.
- **Spec coverage:** flag any code that no area file describes, and any area file the change affects but didn't update in the same change, so the spec keeps describing the whole product. If the change adds or removes an area file, `docs/spec.md`'s index must match.
- **Standards:** the change follows the rules in `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## After the review

Each finding ends fixed, or kept with a reason the person agreed to, written in `docs/STATUS.md`. Don't leave a finding "open": the next review only finds it again. The same goes for warnings from other tools, such as Supabase's advisor: one noted as open in multi-user came back as a review finding.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
