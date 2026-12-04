import hashlib
import re
from functools import lru_cache
from pathlib import Path

import frappe
from werkzeug.exceptions import HTTPException
from werkzeug.utils import redirect

from hospitality_custom import compat

PUBLIC_DIR = Path(__file__).resolve().parent / "public"
INTERNAL_BASE = "/kamra"
DISPLAY_BASE = "/qdynamics-hospitality"
ASSET_MARKER = '<meta name="hospitality-custom-assets" content="1">'
GUEST_ROUTE_RE = re.compile(r"^/(?:book(?:/|$)|stay/[^/]+(?:/|$)|checkin(?:/[^/]+)?(?:/|$)|hk(?:/|$)|update-password(?:/|$))")
ICON_LINK_PATTERN = re.compile(r'<link[^>]+rel=["\'](?:[^"\']*icon[^"\']*)["\'][^>]*>', re.IGNORECASE)
TITLE_PATTERN = re.compile(r"(<title[^>]*>)(.*?)(</title>)", re.IGNORECASE | re.DOTALL)
OFF_VALUES = {0, "0", False, "false", "", None, "no", "off"}
DISABLE_VALUES = {1, "1", True, "true", "yes", "on"}
GUEST_ALIAS_DEFAULT = True
GUEST_ALIAS_EXCLUDED_ROUTES = ()
_KAMRA_VERSION_WARNED = False


def tested_kamra_version():
	return compat.TESTED_KAMRA_VERSION


@lru_cache(maxsize=1)
def referenced_asset_paths():
	refs = set()
	for name in ["desk-nav-redirect.js", "kamra-brand.js", "kamra-icon-cleanup.js", "url-alias.js"]:
		path = PUBLIC_DIR / "js" / name
		if path.is_file():
			refs.add(path)
	for name in ["theme.css", "login.css", "responsive.css"]:
		path = PUBLIC_DIR / "css" / name
		if path.is_file():
			refs.add(path)
	css_text = ""
	theme_path = PUBLIC_DIR / "css" / "theme.css"
	login_path = PUBLIC_DIR / "css" / "login.css"
	if theme_path.is_file():
		css_text += theme_path.read_text(encoding="utf-8")
	if login_path.is_file():
		css_text += login_path.read_text(encoding="utf-8")
	for match in re.findall(r"/assets/hospitality_custom/([^\"')\s]+)", css_text):
		path = PUBLIC_DIR / match
		if path.is_file():
			refs.add(path)
	for match in re.findall(r"images/[A-Za-z0-9_.-]+", (PUBLIC_DIR / "js" / "desk-nav-redirect.js").read_text(encoding="utf-8") if (PUBLIC_DIR / "js" / "desk-nav-redirect.js").is_file() else ""):
		path = PUBLIC_DIR / match
		if path.is_file():
			refs.add(path)
	for name in ["favicon-32.png", "apple-touch-icon-180.png", "quantumberg-wordmark-536x128.png", "quantumberg-tile-108x108.png"]:
		path = PUBLIC_DIR / "images" / name
		if path.is_file():
			refs.add(path)
	return tuple(sorted(refs))


@lru_cache(maxsize=1)
def asset_version():
	digest = hashlib.sha256()
	paths = referenced_asset_paths()
	for path in paths:
		digest.update(str(path.relative_to(PUBLIC_DIR)).encode("utf-8"))
		digest.update(path.read_bytes())
	return digest.hexdigest()[:10]


def asset_url(path):
	clean = path.lstrip("/")
	if not clean.startswith("assets/hospitality_custom/"):
		clean = "assets/hospitality_custom/" + clean
	return "/" + clean + "?v=" + asset_version()


def _value_in(value, values):
	if value is None:
		return None in values
	if isinstance(value, bool):
		return value in values
	if isinstance(value, (int, float)):
		return value in values
	if isinstance(value, str):
		return value.strip().lower() in values
	return False


def config_off(conf, key):
	if conf is None:
		return False
	if key not in conf:
		return False
	return _value_in(conf.get(key), OFF_VALUES)


def branding_disabled():
	conf = getattr(frappe.local, "conf", None)
	if conf is None:
		return False
	if "disable_hospitality_branding" not in conf:
		return False
	return _value_in(conf.get("disable_hospitality_branding"), DISABLE_VALUES)


def alias_disabled():
	conf = getattr(frappe.local, "conf", None)
	return config_off(conf, "hospitality_url_alias")


def guest_alias_disabled():
	conf = getattr(frappe.local, "conf", None)
	if not GUEST_ALIAS_DEFAULT:
		return True
	return config_off(conf, "hospitality_guest_alias")


def _log_exception(title):
	try:
		frappe.logger(__name__).exception(title)
	except Exception:
		pass


