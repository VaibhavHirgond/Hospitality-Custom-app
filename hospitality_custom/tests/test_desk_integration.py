import sys
import tempfile
import unittest
import re as _re
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "apps" / "frappe"))
sys.path.insert(0, str(ROOT / "apps" / "hospitality_custom"))

import frappe

from hospitality_custom import desk_integration as d


class FakeHeaders(dict):
    pass


class FakeResponse:
    def __init__(self, html="<html><head></head><body></body></html>", status_code=200, mimetype="text/html"):
        self.html = html
        self.status_code = status_code
        self.mimetype = mimetype
        self.headers = FakeHeaders({"ETag": "old-etag"})
        self.direct_passthrough = False
        self.is_streamed = False
        self.is_sequence = True
        self.set_calls = 0
        self.etag_added = False
        self.fail_decode = False
        self.content_length = len(html.encode("utf-8"))

    def get_data(self, as_text=False):
        if self.fail_decode:
            raise UnicodeDecodeError("utf-8", b"\xff", 0, 1, "invalid")
        return self.html

    def set_data(self, value):
        self.set_calls += 1
        self.html = value
        self.content_length = len(value.encode("utf-8"))

    def add_etag(self, overwrite=False):
        self.etag_added = True


class FakeLogger:
    def __init__(self):
        self.warnings = []
        self.exceptions = []

    def warning(self, *args):
        self.warnings.append(args)

    def exception(self, *args):
        self.exceptions.append(args)


