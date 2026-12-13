# Choir application map

## Workspace

| Path | Purpose |
| --- | --- |
| `frontend/` | Vite project for the choir site. `index.html` loads `src/main.js`. |
| `frontend/src/components/` | Reusable JavaScript components for the viewport background, shared wait overlay, login modal, and theme switcher. |
| `frontend/src/features/events/` | Event API client, date-filtered accordion, and event details renderer. |
| `frontend/src/styles/` | Choir styles shared across features. |
| `frontend/src/styles/themes.css` | Applies the current palette to Bootstrap, page controls, and account dialogs. The event styles use the same colours. |
| `public_html/api/index.php` | Public PHP entry point. Loads the backend bootstrap from the filesystem. |
| `public_html/config.json` | Editable public settings for themes, login options, hymns, liturgical colours, and recordings. |
| `public_html/config.example.json` | Starter copy of the public config. The event API also uses it as a fallback for missing event settings. |
| `public_html/images/` | Site artwork. `uc-marble-sm.png` is the site favicon. `backgrounds/` holds the selectable backgrounds. |
| `public_html/data/music/`, `public_html/data/ppt/` | Public files served directly by the host. |
| `backend/bootstrap.php` | Private PHP entry point. Routes background, authentication, and event requests. |
| `backend/src/` | PHP classes grouped by feature. `Auth/` handles authentication, `Events/` reads legacy events and resolves media, and `Media/BackgroundImages.php` lists viewport images. |
| `backend/config/local.example.php` | Sample private MySQL, session cookie, and mail settings. |
| `backend/database/migrations/auth.sql` | MySQL schema for authentication. Existing event, role, and hymn schema references are in the sibling `choir design` folder. |
| `backend/bin/auth.php` | CLI commands to migrate the authentication schema, create active admin or member accounts, and prune expired authentication records. |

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

The 8px stripe at the start of each event header shows the liturgical colour. The expanded event shows roles, hymns, notes, and available event files. The role and person columns align with the hymn type and title columns, with a fixed 140px width for role and type. When the table's available width is 40rem or less, each role and hymn stacks its fields vertically. A music file icon identifies linked scores. An external general recording uses an icon link with an accessible name.

The title bar, event container, and event cards use fixed padding. Event headers and bodies share a 16px side inset.

Admins see **Add Event** next to the date picker and **Combine hymns**, **Edit**, and **Delete** at the bottom right of each expanded event. These buttons are disabled until their workflows are implemented. `main.js` checks the session role and passes the admin actions template from `frontend/index.html` to `EventList`. Members see only the event details and file links.

| Request | Reads |
| --- | --- |
| `GET /api/index.php?resource=events&action=list&from=YYYY-MM-DD` | Summary fields from `events`, sorted by local `timestamp` then `id`. |
| `GET /api/index.php?resource=events&action=detail&id=123` | The event note and rows from `roles` and `hymns` for `eventid = 123`, ordered by each row's `id`. |

Both routes require an active session and use the existing MySQL connection settings. The legacy `events.timestamp` column is a Singapore-local `DATETIME`. The event screen reads the existing schema directly. The event editor, Calendar sync, and score generation are planned features.

### Runtime configuration

Edit `public_html/config.json` locally or `/choir.unclecheah.com/config.json` on the host. Reload the page to apply changes.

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

## Shared host

| Host directory | Contents |
| --- | --- |
| `/choir.unclecheah.com/` | Contents of `frontend/dist/`, plus `api/`, `images/`, and `config.example.json` from `public_html/`. |
| `/choir.unclecheah.com/config.json` | Live public settings, editable between frontend builds. |
| `/choir.unclecheah.com/images/backgrounds/` | Live background image directory. Add images here on the host to include them in the rotation without a build. |
| `/choir.unclecheah.com/data/music/` | Persistent public score PDFs and recordings. |
| `/choir.unclecheah.com/data/ppt/` | Persistent public PowerPoints. |
| `/choir/` | Contents of `backend/`, plus the host's private `config/local.php`. |

Deployments preserve `config.json`, `images/backgrounds/`, `data/`, and the private `config/local.php`. The PHP entry point expects `choir.unclecheah.com` and `choir` to share a parent directory on the host, with `/choir` outside the public document root. The browser calls `/api/index.php` on the choir domain.
