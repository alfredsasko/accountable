# Spec: Sign-in, people and the user menu

Part of the [Accountable spec](../spec.md). Who can use Accountable, the sign-in screen, how names and initials are shown, and the menu under your initials. Who added and last changed each record is in [records.md](records.md#shared-record-rules). How the backend checks a sign-in is in [technical.md](technical.md#signing-in).

## People

- **A small team** shares one Accountable. Everyone works on the same organizations, contacts, deals and activities.
- **Everyone can do everything.** There are no roles or permissions.
- **Adding people:** someone with access to Supabase's dashboard adds each person there, with an email, a password and, if they like, a display name. There's no sign-up page in the app, and sign-ups are turned off in Supabase, so nobody can add themselves ([deployment.md](deployment.md#supabase-project-settings)).
- **Test accounts:** Supabase also has three shared test accounts for developers, with the same emails as the test sign-in: Jane Park, Sam Lee and `alex.morgan@example.com`. Their password is kept out of the repository, and is never the test sign-in's public password ([development.md](development.md#signing-in)).
- **Taking someone off:** they're removed or blocked in Supabase's dashboard. Records they added keep showing their name.

## Names and initials

- **Name:** the display name set on the person in Supabase's dashboard. If there isn't one, their email.
- **Initials:** up to two capital letters.
  - From the name: the first letter of the first word and of the last word. "Jane Park" gives "JP", "Jane" gives "J".
  - With no name: from the part of the email before the @, split at dots, dashes and underscores. "jane.park@example.com" gives "JP", "jane@example.com" gives "J".
- **Sample records** show the made-up teammates who added and changed them ([sample-data.md](sample-data.md)). A record with no person shows "Sample data".
- **A changed name** shows on every record the next time that person uses the app.

## Sign-in screen

Signed out, every address in the app shows the sign-in screen instead of the page. After signing in, the page that was asked for opens.

```
+-------------------------------------------------------------------------------+
|                                                                               |
|                         +---------------------------+                         |
|                         | [A] Accountable           |                         |
|                         | Sales, kept in one place. |                         |
|                         |                           |                         |
|                         | Email                     |                         |
|                         | [                       ] |                         |
|                         | Password                  |                         |
|                         | [                       ] |                         |
|                         | [        Sign in        ] |                         |
|                         |                           |                         |
|                         | No account? Ask a         |                         |
|                         | teammate to add you.      |                         |
|                         +---------------------------+                         |
|                                                                               |
+-------------------------------------------------------------------------------+
```

- **Layout:** one panel, 400px wide, centered on the page background. No sidebar and no top bar.
- **Top of the panel:** the 40px Sea Green "A" square and "Accountable" in 22px semibold, then the tagline "Sales, kept in one place." in Instrument Serif.
- **Fields:** Email and Password, labeled above, in the usual input style. The email field has the focus when the screen opens. Chrome can fill in a saved password.
- **Sign in button:** full width, Sea Green. It stays disabled until both fields are filled. While signing in it reads "Signing in…".
- **Under the button:** "No account? Ask a teammate to add you." in `ink-muted`. There's no "Forgot password" link.
- **Mode:** the screen follows the theme saved in this browser ([Theme](#theme)).
- **Keyboard:** Enter in either field signs in.

**Messages on the sign-in screen**, shown under the button in `raspberry-text`:

- Wrong email or password: "Wrong email or password."
- Supabase can't be reached: "Can't reach the sign-in service. Check your internet connection and try again."
- After a session ends on its own: "You've been signed out. Sign in again." in `ink-muted`.

## Staying signed in

- Signing in lasts until the person signs out, in this browser. Closing the tab or the browser doesn't sign them out.
- The app renews the sign-in in the background, so nobody is signed out halfway through their work.
- If the sign-in can't be renewed, such as when the person was removed in Supabase, the next request is refused and the app goes to the sign-in screen with "You've been signed out. Sign in again." Anything typed into an open form is lost.
- If Supabase is down and the server can't check a sign-in, nobody is signed out. The request fails like any other server error, and loading is tried again.
- The same goes when the sign-in has run out and Supabase can't renew it for the moment: nobody is signed out, and nothing is sent without it. The request fails with "Can't check the sign-in right now. Try again.", loading is tried again, and it works once Supabase answers.
- **Tabs:** all the tabs of one browser share the sign-in. Signing out in one tab signs out the others too, with "You've been signed out. Sign in again." Signing in, as anyone, in one tab signs in the others, on the page each was showing. A tab that changes person drops what it had loaded and any open form, so nothing typed or shown for one person is ever saved or seen as another's.

## User menu

At the right of the [top bar](app.md#app-shell).

- **Button:** a 32px Sea Green circle with the person's initials in Midnight, 13px semibold. Screen readers hear "Account menu for Jane Park". Hovering shows the name.
- **Menu,** a panel that drops down under the button, right-aligned:
  - the name in 14px semibold and the email under it in `ink-muted`. When the name is the email, the email shows once.
  - **Theme:** a segmented control with Light (sun), Dark (moon) and System (monitor), the current one filled.
  - **Sign out,** with a log-out icon.
- **Keyboard:** Enter or Space opens the menu, arrows move through it, Escape closes it and puts the focus back on the button.

## Theme

- **Choices:** Light, Dark or System. System follows the device's light or dark setting, and switches when the device does, without a reload.
- **Starts as** Light, as before.
- **Remembered in this browser,** not with the person's account. Two people sharing a browser share the theme. Signing out keeps it.
- **No flash:** the saved theme is in place before the page draws, the sign-in screen included.
- Choosing one switches the whole app at once, without reloading. The menu stays open, so the change can be seen.

How each mode looks is in [design.md](design.md#brand-applied).

## Signing out

- "Sign out" in the user menu ends the session in this browser and opens the sign-in screen. There's no message.
- Everything the app had loaded is cleared, so the next person to sign in on this browser never sees the last person's screens, even for a moment. Messages go too, such as one naming a deal just won, and an answer to a save still on its way when the person signed out shows nothing and changes nothing on screen.
