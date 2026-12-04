# Hospitality Custom

Quantumberg branding and a URL alias for Kamra PMS. Every customization lives
in `apps/hospitality_custom`; `apps/kamra` is never modified, so upstream Kamra
updates arrive with a plain `git pull` and never conflict with this work. The
app can be installed, versioned, disabled and rolled back as a single unit.

## How the three apps connect

| App | Role | Lives in |
| --- | --- | --- |
| **kamra** | The hotel PMS itself (Apache-2.0). Serves the React SPA at `/kamra`, the desk tile, guest pages (`/book`, `/stay`, `/checkin`, `/hk`, `/update-password`), the `/kamra/login` page, favicons and wordmark. | `apps/kamra` |
| **hospitality_custom** | Customization layer that sits on top of Kamra without touching it. Adds the `/qdynamics-hospitality` URL alias, guest + staff URL alias, client URL translator, desk-tile retarget/relabel, login redirect, branding (wordmark, purple→magenta gradient, favicons, title "Quantumberg PMS", name replacement "Kamra" → "Quantumberg"), desk-theme sync, kill switches and a Kamra-version gate. | `apps/hospitality_custom` |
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
- **Guest and public pages are also aliased** (guest alias, `hospitality_guest_alias`,
  default on): `/qdynamics-hospitality/<guest route>` is **served** by the same
  Kamra page (no `302`) and the client translator shows `/qdynamics-hospitality`
  at rest and in links; `/kamra/<guest route>` keeps working with no redirect.
  Guest routes are `/book`, `/book/<checkin>/<checkout>/<adults>/<children>`,
  `/book/<slug>`, `/stay/<slug>`, `/stay/<slug>/<checkin>/...`, `/checkin[/tok]`,
  `/hk`, `/update-password`, derived from Kamra's public screens and held in one
  constant (`GUEST_ROUTE_RE`). Excluded routes listed in
  `GUEST_ALIAS_EXCLUDED_ROUTES` (empty) stay on `/kamra` (`302`). Kamra
  root-level `/book`, `/stay`, `/checkin`, `/hk`, `/update-password` (Kamra
  `website_redirects`) are NOT aliased themselves; Kamra sends them to
  `/kamra/...`, which then becomes `/qdynamics-hospitality/...`. No route on
  `apps/kamra` is changed; server-generated `/kamra` links (emails, WhatsApp,
  QR, Booking links, APIs) stay `/kamra`.
  - File: `hospitality_custom/desk_integration.py` (`is_kamra_guest_path`,
    `is_display_guest_path`, `GUEST_ROUTE_RE`, `guest_alias_enabled_for_request`,
    `GUEST_ALIAS_EXCLUDED_ROUTES`, `GUEST_ALIAS_DEFAULT`, `_apply_guest_seo`),
    `hospitality_custom/public/js/url-alias.js`.
  - When `hospitality_guest_alias` is off (or staff alias/compat off),
    `/qdynamics-hospitality/<guest route>` answers `302` to `/kamra/<guest route>`
    (old behaviour); translator does nothing on guest; `/kamra/...` unchanged.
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
- **Compatibility policy** for Kamra `>=2.8.3,<3.0.0`, highest tested
  `TESTED_KAMRA_VERSION=2.8.4`, minimum `MINIMUM_KAMRA_VERSION=2.8.3`; Kamra
  major version 2. `supported` keeps the alias; a version newer than tested is
  `provisional`, keeps the alias, and logs one warning per process;
  `unsupported`, an unparsable version, or a failed structural probe disables
  the alias safely. Branding is independent.
  - Files: `hospitality_custom/compat.py`, `desk_integration.py`
    (`tested_kamra_version`, `kamra_version_compatible`, `check_kamra_version`).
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
- Code that reads the address directly sees the display form at rest; the
  translator keeps `window.location` in the internal `/kamra` form while Kamra's
  router works and shows the `/qdynamics-hospitality` form at rest, on guest
  pages too. Kamra `dir.ts` guest `kamra-guest-lang` key and its `window.location`
  check are preserved by a `localStorage` shim inside `url-alias.js` (no Kamra
  edit). When guest alias is off/unsupported, guest pages `302` back to
  `/kamra`. Kamra service-worker `/kamra` gate still sees `/kamra` first;
  `window.location.assign('/kamra/...')` full navigations are served + re-displayed
  (native `location.assign` cannot be shadowed; not a Kamra guest-URL change).
