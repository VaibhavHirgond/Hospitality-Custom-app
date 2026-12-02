# Hospitality Custom

Quantumberg branding and a URL alias for Kamra PMS. Every customization lives
in `apps/hospitality_custom`; `apps/kamra` is never modified, so upstream Kamra
updates arrive with a plain `git pull` and never conflict with this work. The
app can be installed, versioned, disabled and rolled back as a single unit.

## How the three apps connect

| App | Role | Lives in |
| --- | --- | --- |
| **kamra** | The hotel PMS itself (Apache-2.0). Serves the React SPA at `/kamra`, the desk tile, guest pages (`/book`, `/stay`, `/checkin`, `/hk`, `/update-password`), the `/kamra/login` page, favicons and wordmark. | `apps/kamra` |
| **hospitality_custom** | Customization layer that sits on top of Kamra without touching it. Adds the `/qdynamics-hospitality` URL alias, guest-route exception, client URL translator, desk-tile retarget/relabel, login redirect, branding (wordmark, purple→magenta gradient, favicons, title "Quantumberg PMS", name replacement "Kamra" → "Quantumberg"), desk-theme sync, kill switches and a Kamra-version gate. | `apps/hospitality_custom` |
| **custom_login** | Provides the branded `/login` page that `hospitality_custom` redirects `/kamra/login` and `/qdynamics-hospitality/login` to. Frappe honours the `redirect-to` parameter so the user lands back in Kamra after signing in. Also adds WhatsApp OTP signup/password reset and desk theming. | `apps/custom_login` |

Install order: **payments → kamra → hospitality_custom → (optional) custom_login**.
`hospitality_custom` installs cleanly without `custom_login`; in that case the login
redirect still works, but the login page itself is Frappe's default (unbranded).

Nothing here copies or rewrites compiled Kamra code. `required_apps = []`, so
ERPNext is not required and `payments` is optional.

## Why the app exists

Kamra is a third-party app served from `apps/kamra`. Editing files inside
`apps/kamra` would be overwritten or conflicted by `git pull` on the Kamra
branch. This app keeps every customization in one place:
`apps/hospitality_custom`. It is installed on the site like any other Frappe
app, can be disabled with a site config switch, and can be rolled back by
checking out a previous tag.

## Features

### Routing and navigation

- **URL alias `/qdynamics-hospitality`** (and `/qdynamics-hospitality/<path>`)
  serves the same Kamra page as `/kamra`. Old `/kamra` and `/kamra/<path>` URLs
  keep working with no redirect (emails, QR codes, WhatsApp links, public
  pages, non-page endpoints all stay valid).
  - File: `hospitality_custom/hooks.py` (`website_route_rules`),
    `hospitality_custom/desk_integration.py` (`serve_kamra_at_desk`).
- **Guest and public pages stay on `/kamra`**:
  `/qdynamics-hospitality/<guest route>` answers `302` to the same `/kamra`
  path. Guest routes are `/book`, `/stay/<slug>`, `/checkin[/tok]`, `/hk` and
  `/update-password`, derived from Kamra's public screens and held in one
  constant (`GUEST_ROUTE_RE`).
  - File: `hospitality_custom/desk_integration.py` (`is_kamra_guest_path`,
    `GUEST_ROUTE_RE`).
- **Client URL translator** (`public/js/url-alias.js`): injected into Kamra
  pages in the head before Kamra's module script. It keeps `window.location` in
  the internal `/kamra` form while the router works and shows the display form
  at rest (address bar, hover, copy link, new tab, reload, Back/Forward).
  - File: `hospitality_custom/public/js/url-alias.js`.
- **Desk redirects**: `/desk/kamra` and `/desk/kamra/<path>` answer `302` to
  `/qdynamics-hospitality` and `/qdynamics-hospitality/<path>` (query kept;
  `/desk/kamra-test` untouched), or to `/kamra` when the alias is off.
  - File: `hospitality_custom/desk_integration.py` (`serve_kamra_at_desk`).
