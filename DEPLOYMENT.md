# Hospitality Custom - Deployment

Quantumberg branding and URL alias for Kamra PMS. Every customization lives in
`apps/hospitality_custom`; `apps/kamra` is never touched so upstream Kamra
updates arrive with a plain `git pull` and never conflict.

## Approved versions

| Component | Version | Source |
| --- | --- | --- |
| Frappe | v16 | bench source (`frappe/__init__.py`) |
| payments | v16 line | `bench get-app https://github.com/frappe/payments --branch version-16` (branch existence via `git ls-remote --heads` UNTESTED, network may not allow) |
| kamra | v2.8.3 | `apps/kamra/kamra/__init__.py` |
| hospitality_custom | v0.1.0 | `https://github.com/VaibhavHirgond/Hospitality-Custom-app`, tag `v0.1.0` to be created by the maintainer after a clean-bench rehearsal |
| custom_login | optional | provides the branded `/login` page; not required |

The single tested Kamra version constant is `tested_kamra_version()` in
`hospitality_custom/desk_integration.py` (`2.8.3`). `hooks.py` and
`pyproject.toml` do not duplicate it. A unit test fails if the Approved versions
table above disagrees with it.

## Get-app commands

Clone the app onto the bench:

```
bench get-app https://github.com/VaibhavHirgond/Hospitality-Custom-app --branch version-16
bench --site erpnext.localhost install-app hospitality_custom
```

To deploy a tagged release:

```
bench get-app https://github.com/VaibhavHirgond/Hospitality-Custom-app --branch v0.1.0
bench --site erpnext.localhost install-app hospitality_custom
```

`bench get-app --branch` accepts a tag as well as a branch: the value is stored
as the app's `tag` and checked out with `git checkout -f <tag>`. Checking out a
tag leaves the app repo in a detached HEAD state. `bench update` branch
switching (`git checkout -f <branch>`) is not verified to work cleanly on a
detached HEAD, so pin releases with `get-app --branch <tag>` and manage moves
manually. get-app behaviour is UNTESTED.

Bench names the app folder from the app metadata (`app_name`/`title` in
`hooks.py`), not from the repository name. The repository is
`Hospitality-Custom-app`; the installed folder is `hospitality_custom`.

## Do not rebuild Kamra on the server

Do not run a Vite build for Kamra and do not patch or re-serve its compiled
files:

- Kamra ships its prebuilt frontend in git (`apps/kamra/kamra/public/frontend`).
- A local build produces different hashed file names and leaves the git tree
  dirty, which blocks later `git pull` updates.
- Kamra's `pyproject.toml` warns the Vite build can run out of memory.

Build only this app:

```
bench build --app hospitality_custom
```

`bench build --app hospitality_custom` builds only `apps/hospitality_custom`;
Kamra's prebuilt assets are left untouched. `bench build` with no `--app` would
attempt every app including Kamra and is not required.

## Python version

Python >= 3.10 is required by this app (`requires-python = ">=3.10"` in
`pyproject.toml`). The interpreter used by the bench is Frappe's requirement;
Frappe v16 runs on Python 3.10+. No syntax newer than 3.10 is used.

## New site

```
bench init frappe-bench
cd frappe-bench
bench get-app https://github.com/frappe/payments --branch version-16
bench get-app https://github.com/kamrapms/kamra --branch v2.8.3
bench get-app https://github.com/VaibhavHirgond/Hospitality-Custom-app --branch version-16
bench new-site erpnext.localhost
bench --site erpnext.localhost install-app payments
bench --site erpnext.localhost install-app kamra
bench --site erpnext.localhost install-app hospitality_custom
bench --site erpnext.localhost install-app custom_login   # optional, provides branded /login
bench build --app hospitality_custom
bench --site erpnext.localhost restart
```

Install order: Kamra before `hospitality_custom` (website route rules merge in
install order, and `hospitality_custom` requires Kamra to be present). A
`before_install` hook refuses to install when Kamra is not installed on the
site; document the order. required_apps is intentionally empty (`[]`) so this
non-Frappe-org app does not force-couple into Frappe's dependency resolver;
get-app behaviour is UNTESTED.

## Existing site

1. Back up the site before any install:
   ```
   bench --site erpnext.localhost backup --with-files
   ```
2. Fetch the new tag:
   ```
   cd apps/hospitality_custom
   git fetch origin
   git checkout v0.1.0   # detached HEAD; pin releases explicitly
   cd ..
   ```
   Never `git add`, `git commit`, `git push`, `git stash`, `git reset` or
   `git restore` inside `apps/hospitality_custom` from automation; edits live
   in this app only.
3. Build this app's assets:
   ```
   bench build --app hospitality_custom
   ```
4. Migrate only if needed after reading `apps/hospitality_custom/patches.txt`
   and the app:
   ```
   bench --site erpnext.localhost update --patch
   ```
   Run migrations only when the app or Frappe ships patches; this app ships no
   DocType changes in v0.1.0.
