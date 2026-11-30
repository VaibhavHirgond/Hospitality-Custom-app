import hashlib
import re
from functools import lru_cache
from pathlib import Path

import frappe
from werkzeug.exceptions import HTTPException
from werkzeug.utils import redirect

PUBLIC_DIR = Path(__file__).resolve().parent / "public"
TESTED_KAMRA_VERSION = "2.8.3"
_KAMRA_VERSION_WARNED = False

ICON_LINK_PATTERN = re.compile(r'<link[^>]+rel=["\'](?:[^"\']*icon[^"\']*)["\'][^>]*>', re.IGNORECASE)
TITLE_PATTERN = re.compile(r"(<title[^>]*>)(.*?)(</title>)", re.IGNORECASE | re.DOTALL)
ASSET_MARKER = '<meta name="hospitality-custom-assets" content="1">'

ICON_CLEANUP_SCRIPT = """<script>
(function () {
  var prefix = "/assets/kamra/frontend/";
  function cleanIcons() {
    var links = document.getElementsByTagName("link");
    for (var i = links.length - 1; i >= 0; i--) {
      var rel = links[i].getAttribute("rel") || "";
      var href = links[i].getAttribute("href") || "";
      if (rel.indexOf("icon") >= 0 && href.indexOf(prefix) === 0) {
        links[i].parentNode.removeChild(links[i]);
      }
    }
  }
  cleanIcons();
})();
</script>"""


@lru_cache(maxsize=1)
def asset_version():
	digest = hashlib.sha256()
	paths = sorted(path for path in PUBLIC_DIR.rglob("*") if path.is_file() and path.name != ".gitkeep")
	for path in paths:
		digest.update(str(path.relative_to(PUBLIC_DIR)).encode("utf-8"))
		digest.update(path.read_bytes())
	return digest.hexdigest()[:10]


def asset_url(path):
	clean = path.lstrip("/")
	if not clean.startswith("assets/hospitality_custom/"):
		clean = "assets/hospitality_custom/" + clean
	return "/" + clean + "?v=" + asset_version()


def _hooks_disabled():
	conf = getattr(frappe.local, "conf", None)
	if conf is None:
		return False
	return bool(conf.get("disable_hospitality_branding"))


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
	try:
		from kamra import __version__
	except Exception:
		return
	if __version__ != TESTED_KAMRA_VERSION:
		try:
			frappe.logger(__name__).warning(
				"hospitality_custom tested with Kamra %s; installed %s",
				TESTED_KAMRA_VERSION,
				__version__,
			)
		except Exception:
			pass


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


def _socketio_js():
	try:
		if not frappe._dev_server:
			return ""
		port = int(frappe.conf.get("socketio_port") or 9000)
	except Exception:
		return ""
	return "window.kamra_socketio_port = {0};".format(port)


def serve_kamra_at_desk():
	if _hooks_disabled():
		return
	check_kamra_version()
	location = None
	try:
		request = getattr(frappe.local, "request", None)
		if request is None:
			return
		path = request.path
		if path == "/desk/kamra":
			location = "/kamra"
		elif path.startswith("/desk/kamra/"):
			location = "/kamra" + path[len("/desk/kamra"):]
		else:
			return
		query = request.query_string.decode("utf-8")
		if query:
			location += "?" + query
	except Exception:
		_log_exception("hospitality_custom desk redirect failed")
		return
	raise _KamraRedirect(location)


def redirect_kamra_login_to_frappe():
	if _hooks_disabled():
		return
	try:
		request = getattr(frappe.local, "request", None)
		if request is None or request.path != "/kamra/login":
			return
	except Exception:
		_log_exception("hospitality_custom login redirect failed")
		return
	raise _KamraRedirect("/login?redirect-to=/kamra")


def add_kamra_assets(response, request, **kwargs):
	if _hooks_disabled():
		return
	try:
		path = request.path
		is_kamra = path == "/kamra" or path.startswith("/kamra/")
		is_desk_kamra = path == "/desk/kamra" or path.startswith("/desk/kamra/")
		is_login = path == "/login"
		if not (is_kamra or is_desk_kamra or is_login):
			return
		if getattr(request, "method", "") == "HEAD":
			return
		if response.status_code != 200 or response.mimetype != "text/html":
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
		if is_login:
			tags += '<link rel="stylesheet" href="' + asset_url("css/login.css") + '">'
		else:
			tags += '<link rel="stylesheet" href="' + asset_url("css/theme.css") + '">'
			tags += '<link rel="stylesheet" href="' + asset_url("css/responsive.css") + '">'
			if is_kamra:
				socketio = _socketio_js()
				if socketio:
					tags += "<script>" + socketio + "</script>"
				style_vars = '<style>:root{--q-wordmark-url:url("' + asset_url(
					"images/quantumberg-wordmark-536x128.png"
				) + '");--q-logo-url:url("' + asset_url("images/quantumberg-tile-108x108.png") + '")</style>'
			tags += '<link rel="icon" type="image/png" sizes="32x32" href="' + asset_url(
				"images/favicon-32.png"
			) + '">'
			tags += '<link rel="apple-touch-icon" sizes="180x180" href="' + asset_url(
				"images/apple-touch-icon-180.png"
			) + '">'
			tags += ICON_CLEANUP_SCRIPT

		new_html = html
		if is_kamra:
			new_html = TITLE_PATTERN.sub(_replace_title, new_html, count=1)
			new_html = new_html.replace(
				"<head>",
				"<head>" + ASSET_MARKER + style_vars + '<script src="' + asset_url("js/kamra-brand.js") + '"></script>',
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
