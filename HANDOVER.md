# Choir website handover · 14 December 2026

**Next task — create the admin Add/Edit Event modal.** The main screen already loads real event data. All four admin event buttons are visible but disabled. There is no event editor, event write API, Calendar sync, delete workflow or PDF generator yet.

Workspace `C:\data\Development\web\choir` on `main`, clean at `7100c75` before this documentation update. Read [AGENTS.md](AGENTS.md) for the working agreement and [MAP.md](MAP.md) for setup, routes, CLI commands and deployment. Ask focused questions and get approval before implementation. Work on one workflow at a time. Keep the map current, use small reusable PHP and JavaScript classes, tabs and async/await.

## Start the next chat with this

> Continue from HANDOVER.md in the choir project. Read AGENTS.md and MAP.md, then review ../choir design/edit.png and the event, role and hymn schema screenshots. The next task is one reusable Add/Edit Event modal for admins. Propose the layout and data flow, ask me about unresolved choices, and get my approval before changing code. Leave Combine hymns and Delete for later.

## Add/Edit Event modal

Use [edit.png](../choir%20design/edit.png) as the layout reference and [main.png](../choir%20design/main.png) for context. The screenshots show the older site. Keep the current app's themes, responsive layout and interaction patterns.

- **Event details** — title, Singapore date and time including seconds, multiline note and read-only Google Calendar ID. The requested display format is `dd Mmm yyyy hh:mm:ss`, e.g. `27 Dec 2026 10:00:00`. Keep the local time intact when the browser runs in a different timezone.
- **Roles** — editable Role and Person pairs. **Hymns** — editable Hymn type and Hymn pairs. Both sections need Add, remove and drag grips. The reference supports reordering a focused grip with Up/Down. Preserve row order through editing and saving.
- **Suggestions** — allow free typing in both hymn fields. Suggest types from runtime config and hymn names from PDF filename stems under `public_html/data/music/scores/{Hymns,Psalms}/`. Preserve catalogue tags such as `[J18]`. No file-list endpoint exists yet.
- **Dialog** — the reference has a title, section dividers, floating icons and labels, and Cancel/Submit in a footer. Use one form in add and edit modes. Keep the selected date and expanded event when cancelling. Plan for editable rows on touch screens, keyboard focus, validation and a visible error area.
- **Scope** — wire Add Event and Edit first. Keep Combine hymns and Delete disabled. Confirm whether the first pass should include persistence and Calendar sync or start with the dialog and data loading. Never report a successful save before it is persisted.

### Where to connect it

1. [frontend/index.html](frontend/index.html) has `#add-event` beside the date picker and `[data-action="edit"]` inside `#event-admin-actions`. [main.js](frontend/src/main.js) checks `state.user.role === 'admin'` independently of signup options. It passes the template to `EventList.start()` for admins only.
2. [EventList.js](frontend/src/features/events/EventList.js) rebuilds the body and clones the template on every successful detail load. Bind Edit to the current event ID during rendering or delegate from the list. Avoid duplicate listeners. A panel has ID `choir-event-<id>`. `start()` resets the date to today, so provide a separate refresh path after saving if the filter should be retained.
3. Use [AccountAccessDialog.js](frontend/src/components/login-modal/AccountAccessDialog.js) and [ModalFade.js](frontend/src/components/login-modal/ModalFade.js) as examples. The fade helper currently expects login-specific CSS animation names. Use the shared `WaitOverlay.run()` for loading and saving. Existing native dialogs lock the page and scroll the full-viewport overlay, with a 360px minimum panel width. Respect reduced motion. The reference editor instead scrolls the inner form between a fixed header and footer. Confirm which behaviour to use for this longer form.
4. [EventClient.js](frontend/src/features/events/EventClient.js) currently makes GET requests and retries after a 401 if the same user and role are restored. [EventController.php](backend/src/Events/EventController.php) allows GET only, verifies an active session and releases the session lock. [EventStore.php](backend/src/Events/EventStore.php) reads the legacy tables. New event classes need loading in [backend/bootstrap.php](backend/bootstrap.php).
5. Consider a fresh admin-only editor read returning raw event fields and ordered rows. The public-facing signed-in detail response omits ID, title, timestamp, Calendar ID and `updated`. For writes enforce admin access in PHP, validate input and check the session CSRF token. Follow the auth JSON POST pattern with `X-CSRF-Token`. Currently `AuthClient` keeps the token private. Avoid blindly retrying writes.

### Schema and decisions to confirm

These are **screenshot references**, not a verified database export. See [events](../choir%20design/db-events.png), [roles](../choir%20design/db-roles.png) and [hymns](../choir%20design/db-hymns.png).