5. Clear cache and restart:
   ```
   bench --site erpnext.localhost clear-cache
   bench restart --web       # or --supervisor / --systemd, see below
   ```
6. Run the verification script:
   ```
   INSECURE=1 bash apps/hospitality_custom/scripts/verify_deployment.sh http://127.0.0.1:8000
   ```

## Maintenance mode

```
bench --site erpnext.localhost set-maintenance-mode enable
bench --site erpnext.localhost set-maintenance-mode disable
```

Use around upgrades on an existing site.

## Production restart commands

```
bench restart --web       # restart the web server (gunicorn) processes
bench restart --supervisor # restart supervisor-managed processes
bench restart --systemd    # restart systemd units
```

Pick the flag that matches how the bench is supervised. `bench restart` with no
flag restarts the default supervisor group. These are verified against `bench
restart --help`.

## Configuration

Switches are set with `bench --site <site> set-config <key> <value>` and take
effect after `clear-cache` and a web restart.

| Switch | Disables when | Enabled when (default) | Effect |
| --- | --- | --- | --- |
| `disable_hospitality_branding` | `1`, `"1"`, `true`, `"true"`, `yes`, `"on"` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"`, or unset | Turns the whole app off, including the alias. |
| `hospitality_url_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` | unset or any other value | Turns off only the alias, translator and redirects to the new prefix; branding stays. |

`disable_hospitality_branding` is a disable flag: `1`, `"1"`, `true`, `"true"`, `yes`, `"on"` disable the whole app (including the alias); `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"`, or unset keep the app enabled. `hospitality_url_alias` turns off only the alias: `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` disable the alias; unset or any other value keeps the alias on.

## Safe upgrade procedure

1. Back up the site (`bench --site erpnext.localhost backup --with-files`).
2. Enable maintenance mode.
3. Fetch tags and check out the new `hospitality_custom` tag (detached HEAD).
4. `bench build --app hospitality_custom`.
5. Read `apps/hospitality_custom/patches.txt` and the app; run
   `bench --site erpnext.localhost update --patch` only if migrations are
   needed.
6. `bench --site erpnext.localhost clear-cache`.
7. Restart (`bench restart --web` or the matching supervisor flag).
8. Run `scripts/verify_deployment.sh` against the site.

Never use `--overwrite`.

## Rollback

1. Check out the previous tag of `apps/hospitality_custom` (detached HEAD).
2. Repeat the safe upgrade steps: build, clear-cache, restart, verify.
3. If the app must be disabled immediately, use the kill switch:
   ```
   bench --site erpnext.localhost set-config disable_hospitality_branding 1
   bench --site erpnext.localhost clear-cache
   bench restart --web
   ```
   `1` (or another disable value such as `true`, `yes`, `on`) disables the whole app including the alias. To re-enable, set `0` (or another off-value such as `false`, `no`, `off`) or remove the key.

## Upstream install.sh flow and Docker

Kamra's upstream `deploy/install.sh` installs Frappe, payments and Kamra on a
VPS (read `apps/kamra/deploy/install.sh` and `apps/kamra/deploy/README.md`
read-only). To add `hospitality_custom` to that recipe, add a
`bench get-app` for the repository and a `bench --site <site> install-app
hospitality_custom` step after Kamra, then `bench build --app
hospitality_custom`. The exact flags and ordering for the Kamra Docker recipe
(`apps/kamra/deploy/compose`, `digitalocean`, `hostinger`, `linode`) are not
verified here; mark UNTESTED, invent no flags.

## Verification

Do not use ad-hoc grep checks. Run:

```
bash apps/hospitality_custom/scripts/verify_deployment.sh http://127.0.0.1:8000
```

`INSECURE=1` allows self-signed certificates. The script prints PASS or FAIL
with a reason for every check and exits non-zero if any check fails.

## Manual browser checklist

Open `http://<site>/qdynamics-hospitality`:
1. Click ten different menu items and confirm the address bar and the hover URL show `/qdynamics-hospitality`.
2. Use Back and Forward across five pages; the address bar keeps the new prefix.
3. Reload on a deep page; the page loads and the bar shows the new prefix.
4. Open a link in a new tab; it loads under `/qdynamics-hospitality`.
5. Copy a link; it is the `/qdynamics-hospitality` form.
6. Type an old `/kamra/reservations` URL; the bar changes to `/qdynamics-hospitality/reservations`.
7. Open `/desk/kamra`; it redirects to `/qdynamics-hospitality`.
8. Click the Desk tile "Hospitality" (Q logo); it opens in the same tab.
9. Sign out and sign in again; branding and alias persist.
10. Public pages under `/kamra` (for example `/kamra/book`) still work unchanged.
11. Check phone width; layout is unchanged.
12. Open the browser console; no errors.
13. Open the Housekeeping app; unchanged.
14. Sign in as a non-admin staff user who cannot open the Desk; the Kamra screens still open under `/qdynamics-hospitality`.