- **Desk tile "Hospitality"** with the Q logo opens
  `/qdynamics-hospitality` in the same tab (and `/kamra` when the alias is off
  or the kill switch is on).
  - File: `hospitality_custom/public/js/desk-nav-redirect.js`.

### Login and sign-out

- `/kamra/login` and `/qdynamics-hospitality/login` answer `302` to
  `/login?redirect-to=/qdynamics-hospitality` (or `/kamra` when the alias is
  off). The client-side catch in `kamra-brand.js` handles both prefixes.
  - File: `hospitality_custom/desk_integration.py` (`redirect_kamra_login_to_frappe`),
    `hospitality_custom/public/js/kamra-brand.js`.
- `custom_login` provides the branded `/login` page; Frappe's login honours
  `redirect-to`. UNTESTED: custom_login integration on a site without
  `custom_login`.

### Branding

- Quantumberg wordmark (sidebar about 184x44, login about 268x64), purple to
  magenta gradient theme `linear-gradient(105deg, #453D89, #C8499A)`, Q favicon
  and apple-touch icon, page title "Quantumberg PMS".
  - File: `hospitality_custom/public/css/theme.css`,
    `hospitality_custom/public/images/`.
- Exact-map replacement of the visible Kamra name ("Kamra" → "Quantumberg",
  "KAMRA" → "QUANTUMBERG", plus the mapped phrases listed in
  `public/js/kamra-brand.js`).
  - File: `hospitality_custom/public/js/kamra-brand.js`.
- `login.css` only on `/login`; versioned asset URLs (`?v=` content hash).
  - File: `hospitality_custom/public/css/login.css`,
    `hospitality_custom/desk_integration.py` (`asset_url`).
- Desk theme sync (`public/js/desk-theme-sync.js`): applies the logged-in
  user's `desk_theme` (Dark / Automatic / Light) to Kamra pages and re-checks
  on window focus.
  - File: `hospitality_custom/public/js/desk-theme-sync.js`,
    `hospitality_custom/api.py` (`get_desk_theme`).

### Safety and operations

- **Kill switch** `disable_hospitality_branding` turns the whole app off,
  including the alias. **Alias-only switch** `hospitality_url_alias` turns off
  only the alias, translator and redirects to the new prefix while branding
  stays. Both use one shared off-values helper:
  `0`, `"0"`, `false`, `"false"`, `""`, `None`, `"no"`, `"off"` (case
  insensitive) mean off; anything else means on.
  - File: `hospitality_custom/desk_integration.py` (`config_off`).
- A `boot_session` flag makes the Desk script respect both switches.
  - File: `hospitality_custom/boot.py`.
- **Compatibility check** against one tested Kamra version (`2.8.3`); a
  different installed version disables the alias and logs one warning per
  process.
  - File: `hospitality_custom/desk_integration.py` (`tested_kamra_version`,
    `kamra_version_compatible`, `check_kamra_version`).
- **Safe-failure hooks**: status 200 only, `text/html` only, no compressed
  bodies, idempotent injection, original response on any error, fast path for
  other URLs. `responsive.css` stays empty.
  - File: `hospitality_custom/desk_integration.py` (`add_kamra_assets`).
- **Install guard**: `before_install` refuses to install when Kamra is not
  installed on the site.
  - File: `hospitality_custom/install.py` (`before_install`).

## What it does not do

- It does not change the router: Kamra's `BrowserRouter` still uses
  `/kamra` internally (`frontend/src/lib/routing.ts`, `frontend/src/main.tsx`).
- Code that reads the address directly sees the display form at rest; guest
  pages are `302`'d back to `/kamra` so their `window.location` is the `/kamra`
  form.
- The PWA manifest and service worker stay scoped to `/kamra`; at the new
  address the service worker does not register (offline support is a bonus,
  report only).
- Server-generated links, emails, QR codes and guest pages keep `/kamra`
  (Kamra emits absolute `/kamra` links server-side; `website_redirects` keeps
  `/book`, `/checkin`, etc. on `/kamra`).