- The PWA manifest and service worker stay scoped to `/kamra`; at the new
  address the service worker does not register (offline support is a bonus,
  report only).
- Server-generated links, emails, QR codes keep `/kamra` (Kamra emits absolute
  `/kamra` links server-side, including into emails/WhatsApp/QR/Booking-links/
  APIs; we cannot rewrite Kamra; Kamra `website_redirects` keeps `/book`,
  `/checkin`, etc. on `/kamra`). Every existing `/kamra/...` guest URL keeps
  working with no redirect. Guest pages at `/qdynamics-hospitality` declare
  canonical `/kamra`; Kamra's own `PublicBooking` then sets canonical
  `origin/book` in-browser at runtime (unchanged, identical on both prefixes);
  `checkin`/`hk`/`update-password` stay `noindex`.
- Status greens, reds, ambers and oranges are unchanged.
- Colours inside SVGs, charts and thermal printouts are unchanged.
- Non-English translations, the manifest name, emails and printouts still say
  Kamra.
- Some rules depend on Kamra's generated class names.
- The name replacement runs in the browser, so the old name can flash briefly.
- An unsupported Kamra version or failed structural probe disables only the alias; provisional newer supported Kamra keeps it.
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

- Frappe v16 (bench source), Kamra `>=2.8.3,<3.0.0`, highest tested Kamra v2.8.4 (minimum tested v2.8.3; v2.8.4 verified on this bench).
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
| `hospitality_url_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` | unset or any other value | Turns off only the alias, translator and redirects to the new prefix; branding stays. Disabling it also disables the guest alias. |
| `hospitality_guest_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` (case-insensitive; `None` counts as off) | unset or any other value (`GUEST_ALIAS_DEFAULT=True`) | Turns off only the guest alias: `/qdynamics-hospitality/<guest route>` `302`s to `/kamra/<guest route>`, translator does nothing on guest, `/kamra/...` unchanged. Works only when the staff alias is on and Kamra compatibility is `supported`/`provisional` with all probes. `disable_hospitality_branding` and `hospitality_url_alias` off also disable it. `/kamra/...` is always unaffected. |

Examples:

```
bench --site erpnext.localhost set-config disable_hospitality_branding 0
bench --site erpnext.localhost set-config hospitality_url_alias 0
bench --site erpnext.localhost clear-cache
bench --site erpnext.localhost restart

# guest alias (additive; reads frappe/installer.py update_site_config; not run here):
# default on (unset). off-values 0 / "0" / false / "false" / "" / "no" / "off" (case-insensitive) / None:
bench --site erpnext.localhost set-config hospitality_guest_alias 0          # value "0" -> integer 0
bench --site erpnext.localhost set-config hospitality_guest_alias false     # "false" -> boolean false
bench --site erpnext.localhost set-config hospitality_guest_alias off       # string "off"
bench --site erpnext.localhost set-config hospitality_guest_alias no        # string "no"
bench --site erpnext.localhost set-config hospitality_guest_alias ""        # empty string
# re-enable:
bench --site erpnext.localhost set-config hospitality_guest_alias 1         # "1" -> integer 1
bench --site erpnext.localhost set-config hospitality_guest_alias true      # "true" -> boolean true
bench --site erpnext.localhost set-config hospitality_guest_alias None      # removes the key
# or: bench --site erpnext.localhost set-config hospitality_guest_alias anything  # any other value = on
bench --site erpnext.localhost clear-cache
bench --site erpnext.localhost clear-website-cache
```

