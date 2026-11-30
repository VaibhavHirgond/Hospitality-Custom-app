# Deployment guide

This guide is for installing `hospitality_custom` on a production-like Frappe v16 bench using gunicorn, nginx, supervisor, and Redis.

## Scope and status

Verified in this workspace:

- Python syntax and unit tests.
- JS syntax by `node --check`.
- CSS parsing and asset filenames.
- `pyproject.toml` parsing and dependency table placement.
- Isolated hook behavior for redirects, HTML injection, skip paths, malformed responses, kill switch, and version warning.
- `bench get-app`, `bench install-app`, `bench build`, `clear-cache`, and `set-config` command flags used below.

Not verified here:

- Clean bench install from scratch.
- Production gunicorn/nginx/supervisor/Redis behavior.
- Docker/compose deployment.
- Browser rendering and visual sizing.
- Non-admin staff sessions.
- Upgrade of an existing production site.

Mark those items as manual checks during deployment.

## Requirements

- Frappe v16 site.
- Python 3.14.
- `payments` v16.
- Kamra PMS pinned to source reporting `2.8.3`.
- `hospitality_custom` installed after Kamra.
- Optional `custom_login`.

`ERPNext` is not required.

## Important Kamra rule

Do not rebuild Kamra assets on the server.

Kamra ships prebuilt frontend assets. Running `bench build --app kamra` on the server can replace them with unbundled or incomplete output. Use `--skip-assets` when fetching Kamra, and only build `hospitality_custom`.

## Install

Replace `SITE` with the real site name.

### 1. Fetch apps

```bash
bench get-app payments
bench get-app kamra https://github.com/Kamra-PMS/kamra-pms --branch main --skip-assets --resolve-deps
bench get-app hospitality_custom <your-hospitality-custom-git-url>
```

If `custom_login` is used:

```bash
bench get-app custom_login <your-custom-login-git-url>
```

### 2. Pin Kamra

```bash
git -C apps/kamra checkout v2.8.3
git -C apps/kamra describe --tags --always
```

Confirm the source version:

```bash
grep -R "__version__" apps/kamra/kamra/__init__.py
```

Expected:

```text
__version__ = "2.8.3"
```

If the `v2.8.3` tag is unavailable, use the commit whose `kamra/__init__.py` reports `2.8.3`.

### 3. Install in order

```bash
bench --site SITE install-app payments
bench --site SITE install-app kamra
bench --site SITE install-app hospitality_custom
```

If used:

```bash
bench --site SITE install-app custom_login
```

Do not use `--force` unless you know exactly why it is needed.

### 4. Build and clear cache

```bash
bench build --app hospitality_custom --production --hard-link
bench --site SITE clear-cache
```

`--hard-link` copies assets instead of symlinking them, which matches production asset serving.

### 5. Restart web workers

Restart the bench web workers using your normal supervisor process. This is required because Python hook changes are loaded at process start.

## Verification checklist

Run these after restart. Expected status is `302 Found` for redirects.

```bash
curl -sSI http://SITE/desk/kamra
curl -sSI 'http://SITE/desk/kamra/today?x=1'
curl -sSI http://SITE/kamra/login
```

Expected locations:

```text
Location: /kamra
Location: /kamra/today?x=1
Location: /login?redirect-to=/kamra
```

Confirm injected assets and branding:

```bash
curl -sS http://SITE/kamra | grep -E 'Quantumberg PMS|kamra-brand\.js\?v=|theme\.css\?v=|quantumberg-wordmark-536x128\.png\?v=|quantumberg-tile-108x108\.png\?v='
```

Confirm plain Frappe login still works:

```bash
curl -sSI http://SITE/login
```

Expected status is `200 OK`.

Confirm versioned assets load:

```bash
curl -sSI http://SITE/assets/hospitality_custom/js/kamra-brand.js?v=test
curl -sSI http://SITE/assets/hospitality_custom/css/theme.css?v=test
```

Expected status is `200 OK`. Query strings are ignored by static serving but are required for cache busting.

## Manual browser checklist

- `/desk` shows one Kamra tile labeled `Hospitality`.
- Tile icon is the Quantumberg Q mark.
- Clicking the tile opens `/kamra` in the same tab.
- `/kamra/login` goes to Frappe login and returns to `/kamra` after sign-in.
- Sidebar wordmark is about `184x44` px.
- Login wordmark is about `268x64` px.
- Titles, toasts, and fixed Kamra text show Quantumberg.
- Plain `/login` is not restyled as Kamra login.
- Browser console has no JS errors.
- Non-admin user session behaves the same.

## Disable branding

```bash
bench --site SITE set-config disable_hospitality_branding 1
bench --site SITE clear-cache
```

Restart web workers. This disables all redirects and asset injection from this app. To re-enable:

```bash
bench --site SITE set-config disable_hospitality_branding 0
bench --site SITE clear-cache
```

Restart web workers again.

## Upgrade

```bash
bench --site SITE backup
bench get-app hospitality_custom <your-hospitality-custom-git-url> --overwrite
bench build --app hospitality_custom --production --hard-link
bench --site SITE clear-cache
```

Restart web workers and repeat the verification checklist.

Do not upgrade Kamra to another version unless compatibility is reviewed. If an unsupported version is installed, this app logs one warning per process and continues without changing behavior.

## Notes from upstream docs

Local Kamra deploy docs under `apps/kamra/deploy/` describe `bench get-app` and standard updates, but do not contain an exact `v2.8.3` install command or a hospitality_custom/custom_login sequence. The pin and install order above are install policy derived from the installed source version and hook dependency checks, not a claim that upstream documents them.

Production process management and Docker/compose steps are out of scope for this app and must follow your existing deployment standard. They are not verified here.
