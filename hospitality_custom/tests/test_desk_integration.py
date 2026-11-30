import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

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
        frappe.local.request = SimpleNamespace(path="/", query_string=b"", method="GET")
        frappe.local.conf = {}

    def tearDown(self):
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
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra")

        self.request("/desk/kamra", b"x=1&y=2")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra?x=1&y=2")

        self.request("/desk/kamra/today")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra/today")

        self.request("/desk/kamra/today", b"x=1")
        self.assertRedirect(d.serve_kamra_at_desk, "/kamra/today?x=1")

        for path in ["/desk", "/desk/kamra-test", "/kamra", "/login"]:
            self.request(path)
            d.serve_kamra_at_desk()

    def test_kamra_login_redirect(self):
        self.request("/kamra/login")
        self.assertRedirect(d.redirect_kamra_login_to_frappe, "/login?redirect-to=/kamra")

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
            target = public / "css" / "theme.css"
            target.write_text("one")
            with patch.object(d, "PUBLIC_DIR", public):
                d.asset_version.cache_clear()
                first = d.asset_version()
                self.assertNotEqual(first, "e3b0c44298")
                target.write_text("two")
                d.asset_version.cache_clear()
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
        self.assertIn(d.TESTED_KAMRA_VERSION, logger.warnings[0])

    def test_login_css_only_on_login(self):
        html = '<html><head><title>Login</title><link rel="icon" href="/old.png"></head><body></body></html>'
        response = FakeResponse(html)
        request = self.request("/login")

        d.add_kamra_assets(response, request)

        self.assertIn("css/login.css?v=", response.html)
        self.assertNotIn("theme.css", response.html)
        self.assertIn('href="/old.png"', response.html)


if __name__ == "__main__":
    unittest.main()
