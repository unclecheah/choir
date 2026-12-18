# Choir application map

## Workspace

| Path | Purpose |
| --- | --- |
| `frontend/` | Vite project for the choir site. `index.html` loads `src/main.js`. |
| `frontend/src/components/` | Reusable JavaScript components for the viewport background, shared wait overlay, login modal, and theme switcher. |
| `frontend/src/features/events/` | Event API client, date-filtered accordion, and event details renderer. |
| `frontend/src/components/date-picker/` | Shared month grid, Singapore date helpers and optional 24-hour time fields for the header and event editor. |
| `frontend/src/components/SortableRows.js` | Reorders list items by grip with pointer and keyboard input. Scrolls the enclosing form when dragging near its edges. |
| `frontend/src/components/searchable-input/` | `SuggestionList` shares one listbox across the editor's free-text comboboxes and handles filtering, positioning and selection. |
| `frontend/src/features/events/editor/` | Shared admin Add/Edit Event dialog, editable role and hymn rows, validation and saving. |
| `frontend/src/features/events/combine/` | Admin Combine Hymns dialog and styles. Uses the editor’s hymn rows and suggestions for a separate in-memory draft. |
| `frontend/src/features/events/editor/ScoreField.js` | Connects a hymn title and type to catalogue matching, the full PDF link and field feedback. |
| `frontend/src/features/events/editor/ScorePreview.js`, `firstPage.js`, `score-preview.css` | Shared first-page popup and on-demand PDF.js renderer for the event list, Add, Edit and Combine. |
| `frontend/src/features/events/editor/EventDraft.js` | Checks the form, shows field errors and compares current values and row order with the opening draft. |
| `frontend/src/features/events/EventConfirmation.js`, `event-confirmation.css` | Shared themed confirmation for discarding edits, resetting hymns, replacing a score, recreating a Calendar entry and reviewing event deletion. Focus starts on the safe option. |
| `frontend/src/features/events/DeleteEventDialog.js` | Admin confirmation with the reviewed event, deletion consequences and a refresh action after failure. |
| `frontend/src/features/events/CalendarWarning.js` | Temporary admin warning above Notes, manual retry and confirmation for missing entries. |
| `frontend/src/styles/` | Choir styles shared across features. |
| `frontend/src/styles/themes.css` | Applies the current palette to Bootstrap, page controls, and account dialogs. The event styles use the same colours. |
| `public_html/api/index.php` | Public PHP entry point. Loads the backend bootstrap from the filesystem. |
| `public_html/config.json` | Editable public settings for themes, login options, hymns, liturgical colours, and recordings. |
| `public_html/config.example.json` | Starter copy of the public config. The event API also uses it as a fallback for missing event settings. |
| `public_html/images/` | Site artwork. `uc-marble-sm.png` is the site favicon. `backgrounds/` holds the selectable backgrounds. |
| `public_html/data/music/`, `public_html/data/ppt/` | Public files served directly by the host. |
| `backend/bootstrap.php` | Private PHP entry point. Routes background, authentication, and event requests. |
| `backend/src/` | PHP classes grouped by feature. `Auth/` handles authentication, `Events/` reads and saves events and resolves media, and `Media/BackgroundImages.php` lists viewport images. |
| `backend/src/Events/EventInput.php` | Validates the admin save payload and filters empty pairs. |
| `backend/src/Calendar/CalendarEvent.php` | Converts the validated event draft into a Calendar summary, start, end and description. |
| `backend/src/Calendar/GoogleServiceAccount.php` | Signs a short-lived OAuth assertion for read-only checks and links or event sync. |
| `backend/src/Calendar/GoogleHttp.php` | Handles verified HTTPS requests to Google's token and Calendar endpoints with timeouts and sanitised errors. |
| `backend/src/Calendar/CalendarTarget.php` | Selects the configured calendar, recognises legacy IDs and generates separate test and live IDs. |
| `backend/src/Calendar/GoogleCalendarClient.php` | Checks calendar metadata and linked entries, creates events and uses version checks for updates and deletion. |
| `backend/src/Calendar/CalendarSync.php` | Coordinates save, retry, confirmed recreation, read-only link lookup and Google-first event deletion. |
| `backend/src/Calendar/MissingCalendarEvent.php` | Signals a missing linked event after verifying the selected calendar and access. |
| `backend/bin/calendar.php` | CLI-only Google Calendar connection check, independent of the event editor. |
| `frontend/src/features/events/CalendarPreview.js` | Shows the saved entry in a themed, admin-only preview dialog. |
| `backend/src/Events/EventStore.php` | Reads events and revisions, saves and deletes event rows transactionally, and coordinates edits, deletion, Calendar sync and PDF generation. |
| `backend/src/Events/EventScores.php` | [Stage 10D](#combine-hymns-generation-stage-10d) request validation, overwrite confirmation and score generation. |
| `backend/config/local.example.php` | Sample private MySQL, session cookie, mail and Calendar settings. |
| `backend/database/migrations/auth.sql` | MySQL schema for authentication. Existing event, role, and hymn schema references are in the sibling `choir design` folder. |
| `backend/bin/auth.php` | CLI commands to migrate the authentication schema, create active admin or member accounts, and prune expired authentication records. |
| `backend/bin/events.php` | CLI commands to check the legacy event tables and prepare the database for event saves. |
| `backend/src/Events/EventMigration.php` | Checks event columns, storage engines, keys and row integrity. Applies only the missing event ID and ordering changes. |
| `backend/lib/fpdf/`, `backend/lib/fpdi/` | Bundled third-party PDF libraries shared by the web generator and local scanner. |
| `backend/src/Pdf/ScoreDocument.php` | Loads both libraries and imports score pages for the merger and scanner. |
| `tools/pdf/` | Local [score PDF utility](#score-pdf-utility) for scanning and conversion, including backups, upload copies and reports. |
| `backend/src/Media/ScoreMerger.php` | [Stage 10C](#score-merger-stage-10c) ordered PDF assembly and verified replacement of a combined score. |
| `backend/tests/ScoreMergerTest.php` | CLI regression checks using disposable scores and output folders. |

## Development

The signed-in choir page and dialog panels have a 360px minimum width. Login and account dialogs lock the page behind them. The full-viewport dialog supplies the horizontal scrollbar on narrower screens and the vertical scrollbar on shorter screens. The panel itself has no scrollbar. The wait overlay leaves the page scrollbar in place while event details load.

Start the PHP server from the project root.

```powershell
php -S 127.0.0.1:8080 -t public_html
```

From `frontend/`, install the dependencies with `npm install` and start Vite with `npm run dev`. Vite proxies `/api/`, `/config.json`, `/data/`, and `/images/` to the PHP server so the browser uses the same paths as production.

Add JPG, JPEG, PNG, WebP, AVIF, or GIF files to `public_html/images/backgrounds/` during development. PHP scans this directory on each background-list request, and the page picks one image at random each time it loads.

Copy `public_html/config.example.json` to `public_html/config.json` to serve local runtime settings. Copy `backend/config/local.example.php` to `backend/config/local.php` and fill in the MySQL settings to enable authentication. Use `npm run build` from `frontend/` to produce `frontend/dist/`.

## Wait overlay

Create one `WaitOverlay` instance in the app entry point and share it with features that make the user wait. This example shows the overlay for the background load on its own. The choir app uses the same overlay while checking the session and loading the background together.

```js
import { ViewportBackground } from './components/background/ViewportBackground.js';
import { WaitOverlay } from './components/loading-overlay/WaitOverlay.js';

const waitOverlay = new WaitOverlay({ logoUrl: '/images/uc-marble-sm.png' });
const background = new ViewportBackground(document.getElementById('viewport-background'));
void waitOverlay.run(() => background.showRandom());
```

Pass a function to `run()` so the overlay opens before the operation starts. You can await the returned promise to get the operation's result or handle its error. The overlay fades out after the last active operation settles. If a new wait starts during that fade, the overlay stays open.

When separate callbacks start and finish the work, use `const finish = waitOverlay.begin()` in the start callback and call `finish()` when the operation succeeds, fails, or is cancelled. Each call to `begin()` returns a completion function for that specific wait.

To port the component, copy the `loading-overlay/` folder and import `WaitOverlay.js` from the other app's entry point. Pass a `logoUrl` and optionally a `label` when creating the instance. Vite includes the component stylesheet in the app build.

## Login and accounts

The app checks the current PHP session on startup. When signed out, it hides the choir page and automatically shows the login modal. A click outside the modal fades it out and reveals the background. Clicking the exposed background reopens the same login view, including any in-progress email link. The background, choir page, wait overlay, and dialogs use short fades. The login form fades between views. Reduced-motion preferences skip these transitions. The standalone modal takes an auth client, an optional shared `WaitOverlay`, and an `onSignIn` callback. The example assumes `waitOverlay` is the app's existing instance.

```js
import { AuthClient } from './components/login-modal/AuthClient.js';
import { LoginModal } from './components/login-modal/LoginModal.js';

const auth = new AuthClient('/api/index.php?resource=auth');
const modal = new LoginModal({
	client: auth,
	waitOverlay,
	logoUrl: '/images/uc-marble-sm.png',
	title: 'Christus Dominus Choir',
	onSignIn: ({ user }) => console.log(user.displayName),
});

const state = await waitOverlay.run(() => auth.state());
modal.setOptions(state.options);
document.getElementById('open-login').addEventListener('click', () => modal.open());
```

To reuse the UI, copy `frontend/src/components/login-modal/` and install `bootstrap-icons` in the other Vite app. The modal imports its own CSS and works with any adapter that provides `submit(action, fields)` and returns the same response shape. The PHP classes under `backend/src/Auth/`, schema, and CLI can also be reused. The HTTP entry point supplies the web root and private config path to `AuthController`.

### Database and account creation

The auth service uses PHP 8.1 or later with PDO MySQL. Set the private database DSN and credentials, back up the target database, then run the migration from the project root.

```powershell
php backend/bin/auth.php migrate
```

The CLI renames an existing `users` table to `auth_users` in place, preserving IDs and password hashes. It checks for duplicate usernames, duplicate emails, and usernames that match another account's email. If both table names already exist, reconcile the two before running the migration. For a fresh database, it creates `auth_users` with the existing account fields. The additional tables are `auth_tokens` for verification, reset, and persistent sign-in, `auth_invites` for address-bound invitations, and `auth_rate_limits` for throttling. Update any legacy code that still queries `users` before switching over.

To create a regular member who can sign in immediately, run this in PowerShell 7 from the project root. Replace the sample username, email and display name with the member's details.

```powershell
(Read-Host 'New member password' -AsSecureString | ConvertFrom-SecureString -AsPlainText) |
	php backend/bin/auth.php create-member ctk ctk@example.com 'CTK Choir'
```

To create an administrator, use `create-admin`.

```powershell
(Read-Host 'New admin password' -AsSecureString | ConvertFrom-SecureString -AsPlainText) |
	php backend/bin/auth.php create-admin choir-admin admin@example.com 'Choir Administrator'
```

Both commands activate the account immediately without sending an invitation or requiring approval. The CLI reads a nonempty password from standard input and accepts even one character. Web signup and password reset still require at least 15 characters.

Email addresses remain unverified by default. This allows sign-in but prevents password reset by email. Append `--email-verified` after the display name only if you have already confirmed ownership of the address.

Schedule `php backend/bin/auth.php prune` on the host to remove expired and used tokens and stale rate-limit records.

### Runtime settings and mail

Edit `public_html/config.json`. The top-level `defaultUser` prefills `ctk` by default and puts the cursor in the password field. An empty value leaves the username field blank and puts the cursor there. The PHP API reads `defaultUser` and the options in the `login` object on each request and publishes them in the session response. Reload the page to see changes to the modal.

| Setting | Behavior |
| --- | --- |
| `forgotPassword` | Enables password-reset emails for active accounts with a verified email address. |
| `rememberMe` | Shows the opt-in checkbox. Remembered sign-ins have a 30-day expiry and rotate their token when they restore a session. |
| `signUp` | Enables signup using the modes below. |
| `signUpModes` | Accepts `["approval"]`, `["invitation"]`, or `["approval", "invitation"]`. |

For approval signup, the member follows the email link and confirms the password they chose. A signed-in admin then uses **Manage access → Awaiting approval** to activate the account. For invitation signup, an admin uses **Manage access → Invite a member**. The recipient uses that link and its email address to create an active account. When both modes are enabled, a signup without an invitation uses the approval flow.

The API is under `/api/index.php?resource=auth`. Use `action=state` for session and option checks. Admins can GET `pending`. Login, logout, signup, verification, reset, invitation, and approval are JSON POSTs with an `X-CSRF-Token` header from the state response. `AuthClient` handles that header and session cookies. The frontend opens mail links containing `#auth=verify`, `#auth=reset`, or `#auth=invite` and submits the one-time token when the user completes the form.

#### Local testing

Use these values in the `auth` section of `backend/config/local.php` when Vite is running at `http://localhost:5173/`.

```php
'auth' => [
	'cookie_prefix' => 'choir_auth',
	'secure_cookies' => false,
	'base_url' => 'http://localhost:5173/',
	'mail_from' => 'choir@example.test',
],
```

Set `base_url` to the exact Vite address you open in your browser, including the port. Verification, password reset, and invitation links open the frontend at that address. PHP serves the API on port `8080`.

For email testing on Windows, start a local mail catcher. If it listens on SMTP port `1025`, use this PHP server command from the project root.

```powershell
php -d SMTP=127.0.0.1 -d smtp_port=1025 -S 127.0.0.1:8080 -t public_html
```

`choir@example.test` is a test sender for the local catcher. Leave `mail_from` empty if you only need to test sign-in.

#### StableHost mail

In the shared host's private `backend/config/local.php`, set `auth.base_url` to the site's HTTPS URL, set `auth.secure_cookies` to `true`, and set `auth.mail_from` to a mailbox created in StableHost cPanel. `AuthMail` sends through PHP `mail()` using that address for From and Reply-To.

## Choir events

The signed-in page starts at today's date in Asia/Singapore. It lists up to `maxEvents` in one accordion from midnight on the selected date, earliest first, including any events earlier that same day. Hover over a header to see its event ID. The page loads the first event through the shared wait overlay and opens it when its details are ready. When another event is selected, the current card stays open until the new details arrive. Changing the date clears the previous list and opens the first result for the new date.

The 8px stripe at the start of each event header shows the liturgical colour. The expanded event shows Notes, Roles, Hymns and available event files in that order. Nonempty notes have a 3px vertical bar in the theme's heading colour. The role and person columns align with the hymn type and title columns, with a fixed 140px width for role and type. When the table's available width is 40rem or less, each role and hymn stacks its fields vertically. A PDF icon precedes each linked score. An external general recording uses an icon link with an accessible name.

The title bar, event container, and event cards use fixed padding. Event headers and bodies share a 16px side inset.

Admins can open **Add Event** next to the date picker or **Combine hymns**, **Edit** and **Delete** at the bottom of an expanded event. **Delete** requires confirmation before permanent removal. `main.js` checks the session role and passes the admin actions template from `frontend/index.html` to `EventList`. Members see only the event details and file links.

| Request | Behaviour |
| --- | --- |
| `GET /api/index.php?resource=events&action=list&from=YYYY-MM-DD` | Summary fields from `events`, sorted by local `timestamp` then `id`. |
| `GET /api/index.php?resource=events&action=detail&id=123` | The event note and rows from `roles` and `hymns` for `eventid = 123`, ordered by each row's `id`. |
| `GET /api/index.php?resource=events&action=editor&id=123` | Admins only. `EventStore::editor()` reads the event ID, title, Singapore date and time, note, Calendar ID, last modification time and ordered rows in one transaction. Includes child IDs and legacy hymn book values. |
| `GET /api/index.php?resource=events&action=catalogue` | Admins only. `EventMedia::scoreCatalogue()` returns PDF filename stems in `books.Hymns` and `books.Psalms`, retaining catalogue tags. |
| `POST /api/index.php?resource=events&action=save` | Admins only. Requires a JSON body and the session's `X-CSRF-Token`. Returns the saved event ID and Singapore date. |
| `POST /api/index.php?resource=events&action=delete&id=123` | Admins only. Requires `X-CSRF-Token` and a JSON object with exactly `revision` and `gcalid` from the reviewed snapshot. Returns `{"deletedId":123}` after successful deletion. |
| `POST /api/index.php?resource=events&action=combine&id=123` | Admins only. Requires `X-CSRF-Token` and JSON with `revision`, `part`, ordered `scores` and optional `replace`. Returns a confirmation request or the published page count. |
| `POST /api/index.php?resource=events&action=calendar-sync&id=123` | Admins only, test or live mode, requires `X-CSRF-Token`. Send `{}` to retry or `{"recreate":"<previous Google ID>"}` after confirmation. Returns `calendarWarning` as an object or null. |
| `GET /api/index.php?resource=events&action=calendar-link&id=123` | Admins only. Returns Google's verified event link and matching ID when available in test or live mode, otherwise a null link. |

All routes require an active session and use the existing MySQL connection settings. The legacy `events.timestamp` column is a Singapore-local `DATETIME`.

### Event database preparation

The CLI uses the connection in `backend/config/local.php`. From the project root, run the read-only check on the test database first.

```powershell
php backend/bin/events.php check
```

Check the configured host and the reported database name. Back up the three tables and pause other writers before preparing them. Replace `DATABASE_NAME` with the exact connected database name. Each ALTER commits separately. If interrupted, run the check again to see the remaining work.

```powershell
php backend/bin/events.php prepare DATABASE_NAME
php backend/bin/events.php check
```

Both commands check all three existing InnoDB tables. Incompatible columns or keys, duplicate positions and orphaned children block preparation. Missing event titles or dates, people without roles and hymn titles without types produce warnings. The commands leave legacy field values and row numbering intact.

Preparation adds `AUTO_INCREMENT` to the existing `events.id` primary key and adds `PRIMARY KEY (eventid, id)` to `roles` and `hymns` where missing. It then verifies the definitions and row counts. Repeating preparation on a ready database performs no schema changes. Event IDs may have gaps. Each child ID represents a position within its own event and table.

#### Live migration in phpMyAdmin

Use this procedure once for the legacy schema, before enabling the new editor. The CLI above is an alternative. Confirm the selected host and database, pause writes on the old site and keep them paused through verification. Avoid running the old `MAX(id) + 1` writer alongside the new editor.

1. In phpMyAdmin select the live database, choose **Export → Custom → SQL**, select `events`, `roles` and `hymns`, include **structure and data**, then download the file privately. Verify it restores into a separate empty database and compare the counts below. A shell alternative is `mysqldump -u USER -p --single-transaction --no-tablespaces --result-file=choir-events-before.sql DATABASE_NAME events roles hymns` from a private directory.
2. Run the following read-only SQL in the SQL tab. Save the results. Check the database name, three InnoDB tables, signed `INT NOT NULL` ID fields and existing primary key on `events(id)`. Check that `events.id` has no custom default or comment. Stop for unexpected keys or constraints, or if any of the last five queries returns rows. Review those records before changing the schema.

```sql
SELECT DATABASE() AS target_database;
SHOW CREATE TABLE events;
SHOW CREATE TABLE roles;
SHOW CREATE TABLE hymns;
SELECT (SELECT COUNT(*) FROM events) AS event_count,
       (SELECT COUNT(*) FROM roles) AS role_count,
       (SELECT COUNT(*) FROM hymns) AS hymn_count,
       (SELECT MAX(id) FROM events) AS highest_event_id;
SELECT id FROM events WHERE id <= 0 OR id = 2147483647;
SELECT eventid, id, COUNT(*) FROM roles GROUP BY eventid, id HAVING COUNT(*) > 1;
SELECT eventid, id, COUNT(*) FROM hymns GROUP BY eventid, id HAVING COUNT(*) > 1;
SELECT r.eventid FROM roles r LEFT JOIN events e ON e.id = r.eventid WHERE e.id IS NULL;
SELECT h.eventid FROM hymns h LEFT JOIN events e ON e.id = h.eventid WHERE e.id IS NULL;
```

3. Run only the missing changes, one statement at a time. Skip the first if `events.id` already has `AUTO_INCREMENT`. Skip a child table if it already has the exact composite primary key. Each statement commits independently and may lock or rebuild the table. Stop on error and repeat the checks before continuing.

```sql
ALTER TABLE events MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT;
ALTER TABLE roles ADD PRIMARY KEY (eventid, id);
ALTER TABLE hymns ADD PRIMARY KEY (eventid, id);
```

4. Repeat step 2. Confirm unchanged counts and highest ID, the three expected key definitions and `AUTO_INCREMENT` on `events.id`. Check the next ID is above the highest existing ID with `SHOW TABLE STATUS LIKE 'events';`. Reopen an existing event and check its rows before allowing writes. If recovery is necessary, keep writes paused and verify the backup in a separate schema before replacing anything. SQL `ROLLBACK` cannot undo these alterations.

### Event editor

`main.js` creates one `EventEditor` for both workflows. **Add Event** starts with the selected date and configured Singapore time. **Edit** uses the ID bound to the current card when `EventList` renders its actions. Each click requests fresh editor data and displays the event ID, title, date and time including seconds, multiline note, read-only Google Calendar ID when available, roles and hymns. Empty lists stay empty on Edit. The draft keeps the event ID and revision. Each row retains its original ID and any hymn book value during reordering.

If an event cannot be read, the card stays open and displays the error beside its actions. Click **Edit** again to retry. The editor never falls back to the accordion's earlier copy. Refreshing the list aborts pending edit requests. The member detail response omits the Calendar ID, modification time and row metadata.

The header and editor both use `DatePicker`. Type `27 Dec 2026` in the header or `27 Dec 2026 10:00:00` in the editor. The calendar button or Alt+Down opens the month grid. Arrow keys move between dates and Enter selects one. Selecting a header date refreshes the list immediately using `YYYY-MM-DD`. In the editor, **Done** applies the date and time to the draft. Escape dismisses the picker without committing its selection. The dates and times stay in Singapore time regardless of browser time zone.

`EventRows` creates paired Role/Person and Hymn type/Hymn fields. Add starts with one blank role and one row per configured hymn type. Add role and Add hymn append a blank pair and focus its first field. Drag a grip or focus it and use Up/Down to reorder within the section. Each trash button removes only its draft row.

`EventSuggestions` shows every configured Role and Hymn type on focus. Person is plain text. Hymn suggestions start after two characters and match every whitespace-separated term anywhere in the title, in any order and case. A Psalm type or a search starting with “Psalm” puts Psalms first. Other searches put Hymns first. Both books remain searchable. Select by click, tap or Up/Down and Enter. Escape dismisses the open list. Free text is always allowed.

The editor requests a fresh catalogue under the wait overlay for both Add and Edit. Searches run locally. If only the catalogue is unavailable, manual entry remains available with a notice. An authentication or permission denial prevents the editor from opening.

The 360–800px panel uses the current theme and shared dialog fade. Its body scrolls between the header and footer. Outside clicks are ignored.

**Check** validates the draft locally, shows inline errors and focuses the first invalid field. The footer reports how many fields need attention. Title and a valid Singapore date and time are required. Past dates and duplicate entries are allowed. Person requires Role and a hymn title requires Hymn type. The website and Calendar keep the role or hymn type visible and leave missing names and titles blank. The website also leaves the media cell blank for an unassigned hymn. Free-text titles need no matching PDF. Text lengths follow the legacy column limits.

**Cancel** or Escape compares the current fields and ordered rows with their opening values. Completely blank pairs are ignored. An unchanged or restored draft closes immediately. Otherwise **Keep editing** (also Escape in the confirmation) preserves the draft and **Discard changes** closes it. Escape dismisses an open suggestion list or calendar first. Closing returns focus to the opener without refreshing the date filter or accordion. A change of admin account or loss of admin access dismisses the editor and clears its draft.

**Add Event** and **Save Changes** run the same checks and submit once under the wait overlay. The server validates the draft again, skips blank pairs and requires a type even for legacy hymn titles. An add sends a null ID. An edit sends the existing ID and the revision from the editor read. The revision covers event content, modification time and ordered child rows, including book values. It excludes the read-only Calendar ID. A locked reread detects conflicts even within one second. A conflict returns HTTP 409 and leaves the draft open for copying before reopening the latest event.

The transaction inserts an event or updates its existing ID in place, sets `updated` in Singapore time and writes both child lists from position 1. Existing Calendar IDs stay untouched. The server looks up each retained hymn's book by its original position in this event. New hymns have a null book. Failed writes roll back. The client never automatically repeats a POST. After success the header switches to the saved date and the accordion opens the saved ID. An optional `id` on the list request reserves the last slot if needed to include the saved event on that date.

### Google Calendar preview (Stage 8A)

The private `calendar` section in `backend/config/local.php` controls the next save without a frontend rebuild. See `backend/config/local.example.php`. The website stores the event in MySQL in every mode.

| `calendar.mode` | Behaviour |
| --- | --- |
| `preview` | After a successful admin save, PHP adds `event.calendarPreview` to the response. The dialog opens after the editor closes. Press **Done** or Escape to continue to the saved date and expanded event. |
| `off` | Go directly to the saved event. This is also the fallback for missing or unrecognised settings. |
| `test` | Sync the saved event to the separate test calendar. See Stage 8C below. |
| `live` | Sync the saved event to Christus Dominus using production mappings. See Stage 8E before enabling. |

Set `duration_minutes` to a positive integer, default 60. The start uses the site's Singapore clock including seconds. The preview uses the configured `timezone`, default `Asia/Singapore`, even when the administrator's device is in another zone. It shows the end date when the event crosses midnight.

The preview uses the same validated rows as the save. It includes nonempty Notes, Roles and Hymns in order. Each role has its own line. Consecutive hymns of the same type share a heading. Unassigned roles and hymn types with no title keep their bracketed labels. All field values display as plain text. If the preview cannot be generated, the response includes a null preview and the dialog explains that the event was saved.

Only `test` and `live` contact Google during saves. The CLI checks below can run independently of the selected mode.

### Google Calendar connection check (Stage 8B)

Use PHP CLI with cURL, OpenSSL and a trusted CA bundle. In the private `backend/config/local.php`, set `calendar.calendar_id` to the shared calendar's ID. The development site stores the service-account key beside `local.php` in `backend/config/choir-gcal-write.json` and sets `calendar.credentials_file` to `__DIR__ . '/choir-gcal-write.json'`. Git ignores both private files. Keep the key outside the public directory. On the shared host, the same setting resolves to `/choir/config/choir-gcal-write.json`. Preserve the host's private configuration and key during deployment.

Run this command from the project root even when the site is in preview mode.

```powershell
php backend/bin/calendar.php check
php backend/bin/calendar.php check-test
```

The command requests a token scoped to `calendar.events.readonly`. It uses [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) with `fields=summary,timeZone,accessRole` to request only calendar metadata. The token stays in memory for this check. The command does not connect to MySQL, list individual entries, change sharing or write events. There is no web route for this command.

| Exit code | Meaning |
| --- | --- |
| `0` | Google returned the calendar metadata and a sharing role of `writer` or `owner`. An actual write still requires separate verification. |
| `1` | Configuration, connection, authentication or API failure. Check the reported issue, including the calendar ID and sharing for a 404. |
| `2` | Google returned metadata with a role that does not permit editing. |

The `check` command targets `calendar_id` (Christus Dominus). The `check-test` command targets `test_calendar_id` (Christus Dominus – Test). Both reject an unexpected name. Check the time zone and role before enabling saves.

### Test Calendar integration (Stage 8C)

Keep `calendar_id` set to the original calendar. Set `test_calendar_id` in private PHP configuration to the ID of the separate **Christus Dominus – Test** calendar. Share only the new calendar with the service account using **Make changes to events**. Verify `check-test` reports the test name, Asia/Singapore and a writer or owner role.

Use a dedicated local test database with its own `events.gcalid` values. Back up the original mappings before clearing copied production IDs. The local Stage 8C backup contains SQL updates keyed by event ID. To restore those mappings, disable test sync first, verify the target and review the backup against current local IDs. Never copy test IDs to production.

Set `calendar.mode` to `test` only in the local test installation. After each successful save, PHP obtains a per-event database advisory lock and rereads the latest saved event. No database transaction stays open during Google requests. The client rejects the production ID, a different calendar name, insufficient permissions and mappings from another calendar. There is no bulk import.

New test IDs combine a 20-character prefix derived from the test calendar ID with the 10-digit zero-padded event ID. Inserts carry the local ID as a private extended property. If Google reports an existing ID, the client verifies ownership before applying the latest edits. A conditional PATCH sets only the summary, start, end and description. The site records a confirmed ID without changing `updated` or invalidating an editor revision. A failed sync leaves the local save intact and shows a temporary admin warning above the event details. Saving again retries the sync.

### Calendar recovery and editor link (Stage 8D)

If sync fails after a successful save, the expanded card shows an admin warning above Notes. **Retry Calendar Sync** rereads the latest saved details under the same per-event lock. It never resubmits the editor draft. A successful retry removes the warning silently. The next save also attempts sync. Changing dates, signing out or reloading clears the temporary warning. There is no failure table, scheduled retry or automatic replay of a POST.

After verifying the selected calendar name and write access, a cancelled event or an event lookup returning 404 or 410 enables **Recreate Entry**. Calendar access errors, network failures and ownership mismatches allow retry only. Confirmation checks the previous mapping and looks up the entry again. A restored entry is updated in place. A missing entry gets a replacement ID made of `r` (test) or `s` (live), 13 characters of the calendar hash, a six-digit replacement number and the ten-digit local event ID. This fits `CHAR(30)` and gives the same replacement ID on a repeated attempt after a lost response. The database replaces the previous ID only after Google confirms the new entry and only if the mapping still matches.

**Edit Event** shows the read-only ID immediately. A separate read-only request checks ownership and retrieves Google's `htmlLink`. The external-link icon appears beside the matching ID and opens the event in a new tab. Editing remains available when Google is unreachable.

### Production Calendar sync (Stage 8E)

**Keep the local test installation in `test` mode.** Its copied production mappings were cleared for testing. Switching this database to `live` could create duplicate entries. On the shared host keep the production database and its original `events.gcalid` values. No Calendar schema change or bulk sync is required.

Live mode treats a unique existing Google-issued ID as the link to the legacy entry. The server fetches that exact ID from **Christus Dominus** and checks the response ID and ETag. Older entries may lack the private `choirEventId` marker. A conflicting marker, duplicate local mapping or generated ID from another calendar or event blocks the update. PATCH sends only the title, start, end and description. Guests, colour, location and other Google fields are left intact.

An empty mapping creates an entry on the next save, even for a past event. New live IDs use `p`, 19 characters of a calendar-specific hash and the ten-digit local event ID. New entries and replacements carry the private marker. A conflicting insert is recoverable only when the existing entry has the expected ID and matching marker. A missing legacy entry follows the Stage 8D confirmation flow.

#### Rollout on the shared host

1. Back up the production database and private configuration. Set the host's `calendar.mode` to `off` or `preview` before deploying. **Earlier versions treated `live` as disabled.** Keep the host's own credentials, production database settings and `calendar_id`. The host can leave `test_calendar_id` blank. If supplied, it must differ from `calendar_id`.
2. Review the production mappings with these read-only queries. Resolve duplicates and test IDs. Check blank mappings against Google before saving those events to avoid creating a second copy.

```sql
SELECT DATABASE() AS target_database;
SELECT GROUP_CONCAT(id ORDER BY id) AS event_ids, COUNT(*) AS mapping_count
FROM events
WHERE gcalid IS NOT NULL AND gcalid <> ''
GROUP BY BINARY gcalid HAVING COUNT(*) > 1;
SELECT id, title, `timestamp` FROM events
WHERE gcalid IS NULL OR gcalid = '' ORDER BY `timestamp` DESC;
SELECT id, title FROM events
WHERE gcalid REGEXP '^([0-9a-f]{20}|r[0-9a-f]{13}[0-9]{6})[0-9]{10}$';
```

3. From the private backend directory run `php bin/calendar.php check`. Verify **Christus Dominus**, **Asia/Singapore** and **writer** or **owner**. This check only reads metadata.
4. When ready, set `'mode' => 'live'` in the host's private `config/local.php`. Open a known mapped event in Edit and follow its Google link. On the first intended save, verify that the original entry changed in place and the ID stayed the same. For the first new event, verify one entry and a saved ID.
5. To stop sync, set the host's mode to `off`. This preserves database saves and existing mappings. It does not undo earlier Google updates. Review affected events individually before retrying. Changing modes never triggers a backfill.

### Delete Event confirmation (Stage 9A)

**Delete** requests a fresh admin snapshot through `EventClient.snapshot()` and the existing `editor` GET route under the wait overlay. Edit shares this read. Only Edit goes on to request the score catalogue. A failed read displays an error beside the card actions. A list refresh cancels the request. A change of account or loss of admin access dismisses the dialog.

The confirmation shows the title, Singapore date and time including seconds, event ID and consequences. The Calendar sentence appears only for a stored Google ID. **Cancel** starts focused. Before submission, Cancel and Escape return focus to the same Delete button and preserve the filter and open card. Outside clicks are ignored.

### Delete Event storage (Stage 9B)

`EventStore::delete()` handles the database work. No schema change, pending-deletion table or file cleanup is required.

Edits, Calendar sync and deletion now take the same `choir-calendar-<id>` advisory lock. A busy edit or deletion returns a conflict after five seconds. New events still use automatic ID allocation. An edit releases the lock after committing, and the subsequent sync reacquires it and rereads the event.

1. Pass the event ID, reviewed SHA-256 revision and exact stored `gcalid`. The revision excludes the Calendar link. A mismatch in either value or a missing event stops deletion.
2. For a linked event, first check the locked event and its ordered rows and reject duplicate mappings. End this transaction before invoking the Calendar removal callback with the event ID and stored Google ID. The advisory lock remains held. Only an explicit `true` for confirmed removal or verified absence allows deletion to continue. A missing callback, failure or uncertain outcome preserves the local event.
3. In the final transaction, lock and check the event, children and mapping again. Delete roles and hymns by `eventid`, then delete the parent by `id`. Require exactly one parent row and roll back on failure. Unlinked events (NULL or empty string) go directly to this transaction. Release the advisory lock on success or failure.

### Google Calendar deletion and recovery (Stage 9C)

`CalendarSync::delete($id, $revision, $storedId)` coordinates both systems. Unlinked events skip Google entirely. Linked events require `test` or `live` mode and pass the Stage 9B checks before contacting Google.

The client checks the configured target, calendar name, write access, exact entry ID and ownership using the same rules as sync. Only legacy live entries may lack the ownership marker on an active event. A recurring series cannot be deleted through a single choir event. The client sends one [Events.delete](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete) request with no body, `sendUpdates=none` and the [If-Match version check](https://developers.google.com/workspace/calendar/api/guides/version-resources) using the entry's ETag. Only an empty HTTP 200 or 204 confirms a successful DELETE.

| Outcome | Recovery |
| --- | --- |
| Entry already cancelled or missing | Recheck calendar access before allowing local deletion. A 404 or 410 from DELETE requires another lookup of the exact entry. A missing calendar or lost access blocks deletion. |
| Version conflict (412), failed checks, timeout or unexpected response | Keep the local event. Review the Google entry before a new confirmation. Never automatically repeat DELETE or recreate the entry. |
| Google removal confirmed, then MySQL fails | Reread the local event. If it is gone, deletion is complete. If it remains, report the partial result and require fresh review. If MySQL is unreachable, report the uncertainty and refresh the list when available. |
| Fresh confirmation after partial failure | Check the revision, mapping and remote state again. Verified absence lets MySQL finish without a second Google write. |

### Delete Event workflow (Stage 9D)

**Delete Event** submits once under the shared wait overlay. The API checks the current admin session, CSRF token, JSON body, positive event ID and reviewed revision and Calendar mapping. Preserve NULL and empty strings exactly as returned by the editor. Past and future events follow the same flow. All files stay in place, including combined scores and PPTs.

On success, the accordion reloads from the selected date and clears old Calendar warnings. It opens and focuses the next event by Singapore start time and ID, falling back to the previous event or the empty list message. If the list fails to load, **Retry** repeats only the read.

A lost, malformed or unconfirmed response triggers an admin snapshot read. Only a 404 containing the matching `missingId` confirms absence. A stale review, expired request or other failure displays an inline error and disables resubmission. **Refresh list** or Escape closes the error and reloads the current list, preferring the original event if it remains. Start a new confirmation to try again. Session refresh never replays a delete POST.

### Delete Event verification and deployment (Stage 9E)

On 16 December 2026 the production build ran locally in the [shared host layout](#shared-host) with a temporary PHP site and disposable MariaDB. Chrome opened and cancelled the dialog, then confirmed deletion of one guest-free event on **Christus Dominus – Test**. A separate Google lookup returned `cancelled` for that ID. The event, role and hymn tables were empty afterward. Local Calendar mode stayed in `test`. The production host and live Calendar writes have not been tested.

For repeat testing, use a separate database, synthetic accounts and a new disposable event with its own ID, role and hymn. Keep existing records, including local event **#543**, out of deletion tests. Verify the calendar name and write access with `php backend/bin/calendar.php check-test` before creating a real test entry.

| Check | Expected result |
| --- | --- |
| Cancel, Escape and keyboard navigation at 360px in all four themes | No POST. The same date, expanded event and Delete button keep their place. |
| Member, expired session, invalid CSRF token, incorrect method or malformed body | Access or input error before deletion. |
| Stale revision, changed link, duplicate mapping or competing edit | No deletion of unreviewed data. A manual refresh obtains the current state. |
| Double click, lost reply or failed list reload | One POST per confirmation. Recovery reads the event or reloads the list. |
| Simulated Google timeout, lost access, changed ETag or MySQL rollback | Follow the [recovery table](#google-calendar-deletion-and-recovery-stage-9c). Verify that the site retains all local rows on rollback. |
| Successful deletion, including same-time events and the last card | Correct next, previous or empty-state focus. Shared media, combined PDFs and both numbered and fallback PPTs remain unchanged. |

#### Deploying Delete Event

1. Back up the previous release, private settings and database. Pause admin writes during deployment. Run `php bin/events.php check` from the private host directory and follow [database preparation](#event-database-preparation) if necessary. Delete adds no schema changes. Check the [production mappings and calendar](#rollout-on-the-shared-host) before enabling linked deletions.
2. Build with `npm.cmd --prefix frontend run build`. Publish the matching PHP code and public API first, then the new hashed assets and finally `index.html`. Keep the previous assets available for open tabs. Follow the [directory table](#shared-host) and preserve the host's config, private key and data. Never upload local credentials or test mappings.
3. Confirm that the host's own `calendar.mode` and target are correct. **Modes `off` and `preview` block linked deletions only.** An unlinked event can still be permanently deleted. Run `php bin/calendar.php check` from the private host directory to check the production calendar without writing.
4. Reload the site. Check the member view, then as an admin open **Delete**, verify the event details and press **Cancel**. Confirm that the date and focus are preserved. Keep destructive checks on the isolated test installation. Resume writes after verification.

**Rollback.** Pause admin writes and restore the matching previous backend, API and frontend. Rolling back code cannot recover deleted data. For an interrupted deletion, check both the exact event ID and Calendar entry before retrying. For an unintended deletion, restore the backup to a separate database and review the affected event and its children before restoring those rows. Verify the Calendar entry and mapping separately before resuming sync.

### Combine Hymns draft (Stage 10A)

**Combine hymns** opens for admins on past and future events. Each opening uses `EventClient.editorData()` to read a fresh event and score catalogue under the wait overlay. The modal displays the event ID, title and Singapore start time with seconds. It starts on **Vocals**. Switching to **Musician** retains the same editable list so the admin can substitute arrangements manually.

Set `hymns.defaultHymns` in the public runtime config to an ordered list of paths relative to `data/music/scores/`. The default is `[]`. For example, the following property belongs inside `hymns` alongside `types`.

```json
"defaultHymns": [
	"Hymns/A Banquet Is Prepared [SPG001].pdf",
	"Psalms/Psalm 008 - How Great Is Your Name (AC).pdf"
]
```

Each `Hymns/<title>.pdf` or `Psalms/<title>.pdf` entry adds an editable row of type `--` before the event’s titled hymns. The draft retains the book and shows the title without the directory or extension. Malformed paths are ignored. Event rows without titles are omitted. Duplicates are preserved. The list can start empty.

Add, Edit and Combine share `EventRows`, `EventSuggestions` and `SortableRows`. Long hymn titles wrap and grow with the field. Pasted line breaks become spaces. Enter selects a highlighted suggestion. Only Combine allows a title without a type. Adding, removing, reordering and editing rows changes only the combination draft.

**Reset** confirms before restoring the opening rows, keeping the selected version. **Cancel** and Escape protect changes to the list or version. Escape closes an open suggestion list first. Outside clicks are ignored. Closing returns focus to the accordion action. Changing admin or losing access dismisses the draft.

Editing the draft leaves the event, Calendar and files unchanged. Local checks used the Vite build and isolated Chrome with mock responses, including 360px layout, all four themes, keyboard and pointer ordering, long titles, discard and reset, missing data, member visibility and cancellation of Delete on a synthetic event.

### Score matching and previews (Stage 10B)

Members and admins can preview individual scores on the main page. Hover over just the PDF icon for 350 ms or focus the hymn link with the keyboard. Moving across the title alone does not trigger a preview. Clicking or tapping either the title or icon opens the full score in a new tab. The accordion uses the existing score URLs from the event detail response. Collapsing an event or clearing the list cancels pending previews and clears cached pages. Combined scores and PowerPoint buttons retain their normal links.

Add, Edit and Combine use the latest admin catalogue. A title must match the complete filename stem, including case, spacing and tags. Use lowercase `.pdf` extensions on the host. A configured default uses the specified book. A suggestion selection uses the chosen book, including when both books contain the same title. Manual title input clears that choice. A Psalm type or title starting with “Psalm” then prioritises Psalms, with Hymns first otherwise. The preview’s book choice is local to the draft and leaves the existing event save format unchanged.

Matched titles show a PDF icon. Click or tap to open the full score in a new tab. After 350 ms of mouse hover or keyboard focus, the dialog shows the first page beside the link. Escape, moving away, scrolling or changing rows dismisses the popup. PDF.js and its worker load on demand from the site. The popup keeps up to four rendered pages in memory per open dialog. A preview failure leaves the link usable.

Missing scores show **Score not found** on opening or leaving the field. Add and Edit still allow free-text titles. Combine ignores completely blank pairs, requires at least one score and flags type-only rows, unmatched titles and an unavailable catalogue. Reopen the dialog to refresh the catalogue. **Combine** is enabled for a valid selection. The server rechecks the files during generation.

Build with the dependencies from `frontend/package-lock.json`. Deploy the complete `dist/assets/` directory, including the dynamically imported first-page JavaScript and the PDF worker’s `.mjs` file. The host must serve the worker with a JavaScript MIME type. No PDF processing service is needed for previews.

### Score merger (Stage 10C)

The standalone PHP merger runs without MySQL, Calendar, a shell, Ghostscript or qpdf.

Load `backend/src/Pdf/ScoreDocument.php` and `backend/src/Media/ScoreMerger.php`. Construct `Choir\Media\ScoreMerger` with the trusted music directory, locally `public_html/data/music`. Call `combine($eventId, $part, $scores)` with a positive event ID, `V` or `M`, and an ordered, nonempty list of `book` and `title` pairs. Each title is a filename stem including tags. The caller supplies the resolved book from Stage 10B. The merger checks exact filenames in `scores/Hymns` and `scores/Psalms`, rejects symlinks and imports all pages in order, including repeats.

The scanner and merger share `Choir\Pdf\ScoreDocument::appendScore()`. FPDI uses each visible page’s crop box and rotation. There is no cover, header, footer, numbering or bookmark tree. A failed source reports its book and filename. The merger writes a temporary file in `combined/`, checks the byte count, reopens it with FPDI and checks the page count before renaming it to `<eventId>.V.pdf` or `<eventId>.M.pdf`. It returns the number of pages. Failed writes or renames leave any previous score in place. By default the merger only creates new files. To replace a file, pass its expected SHA-256 digest from `version($eventId, $part)` as the fourth argument. The merger checks it again immediately before publication.

Run `php backend/tests/ScoreMergerTest.php` from the project root. The test creates its own temporary music tree and checks dimensions, ordering, repeated scores, same-title files in different books, missing and invalid inputs, replacement failure, cleanup and separation of both outputs. It uses no real events or music library files.

### Combine Hymns generation (Stage 10D)

`EventClient.combine()` sends the opening editor revision, `part` (`V` for Vocals or `M` for Musician) and an ordered list of scores such as `[{"book":"Hymns","title":"Example"},{"book":"Psalms","title":"Psalm 008"}]`. Each entry contains only the book and exact filename stem. Repeated entries are allowed. The request limit is 262,144 bytes.

`EventController` checks the admin session and CSRF token. `EventScores` validates the draft. `EventStore::withReviewedEvent()` acquires the same per-event lock used by Edit, Delete and Calendar sync, then rereads the event and compares the editor revision. The lock covers generation and publication. The read transaction ends before PDF processing. Combine leaves event records and Google Calendar unchanged.

- If the selected PDF exists, the server returns `id`, `part` and `confirmReplace` without writing a file. The dialog names the target and initially focuses Cancel. Confirmation resends the same draft with the returned value as `replace`. It is tied to the event, revision, part, ordered selection and current file contents.
- A busy, changed or removed event or a stale confirmation returns HTTP 409. Invalid selections and unreadable or incompatible sources return HTTP 422. The shared wait overlay covers each submission. Errors leave the draft open while the admin retains access. The client never automatically replays a submission.
- Success returns `id`, `part`, `pages` and `replaced`. The dialog closes and only the expanded event reloads. A status message reports the result and page count. The date stays selected and the PDF opens only on request. A failed refresh offers a read-only retry. Combined score links include a content-based `?v=` value so a replacement gets a fresh URL.

On the host, deploy the backend’s `lib/` and `src/` directories together under `/choir/`. Generation loads the PDF classes relative to the backend on both the local site and the shared host. PHP needs write access to `/choir.unclecheah.com/data/music/combined/` or permission to create that directory. Preserve existing scores during deployment.

Isolated PHP, MariaDB and Chrome tests used disposable events and PDFs. Checks covered both folder layouts, admin and CSRF enforcement, event lock conflicts, stale revisions and confirmations, both output versions, cancellation, failed imports, lost responses and read-only retries. Event, role and hymn records remained unchanged.

### Event files (Stage 10E)

For members and admins, `EventDetails` renders **Event files** after Hymns when the detail response includes files. `EventMedia::eventFiles()` supplies **Vocal score**, **Musician score** and **PowerPoint slides** in that order, omitting missing files. Each link has a file-type icon and a target at least 44px tall. Links wrap and expand on narrow screens. PDFs open in a new tab. First-page previews remain limited to individual hymns.

After successful generation, `EventList.showCombined()` focuses the result above the refreshed links so Tab reaches the first available file. Other users see the current links when they reopen the event. Members can open files. Only admins can open Combine or generate replacements. The existing static `/data/` URLs and host access rules are unchanged.

Isolated Chrome checks covered all four themes at 360, 412, 580 and 1060px, missing files, a single score, both scores with slides, keyboard focus, individual previews, a new PDF tab and an admin replacement followed by a member reopening the event. The member session received HTTP 403 for editor and generation requests.

### Combine Hymns verification and deployment (Stage 10F)

Run `npm.cmd --prefix frontend run build` and `php backend/tests/ScoreMergerTest.php` from the project root. The CLI test creates and removes its own PDFs. For browser and API checks, use an isolated database, test accounts and a separate data tree. Use an unlinked disposable event for deletion. The normal local site can update a real test calendar.

The following checks passed locally with the production build, PHP 8.2, MariaDB and Chrome using the shared-host folder layout.

| Check | Expected result |
| --- | --- |
| Open Add, Edit and Combine at 360px and enter a long filename. Hover over its PDF icon and press Escape after leaving the field. | The title wraps. Escape closes the preview and leaves the dialog open. A second Escape applies the usual draft protection. |
| Configure defaults in both books, including a repeated title. Reorder, remove and reset rows. | Defaults retain their books and order. Reset restores the starting list and keeps the selected part. Closing and reopening starts on Vocals. |
| Submit as a member, with an expired CSRF token, a stale revision or a busy event. | The server rejects the request. Existing PDFs remain intact. |
| Generate both parts, cancel a replacement, then replace one. Try a changed draft, an outdated confirmation and a broken PDF. | Only a successful, confirmed replacement changes an existing file. Failed imports identify the source. Event, role and hymn rows stay unchanged. |
| Interrupt a submission or the detail refresh. Reopen as a member. | No automatic repeat of the POST. Retry reads details. Members can open the updated score in a new tab. |
| Cancel Delete, then confirm on an unlinked fixture with both scores and slides. | Cancel makes no deletion request. Confirmation removes the event and child rows once, selects the adjacent event and preserves all files. A stale Combine request fails. |

The local scanner flagged the intentionally broken fixture. `qpdf --check` found no syntax or stream errors in the generated test scores. The browser and database checks used a temporary harness. The merger test is kept in the project.

#### Shared-host rollout

1. Back up the current application and persistent files. Follow the [shared host directory map](#shared-host). Combine adds no tables or columns. Verify the existing events schema and that the database supports the per-event advisory lock.
2. Upload the private backend with `src/Pdf/ScoreDocument.php`, `src/Media/ScoreMerger.php`, `src/Events/EventScores.php` and both complete library directories under `lib/`. Keep the folder names and case. Confirm PHP 8.1+, PDO MySQL and zlib. Keep private settings and keys outside the document root.
3. Check PHP can read `data/music/scores/Hymns/` and `Psalms/` and create, rename and remove temporary files in `data/music/combined/`. Check the web server can serve the resulting PDFs. Allow for the largest expected score in PHP memory and execution limits. Combined scores are static public files under the site's existing access rules.
4. Upload the complete built assets before switching `index.html`. Confirm the PDF.js worker loads as JavaScript and the host serves PDFs with the expected MIME type. Preserve runtime config and media. Merge the optional `hymns.defaultHymns` setting into the existing public config.
5. On a staging copy, verify preview, creation, replacement and member access using disposable data. Check the refreshed URL after replacement, including any host cache. If rollback is needed, restore the previous frontend and backend together and preserve persistent files.

The shared host itself has not been tested or changed during Stage 10F.

### Runtime configuration

Edit `public_html/config.json` locally or `/choir.unclecheah.com/config.json` on the host. Reload the page to apply changes.

`events.defaultTime` is a 24-hour Singapore time including seconds. It defaults to `10:00:00`. `events.roles` sets Role suggestions and defaults to Conductor, Cantor and Organist. `hymns.types` supplies both the initial rows and the Hymn type suggestions in order. The example lists Entrance, Psalm, POG, Communion, Thanksgiving and Recessional. An explicit empty array starts with no hymns. The frontend shares one config request between the editor and theme switcher, with bundled example defaults when settings are missing.

The palette button cycles through `theme.available` in order. The browser remembers the selection and uses `theme.default` for new visitors. Midnight & Brass (`midnight`) is the default. The other themes are Parchment (`parchment`), Amethyst (`amethyst`), and Sea Glass (`sea-glass`). A list with one theme hides the button. Older `dark` and `light` settings and stored preferences map to `midnight` and `parchment`.

To enable all four on an existing installation, set `theme.available` to `["midnight", "parchment", "amethyst", "sea-glass"]`. The frontend bundles the example theme settings as defaults. Under `theme.palettes`, each theme can override its display `name`, Bootstrap `mode` (`dark` or `light`), and individual six-digit hex colours. Use `base`, `top`, and `row` for surfaces, `ink` for body text and names, `heading` for section headings, `label` for roles and hymn types, and `link` for linked titles and the selected voice.

`maxEvents` is the maximum number of events returned for each selected date. Use a positive integer. The default is 10.

`litClr` is an ordered array of objects with a CSS colour `clr` and an array of title fragments `evt`. The first case-insensitive match wins. Put specific fragments before general ones, such as `3rd Sunday of Advent` before `Advent`. An empty fragment matches every title. The fallback stripe is green.

`audioExt` specifies accepted recording extensions in source preference order. Both `m4a` and `mp3` are enabled by default. The event API uses the example config for event settings absent from `config.json`.

### Media filenames

| Public path | Matching rule |
| --- | --- |
| `/data/music/scores/<category>/<hymn>.pdf` | Exact hymn title from the database, including catalogue tags. |
| `/data/music/media/<category>/<hymn>.mp3` | A general recording. Add a suffix such as `.S2` or `.SA` before the extension for a part or combination. The controls order parts by D, S, A, T, B. |
| `/data/music/media/<category>/<hymn>.link` | A text file containing one external HTTP or HTTPS URL. The same optional part suffix applies. |
| `/data/music/combined/123.V.pdf` and `/data/music/combined/123.M.pdf` | Existing vocal and musician scores for event ID 123. |
| `/data/ppt/CTK 20261213 Year B 3rd Sunday of Advent.123.pptx` | Uses the event date and ID. With no ID match, one unnumbered deck for the date can serve as a fallback. |

For scores and recordings, the two category folders are `Hymns` and `Psalms`. The app matches the title in both categories, preferring `Psalms` for a Psalm type or a title starting with “Psalm” and `Hymns` for other entries. The event details include links only for available files.

## Score PDF utility

Run from the project root or double-click `tools/pdf/pdf.cmd` on Windows for a menu. The scanner loads `backend/src/Pdf/ScoreDocument.php`, which uses FPDF 1.86 and FPDI 2.6.3 from `backend/lib/`. Keep these files with the local utility. PHP 8.1+ with zlib is sufficient for scanning. No Composer install or external project folder is needed. Conversion alone requires Ghostscript (`gswin64c` on Windows, `gs` elsewhere) and `qpdf` on PATH. The tool runs locally without a web server, MySQL or Calendar.

```powershell
php tools/pdf/pdf.php
php tools/pdf/pdf.php scan
php tools/pdf/pdf.php scan --csv
php tools/pdf/pdf.php convert
php tools/pdf/pdf.php scan --dir "D:\Other Scores"
```

No arguments displays help. Both `scan` and `convert` recursively check `public_html/data/music/scores/` or a different root supplied with `--dir`. Choose the parent of the book folders to retain them in the output. A scan lists scores above 1.4, compressed cross-reference streams that block FPDI and unreadable files. It checks the header and the catalogue version when FPDI can read it, imports every page and builds a test PDF in memory. A newer version can still be compatible. Unreadable or protected files need manual review.

**Convert** offers all eligible scores above 1.4, only FPDI-incompatible scores, or individual file numbers. Review the selected paths and enter `YES` to replace those sources. Anything else cancels. The following paths are relative to `tools/pdf/` and use one Singapore timestamp per run.

| Output | Contents |
| --- | --- |
| `pdf-backup/YYYYMMDD-HHMMSS/` | Verified copies of originals, including backups retained after conversion failures. |
| `pdf-upload/YYYYMMDD-HHMMSS/` | Successful conversions with the same names and relative subfolders as the selected sources. Upload the contents of this timestamp folder into the host's `data/music/scores/` when using the default root. |
| `pdf-reports/YYYYMMDD-HHMMSS.csv` | Full scan with original versions, FPDI results, diagnostics and conversion outcomes. Written on confirmed batches or by `scan --csv`. |

Ghostscript targets PDF 1.4 without downsampling. For compressed cross-references, qpdf first expands the data into a temporary file. Converted files must pass qpdf checks, FPDI import and output, version, page count and page dimension checks. The tool verifies the upload copy and checks that the source is unchanged before renaming its replacement into place. Review the printed music visually before uploading. Restore an original by copying its backup to the corresponding source path. Generated folders are Git-ignored and retained until manually removed.

## Shared host

| Host directory | Contents |
| --- | --- |
| `/choir.unclecheah.com/` | Contents of `frontend/dist/`, plus `api/`, `images/`, and `config.example.json` from `public_html/`. |
| `/choir.unclecheah.com/config.json` | Live public settings, editable between frontend builds. |
| `/choir.unclecheah.com/images/backgrounds/` | Live background image directory. Add images here on the host to include them in the rotation without a build. |
| `/choir.unclecheah.com/data/music/` | Persistent public score PDFs and recordings. |
| `/choir.unclecheah.com/data/ppt/` | Persistent public PowerPoints. |
| `/choir/` | From `backend/`, deploy `bootstrap.php`, `src/`, `lib/`, `bin/`, `database/` and `config/local.example.php`. Keep the host's existing private `config/local.php` and service-account key. |

Keep `tools/` and `backend/tests/` local. The web generator uses `/choir/src/Pdf/ScoreDocument.php` and both libraries in `/choir/lib/`.

Deployments preserve `config.json`, `images/backgrounds/`, `data/`, and the private `config/local.php`. The PHP entry point expects `choir.unclecheah.com` and `choir` to share a parent directory on the host, with `/choir` outside the public document root. The browser calls `/api/index.php` on the choir domain.
