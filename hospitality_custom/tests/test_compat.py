import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "apps" / "hospitality_custom"))

from hospitality_custom import compat
from hospitality_custom import desk_integration


class CompatTests(unittest.TestCase):
	def test_version_matrix(self):
		cases = {
			"2.8.3": "supported",
			"2.8.4": "supported",
			"2.9.0": "provisional",
			"2.99.1": "provisional",
			"3.0.0": "unsupported",
			"2.8.2": "unsupported",
			"2.8.4.dev0": "supported",
			"2.8.4+local": "supported",
			"2.8.4.dev0+local": "supported",
			"garbage": "unsupported",
			None: "unsupported",
		}
		for version, expected in cases.items():
			with self.subTest(version=version):
				self.assertEqual(compat.kamra_version_mode(version), expected)
		self.assertEqual(compat.parse_version("garbage"), None)
		self.assertEqual(compat.parse_version(None), None)

	def test_tested_range_constants(self):
		self.assertEqual(compat.TESTED_KAMRA_VERSION, "2.8.4")
		self.assertEqual(compat.MINIMUM_KAMRA_VERSION, "2.8.3")
		self.assertEqual(compat.SUPPORTED_KAMRA_MAJOR, 2)
		self.assertEqual(compat.SUPPORTED_KAMRA_RANGE, ">=2.8.3,<3.0.0")
		self.assertEqual(desk_integration.tested_kamra_version(), compat.TESTED_KAMRA_VERSION)

	def test_every_switch_combination(self):
		versions = {"supported": True, "provisional": True, "unsupported": False}
		for mode, version_ok in versions.items():
			for branding_disabled in (False, True):
				for alias_disabled in (False, True):
					with self.subTest(mode=mode, branding_disabled=branding_disabled, alias_disabled=alias_disabled):
						with patch.object(compat, "kamra_version_compatible", return_value=version_ok):
							with patch.object(desk_integration, "branding_disabled", return_value=branding_disabled):
								with patch.object(desk_integration, "alias_disabled", return_value=alias_disabled):
									self.assertEqual(desk_integration.alias_enabled_for_request(), version_ok and not branding_disabled and not alias_disabled)

	def test_guard_redirect_modes(self):
		for mode in ("supported", "provisional", "unsupported"):
			with self.subTest(mode=mode):
				desk_integration.frappe.local.request = SimpleNamespace(path="/qdynamics-hospitality/reservations", query_string=b"", method="GET")
				desk_integration.frappe.local.conf = {}
				with patch.object(compat, "kamra_version_compatible", return_value=mode != "unsupported"):
					if mode == "unsupported":
						with self.assertRaises(desk_integration._KamraRedirect) as raised:
							desk_integration.serve_kamra_at_desk()
						self.assertEqual(raised.exception.location, "/kamra/reservations")
					else:
						self.assertIsNone(desk_integration.serve_kamra_at_desk())

	def test_structural_probes_supported_and_failed(self):
		with tempfile.TemporaryDirectory() as tmp:
			root = Path(tmp)
			(root / "www").mkdir()
			(root / "public" / "frontend").mkdir(parents=True)
			(root / "hooks.py").write_text("website_route_rules = [{'from_route': '/kamra/<path:app_path>', 'to_route': 'kamra'}]", encoding="utf-8")
			(root / "www" / "kamra.py").write_text("def get_context(context):\n\treturn context\n", encoding="utf-8")
			(root / "public" / "frontend" / "index.html").write_text('<html><body><div id="root"></div><script type="module" src="/x.js"></script></body></html>', encoding="utf-8")
			compat.clear_probe_cache()
			with patch.object(compat, "kamra_root", return_value=root):
				probes = compat.structural_probes()
				self.assertEqual(probes, {name: True for name in compat.PROBE_NAMES})
				(root / "hooks.py").write_text("website_route_rules = []", encoding="utf-8")
				compat.clear_probe_cache()
				with patch.object(compat, "kamra_version_mode", return_value="supported"):
					self.assertEqual(compat.compatibility_mode(), "unsupported")

	def test_probe_cache_per_file_mtime(self):
		with tempfile.TemporaryDirectory() as tmp:
			path = Path(tmp) / "value.txt"
			path.write_text("one", encoding="utf-8")
			compat.clear_probe_cache()
			check = MagicMock(return_value=True)
			self.assertTrue(compat._cached_probe("example", path, check))
			self.assertTrue(compat._cached_probe("example", path, check))
			self.assertEqual(check.call_count, 1)
			path.write_text("two", encoding="utf-8")
			self.assertTrue(compat._cached_probe("example", path, check))
			self.assertEqual(check.call_count, 2)

	def test_failed_probe_and_once_per_process_warning(self):
		logger = MagicMock()
		with patch.object(compat.frappe, "logger", return_value=logger):
			compat.clear_probe_cache()
			with patch.object(compat, "kamra_root", return_value=Path("/definitely/missing")):
				with patch.object(compat, "kamra_version_mode", return_value="supported"):
					self.assertEqual(compat.compatibility_mode(), "unsupported")
			for name in compat.PROBE_NAMES:
				compat._warn_probe_failure(name)
		self.assertEqual(logger.warning.call_count, len(compat.PROBE_NAMES))

	def test_version_warning_once_per_process(self):
		logger = MagicMock()
		desk_integration._KAMRA_VERSION_WARNED = False
		with patch.object(desk_integration.compat, "kamra_version_mode", return_value="provisional"):
			with patch.object(desk_integration.compat, "installed_kamra_version", return_value="2.9.0"):
				with patch.object(desk_integration.frappe, "logger", return_value=logger):
					desk_integration.check_kamra_version()
					desk_integration.check_kamra_version()
		self.assertEqual(logger.warning.call_count, 1)
		desk_integration._KAMRA_VERSION_WARNED = False

	def test_branding_independent_of_alias_mode(self):
		response_html = '<html><head></head><body><div id="root"></div></body></html>'
		for mode in ("supported", "provisional", "unsupported"):
			with self.subTest(mode=mode):
				response = MagicMock()
				response.status_code = 200
				response.mimetype = "text/html"
				response.headers = {}
				response.direct_passthrough = False
				response.is_streamed = False
				response.is_sequence = True
				response.get_data.return_value = response_html
				response.html = response_html
				response.set_data.side_effect = lambda value: setattr(response, "html", value)
				request = MagicMock(path="/kamra", method="GET")
				with patch.object(desk_integration, "kamra_version_compatible", return_value=mode != "unsupported"):
					desk_integration.add_kamra_assets(response, request)
				html = response.set_data.call_args[0][0]
				self.assertIn("kamra-brand.js", html)
				self.assertIn("kamra-icon-cleanup.js", html)

	def test_report_returns_and_prints(self):
		probes = {name: True for name in compat.PROBE_NAMES}
		with patch.object(compat, "installed_kamra_version", return_value="2.9.0"):
			with patch.object(compat, "kamra_version_mode", return_value="provisional"):
				with patch.object(compat, "structural_probes", return_value=probes):
					with patch.object(desk_integration, "branding_disabled", return_value=False):
						with patch.object(desk_integration, "alias_disabled", return_value=False):
							with patch.object(desk_integration, "alias_enabled_for_request", return_value=True):
								with patch.object(desk_integration, "guest_alias_disabled", return_value=False):
									output = io.StringIO()
									with redirect_stdout(output):
										result = compat.report()
		printed = json.loads(output.getvalue())
		self.assertEqual(result, printed)
		self.assertEqual(result["installed_kamra_version"], "2.9.0")
		self.assertEqual(result["supported_range"], ">=2.8.3,<3.0.0")
		self.assertEqual(result["tested_kamra_version"], "2.8.4")
		self.assertEqual(result["mode"], "provisional")
		self.assertEqual(result["probes"], probes)
		self.assertEqual(result["switches"], {"disable_hospitality_branding": False, "hospitality_url_alias": True, "hospitality_guest_alias": True})
		self.assertTrue(result["alias_enabled"])
		self.assertTrue(result["guest_alias_enabled"])
		self.assertEqual(result["guest_alias_excluded_routes"], list(desk_integration.GUEST_ALIAS_EXCLUDED_ROUTES))


if __name__ == "__main__":
	unittest.main()
