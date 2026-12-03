# Spec: App-wide

Part of the [Accountable spec](../spec.md). Who uses the app and where, the app shell, formats and quality, and the messages and states every screen shares.

## Who and where

- **User:** one salesperson, using Google Chrome on their own computer.
- **Screens:** laptop and desktop, designed at 1440×900 and working down to 1280×800.
- **Light and dark mode:** light by default. A toggle on every page switches to dark and back ([App shell](#app-shell)). The choice is remembered in this browser, not in the data, and the saved mode is in place before the page draws, so there's no light flash on load.
- **Runs locally:** no internet needed. Data lives in a SQLite file.
- **Saving:** every change saves as it's made, with no Save-all button. Changes survive a refresh and a restart.

## Formats and quality

- **Dates:** `2026-11-19`. Date and time: `2026-11-19 14:30`, on a 24-hour clock.
- **Money:** `$12,500`, in whole dollars. Chart axes may shorten it to `$150k`; everywhere else it's written out in full.
- **Percentages:** `25%`.
- **Errors:** none in Chrome's console on any screen. A warning counts as an error.
- **Speed:** every screen loads with the sample data in under a second on an ordinary laptop.
- **Keyboard:** forms and dialogs work from the keyboard. Escape closes a dialog. Cards can be moved with the keyboard as well as the mouse.
- **No server:** if the server isn't running, the page says so in plain words ([Messages and states](#messages-and-states)).

## App shell

- **Sidebar:** a narrow icon rail, 84px wide, in Midnight. It's always this width and doesn't collapse or expand.
  - At the top is a 40px Sea Green square with a Midnight "A", standing for Accountable.
  - Each page is an icon with a short label under it, in Sea Mist: Dashboard, Pipeline, Deals, Contacts and Orgs. "Orgs" is short for Organizations, and the full name shows on hover and to screen readers.
  - The current page is a Sea Green rounded square with a Midnight icon and label.
  - **Mode toggle:** pinned to the bottom of the rail, apart from the page links, in the same icon-and-label style. In light mode it shows a moon and "Dark". In dark mode, a sun and "Light". Screen readers hear "Switch to dark mode" or "Switch to light mode". The whole app switches at once, without reloading.
- **Navigation order:** daily use, as above. Icons come from lucide.
- **Content:** 24px padding at the sides. Each page opens with a header row: the title on the left, its actions on the right. There's no top bar.

## Messages and states

- **Other messages:** "Northwind Logistics deleted." for deletes. A failed save shows the server's field errors under the fields, or "Couldn't save. Try again." if there are none. Messages are small notices at the bottom right that close by themselves after 4 seconds.
- **Saving a form** gives no message, except that a won or lost deal's message appears as in [deals.md](deals.md#stage-change-messages).
- **Empty states:** "No follow-ups due by Sunday.", "No deals won in this period yet.", "No activity yet. Log the first one above.", "No contacts match 'xyz'."
- **Loading:** faint placeholder blocks in the shape of the panels. Every screen shows them while its data loads.
- **Following the mode:** dialogs, menus, messages, the no-server banner and the loading blocks all use the current mode's colors. In dark mode, Chrome's own controls, such as the date picker and the scrollbars, turn dark too.
- **Refreshing:** after any save, everything on screen is fetched again, so no figure goes stale.
- **No server:** a banner reading "Can't reach Accountable. Check that `npm run dev` is still running, then refresh." It goes away by itself once the server answers.

The messages for moving a card are in [pipeline.md](pipeline.md#drag-and-drop), for stage changes in [deals.md](deals.md#stage-change-messages), and the delete confirmations in [records.md](records.md#deleting).