- Status greens, reds, ambers and oranges are unchanged.
- Colours inside SVGs, charts and thermal printouts are unchanged.
- Non-English translations, the manifest name, emails and printouts still say
  Kamra.
- Some rules depend on Kamra's generated class names.
- The name replacement runs in the browser, so the old name can flash briefly.
- A different Kamra version disables the alias.
- It does not require ERPNext; payments is optional (`required_apps = []`).

## How it works

### Request flow for `/qdynamics-hospitality/reservations` (alias on)

1. `before_request` hooks run before route resolution (`frappe/app.py`,
   `init_request`). `serve_kamra_at_desk` sees the display path, it is not a
   guest route and the alias is on, so it returns and lets route resolution
   continue.
2. `website_route_rules` (merged in install order, Kamra before
   `hospitality_custom`) maps `/qdynamics-hospitality/<path:app_path>` and
   `/qdynamics-hospitality` to the Kamra page `kamra`.
3. `kamra/www/kamra.py` serves the React shell at the new prefix;
   `frappe.request.path` is the new prefix, which the shell reads for SEO meta.
4. `add_kamra_assets` injects `url-alias.js` in the head before Kamra's module
   script, plus theme CSS, favicons and the icon cleanup script.
5. `url-alias.js` replaces the URL with the internal `/kamra/reservations`
   before the router boots; after the app mounts it shows the display form in
   the address bar.

### Login flow

1. User opens `/kamra/login` or `/qdynamics-hospitality/login`.
2. `redirect_kamra_login_to_frappe` answers `302` to
   `/login?redirect-to=/qdynamics-hospitality` (or `/kamra` when the alias is
   off).
3. `custom_login` renders the branded `/login` page. Frappe honours `redirect-to`.
4. After sign-in, Frappe redirects back to `/qdynamics-hospitality`.

### Hook table

| Hook | Function | Purpose |
| --- | --- | --- |
| `before_install` | `hospitality_custom.install.before_install` | Refuses install when Kamra is not installed on the site. UNTESTED. |
| `boot_session` | `hospitality_custom.boot.boot_session` | Sets `hospitality_custom_disabled` and `hospitality_url_alias_enabled` on the Desk boot info. |
| `before_request` | `serve_kamra_at_desk` | Redirects `/desk/kamra`, `/qdynamics-hospitality` and `/kamra/login` as needed; falls back to `/kamra` when the alias is off. |
| `before_request` | `redirect_kamra_login_to_frappe` | Redirects `/kamra/login` and `/qdynamics-hospitality/login` to `/login?redirect-to=...`. |
| `after_request` | `add_kamra_assets` | Injects versioned CSS, favicons, `kamra-brand.js`, `url-alias.js`, icon cleanup and desk-theme-sync into Kamra and login pages. |
| `app_include_js` | `desk-nav-redirect.js` | Relabels and retargets the Desk Kamra tile. |
| API | `hospitality_custom.api.get_desk_theme` | Whitelisted endpoint returning the logged-in user's `desk_theme` for desk-theme-sync. |

### Every file in the repository