def check_kamra_version():
	global _KAMRA_VERSION_WARNED
	if _KAMRA_VERSION_WARNED:
		return
	_KAMRA_VERSION_WARNED = True
	mode = compat.kamra_version_mode()
	if mode == "supported":
		return
	installed = compat.installed_kamra_version()
	if mode == "provisional":
		message = "hospitality_custom provisional Kamra support; tested with Kamra %s; installed %s"
	else:
		message = "hospitality_custom tested with Kamra %s; installed %s; supported range %s"
	try:
		if mode == "provisional":
			frappe.logger(__name__).warning(message, tested_kamra_version(), installed)
		else:
			frappe.logger(__name__).warning(message, tested_kamra_version(), installed, compat.SUPPORTED_KAMRA_RANGE)
	except Exception:
		pass


def kamra_version_compatible():
	return compat.kamra_version_compatible()


def alias_enabled_for_request():
	if branding_disabled() or alias_disabled():
		return False
	return kamra_version_compatible()


def is_guest_alias_excluded(path):
	rest = path[len(INTERNAL_BASE):] if path.startswith(INTERNAL_BASE) else path
	rest = rest[len(DISPLAY_BASE):] if rest.startswith(DISPLAY_BASE) else rest
	if not rest.startswith("/"):
		rest = "/" + rest
	for prefix in GUEST_ALIAS_EXCLUDED_ROUTES:
		if rest == prefix or rest.startswith(prefix + "/"):
			return True
	return False


def guest_alias_enabled_for_request():
	if not alias_enabled_for_request():
		return False
	return not guest_alias_disabled()


def desk_theme_value():
	if branding_disabled():
		return None
	try:
		session = getattr(frappe.local, "session", None)
		user = getattr(session, "user", None) if session is not None else None
		if not user or user == "Guest":
			return None
		return frappe.db.get_value("User", user, "desk_theme")
	except Exception:
		_log_exception("hospitality_custom desk theme read failed")
		return None


def _replace_title(match):
	title = match.group(2).replace("Kamra", "Quantumberg").replace("KAMRA", "QUANTUMBERG")
	return match.group(1) + title + match.group(3)


class _KamraRedirect(HTTPException):
	code = 302

	def __init__(self, location):
		self.location = location
		super().__init__()

	def get_response(self, environ=None, scope=None):
		return redirect(self.location, code=self.code)


def is_kamra_path(path):
	return path == INTERNAL_BASE or path.startswith(INTERNAL_BASE + "/")


def is_display_path(path):
	return path == DISPLAY_BASE or path.startswith(DISPLAY_BASE + "/")


def is_kamra_guest_path(path):
	rest = path[len(INTERNAL_BASE):] if path.startswith(INTERNAL_BASE) else path
	if not rest.startswith("/"):
		rest = "/" + rest
	return bool(GUEST_ROUTE_RE.match(rest))


def is_display_guest_path(path):
	rest = path[len(DISPLAY_BASE):] if path.startswith(DISPLAY_BASE) else path
	if not rest.startswith("/"):
		rest = "/" + rest
	return bool(GUEST_ROUTE_RE.match(rest))


def display_path_for(path):
	if path == INTERNAL_BASE or path.startswith(INTERNAL_BASE + "/"):
		return DISPLAY_BASE + path[len(INTERNAL_BASE):]
	if path == DISPLAY_BASE or path.startswith(DISPLAY_BASE + "/"):
		return path
	return path


def internal_path_for(path):
	if path == DISPLAY_BASE or path.startswith(DISPLAY_BASE + "/"):
		return INTERNAL_BASE + path[len(DISPLAY_BASE):]
	if path == INTERNAL_BASE or path.startswith(INTERNAL_BASE + "/"):
		return path
	return path


NOINDEX_META_PATTERN = re.compile(r'<meta\s+name="robots"\s+content="noindex"\s*/?>', re.IGNORECASE)


def _apply_guest_seo(html, internal_path):
	try:
		from kamra.www.kamra import _with_meta
	except Exception:
		_log_exception("hospitality_custom kamra _with_meta import failed")
		return html
	cleaned = NOINDEX_META_PATTERN.sub("", html)
	try:
		result = _with_meta(cleaned, internal_path)
	except Exception:
		_log_exception("hospitality_custom guest seo failed")
		return html
	if not isinstance(result, str):
		return html
	if "<link rel=\"canonical\"" not in result and "</head>" in result:
		try:
			from frappe.utils import get_url
			from html import escape
			canonical = escape(get_url(internal_path), quote=True)
			result = result.replace("</head>", '<link rel="canonical" href="' + canonical + '" /></head>', 1)
		except Exception:
			_log_exception("hospitality_custom guest canonical failed")
	return result


def redirect_target_for_kamra_path(path):
	if alias_enabled_for_request() and not is_kamra_guest_path(path):
		return display_path_for(path)
	return path


def kamra_login_redirect_target():
	return "/login?redirect-to=" + redirect_target_for_kamra_path(INTERNAL_BASE)


