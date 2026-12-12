# Choir application map

## Workspace

| Path | Purpose |
| --- | --- |
| `frontend/` | Vite project for the choir site. `index.html` loads `src/main.js`. |
| `frontend/public/` | Static frontend assets, including the choir logo, favicon, and local `backgrounds/` directory. |
| `frontend/src/api/` | Planned JavaScript client for the same-origin PHP API. |
| `frontend/src/components/` | Reusable JavaScript components. `background/ViewportBackground.js` picks and displays a full-viewport image on page load. The login modal, loading overlay, and sortable list are planned. |
| `frontend/src/features/` | Planned event accordion, event dialogs, and combine-hymns dialog. |
| `frontend/src/styles/` | Choir styles shared across features. |
| `public_html/api/index.php` | Public PHP entry point. Loads the backend bootstrap from the filesystem. |
| `public_html/config.example.json` | Sample public runtime settings for themes, login options, and hymns. |
| `public_html/data/music/`, `public_html/data/ppt/` | Public files served directly by the host. |
| `backend/bootstrap.php` | Private PHP entry point. `GET /api/index.php?resource=backgrounds` lists the available background image URLs. |
| `backend/src/` | PHP classes grouped by feature. `Media/BackgroundImages.php` lists the image files in the active background directory. |
| `backend/config/local.example.php` | Sample private MySQL settings. |
| `backend/database/migrations/` | Planned MySQL migrations. The existing users, events, roles, and hymns schema references are in the sibling `choir design` folder. |

## Development

Start the PHP server from the project root.

```powershell
php -S 127.0.0.1:8080 -t public_html
```

From `frontend/`, install the dependencies with `npm install` and start Vite with `npm run dev`. Vite proxies `/api/`, `/config.json`, and `/data/` to the PHP server so the browser uses the same paths as production.

Add JPG, JPEG, PNG, WebP, AVIF, or GIF files to `frontend/public/backgrounds/` during development. PHP scans this directory on each background-list request, and the page picks one image at random each time it loads.

Copy `public_html/config.example.json` to `public_html/config.json` to serve local runtime settings. Copy `backend/config/local.example.php` to `backend/config/local.php` when setting up MySQL. The scaffold includes no database calls yet. Use `npm run build` from `frontend/` to produce `frontend/dist/`.

## Shared host

| Host directory | Contents |
| --- | --- |
| `/choir.unclecheah.com/` | Contents of `frontend/dist/`, plus `api/index.php` from `public_html/`. |
| `/choir.unclecheah.com/config.json` | Live public settings, editable between frontend builds. |
| `/choir.unclecheah.com/backgrounds/` | Live background image directory. Add images here on the host to include them in the rotation without a build. |
| `/choir.unclecheah.com/data/music/` | Persistent public score PDFs and recordings. |
| `/choir.unclecheah.com/data/ppt/` | Persistent public PowerPoints. |
| `/choir/` | Contents of `backend/`, plus the host's private `config/local.php`. |

Deployments preserve `config.json`, `backgrounds/`, `data/`, and the private `config/local.php`. The PHP entry point expects `choir.unclecheah.com` and `choir` to share a parent directory on the host, with `/choir` outside the public document root. The browser calls `/api/index.php` on the choir domain.