class DeskIntegrationTests(unittest.TestCase):
    def setUp(self):
        d.asset_version.cache_clear()
        d.referenced_asset_paths.cache_clear()
        d._KAMRA_VERSION_WARNED = False
        frappe.local.request = SimpleNamespace(path="/", query_string=b"", method="GET")
        frappe.local.conf = {}

    def tearDown(self):
        d.asset_version.cache_clear()
        d.referenced_asset_paths.cache_clear()
        d._KAMRA_VERSION_WARNED = False
        frappe.local.request = None
        frappe.local.conf = {}

    def request(self, path, query=b"", method="GET"):
        frappe.local.request = SimpleNamespace(path=path, query_string=query, method=method)
        return frappe.local.request

    def assertRedirect(self, func, location):
        with self.assertRaises(d._KamraRedirect) as raised:
            func()
        self.assertEqual(raised.exception.location, location)

    def test_desk_redirect_rules(self):
        frappe.local.request = None
        d.serve_kamra_at_desk()

        self.request("/desk/kamra")
        self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality")

        self.request("/desk/kamra", b"x=1&y=2")
        self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality?x=1&y=2")

        self.request("/desk/kamra/today")
        self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality/today")

        self.request("/desk/kamra/today", b"x=1")
        self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality/today?x=1")

        for path in ["/desk", "/desk/kamra-test", "/login", "/kamra/book", "/kamra"]:
            self.request(path)
            d.serve_kamra_at_desk()

    def test_kamra_login_redirect(self):
        self.request("/kamra/login")
        self.assertRedirect(d.redirect_kamra_login_to_frappe, "/login?redirect-to=/qdynamics-hospitality")
        self.request("/qdynamics-hospitality/login")
        self.assertRedirect(d.redirect_kamra_login_to_frappe, "/login?redirect-to=/qdynamics-hospitality")

        for path in ["/kamra/login/", "/kamra", "/login", "/desk/kamra"]:
            self.request(path)
            d.redirect_kamra_login_to_frappe()

    def test_title_replacement_and_injection(self):
        html = '<html><head><title>Kamra PMS</title><link rel="icon" href="/assets/kamra/frontend/x.png"></head><body></body></html>'
        response = FakeResponse(html)
        request = self.request("/kamra")

        d.add_kamra_assets(response, request)

        self.assertIn("<title>Quantumberg PMS</title>", response.html)
        self.assertIn(d.ASSET_MARKER, response.html)
        self.assertIn("js/kamra-brand.js?v=", response.html)
        self.assertIn("js/url-alias.js?v=", response.html)
        self.assertIn("js/kamra-icon-cleanup.js?v=", response.html)
        self.assertIn("css/theme.css?v=", response.html)
        self.assertIn("css/responsive.css?v=", response.html)
        self.assertIn("images/favicon-32.png?v=", response.html)
        self.assertIn("images/apple-touch-icon-180.png?v=", response.html)
        self.assertIn("images/quantumberg-wordmark-536x128.png?v=", response.html)
        self.assertIn("images/quantumberg-tile-108x108.png?v=", response.html)
        self.assertNotIn("/assets/kamra/frontend/x.png", response.html)
        self.assertEqual(response.headers.get("ETag"), None)
        self.assertTrue(response.etag_added)
        self.assertEqual(response.content_length, len(response.html.encode("utf-8")))

    def test_favicon_idempotency(self):
        html = '<html><head><title>Kamra PMS</title></head><body></body></html>'
        response = FakeResponse(html)
        request = self.request("/kamra")

        d.add_kamra_assets(response, request)
        first = response.html
        d.add_kamra_assets(response, request)

        self.assertEqual(response.html, first)
        self.assertEqual(response.set_calls, 1)
        self.assertEqual(response.html.count(d.ASSET_MARKER), 1)

    def test_skip_non_html_and_non_200(self):
        for status, mimetype in [(200, "application/json"), (302, "text/html"), (500, "text/html")]:
            response = FakeResponse("<html><head></head></html>", status_code=status, mimetype=mimetype)
            request = self.request("/kamra")
            d.add_kamra_assets(response, request)
            self.assertEqual(response.set_calls, 0)

    def test_skip_content_encoding(self):
        response = FakeResponse('<html><head><title>Kamra PMS</title></head><body></body></html>')
        response.headers["Content-Encoding"] = "gzip"
        request = self.request("/kamra")
        d.add_kamra_assets(response, request)
        self.assertEqual(response.set_calls, 0)
        self.assertIn("Kamra PMS", response.html)

    def test_skip_head_stream_and_passthrough(self):
        for method, attribute in [("HEAD", None), ("GET", "direct_passthrough"), ("GET", "is_streamed"), ("GET", "is_sequence")]:
            response = FakeResponse("<html><head></head></html>")
            if attribute == "direct_passthrough":
                response.direct_passthrough = True
            elif attribute == "is_streamed":
                response.is_streamed = True
            elif attribute == "is_sequence":
                response.is_sequence = False
            request = self.request("/kamra", method=method)
            d.add_kamra_assets(response, request)
            self.assertEqual(response.set_calls, 0)

    def test_error_safety_malformed_body(self):
        response = FakeResponse("<html><head></head></html>")
        response.fail_decode = True
        request = self.request("/kamra")

        d.add_kamra_assets(response, request)

        self.assertEqual(response.set_calls, 0)
        self.assertEqual(response.html, "<html><head></head></html>")

    def test_kill_switch(self):
        frappe.local.conf = {"disable_hospitality_branding": 1}

        self.request("/desk/kamra")
        d.serve_kamra_at_desk()
        self.request("/kamra/login")
        d.redirect_kamra_login_to_frappe()
        self.request("/qdynamics-hospitality/login")
        d.redirect_kamra_login_to_frappe()

        response = FakeResponse('<html><head><title>Kamra PMS</title></head><body></body></html>')
        request = self.request("/kamra")
        d.add_kamra_assets(response, request)

        self.assertEqual(response.set_calls, 0)
        self.assertIn("Kamra PMS", response.html)

    def test_asset_url_helper(self):
        version = d.asset_version()
        self.assertEqual(len(version), 10)
        self.assertTrue(all(char in "0123456789abcdef" for char in version))
        self.assertTrue(d.asset_url("css/theme.css").endswith("?v=" + version))
        self.assertEqual(d.asset_url("css/theme.css"), d.asset_url("/assets/hospitality_custom/css/theme.css"))

    def test_asset_version_tracks_file_content(self):
        with tempfile.TemporaryDirectory() as tmp:
            public = Path(tmp)
            (public / "css").mkdir()
            (public / "js").mkdir()
            (public / "images").mkdir()
            (public / "css" / "theme.css").write_text("body{}")
            (public / "js" / "kamra-brand.js").write_text("var x=1;")
            (public / "js" / "kamra-icon-cleanup.js").write_text("var y=1;")
            (public / "js" / "desk-nav-redirect.js").write_text("var z=1;")
            (public / "js" / "url-alias.js").write_text("var a=1;")
            (public / "images" / "favicon-32.png").write_bytes(b"1")
            (public / "images" / "apple-touch-icon-180.png").write_bytes(b"2")
            (public / "images" / "quantumberg-wordmark-536x128.png").write_bytes(b"3")
            (public / "images" / "quantumberg-tile-108x108.png").write_bytes(b"4")
            target = public / "css" / "theme.css"
            with patch.object(d, "PUBLIC_DIR", public):
                d.asset_version.cache_clear()
                d.referenced_asset_paths.cache_clear()
                first = d.asset_version()
                target.write_text("body{color:red}")
                d.asset_version.cache_clear()
                d.referenced_asset_paths.cache_clear()
                second = d.asset_version()
                self.assertNotEqual(first, second)

    def test_compatibility_warning(self):
        kamra = ModuleType("kamra")
        kamra.__version__ = "9.9.9"
        logger = FakeLogger()
        d._KAMRA_VERSION_WARNED = False

        with patch.dict(sys.modules, {"kamra": kamra}):
            with patch.object(frappe, "logger", return_value=logger):
                d.check_kamra_version()
                d.check_kamra_version()

        self.assertEqual(len(logger.warnings), 1)
        self.assertIn(d.tested_kamra_version(), logger.warnings[0])

    def test_alias_redirect_and_guest_rules(self):
        self.request("/qdynamics-hospitality/reservations")
        d.serve_kamra_at_desk()

        self.request("/qdynamics-hospitality/book")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra/book")

        self.request("/kamra/book")
        d.serve_kamra_at_desk()

    def test_alias_disabled_falls_back(self):
        frappe.local.conf = {"hospitality_url_alias": "0"}
        self.request("/desk/kamra")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra")
        self.request("/qdynamics-hospitality/reservations")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra/reservations")

    def test_off_values_helper(self):
        for value in [0, "0", False, "false", "", None, "no", "off", "NO"]:
            conf = {"disable_hospitality_branding": value}
            self.assertTrue(d.config_off(conf, "disable_hospitality_branding"))

    def test_disable_hospitality_branding(self):
        for value in [1, "1", True, "true", "yes", "on"]:
            frappe.local.conf = {"disable_hospitality_branding": value}
            self.request("/desk/kamra")
            self.assertIsNone(d.serve_kamra_at_desk())
            self.assertTrue(d.branding_disabled())

        for value in [0, "0", False, "false", "", None, "no", "off"]:
            frappe.local.conf = {"disable_hospitality_branding": value}
            self.request("/desk/kamra")
            self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality")
            self.assertFalse(d.branding_disabled())

        frappe.local.conf = {}
        self.request("/desk/kamra")
        self.assertRedirect(d.serve_kamra_at_desk, "/qdynamics-hospitality")
        self.assertFalse(d.branding_disabled())

    def test_hospitality_url_alias(self):
        for value in [0, "0", False, "false", "", None, "no", "off"]:
            frappe.local.conf = {"hospitality_url_alias": value}
            self.assertTrue(d.alias_disabled())

        frappe.local.conf = {}
        self.assertFalse(d.alias_disabled())

        frappe.local.conf = {"hospitality_url_alias": 1}
        self.assertFalse(d.alias_disabled())

        frappe.local.conf = {"hospitality_url_alias": "yes"}
        self.assertFalse(d.alias_disabled())

        frappe.local.conf = {"hospitality_url_alias": "1"}
        self.assertFalse(d.alias_disabled())


    def test_kamra_version_compatibility_gate(self):
        kamra = ModuleType("kamra")
        kamra.__version__ = "9.9.9"
        with patch.dict(sys.modules, {"kamra": kamra}):
            self.assertFalse(d.kamra_version_compatible())

    def test_login_css_only_on_login(self):
        html = '<html><head><title>Login</title><link rel="icon" href="/old.png"></head><body></body></html>'
        response = FakeResponse(html)
        request = self.request("/login")

        d.add_kamra_assets(response, request)

        self.assertIn("css/login.css?v=", response.html)
        self.assertNotIn("theme.css", response.html)
        self.assertIn('href="/old.png"', response.html)

    def test_website_route_rules(self):
        import hospitality_custom.hooks as h

        rules = h.website_route_rules
        from_route = [r["from_route"] for r in rules]
        to_route = [r["to_route"] for r in rules]
        self.assertIn(d.DISPLAY_BASE, from_route)
        self.assertIn(d.DISPLAY_BASE + "/<path:app_path>", from_route)
        self.assertEqual(to_route[from_route.index(d.DISPLAY_BASE)], "kamra")
        self.assertEqual(to_route[from_route.index(d.DISPLAY_BASE + "/<path:app_path>")], "kamra")

    def test_redirect_rules_comprehensive(self):
        cases = [
            ("/desk/kamra", "", d.DISPLAY_BASE),
            ("/desk/kamra", "x=1", d.DISPLAY_BASE + "?x=1"),
            ("/desk/kamra/today", "", d.DISPLAY_BASE + "/today"),
            ("/desk/kamra/today", "x=1", d.DISPLAY_BASE + "/today?x=1"),
            ("/qdynamics-hospitality/reservations", "", None),
            ("/qdynamics-hospitality/book", "", "/kamra/book"),
            ("/qdynamics-hospitality/stay/abc", "", "/kamra/stay/abc"),
            ("/qdynamics-hospitality/checkin/tok", "", "/kamra/checkin/tok"),
            ("/qdynamics-hospitality/hk", "", "/kamra/hk"),
            ("/qdynamics-hospitality/update-password", "", "/kamra/update-password"),
            ("/qdynamics-hospitality", "", None),
            ("/kamra/book", "", None),
            ("/kamra", "", None),
            ("/desk", "", None),
            ("/desk/kamra-test", "", None),
            ("/login", "", None),
        ]
        for path, query, expected in cases:
            self.request(path, query.encode("utf-8"))
            if expected is None:
                d.serve_kamra_at_desk()
            else:
                self.assertRedirect(d.serve_kamra_at_desk, expected)

    def test_guest_routes(self):
        for path in ["/qdynamics-hospitality/book", "/qdynamics-hospitality/book/", "/qdynamics-hospitality/stay/slug",
                     "/qdynamics-hospitality/stay/slug/", "/qdynamics-hospitality/checkin/tok",
                     "/qdynamics-hospitality/checkin", "/qdynamics-hospitality/hk",
                     "/qdynamics-hospitality/update-password"]:
            self.request(path)
            self.assertRedirect(d.serve_kamra_at_desk, path.replace(d.DISPLAY_BASE, d.INTERNAL_BASE))

    def test_injection_on_display_prefix(self):
        html = '<html><head><title>Kamra PMS</title></head><body><div id="root"></div></body></html>'
        response = FakeResponse(html)
        request = self.request("/qdynamics-hospitality/reservations")

        d.add_kamra_assets(response, request)

        self.assertIn(d.ASSET_MARKER, response.html)
        self.assertIn("js/url-alias.js?v=", response.html)
        self.assertIn("js/kamra-brand.js?v=", response.html)
        self.assertIn("css/theme.css?v=", response.html)
        self.assertNotIn("css/login.css?v=", response.html)
        self.assertIn('window.__qdynamicsAlias', response.html)
        self.assertEqual(response.html.count(d.ASSET_MARKER), 1)

    def test_constants(self):
        self.assertEqual(d.INTERNAL_BASE, "/kamra")
        self.assertEqual(d.DISPLAY_BASE, "/qdynamics-hospitality")
        self.assertEqual(d.tested_kamra_version(), "2.8.3")

    def test_versions_table_matches_constant(self):
        deployment = Path(__file__).resolve().parents[2] / "DEPLOYMENT.md"
        text = deployment.read_text(encoding="utf-8")
        found = []
        for line in text.splitlines():
            if "kamra" in line.lower():
                for m in _re.findall(r"\d+\.\d+\.\d+", line):
                    found.append(m)
        self.assertIn(d.tested_kamra_version(), found)

    def test_boot_session(self):
        from hospitality_custom.boot import boot_session

        frappe.local.conf = {}
        bootinfo = SimpleNamespace()
        boot_session(bootinfo)
        self.assertEqual(bootinfo.hospitality_custom_disabled, 0)
        self.assertEqual(bootinfo.hospitality_url_alias_enabled, 1)

        frappe.local.conf = {"disable_hospitality_branding": 0}
        bootinfo = SimpleNamespace()
        boot_session(bootinfo)
        self.assertEqual(bootinfo.hospitality_custom_disabled, 0)
        self.assertEqual(bootinfo.hospitality_url_alias_enabled, 1)

        frappe.local.conf = {"disable_hospitality_branding": 1}
        bootinfo = SimpleNamespace()
        boot_session(bootinfo)
        self.assertEqual(bootinfo.hospitality_custom_disabled, 1)

        frappe.local.conf = {"hospitality_url_alias": 0}
        bootinfo = SimpleNamespace()
        boot_session(bootinfo)
        self.assertEqual(bootinfo.hospitality_custom_disabled, 0)
        self.assertEqual(bootinfo.hospitality_url_alias_enabled, 0)

        frappe.local.conf = {"disable_hospitality_branding": 0, "hospitality_url_alias": 1}
        bootinfo = SimpleNamespace()
        boot_session(bootinfo)
        self.assertEqual(bootinfo.hospitality_custom_disabled, 0)
        self.assertEqual(bootinfo.hospitality_url_alias_enabled, 1)

    def test_desk_theme_value(self):
        frappe.local.conf = {}
        frappe.local.session = SimpleNamespace(user="Guest")
        self.assertIsNone(d.desk_theme_value())

        frappe.local.session = SimpleNamespace(user="test@example.com")
        fake_db = MagicMock()
        fake_db.get_value.return_value = "Dark"
        with patch.object(frappe, "db", fake_db):
            self.assertEqual(d.desk_theme_value(), "Dark")
            fake_db.get_value.assert_called_once_with("User", "test@example.com", "desk_theme")

        fake_db.get_value.return_value = None
        with patch.object(frappe, "db", fake_db):
            self.assertIsNone(d.desk_theme_value())

        frappe.local.conf = {"disable_hospitality_branding": 1}
        with patch.object(frappe, "db", fake_db):
            self.assertIsNone(d.desk_theme_value())

    def test_injection_includes_desk_theme_sync(self):
        frappe.local.request = SimpleNamespace(path="/kamra/reservations", query_string=b"", method="GET")
        frappe.local.session = SimpleNamespace(user="test@example.com")
        frappe.local.conf = {}
        fake_db = MagicMock()
        fake_db.get_value.return_value = "Dark"
        html = '<html><head><title>Kamra PMS</title></head><body><div id="root"></div></body></html>'
        response = FakeResponse(html)
        with patch.object(frappe, "db", fake_db):
            d.add_kamra_assets(response, frappe.local.request)
        self.assertIn("desk-theme-sync.js?v=", response.html)
        self.assertIn('window.__deskTheme="Dark"', response.html)

    def test_injection_no_desk_theme_for_guest(self):
        frappe.local.request = SimpleNamespace(path="/kamra/book", query_string=b"", method="GET")
        frappe.local.session = SimpleNamespace(user="Guest")
        frappe.local.conf = {}
        fake_db = MagicMock()
        html = '<html><head><title>Kamra PMS</title></head><body></body></html>'
        response = FakeResponse(html)
        with patch.object(frappe, "db", fake_db):
            d.add_kamra_assets(response, frappe.local.request)
        self.assertNotIn("window.__deskTheme", response.html)
        self.assertIn("desk-theme-sync.js?v=", response.html)


if __name__ == "__main__":
    unittest.main()
