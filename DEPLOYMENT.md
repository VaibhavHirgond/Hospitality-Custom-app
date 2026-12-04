# Hospitality Custom - Deployment

Quantumberg branding and URL alias for Kamra PMS. Every customization lives in
`apps/hospitality_custom`; `apps/kamra` is never touched so upstream Kamra
updates arrive with a plain `git pull` and never conflict.

## Approved versions

| Component | Version | Source |
| --- | --- | --- |
| Frappe | v16 | bench source (`frappe/__init__.py`) |
| payments | v16 line | `bench get-app https://github.com/frappe/payments --branch version-16` (branch existence via `git ls-remote --heads` UNTESTED, network may not allow) |
| kamra | v2.8.4 verified; v2.8.3 minimum tested; supported `>=2.8.3,<3.0.0`; newer in-range provisional | `apps/kamra/kamra/__init__.py` |
| hospitality_custom | v0.1.0 | `https://github.com/VaibhavHirgond/Hospitality-Custom-app`, tag `v0.1.0` to be created by the maintainer after a clean-bench rehearsal |
| custom_login | optional | provides the branded `/login` page; not required |

Compatibility constants live only in `hospitality_custom/compat.py`:
`TESTED_KAMRA_VERSION=2.8.4` (highest tested) and
`MINIMUM_KAMRA_VERSION=2.8.3`, supported major `2`, range `>=2.8.3,<3.0.0`.
`tested_kamra_version()` reads the tested constant. `hooks.py` and
`pyproject.toml` do not duplicate it. `test_versions_table_matches_constant`
checks the Approved versions table.
Run `bench --site erpnext.localhost execute hospitality_custom.compat.report`.
The report prints installed Kamra, range, tested version, `supported`,
`provisional`, or `unsupported`, all structural probes, and both switches.
A version in range above tested is provisional and logs once per process; it
keeps the alias. Unsupported/unparsable versions or any failed read-only
structural probe disables only the alias. Probes inspect Kamra hooks route,
`kamra/www/kamra.py`, built `index.html`, root element and module script; results
are cached per process per file mtime. Branding is unaffected. The client has a
bounded mount safety net that restores `/kamra`, stops translation and leaves
anchors alone if no app renders.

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
bench get-app https://github.com/kamrapms/kamra --branch v2.8.4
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
| `hospitality_url_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` | unset or any other value | Turns off only the alias, translator and redirects to the new prefix; branding stays. Disabling it also disables the guest alias. |
| `hospitality_guest_alias` | `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` (case-insensitive; `None` counts as off) | unset or any other value (`GUEST_ALIAS_DEFAULT=True`) | Turns off only the guest alias; guest `/qdynamics-hospitality/<guest>` `302`s to `/kamra/<guest>`, translator does nothing on guest, `/kamra/...` unchanged. Only when staff alias on + `supported`/`provisional` + all probes. `disable_hospitality_branding` + `hospitality_url_alias` off also disable it. |

`disable_hospitality_branding` is a disable flag: `1`, `"1"`, `true`, `"true"`, `yes`, `"on"` disable the whole app (including the alias); `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"`, or unset keep the app enabled. `hospitality_url_alias` turns off only the alias: `0`, `"0"`, `false`, `"false"`, `""`, `"no"`, `"off"` disable the alias; unset or any other value keeps the alias on. `hospitality_guest_alias` off-values `0`,`"0"`,`false`,`"false"`,`""`,`None`,`"no"`,`"off"` (case-insensitive) turn off only guest aliasing. `set-config` reads `frappe/installer.py::update_site_config`: `"0"`→`0`, `"1"`→`1`, `"false"`→`false`, `"true"`→`true`, `"None"` removes key, `--parse` uses `ast.literal_eval`. Exact commands: `bench --site erpnext.localhost set-config hospitality_guest_alias 0`, `... hospitality_guest_alias false`, `... hospitality_guest_alias off`, `... hospitality_guest_alias no`, `... hospitality_guest_alias ""`, `... hospitality_guest_alias None`, re-enable `... hospitality_guest_alias 1`, `... hospitality_guest_alias true`, `... hospitality_guest_alias None`, then `clear-cache` + `clear-website-cache` + restart. Not run here.

