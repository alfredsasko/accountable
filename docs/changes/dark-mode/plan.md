# Plan: dark mode

Builds `intent.md` as described in `docs/spec.md` (sections 1.1, 2.1 to 2.4, 3.1, 3.6). Frontend only. The backend, the API and the database don't change.

**What the code does today, and why it matters here**

- Every color is a CSS variable in `frontend/src/styles/tokens.css`, which is a good start. But `--ink` does two jobs: it's the text color, and it's Midnight as a fill (the sidebar, the Won pill, the Deals won bars, tooltips). The dark-mode `--ink` is Sea Mist, so the fills have to stop using it first.
- Text on bright fills (Sea Green buttons, stage and status pills, the active nav item) also uses `--ink`. It must stay Midnight in dark mode.
- `--cerulean-text` and `--raspberry-text` are used as text and as fills behind white text (Negotiation pill, Delete button, no-server banner). The spec splits them into `-text` and `-fill`.
- About ten colors are written straight into the CSS and `stages.ts` (`#ffffff`, two button hovers, the drop gap on the board, the banner's close button). They move into tokens, so the intent's "colors stay in one place" holds.
- Recharts already takes its colors as `var(--…)`, so the charts switch with the tokens and need no theming code of their own.
- Sonner (messages) draws its own white background. It has a `theme` prop, and its dark theme is a black toast. The toast background is set to `--panel`, so messages match the other panels in both modes.

**Decided here**

- **Dark panels:** dark teal `#011A22`, not black as `intent.md` says. Black stood out too sharply on the teal page, so this changed after the first review (see `docs/STATUS.md`).
- **Storage:** local storage key `accountable-mode`, with the value `light` or `dark`. Anything else, or no value, means light.
- **On the page:** `data-mode="dark"` on `<html>`. Light mode has no attribute, so light looks exactly as it does today.
- **No flash:** a few lines of plain script in `frontend/index.html`, before the app's bundle, set the attribute. If local storage can't be read, the page stays light.
- **Native controls:** dark mode sets `color-scheme: dark`, so Chrome's date picker and the scrollbars go dark too.
- **New tokens, the same in both modes:** `--midnight` (the sidebar, tooltips, and text on bright fills), `--white`, `--cerulean-fill`, `--raspberry-fill`, and the two button hovers.
- **New tokens that change with the mode:** `--won`, `--won-text`, `--quiet`, `--quiet-text`, `--drop-gap`.
- **Spec:** adds `midnight` to the color table in 2.1, since the sidebar and the text on fills need it as a fixed color.
- **No new dependencies.**

---

## 1. Files that change

| File | Change |
|---|---|
| `frontend/index.html` | The inline script that applies the saved mode before the page draws |
| `frontend/src/styles/tokens.css` | The new tokens above, then a `:root[data-mode='dark']` block with every dark value from spec 2.1, the dark grid, tints, hovers, scrim, shadow and column tints, and `color-scheme: dark` |
| `frontend/src/styles/global.css` | Main button and checkmark text to `--midnight`, Delete button to `--raspberry-fill`, the hard-coded hovers to tokens |
| `frontend/src/lib/mode.ts` (new) | Reads and saves the mode, sets the attribute, and has a small `useMode()` hook shared by the toggle and the messages |
| `frontend/src/app/ModeToggle.tsx` (new) | The sun/moon button with "Dark" or "Light", and the "Switch to dark mode" / "Switch to light mode" label |
| `frontend/src/app/Shell.tsx`, `Shell.module.css` | Toggle pinned to the bottom of the rail. Rail and tooltip backgrounds to `--midnight`, and the logo and active item text to `--midnight` |
| `frontend/src/app/App.tsx` | `Toaster` gets `theme` from `useMode()` |
| `frontend/src/app/NoServerBanner.module.css` | Background to `--raspberry-fill`, close button tint to a token |
| `frontend/src/features/deals/stages.ts` | Open-stage pill text to `--midnight`, Negotiation pill to `--cerulean-fill`, Won to `--won`/`--won-text`, Lost to `--quiet`/`--quiet-text`, `#ffffff` to `--white` |
| `frontend/src/features/contacts/StatusPill.tsx`, `StatusPill.module.css` | Each status gets its own text color, because Lead's text is Sea Mist in dark mode. Lead to `--quiet` |
| `frontend/src/features/dashboard/WonCharts.tsx`, `WonCharts.module.css` | Bars to `--won`. Chart tooltip to `--midnight` and `--white` |
| `frontend/src/features/pipeline/DealCard.module.css` | The drop gap to `--drop-gap` |
| Tests (new or extended) | `styles/tokens.test.ts`, `lib/mode.test.ts`, `app/ModeToggle.test.tsx`, `app/App.test.tsx`, `e2e/mode.spec.ts`, `e2e/app.spec.ts` (section 4) |
| `docs/changes/dark-mode/` | `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` (success criterion 3) |
| `docs/spec.md`, `docs/STATUS.md` | The `midnight` token in 2.1, and the status of each phase |

Nothing else changes. Panels, dialogs, menus, select boxes, tables, skeletons, the funnel and the columns already use tokens, so they follow the mode once the dark values exist.

---

## 2. Order of work

Each phase ends with `npm run check:quick` passing, and phase 4 with `npm run check`.

**Phase 0: light baseline.** Before changing anything, take screenshots of all eight screens in light mode at 1440×900 with the fixed test date, and keep them in the scratchpad. They're the reference for "light looks exactly as it does today".

**Phase 1: split the tokens, with no visible change.**
- Add `--midnight`, `--white`, `--cerulean-fill`, `--raspberry-fill`, `--won`, `--won-text`, `--quiet`, `--quiet-text`, `--drop-gap` and the hover tokens, all with today's light values.
- Point every use at the right token: fills to `--midnight`, `--won` or `--quiet`, text on bright fills to `--midnight`, and white-text fills to the `-fill` tokens.
- Move the hard-coded colors into tokens.
- Add the test that no color is written outside `tokens.css`, and the light half of the contrast test.
- Compare all eight screens with the phase 0 baseline. They must match.

**Phase 2: the dark colors.**
- Add the `:root[data-mode='dark']` block with the spec 2.1 values, plus dark versions of the quiet fills:
  - grid, tint, hover, seg and box: Sea Mist at low strength
  - scrim and drag shadow: black, a little stronger
  - column tints: Won is Sea Mist at 8%, Lost the `quiet` grey at 30%
  - `color-scheme: dark`
- Add the inline script to `index.html`.
- Add the dark half of the contrast test.
- Check each screen by hand with the attribute set in the browser. Note anything that looks off, such as the strength of the tints.

**Phase 3: the toggle.**
- Write `mode.ts` with `useMode()`, then `ModeToggle`, placed at the bottom of the rail.
- Give the `Toaster` its theme.
- Add the unit and component tests.

**Phase 4: prove it and finish.**
- Write `e2e/mode.spec.ts` and add the dark screenshots to `app.spec.ts`.
- Compare light mode with the baseline once more, with the toggle area left out.
- Save the four screenshots in `docs/changes/dark-mode/`.
- Add `midnight` to spec 2.1, update `docs/STATUS.md`, then run `npm run check`.

---

## 3. Risk

| Risk | What could happen | How it's handled |
|---|---|---|
| A fill still uses `--ink` | The sidebar, a pill or a tooltip turns Sea Mist in dark mode, with white text on it that can't be read | Phase 1 finds every use first. End-to-end checks of the rail, the Won and Lost pills and the bars in dark mode |
| Light mode changes by accident | Moving fills to new tokens shifts a color in light mode | New tokens start with today's values. Screenshots compared with the phase 0 baseline in phases 1 and 4 |
| Light flash on load | The page draws light, then turns dark when React starts | The inline script runs before the bundle. An end-to-end test blocks the bundle and checks that the page is still dark |
| Local storage blocked or holding junk | The app crashes or shows an unknown mode | Reading and writing are wrapped. Anything but `dark` means light. The toggle still works for the visit if saving fails. Unit tests cover both |
| The inline script and `mode.ts` disagree on the key | The toggle saves a mode that the next load ignores | The reload test in end-to-end catches it. A comment in each points at the other |
| Third-party parts don't follow | Messages, Chrome's date picker or Recharts tooltips stay light | Sonner's `theme` prop, `color-scheme: dark`, and the chart tooltip is our own component on tokens. End-to-end check on a message |
| A dark color fails contrast | Text is hard to read | The contrast test checks every text pair in both modes, so a later token edit can't break it quietly |
| Dark tints look wrong | Columns too strong or too faint | Starting values in spec 2.3, checked by eye in phase 2 and on the screenshots. Changing them is a token edit |
| Colors creep back into components | Dark mode misses them | The test that fails on any color outside `tokens.css` |

---

## 4. Proof

The backend doesn't change, so there are no new pytest tests. The existing 209 must still pass.

**Unit tests (Vitest)**

- `styles/tokens.test.ts`:
  - Reads `tokens.css` and works out the contrast of every text pair in both modes, failing below 4.5:1:
    - `ink`, `ink-muted` and each `-text` token on `page` and `panel`
    - `won-text` on `won`, and `quiet-text` on `quiet`
    - white on `cerulean-fill` and `raspberry-fill`
    - Midnight on Sea Green, Marigold and Coral
  - Checks that every token with a dark value in spec 2.1 has one in the dark block.
- Same file: no hex, `rgb()` or `rgba()` color in any `.css`, `.ts` or `.tsx` file under `frontend/src` except `tokens.css` and the tests.
- `lib/mode.test.ts`:
  - starts light with nothing saved, and with a junk value saved
  - starts dark when `dark` is saved
  - saving sets the attribute and the stored value, and removes the attribute when switching back to light
  - still switches for the visit when local storage throws

**Integration tests (Vitest, the whole app rendered with its router)**

- `app/ModeToggle.test.tsx`, inside the shell:
  - in light mode it shows "Dark" and is named "Switch to dark mode"
  - clicking it shows "Light", sets dark mode and saves it
  - clicking again goes back
- `app/App.test.tsx`:
  - the toggle is in the rail on every page, apart from the page links
  - dark mode stays on when moving from the dashboard to the pipeline

**End-to-end tests (Playwright, `e2e/mode.spec.ts`, each test on its own fresh browser)**

1. **Starts light:** the page background is `#F0F4F5`, even when the browser is set to prefer dark (Playwright's `colorScheme: 'dark'`), since following the device is not in this change.
2. **Toggle works and is remembered:**
   - click "Switch to dark mode": the page is `#04232E`, panels are dark teal `#011A22`, and the toggle reads "Light"
   - reload: still dark
   - switch back and reload: light
3. **No light flash:** with dark saved, the app's bundle is blocked and the page is loaded. `<html>` is still marked dark. In CI, where the built app loads its CSS as a stylesheet rather than through a script, the background is also `#04232E`. This proves the mode is set before the app draws anything.
4. **On every page:** the toggle shows on all five sections and on a record page.
5. **Colors follow the mode** (in dark mode):
   - the rail stays Midnight
   - on the pipeline, the Won pill is Sea Mist with Midnight text, and the Lost pill is `#3A5560`
   - on the dashboard, the Deals won bars are Sea Mist
   - on the contacts list, the Lead pill is `#3A5560` with Sea Mist text
   - the New deal dialog is dark teal
   - a message after Mark won is dark teal
6. **No console errors** in dark mode, through the existing check in `fixtures.ts`.

**`e2e/app.spec.ts`:** also screenshots the dashboard and the pipeline in dark mode, next to the existing light ones in `test-results/screens/`.

**One-off checks, not kept as tests**

- **Light mode unchanged:** all eight screens compared with the phase 0 baseline after phases 1 and 4, with the toggle's corner of the rail left out. The result goes in `docs/STATUS.md`.
- **Screenshots:** the four in `docs/changes/dark-mode/` come from the end-to-end run at the fixed test date (success criterion 3).
- **`npm run check` passes** (success criterion 1), with the new end-to-end test (criterion 2).