def serve_kamra_at_desk():
	if branding_disabled():
		return
	location = None
	try:
		request = getattr(frappe.local, "request", None)
		if request is None:
			return
		path = request.path
		if path == "/desk/kamra":
			base = redirect_target_for_kamra_path(INTERNAL_BASE)
			location = base
		elif path.startswith("/desk/kamra/"):
			base = redirect_target_for_kamra_path(INTERNAL_BASE)
			location = base + path[len("/desk/kamra"):]
		elif is_display_path(path):
			if not alias_enabled_for_request():
				location = internal_path_for(path)
			elif is_display_guest_path(path):
				if guest_alias_enabled_for_request() and not is_guest_alias_excluded(path):
					return
				location = internal_path_for(path)
			else:
				return
		elif is_kamra_path(path):
			return
		else:
			return
		check_kamra_version()
		query = request.query_string.decode("utf-8")
		if query:
			location += "?" + query
	except Exception:
		_log_exception("hospitality_custom desk redirect failed")
		return
	raise _KamraRedirect(location)


def redirect_kamra_login_to_frappe():
	if branding_disabled():
		return
	try:
		request = getattr(frappe.local, "request", None)
		if request is None:
			return
		path = request.path
		if path != "/kamra/login" and path != DISPLAY_BASE + "/login":
			return
		check_kamra_version()
	except Exception:
		_log_exception("hospitality_custom login redirect failed")
		return
	raise _KamraRedirect(kamra_login_redirect_target())


def add_kamra_assets(response, request, **kwargs):
	if branding_disabled():
		return
	try:
		path = request.path
		is_kamra = is_kamra_path(path)
		alias_on = alias_enabled_for_request()
		guest_on = guest_alias_enabled_for_request()
		is_display_guest = is_display_path(path) and is_display_guest_path(path)
		is_display = is_display_path(path) and alias_on and (not is_display_guest or (guest_on and not is_guest_alias_excluded(path)))
		is_desk_kamra = path == "/desk/kamra" or path.startswith("/desk/kamra/")
		is_login = path == "/login"
		is_kamra_page = is_kamra or is_display
		if not (is_kamra_page or is_desk_kamra or is_login):
			return
		if getattr(request, "method", "") == "HEAD":
			return
		if response.status_code != 200 or response.mimetype != "text/html":
			return
		if response.headers.get("Content-Encoding"):
			return
		if getattr(response, "direct_passthrough", False):
			return
		if getattr(response, "is_streamed", False):
			return
		if not getattr(response, "is_sequence", True):
			return

		html = response.get_data(as_text=True)
		if "</head>" not in html or ASSET_MARKER in html:
			return

		tags = ""
		style_vars = ""
		desk_theme = desk_theme_value() if is_kamra_page else None
		desk_theme_script = ""
		if desk_theme:
			desk_theme_script = '<script>window.__deskTheme="' + str(desk_theme) + '";</script>'
		if is_login:
			tags += '<link rel="stylesheet" href="' + asset_url("css/login.css") + '">'
		else:
			tags += '<link rel="stylesheet" href="' + asset_url("css/theme.css") + '">'
			tags += '<link rel="stylesheet" href="' + asset_url("css/responsive.css") + '">'
			if is_kamra_page:
				style_vars = '<style>:root{--q-wordmark-url:url("' + asset_url(
					"images/quantumberg-wordmark-536x128.png"
				) + '");--q-logo-url:url("' + asset_url("images/quantumberg-tile-108x108.png") + '")}</style>'
				tags += '<script defer src="' + asset_url("js/desk-theme-sync.js") + '"></script>'
			tags += '<link rel="icon" type="image/png" sizes="32x32" href="' + asset_url(
				"images/favicon-32.png"
			) + '">'
			tags += '<link rel="apple-touch-icon" sizes="180x180" href="' + asset_url(
				"images/apple-touch-icon-180.png"
			) + '">'
			tags += '<script src="' + asset_url("js/kamra-icon-cleanup.js") + '"></script>'

		new_html = html
		if is_kamra_page:
			check_kamra_version()
			internal_path = internal_path_for(path)
			is_guest_page = is_kamra_guest_path(internal_path)
			if is_display_guest and guest_on and not is_guest_alias_excluded(path):
				new_html = _apply_guest_seo(new_html, internal_path)
			new_html = TITLE_PATTERN.sub(_replace_title, new_html, count=1)
			alias_script = ""
			inject_alias = alias_on and not is_guest_alias_excluded(path) and (not is_guest_page or guest_on)
			if inject_alias:
				alias_json = '{"internal":"' + INTERNAL_BASE + '","display":"' + DISPLAY_BASE + '","guest":' + ("true" if guest_on else "false") + '}'
				alias_script = '<script>window.__qdynamicsAlias=' + alias_json + ';</script><script src="' + asset_url("js/url-alias.js") + '"></script>'
			new_html = new_html.replace(
				"<head>",
				"<head>" + ASSET_MARKER + alias_script + desk_theme_script + style_vars + '<script src="' + asset_url("js/kamra-brand.js") + '"></script>',
				1,
			)
		if not is_login:
			new_html = ICON_LINK_PATTERN.sub("", new_html)
		new_html = new_html.replace("</head>", tags + "</head>", 1)

		response.set_data(new_html)
		response.headers.pop("ETag", None)
		add_etag = getattr(response, "add_etag", None)
		if add_etag:
			add_etag(overwrite=True)
	except Exception:
		_log_exception("hospitality_custom asset injection failed")
		return