`disable_hospitality_branding` is a disable flag: `1`, `"1"`, `true`, `"true"`,
`yes`, `"on"` disable the whole app (including the alias); `0`, `"0"`, `false`,
`"false"`, `""`, `"no"`, `"off"`, or unset keep the app enabled.
`hospitality_url_alias` turns off only the staff alias (and guest alias). `hospitality_guest_alias` turns off only guest pages. `set-config` reads `frappe/installer.py::update_site_config`: `"0"`→`0`, `"1"`→`1`, `"false"`→`false`, `"true"`→`true`, `"None"` removes the key; `--parse` uses `ast.literal_eval`. `hospitality_url_alias` turns off only the alias: `0`, `"0"`, `false`, `"false"`,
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

Rule: never edit `apps/kamra`; only `git pull upstream main --ff-only` may update it.

## Upgrade checklist for a new Kamra version

Use `scripts/update_kamra.sh [bench-path] [site] [base-url] [--dry-run]`. It
refuses tracked Kamra modifications, backs up the database, fetches tags,
requires confirmation before `git pull upstream main --ff-only`, checks
`patches.txt`, and runs verification without restarting or rebuilding. `PASS`
and `FAIL` are printed; `--dry-run` prints every step without writes or pull.

1. Read Kamra's changelog; back up the site; keep `apps/kamra` free of tracked edits.
2. Fetch `upstream --tags`; print newest release tags and the tag to which checkout would move; pull `main` with `--ff-only`; print the new version.
3. If `apps/kamra/kamra/patches.txt` changed, run `bench --site <site> migrate`; pending patches are those listed in that file whose patch name has no `Patch Log` row with `skipped=0`. Use `bench --site <site> execute frappe.modules.patch_handler.get_all_patches` for a read-only list, inspect `Patch Log`, or rely on `migrate` to report and apply pending patches. Kamra `patches.txt` `[pre_model_sync]` entries run before schema sync; `[post_model_sync]` after. **migrate needed** is printed by the helper; no automatic migration is run. Otherwise it prints **no new patches**.
4. Restart bench so Python hooks reload: development `Ctrl+C` then `bench start`; production `bench restart --web`, `--supervisor`, or `--systemd` matching the supervisor. No restart is run by the helper.
5. `bench --site <site> clear-cache` and `clear-website-cache`.
6. `bench --site <site> execute hospitality_custom.compat.report`; require mode `supported` or `provisional`, inspect every probe, and confirm both switches.
7. `scripts/verify_deployment.sh <base-url>`; hard reload with cache disabled.
8. Re-run all unit/Node tests and the audit. Update `TESTED_KAMRA_VERSION` only after verification; `MINIMUM_KAMRA_VERSION` stays `2.8.3`; update the Approved versions table; `test_versions_table_matches_constant` enforces it. **Never run a plain `bench build` for Kamra; upstream ships prebuilt frontend.** This app does not need a Kamra asset rebuild.

## Testing

Unit tests (pure, no database, run with the bench Python):

```
cd apps/hospitality_custom
PYTHONPATH=.. ../../env/bin/python -m unittest hospitality_custom.tests.test_desk_integration hospitality_custom.tests.test_compat -v
```

Node tests (assert only):

```
cd apps/hospitality_custom/tests/node
node test_url_alias.js
NODE_PATH=/home/vaibhav/tools/node_modules node test_url_alias_safety.js
NODE_PATH=/home/vaibhav/tools/node_modules node test_url_alias_e2e.js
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
| Version warning in log | Provisional newer in-range Kamra, unsupported version, or failed probe | Run `hospitality_custom.compat.report`; provisional keeps alias, unsupported safely uses `/kamra`, no exact-version assumption |
| Address shows `/kamra` after a Kamra update | Unsupported version, failed structural probe, alias switch off, or stale Python process | Inspect compatibility mode/probes/switches, restart bench, `clear-cache`, hard reload; working `/kamra` fallback is intentional |
| Injected assets duplicated | Hook ran twice on one response | Idempotency marker `hospitality-custom-assets` prevents this; report if it recurs |
| socket.io 404s in browser console on dev server | Dev server (`bench serve`, port 8000) does not proxy `/socket.io`; Kamra realtime uses web origin/socket port | Expected on dev server; does not occur behind nginx in production; fixing requires a change in Kamra's frontend source |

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
