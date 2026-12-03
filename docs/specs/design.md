# Spec: Design

Part of the [Accountable spec](../spec.md). How the brand is applied: fonts, colors in both modes, charts, shapes, what's never done, tone, and the visual reference.

## Brand applied

The brand is set out in the `brand` skill (`.claude/skills/brand/`). This section records how it's applied here.

**Fonts.** The three brand fonts are installed as npm packages (Fontsource) and served with the app, so the app doesn't load fonts from Google.

| Font | Used for |
|---|---|
| Instrument Sans | All interface text |
| JetBrains Mono | Money, dates, percentages and counts, in tables, cards and figures |
| Instrument Serif | Sparingly: the dashboard greeting, empty-state messages and the tagline on the sign-in screen |

**Colors**

Every color is a token, defined once for each mode. Which mode shows is set by the theme in the user menu ([accounts.md](accounts.md#theme)).

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `#F0F4F5` | `#04232E` | Page background, and the fill of inputs |
| `panel` | `#FFFFFF` | `#011A22` | Panels, cards, dialogs, tables and messages |
| `ink` | Midnight `#073B4C` | Sea Mist `#CDD8DB` | Text and headings |
| `ink-muted` | `#4F6D77` | `#8FA7AE` | Labels and secondary text |
| `midnight` | `#073B4C` | same | The sidebar, tooltips, and text on bright fills |
| `sea-green` | `#06D6A0`, Midnight text | same | Main buttons, active navigation, the initials button, the revenue chart tint |
| `sea-green-text` | `#05775A` | `#06D6A0` | Sea Green as text or links, and the revenue line |
| `marigold` | `#FFC145`, Midnight text | same | Qualified stage and status |
| `marigold-text` | `#8A5D00` | `#FFC145` | Marigold as text |
| `coral` | `#F78C6B`, Midnight text | same | Proposal stage |
| `coral-text` | `#B44A2A` | `#F78C6B` | Coral as text |
| `cerulean` | `#118AB2`, white text at 16px bold or larger | same | Negotiation stage |
| `cerulean-text` | `#0B6E8F` | `#5BBFE0` | Cerulean as text |
| `cerulean-fill` | `#0B6E8F`, white text | same | Cerulean behind small white text |
| `raspberry` | `#EF476F` | same | Alerts: Late, Overdue |
| `raspberry-text` | `#C42850` | `#F47A96` | Alert text |
| `raspberry-fill` | `#C42850`, white text | same | Delete buttons |
| `won` | Midnight `#073B4C`, white text | Sea Mist `#CDD8DB`, Midnight text | Won stage, the Deals won bars |
| `quiet` | Sea Mist `#CDD8DB`, Midnight text | `#3A5560`, Sea Mist text | Lost stage, Lead status, quiet fills |

- **Contrast:** text meets 4.5:1 in both modes, on the page and on panels. In dark mode the `-text` shades are lighter, so they still read on the dark page and panels. The weakest pair in dark mode is Sea Mist text on the `quiet` grey, at about 5.5:1.
- **Dark panels:** a very dark teal, a small step below the page, not black. Black stood out too sharply on the teal page. The step between page and panel is about 1.1:1 in both modes, so panels separate as gently in dark mode as white does on grey in light mode.
- **Fills don't change:** the colored fills and the text on them are the same in both modes. The two exceptions are `won` and `quiet`. Midnight would vanish on the dark page, so Won turns Sea Mist, and Lost and Lead move to a darker grey, so Won and Lost stay distinct.
- **Small white text:** Cerulean and Raspberry are too light behind it (below 4.5:1), so small text and buttons on those colors use the darker `-fill` shades.
- **The sidebar** stays Midnight in both modes.

**Stage colors.** The four open stages follow the brand's order for things side by side. Raspberry is kept for alerts, so it's never a stage color.

| Stage | Fill | Text |
|---|---|---|
| New | Sea Green | Midnight |
| Qualified | Marigold | Midnight |
| Proposal | Coral | Midnight |
| Negotiation | Cerulean | White |
| Won | `won`: Midnight, or Sea Mist in dark mode | White, or Midnight in dark mode |
| Lost | `quiet`: Sea Mist, or `#3A5560` in dark mode | Midnight, or Sea Mist in dark mode |

**Contact status colors.** Lead is `quiet`, Qualified is Marigold, Customer is Sea Green.

**Charts** follow the mode, tooltips included.

- **Revenue won:** a line in `sea-green-text`, 2.5px wide, over a flat Sea Green tint with no gradient.
- **Deals won:** bars in `won`: Midnight, or Sea Mist in dark mode.
- **Funnel:** stage colors.
- **Gridlines:** faint and horizontal only, pale grey on light and a faint Sea Mist on dark. Axis labels use `ink-muted`.

**Shapes and spacing**

- **Panels:** rounded (12px), with no outline and no shadow. White on the grey page, or dark teal on the dark page, is enough. Menus and dropdowns are the one exception, below.
- **Cards:** 8px corners. A card lifts with a soft shadow only while it's dragged.
- **Buttons and inputs:** 8px corners. Inputs are filled with the `page` color with no border, and show a 2px Sea Green ring when focused. The exceptions are the search boxes that sit on the page itself, so they're filled with `panel`: the one in the top bar, and the search in the page headers of Pipeline, Deals, Contacts and Organizations.
- **Top bar:** no fill of its own, and no border or shadow. It's the search box and the initials button on the page background. Being sticky, its background is the page color, so the page scrolling under it stays hidden without the bar showing ([app.md](app.md#app-shell)).
- **Menus and dropdowns,** the user menu and the search results included: `panel` with 12px corners and a soft shadow, since they float over the page. The highlighted row has a faint Sea Green tint.
- **Spacing:** a 4/8/12/16/24/32px scale.
- **Type sizes:**
  - page titles: 22px semibold. The dashboard has a greeting instead ([dashboard.md](dashboard.md#dashboard-screen)).
  - panel titles: 16px semibold
  - body: 14px. The Pipeline board uses 13px, so more cards fit.
  - small text: 12px
  - headline figures: 30px JetBrains Mono

**Never**

- Borders on one edge, such as a colored stripe on a card or panel, or a line along the top of the page.
- Row dividers in tables. Rows use a faint alternate tint and a hover tint instead.
- Gradient fills.
- Exclamation marks.

**Tone.** Short, plain labels: "New deal", "Log activity", "Mark won", "Mark lost", "Save", "Cancel", "Delete". Money always shows its `$`.

## Visual reference

The layouts follow the chosen mockup, `docs/mockups/4-chosen.html`.

The look follows `docs/mockups/4-chosen.html`, with screenshots beside it (`4-chosen-dashboard.png` and `4-chosen-pipeline.png`). It's the reference for comparing the app with the design. The first three mockups stay in `docs/mockups/` as the record of the options. Dark mode has no mockup. It follows the dark colors in [Brand applied](#brand-applied). The top bar, the user menu, the search results and the sign-in screen have no mockup either. They follow [app.md](app.md#app-shell), [accounts.md](accounts.md) and [search.md](search.md).
