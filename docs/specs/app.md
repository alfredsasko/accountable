# Spec: App-wide

Part of the [Accountable spec](../spec.md). Who uses the app and where, the app shell with its top bar, formats and quality, and the messages and states every screen shares. Signing in and the user menu are in [accounts.md](accounts.md), search in [search.md](search.md).

## Who and where

- **Users:** a small team of salespeople, each signing in with their own email and password ([accounts.md](accounts.md)), using Google Chrome on their own computers. They all see and change the same data.
- **Screens:** laptop and desktop, designed at 1440×900 and working down to 1280×800.
- **Light and dark mode:** Light, Dark or System, chosen in the user menu ([accounts.md](accounts.md#theme)).
- **On the web:** at its `onrender.com` address ([deployment.md](deployment.md)). It needs an internet connection. Data lives in Postgres on Supabase.
- **Saving:** every change saves as it's made, with no Save-all button. Changes survive a refresh and a restart.
- **Others' changes:** they show the next time a screen fetches its data: on opening a page and after any save. There are no live updates while a page sits open. When two people save the same record, the last save wins.

## Formats and quality

- **Dates:** `2026-11-19`. Date and time: `2026-11-19 14:30`, on a 24-hour clock.
- **Money:** `$12,500`, in whole dollars. Chart axes may shorten it to `$150k`; everywhere else it's written out in full.
- **Percentages:** `25%`.
- **Errors:** none in Chrome's console on any screen. A warning counts as an error.
- **Speed:** every screen loads with the sample data in under a second on an ordinary laptop, once the server is awake. After Render's free plan has let it sleep, the first visit takes up to about a minute ([deployment.md](deployment.md#renders-free-plan)).
- **Keyboard:** forms, dialogs, the search and the user menu work from the keyboard. Escape closes a dialog or a menu. `/` goes to the search box. Cards can be moved with the keyboard as well as the mouse.
- **No server:** if the server can't be reached, the page says so in plain words ([Messages and states](#messages-and-states)).

## App shell

- **Sidebar:** a narrow icon rail, 84px wide, in Midnight. It's always this width and doesn't collapse or expand.
  - At the top is a 40px Sea Green square with a Midnight "A", standing for Accountable.
  - Each page is an icon with a short label under it, in Sea Mist: Dashboard, Pipeline, Deals, Contacts and Orgs. "Orgs" is short for Organizations, and the full name shows on hover and to screen readers.
  - The current page is a Sea Green rounded square with a Midnight icon and label.
  - Nothing is pinned to the bottom of the rail. The theme moved to the user menu.
- **Navigation order:** daily use, as above. Icons come from lucide.
- **Top bar:** a thin bar, 56px high, across the top of every page to the right of the sidebar, above the page's header row. It sits on the page background, with no fill, border or shadow of its own, so it doesn't read as a line along the top of the page. It stays at the top as the page scrolls, with the page color behind it, so what scrolls under it is hidden.
  - On the left, the search box ([search.md](search.md)).
  - On the right, the initials button that opens the user menu ([accounts.md](accounts.md#user-menu)).
  - It stays in place while the page scrolls.
- **Content:** 24px padding at the sides. Under the top bar, each page opens with a header row: the title on the left, its actions on the right.
- **Signed out:** no sidebar and no top bar, only the sign-in screen ([accounts.md](accounts.md#sign-in-screen)).

## Messages and states

- **Other messages:** "Northwind Logistics deleted." for deletes. A failed save shows the server's field errors under the fields, or "Couldn't save. Try again." if there are none. Messages are small notices at the bottom right that close by themselves after 4 seconds.
- **Saving a form** gives no message, except that a won or lost deal's message appears as in [deals.md](deals.md#stage-change-messages).
- **Empty states:** "No follow-ups due by Sunday.", "No deals won in this period yet.", "No activity yet. Log the first one above.", "No contacts match 'xyz'."
- **Loading:** faint placeholder blocks in the shape of the panels. Every screen shows them while its data loads.
- **Following the mode:** dialogs, menus, the search results, messages, the no-server banner, the sign-in screen and the loading blocks all use the current mode's colors. In dark mode, Chrome's own controls, such as the date picker and the scrollbars, turn dark too.
- **Refreshing:** after any save, everything on screen is fetched again, so no figure goes stale.
- **No server:** a banner reading "Can't reach Accountable. Check your internet connection." It goes away by itself once the server answers. While Render wakes the server, pages show their loading blocks, not the banner.
- **Signed out:** when the server refuses a request because the sign-in has ended, the app goes to the sign-in screen ([accounts.md](accounts.md#staying-signed-in)).

The messages for signing in are in [accounts.md](accounts.md#sign-in-screen), for search in [search.md](search.md). The messages for moving a card are in [pipeline.md](pipeline.md#drag-and-drop), for stage changes in [deals.md](deals.md#stage-change-messages), and the delete confirmations in [records.md](records.md#deleting).
