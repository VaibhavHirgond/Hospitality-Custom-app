import ast
import json
import re
from pathlib import Path

import frappe


TESTED_KAMRA_VERSION = "2.8.4"
MINIMUM_KAMRA_VERSION = "2.8.3"
SUPPORTED_KAMRA_MAJOR = 2
SUPPORTED_KAMRA_RANGE = ">=2.8.3,<3.0.0"
VERSION_RE = re.compile(r"v?(\d+)\.(\d+)(?:\.(\d+))?(?:\.dev\d+)?(?:\+[a-z0-9.-]+)?")
MODULE_SCRIPT_RE = re.compile(r"<script\b[^>]*\btype\s*=\s*[\"']?module[\"']?[^>]*>", re.IGNORECASE)
ROOT_ELEMENT_RE = re.compile(r"<div\b[^>]*\bid\s*=\s*[\"']?root[\"']?[^>]*>", re.IGNORECASE)
PROBE_NAMES = (
	"kamra_route_rule",
	"kamra_www_kamra",
	"kamra_index_html",
	"kamra_index_root",
	"kamra_index_module_script",
)
PROBE_CACHE = {}
PROBE_WARNED = set()
_UNSET = object()


def parse_version(value):
	if value is None or isinstance(value, bool):
		return None
	raw = str(value).strip().lower()
	if not raw:
		return None
	match = VERSION_RE.fullmatch(raw)
	if not match:
		return None
	major = int(match.group(1))
	minor = int(match.group(2))
	patch = int(match.group(3) or 0)
	return major, minor, patch


def installed_kamra_version():
	try:
		from kamra import __version__
	except Exception:
		return None
	if __version__ is None:
		return None
	return str(__version__)


def kamra_version_mode(version=_UNSET):
	if version is _UNSET:
		version = installed_kamra_version()
	parsed = parse_version(version)
	minimum = parse_version(MINIMUM_KAMRA_VERSION)
	tested = parse_version(TESTED_KAMRA_VERSION)
	if parsed is None or parsed[0] != SUPPORTED_KAMRA_MAJOR or parsed < minimum:
		return "unsupported"
	if tested is not None and parsed > tested:
		return "provisional"
	return "supported"


def kamra_root():
	try:
		app_path = frappe.get_app_path("kamra")
		if app_path:
			return Path(app_path).resolve()
	except Exception:
		pass
	try:
		import kamra
		if kamra.__file__:
			return Path(kamra.__file__).resolve().parent
	except Exception:
		pass
	return (Path.cwd() / "apps" / "kamra" / "kamra").resolve()


def _safe_mtime(path):
	try:
		return path.stat().st_mtime_ns
	except Exception:
		return None


def _read_text(path):
	try:
		return path.read_text(encoding="utf-8")
	except Exception:
		return ""


def _warn_probe_failure(name):
	if name in PROBE_WARNED:
		return
	PROBE_WARNED.add(name)
	try:
		frappe.logger(__name__).warning("hospitality_custom structural probe failed: %s", name)
	except Exception:
		pass


def _cached_probe(name, path, check):
	key = (name, str(path), _safe_mtime(path))
	if key in PROBE_CACHE:
		return PROBE_CACHE[key]
	try:
		result = bool(check())
	except Exception:
		result = False
	PROBE_CACHE[key] = result
	if not result:
		_warn_probe_failure(name)
	return result


def _route_rule_matches(hooks_path):
	try:
		tree = ast.parse(_read_text(hooks_path))
	except Exception:
		return False
	routes = None
	for node in ast.walk(tree):
		if isinstance(node, ast.Assign):
			targets = node.targets
		elif isinstance(node, ast.AnnAssign):
			targets = [node.target]
		else:
			continue
		for target in targets:
			if isinstance(target, ast.Name) and target.id == "website_route_rules":
				try:
					routes = ast.literal_eval(node.value)
				except Exception:
					routes = None
	if not isinstance(routes, list):
		return False
	for rule in routes:
		if not isinstance(rule, dict):
			continue
		if rule.get("from_route") == "/kamra/<path:app_path>" and rule.get("to_route") == "kamra":
			return True
	return False


def structural_probes():
	root = kamra_root()
	hooks_path = root / "hooks.py"
	www_path = root / "www" / "kamra.py"
	index_path = root / "public" / "frontend" / "index.html"
	results = {}
	results["kamra_route_rule"] = _cached_probe("kamra_route_rule", hooks_path, lambda: _route_rule_matches(hooks_path))
	results["kamra_www_kamra"] = _cached_probe("kamra_www_kamra", www_path, www_path.is_file)
	results["kamra_index_html"] = _cached_probe("kamra_index_html", index_path, index_path.is_file)
	results["kamra_index_root"] = _cached_probe("kamra_index_root", index_path, lambda: ROOT_ELEMENT_RE.search(_read_text(index_path)) is not None)
	results["kamra_index_module_script"] = _cached_probe("kamra_index_module_script", index_path, lambda: MODULE_SCRIPT_RE.search(_read_text(index_path)) is not None)
	return results


def compatibility_mode():
	version_mode = kamra_version_mode()
	if version_mode == "unsupported":
		return "unsupported"
	probes = structural_probes()
	if not all(probes.values()):
		return "unsupported"
	return version_mode


def kamra_version_compatible():
	return compatibility_mode() in ("supported", "provisional")


def clear_probe_cache():
	PROBE_CACHE.clear()
	PROBE_WARNED.clear()


def report():
	from hospitality_custom import desk_integration

	desk_integration.check_kamra_version()
	probes = structural_probes()
	version_mode = kamra_version_mode()
	mode = version_mode
	if mode != "unsupported" and not all(probes.values()):
		mode = "unsupported"
	switches = {
		"disable_hospitality_branding": desk_integration.branding_disabled(),
		"hospitality_url_alias": not desk_integration.alias_disabled(),
		"hospitality_guest_alias": not desk_integration.guest_alias_disabled(),
	}
	result = {
		"installed_kamra_version": installed_kamra_version(),
		"supported_range": SUPPORTED_KAMRA_RANGE,
		"minimum_kamra_version": MINIMUM_KAMRA_VERSION,
		"tested_kamra_version": TESTED_KAMRA_VERSION,
		"supported_major": SUPPORTED_KAMRA_MAJOR,
		"version_mode": version_mode,
		"mode": mode,
		"probes": probes,
		"switches": switches,
		"alias_enabled": desk_integration.alias_enabled_for_request(),
		"guest_alias_enabled": desk_integration.guest_alias_enabled_for_request(),
		"guest_alias_excluded_routes": list(desk_integration.GUEST_ALIAS_EXCLUDED_ROUTES),
	}
	print(json.dumps(result, sort_keys=True, indent=2))
	return result