| Table | Legacy columns |
| --- | --- |
| `events` | `id` INT primary key, `title` CHAR(120), `timestamp` DATETIME, `note` VARCHAR(1024), `gcalid` CHAR(30), `updated` DATETIME required |
| `roles` | `eventid` INT, `id` INT, `role` CHAR(64), `person` CHAR(64) |
| `hymns` | `eventid` INT, `id` INT, `hymntype` CHAR(32), `book` CHAR(32), `hymn` CHAR(255) |

- **Form defaults** — confirm initial date/time, initial rows, required fields and blank-row handling. Both local and example configs have `hymns.types: []` and `hymns.defaultHymn: null`. The older design config uses `hymnTypes` with Entrance, Psalm, POG, Communion, Thanksgiving and Recessional. Ask whether to seed the current list from those values.
- **Saving** — AGENTS.md requests removing and reinserting the event data, then updating Google Calendar. Preserve the existing event ID because files and child rows depend on it. Confirm whether updating the parent and replacing the children in one transaction is acceptable. Verify actual keys, foreign keys, ID allocation, child numbering, `updated` semantics and handling of concurrent edits. The screenshots show no auto-increment. Clarify how to preserve legacy `book` values on rewrite. Media discovery must stay independent of `book`.
- **Calendar** — confirm target calendar, credentials, event duration, mapping, ID length and recovery if sync fails after a database save. Keep credentials private. No production database or Calendar changes were made for this handover.

## What works today

- **App and auth** — Vite, Bootstrap, Bootstrap Icons and jQuery with PHP 8.1+ and PDO MySQL. Random full-screen backgrounds, shared marble wait overlay, reusable login and admin access dialogs, username/email login, logout, optional remember-me, invitations, approval and password reset. `defaultUser` defaults to `ctk` and focuses the password field. [Account setup](MAP.md#database-and-account-creation) covers `migrate`, `create-admin`, `create-member` and `prune`. Both creation commands accept a one-character password via stdin and activate immediately. Email stays unverified unless explicitly flagged. Web signup and reset still require 15 characters.
- **Events** — one date-filtered accordion, date picker, theme cycle, user controls and footer. `GET /api/index.php?resource=events&action=list&from=YYYY-MM-DD` returns up to `maxEvents` (default 10) from Singapore midnight ordered by timestamp then ID. `action=detail&id=123` reloads note, roles, hymns and available files on each opening. Child rows sort by `id`. The first event opens automatically. Keep the current panel open until the next detail arrives to avoid scrollbar flicker. The wait overlay leaves the scrollbar alone.
- **Appearance** — Midnight & Brass (default), Parchment, Amethyst and Sea Glass. Palette selection persists locally. Use existing CSS variables in `frontend/src/styles/themes.css`. Retain fixed spacing, aligned 140px Role/Type columns, stacking at a 40rem table width, icon headings, rounded audio controls and the 8px liturgical stripe. `litClr` matches title fragments in order. Hovering the header shows the event ID.
- **Media** — [EventMedia.php](backend/src/Events/EventMedia.php) searches both Hymns and Psalms by exact title, preferring Psalms for Psalm types or titles starting with Psalm. Supports part recordings, external URL files and links to existing combined scores and decks. Event 123 uses `/data/music/combined/123.V.pdf`, `123.M.pdf` and `/data/ppt/CTK yyyymmdd … .123.pptx` with a single unnumbered date fallback. See [media filenames](MAP.md#media-filenames).

## Run, verify and deploy

- From the project root run `php -S 127.0.0.1:8080 -t public_html`. In another terminal run `npm run dev` from `frontend/`. Open the Vite URL, normally `http://localhost:5173/`. Vite proxies the API, config, images and data. Run `npm run build` from `frontend/` and `php -l` on changed PHP files.
- Preserve ignored `public_html/config.json` and `backend/config/local.php`. Public runtime settings can change without rebuilding. The event API falls back to `public_html/config.example.json`. Never put secrets in public settings. See [shared host](MAP.md#shared-host) for the split between public `/choir.unclecheah.com/` and private `/choir/`. Preserve data and backgrounds.
- Prior local checks covered Vite builds, PHP syntax, auth flows and CLI accounts with temporary MariaDB, and Chrome checks of all four themes, admin/member visibility, session changes and mobile layouts. Admin button checks used mock event data. No checked-in automated suite. Test the editor with isolated data, both roles, reordered rows, cancelled changes, short viewports and all themes.
- Live deployment revision, actual database constraints, host mail delivery and Calendar integration remain unverified. The auth migration can rename `users` to `auth_users`. Check the target database and legacy consumers before running it.