| File | Purpose |
| --- | --- |
| `hospitality_custom/__init__.py` | `__version__ = "0.1.0"` |
| `hospitality_custom/boot.py` | `boot_session` hook setting the Desk boot flags. |
| `hospitality_custom/desk_integration.py` | Constants, switches, redirects, version gate, asset injection and versioned URLs. |
| `hospitality_custom/hooks.py` | App metadata, `website_route_rules`, `before_request`, `after_request`, `boot_session`, `app_include_js`. |
| `hospitality_custom/install.py` | `before_install` guard requiring Kamra on the site. |
| `hospitality_custom/api.py` | Whitelisted `get_desk_theme` endpoint. |
| `hospitality_custom/public/css/theme.css` | Gradient theme, wordmark and tile CSS variables; `responsive.css` is empty. |
| `hospitality_custom/public/css/login.css` | Login page branding only. |
| `hospitality_custom/public/css/responsive.css` | Intentionally empty. |
| `hospitality_custom/public/images/*` | Wordmark, tile, favicon and apple-touch images. |
| `hospitality_custom/public/js/desk-nav-redirect.js` | Desk tile retarget and relabel. |
| `hospitality_custom/public/js/desk-theme-sync.js` | Applies the user's desk theme to Kamra pages. |
| `hospitality_custom/public/js/kamra-brand.js` | Name replacement, favicon cleanup, login redirect catch. |
| `hospitality_custom/public/js/kamra-icon-cleanup.js` | Favicon cleanup (external, versioned). |
| `hospitality_custom/public/js/url-alias.js` | Client URL alias translator. |
| `hospitality_custom/tests/test_desk_integration.py` | Python unit tests (no database). |
| `hospitality_custom/tests/node/test_url_alias.js` | Node tests for the translator (assert only). |
| `hospitality_custom/tests/node/test_url_alias_e2e.js` | End-to-end test with real react-router-dom (jsdom, if installed). UNTESTED without jsdom. |
| `hospitality_custom/tests/node/test_desk_theme_sync.js` | Node tests for desk-theme-sync. |
| `hospitality_custom/tests/node/test_favicon_cleanup.js` | Node tests for favicon cleanup. |
| `hospitality_custom/tests/node/test_name_replacement.js` | Node tests for name replacement. |
| `scripts/verify_deployment.sh` | Bash and curl deployment verification. |
| `README.md` | This file. |
| `DEPLOYMENT.md` | Deployment procedure. |
| `pyproject.toml` | Packaging metadata. |
| `LICENSE` | MIT licence. |

## Requirements and compatibility