## Safe Kamra upstream update

`scripts/update_kamra.sh` is bash-only, uses `set -u`, prints PASS/FAIL, exits
non-zero on first failure, never restarts or stops any process, never runs
`bench build`, `git add`, commit, stash, reset, restore, clean, or migrate
automatically. Only `git pull upstream main --ff-only` can change `apps/kamra`.

```
bash apps/hospitality_custom/scripts/update_kamra.sh ~/frappe-v16/frappe-bench erpnext.localhost http://127.0.0.1:8000 --dry-run
bash apps/hospitality_custom/scripts/update_kamra.sh ~/frappe-v16/frappe-bench erpnext.localhost http://127.0.0.1:8000
```

Arguments are optional: bench path (default `~/frappe-v16/frappe-bench`), site
(default `erpnext.localhost`), base URL. `--dry-run` prints every step and
writes/runs nothing. Real mode:
1. Refuse tracked Kamra modifications; print found changes. Untracked Kamra
   files are allowed and shown by `git status`, never removed.
2. Print installed Kamra version and branch.
3. `bench --site <site> backup` (database only); print backup file names.
4. `git -C apps/kamra fetch upstream --tags`; print `git tag --sort=-v:refname | head`, newest release tags, and tag checkout would move to.
5. Ask terminal confirmation; `git -C apps/kamra pull upstream main --ff-only`; print new version.
6. Compare `apps/kamra/kamra/patches.txt` before/after. Print **migrate needed** and `bench --site <site> migrate`, or **no new patches**. See patches in `[pre_model_sync]` and `[post_model_sync]`; pending patches are those without `Patch Log` `skipped=0`, and `frappe.modules.patch_handler.get_all_patches` lists all. **Run `bench --site <site> migrate` yourself only when needed.**
7. Print restart instruction, no restart: `Ctrl+C` then `bench start`, or production commands above.
8. `bench --site <site> execute hospitality_custom.compat.report`; `scripts/verify_deployment.sh <base-url>` if supplied.

Afterwards restart bench, clear caches, hard reload, and re-run tests. **Never
run a plain `bench build` for Kamra; upstream ships prebuilt frontend.**
`apps/kamra` updates are allowed only by the explicit fast-forward pull above;
nothing else edits it. `bench --site <site> migrate` is a separate user step,
not executed by this helper. `--dry-run` does not fetch, copy, create, remove,
backup, pull, migrate, restart, or verify anything that writes.

Validated with `bash -n` and `shellcheck` when installed. `--dry-run` is tested;
**UNTESTED real upstream pull and production supervisor modes** are not executed
by this app's verification. Pending-patch display is based on Frappe
`frappe/modules/patch_handler.py`; no migration was run.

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
10. Public pages under `/kamra` (for example `/kamra/book`) still work unchanged with no redirect; with guest alias on `/kamra/book`... shows `/qdynamics-hospitality/book`, and `/qdynamics-hospitality/book`... serves the same page; old `/kamra/book/<checkin>/<checkout>/<adults>/<children>` renders identically (no real booking).
10a. Guest pages under `/qdynamics-hospitality` (book/stay/checkin/hk/update-password + `/book/<checkin>/<checkout>/<adults>/<children>`) render, keep address at new prefix, hover/copy-link `/qdynamics...`, Back/Forward, reload deep, language + `dir`, no alias JS errors; `hospitality_guest_alias 0` returns `302` to `/kamra`; excluded `GUEST_ALIAS_EXCLUDED_ROUTES` `302`; `/qdynamics-hospitalityx` not aliased; server `/kamra` links unchanged; canonical `/kamra`; Booking Engine Console "Preview Page" (`/book`, `target=_blank`) opens `/qdynamics-hospitality/book` in a new tab; housekeeping `/hk` aliased; never submit real booking.
11. Check phone width; layout is unchanged.
12. Open the browser console; no errors.
13. Open the Housekeeping app; housekeeping `/hk` under `/qdynamics-hospitality/hk` renders the same; `/kamra/hk` still works.
14. Sign in as a non-admin staff user who cannot open the Desk; the Kamra screens still open under `/qdynamics-hospitality`.
