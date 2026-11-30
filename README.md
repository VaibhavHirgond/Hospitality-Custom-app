# hospitality_custom

Quantumberg branding and integration hooks for a Frappe v16 site running Kamra PMS `2.8.3`.

## Tested versions

- Frappe: v16
- Python: 3.14
- Kamra PMS: `2.8.3` (`kamra/__init__.py` reports this version)
- `payments`: v16
- `custom_login`: optional, no specific version required by this app

Other versions are untested. A one-time warning is logged on Kamra pages if the installed Kamra version is not `2.8.3`.

## What it does

- Redirects `/desk/kamra` and `/desk/kamra/<path>` to `/kamra` and `/kamra/<path>` with query strings preserved.
- Redirects `/kamra/login` to `/login?redirect-to=/kamra`, using the standard Frappe login flow.
- Renames the Kamra desk tile to `Hospitality` and changes its icon to the Quantumberg Q mark.
- Injects versioned Quantumberg CSS and JS into Kamra HTML responses only.
- Replaces fixed Kamra text with Quantumberg text on rendered UI text, titles, and safe attributes.
- Uses right-sized wordmark and tile images.
- Leaves plain Frappe `/login` untouched.
- Adds a kill switch: `disable_hospitality_branding`.

## Requirements

- A working Frappe v16 bench with a site.
- `payments` installed before Kamra.
- Kamra installed at the pinned `2.8.3` source/tree.
- `hospitality_custom` installed after Kamra.
- Optional: `custom_login`.

`ERPNext` is not required by this app.

## Install

Follow `DEPLOYMENT.md` for the full install order and verification checklist.

Short form, after the site and dependencies are ready:

```bash
bench --site SITE install-app payments
bench --site SITE install-app kamra
bench --site SITE install-app hospitality_custom
bench build --app hospitality_custom --production --hard-link
bench --site SITE clear-cache
```

Restart web workers after installing so Python hooks are reloaded. Do not rebuild Kamra assets on the server.

## Disable branding temporarily

```bash
bench --site SITE set-config disable_hospitality_branding 1
bench --site SITE clear-cache
```

Restart web workers. Re-enable with:

```bash
bench --site SITE set-config disable_hospitality_branding 0
```

## Tests

Pure unit tests do not use the database:

```bash
cd apps/hospitality_custom
../../env/bin/python -m unittest hospitality_custom.tests.test_desk_integration -v
```

Browser appearance, production web servers, clean-bench installs, and non-admin user sessions must be checked manually.

## License

MIT. See `LICENSE`. This app does not copy Kamra source. Kamra remains under its own licence.