- Frappe v16 (bench source), Kamra v2.8.3 (tested version).
- `payments` optional (`required_apps = []` in `hooks.py`).
- `custom_login` optional; provides the branded `/login` page.
- ERPNext not required.
- Python >= 3.10 (Frappe's requirement).

## Installation

Short form; see `DEPLOYMENT.md` for the full procedure:

```
bench get-app https://github.com/VaibhavHirgond/Hospitality-Custom-app --branch version-16
bench --site erpnext.localhost install-app hospitality_custom
bench build --app hospitality_custom
bench --site erpnext.localhost restart
```

Install order: Kamra before `hospitality_custom` (website route rules merge in
install order, and `hospitality_custom` requires Kamra to be present). Add
`custom_login` after if you want the branded `/login` page.

## Configuration

Switches are set with `bench --site <site> set-config <key> <value>` and take
effect after `clear-cache` and a web restart.

| Switch | Disables when | Enabled when (default) | Effect |
| --- | --- | --- | --- |
| `disable_hospitality_branding` | `1`, `"1"`, `true`, `"true"`, `yes`, `"on"` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"`, or unset | Turns the whole app off, including the alias. |
| `hospitality_url_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` | unset or any other value | Turns off only the alias, translator and redirects to the new prefix; branding stays. |

Examples:

```
bench --site erpnext.localhost set-config disable_hospitality_branding 0
bench --site erpnext.localhost set-config hospitality_url_alias 0
bench --site erpnext.localhost clear-cache
bench --site erpnext.localhost restart
```

`disable_hospitality_branding` is a disable flag: `1`, `"1"`, `true`, `"true"`,
`yes`, `"on"` disable the whole app (including the alias); `0`, `"0"`, `false`,
`"false"`, `""`, `"no"`, `"off"`, or unset keep the app enabled.
`hospitality_url_alias` turns off only the alias: `0`, `"0"`, `false`, `"false"`,
`""`, `"no"`, `"off"` disable the alias; unset or any other value keeps the alias
on.

## Maintainer customization guide

Colours: edit the CSS variables at the top of `public/css/theme.css`
(gradient `linear-gradient(105deg, #453D89, #C8499A)`).

Logo: replace `public/images/quantumberg-wordmark-536x128.png` and
`quantumberg-tile-108x108.png`; versioned asset URLs pick up the change
automatically.

Adding a name mapping: append a `[search, replacement]` pair to `pairs` in
`public/js/kamra-brand.js`.

Adding a redirect rule: add a branch to `serve_kamra_at_desk` in
`desk_integration.py` (or a `website_redirects` entry in Kamra, which is not
changed here).

Adding a style rule: add to `public/css/theme.css`; `responsive.css` stays
empty.

Adding a test: add a method to `tests/test_desk_integration.py` (Python, no
database) or to `tests/node/test_url_alias.js` (Node, `assert` only).

Rule: nothing is ever changed inside `apps/kamra`.

## Upgrade checklist for a new Kamra version

1. Read Kamra's changelog for the new version.
2. Update the tested-version constant `tested_kamra_version()` in
   `desk_integration.py` only after verifying the new version on a clean bench.
3. Update the Approved versions table in `DEPLOYMENT.md` to match (the unit
   test `test_versions_table_matches_constant` enforces this).
4. Re-run the audit table (address reads/writes in Kamra frontend); add
   mitigations inside `hospitality_custom` only if needed.
5. Re-run the unit tests, Node tests and `scripts/verify_deployment.sh`.
6. `bench build --app hospitality_custom`, `clear-cache`, restart.

## Testing

Unit tests (pure, no database, run with the bench Python):

```
cd apps/hospitality_custom
env/bin/python -m unittest hospitality_custom.tests.test_desk_integration -v
```

Node tests (assert only):

```
cd apps/hospitality_custom/tests/node
node test_url_alias.js
node test_url_alias_e2e.js   # requires jsdom in ~/tools and real react-router-dom from apps/kamra
node test_desk_theme_sync.js
node test_favicon_cleanup.js
node test_name_replacement.js
```

Deployment verification:

```
bash scripts/verify_deployment.sh http://127.0.0.1:8011
```

Manual checklist: see the manual browser checklist in `DEPLOYMENT.md`.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `/qdynamics-hospitality` returns 404 | Alias route rule not loaded or Kamra version mismatch | Run `clear-cache`; check `kamra_version_compatible` warning in the log |
| Address bar shows `/kamra` after load | Translator not injected or not run before mount | Check `url-alias.js` is present exactly once in the page head |
| `/desk/kamra` goes to `/kamra` | Alias switch off | `set-config hospitality_url_alias 0` (or another off-value), `clear-cache`, restart |
| Branding missing | Kill switch on | `set-config disable_hospitality_branding 1` (or another disable value), `clear-cache`, restart |
| Version warning in log | Installed Kamra differs from 2.8.3 | Expected; alias disabled until re-verified against the new Kamra version |
| Injected assets duplicated | Hook ran twice on one response | Idempotency marker `hospitality-custom-assets` prevents this; report if it recurs |
| socket.io 404s in browser console on dev server | Dev server (`bench serve`, port 8000) does not proxy `/socket.io`; Kamra v2.8.3 realtime.ts ignores `kamra_socketio_port` | Expected on dev server; does not occur behind nginx in production; fixing requires a change in Kamra's frontend source |

## Code style

Python, CSS and shell: simple and readable, Frappe conventions. JavaScript:
beginner style, `var`, plain `for` loops, string concatenation; no template
literals, `switch`, `forEach`, arrow functions or `try/catch`. No comments in
code, test or shell files (Markdown is fine). Smallest changes; `responsive.css`
stays empty.

## Changelog

0.1.0
- URL alias `/qdynamics-hospitality` with guest exception and client translator
- Desk tile retarget, login redirect, boot_session flag, both switches
- Versioned assets, safe-failure hooks, idempotent injection
- Desk theme sync and `get_desk_theme` API
- Unit tests (Python and Node), `verify_deployment.sh`, `README.md`,
  `DEPLOYMENT.md`

## Licence and maintainer

Licence: MIT (`LICENSE`, `pyproject.toml`).
Maintainer: Vaibhav Hirgond <vaibhavhirgond2004@gmail.com>.
Repository: https://github.com/VaibhavHirgond/Hospitality-Custom-app
