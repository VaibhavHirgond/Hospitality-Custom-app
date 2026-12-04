import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "apps" / "frappe"))
sys.path.insert(0, str(ROOT / "apps" / "hospitality_custom"))

import frappe

from hospitality_custom import desk_integration as d

OFF_VALUES = [0, "0", False, "false", "", None, "no", "off", "NO", "Off"]

GUEST_PATHS = [
    "/book",
    "/book/2026-12-05/2026-12-07/2/0",
    "/book/2026-12-05/2026-12-07/2/0/extra",
    "/book/kamra-demo-palace",
    "/stay/slug",
    "/stay/slug/2026-12-05/2026-12-07/2/0",
    "/checkin",
    "/checkin/tok",
    "/hk",
    "/update-password",
]

NON_GUEST_PATHS = ["/", "/reservations", "/booking-settings", "/booking-settings/section", "/kamrax", "/bookx", "/stayx", "/checkinx", "/hkx", "/update-passwordx", "/login"]


class FakeHeaders(dict):
    pass


class FakeResponse:
    def __init__(self, html):
        self.html = html
        self.status_code = 200
        self.mimetype = "text/html"
        self.headers = FakeHeaders({"ETag": "x"})
        self.direct_passthrough = False
        self.is_streamed = False
        self.is_sequence = True

    def get_data(self, as_text=False):
        return self.html

    def set_data(self, value):
        self.html = value

    def add_etag(self, overwrite=False):
        pass


class GuestAliasTests(unittest.TestCase):
    def setUp(self):
        d.asset_version.cache_clear()
        d.referenced_asset_paths.cache_clear()
        d._KAMRA_VERSION_WARNED = False
        frappe.local.request = SimpleNamespace(path="/", query_string=b"", method="GET")
        frappe.local.conf = {}

    def tearDown(self):
        d.asset_version.cache_clear()
        d.referenced_asset_paths.cache_clear()
        frappe.local.request = None
        frappe.local.conf = {}

    def request(self, path, query=b""):
        frappe.local.request = SimpleNamespace(path=path, query_string=query, method="GET")
        return frappe.local.request

    def assertRedirect(self, func, location):
        with self.assertRaises(d._KamraRedirect) as raised:
            func()
        self.assertEqual(raised.exception.location, location)

    def test_guest_route_list_constant(self):
        self.assertTrue(isinstance(d.GUEST_ROUTE_RE.pattern, str))
        self.assertTrue(isinstance(d.GUEST_ALIAS_EXCLUDED_ROUTES, (list, tuple)))
        for path in GUEST_PATHS:
            self.assertTrue(d.is_kamra_guest_path(d.INTERNAL_BASE + path), path)
            self.assertTrue(d.is_kamra_guest_path(path), path)
            self.assertTrue(d.is_display_guest_path(d.DISPLAY_BASE + path), path)
            self.assertFalse(d.is_kamra_guest_path(d.INTERNAL_BASE + "x" + path), path)
        for path in NON_GUEST_PATHS:
            self.assertFalse(d.is_kamra_guest_path(d.INTERNAL_BASE + path), path)
        self.assertFalse(d.is_kamra_guest_path(d.INTERNAL_BASE + "x/book"))
        self.assertFalse(d.is_display_guest_path(d.DISPLAY_BASE + "x/book"))
        self.assertFalse(d.is_kamra_guest_path("/kamrax/book"))

    def test_guest_alias_default_on_constant(self):
        self.assertTrue(d.GUEST_ALIAS_DEFAULT)
        self.assertEqual(d.GUEST_ALIAS_EXCLUDED_ROUTES, ())

    def test_server_guard_each_guest_route_both_prefixes(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            for path in GUEST_PATHS:
                for prefix in [d.INTERNAL_BASE, d.DISPLAY_BASE]:
                    target = prefix + path
                    with self.subTest(target=target):
                        self.request(target, b"x=1&y=2")
                        d.serve_kamra_at_desk()
                        self.request(target, b"x=1&y=2")
                        d.add_kamra_assets(FakeResponse("<html><head></head><body></body></html>"), frappe.local.request)

    def test_server_guard_display_guest_served_not_redirected_query_kept(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            for path in GUEST_PATHS:
                target = d.DISPLAY_BASE + path
                self.request(target, b"a=1&b=2")
                d.serve_kamra_at_desk()
                self.request(target, b"a=1&b=2")
                d.serve_kamra_at_desk()

    def test_server_guard_internal_kamra_guest_no_redirect(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            for path in GUEST_PATHS:
                self.request(d.INTERNAL_BASE + path, b"a=1")
                d.serve_kamra_at_desk()

    def test_whole_segment_matching_not_prefix(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            self.request("/qdynamics-hospitalityx/book")
            d.serve_kamra_at_desk()
            self.request("/kamrax/book")
            d.serve_kamra_at_desk()
            self.assertFalse(d.is_display_guest_path("/qdynamics-hospitalityx/book"))
            self.assertFalse(d.is_kamra_guest_path("/kamrax/book"))
            self.assertFalse(d.is_display_guest_path("/qdynamics-hospitality/bookx"))
            self.assertFalse(d.is_kamra_guest_path("/kamra/bookx"))
            self.assertFalse(d.is_display_guest_path("/qdynamics-hospitality/booking-settings"))
            self.assertFalse(d.is_kamra_guest_path("/kamra/booking-settings"))
            self.assertTrue(d.is_display_guest_path("/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0"))

    def test_desk_and_login_redirects_unchanged(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            self.request("/desk/kamra")
            self.assertRedirect(d.serve_kamra_at_desk, d.DISPLAY_BASE)
            self.request("/desk/kamra/today?x=1".split("?")[0], b"x=1")
            self.assertRedirect(d.serve_kamra_at_desk, d.DISPLAY_BASE + "/today?x=1")
            self.request("/desk/kamra-test")
            d.serve_kamra_at_desk()
            self.request("/desk/kamra/book")
            self.assertRedirect(d.serve_kamra_at_desk, d.DISPLAY_BASE + "/book")
            self.request("/kamra/login")
            self.assertRedirect(d.redirect_kamra_login_to_frappe, "/login?redirect-to=" + d.DISPLAY_BASE)
            self.request(d.DISPLAY_BASE + "/login")
            self.assertRedirect(d.redirect_kamra_login_to_frappe, "/login?redirect-to=" + d.DISPLAY_BASE)
            self.request("/qdynamics-hospitalityx")
            d.serve_kamra_at_desk()

    def test_guest_alias_off_returns_302(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            frappe.local.conf = {"hospitality_guest_alias": "0"}
            for path in GUEST_PATHS:
                target = d.DISPLAY_BASE + path
                self.request(target)
                self.assertRedirect(d.serve_kamra_at_desk, d.INTERNAL_BASE + path)
                self.request(d.INTERNAL_BASE + path)
                d.serve_kamra_at_desk()

    def test_three_switches_every_combination(self):
        values = {"on": 1, "off": 0}
        with patch.object(d, "kamra_version_compatible", return_value=True):
            for branding in [0, 1]:
                for url_alias in [0, 1]:
                    for guest in [0, 1]:
                        with self.subTest(branding=branding, url_alias=url_alias, guest=guest):
                            frappe.local.conf = {
                                "disable_hospitality_branding": branding,
                                "hospitality_url_alias": url_alias,
                                "hospitality_guest_alias": guest,
                            }
                            expected = (branding == 0) and (url_alias == 1) and (guest == 1)
                            self.assertEqual(d.guest_alias_enabled_for_request(), expected)

    def test_guest_alias_off_values(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            for value in OFF_VALUES:
                frappe.local.conf = {"hospitality_guest_alias": value}
                self.assertTrue(d.guest_alias_disabled(), repr(value))
                self.assertFalse(d.guest_alias_enabled_for_request(), repr(value))
            for value in [1, "1", True, "true", "yes", "on", "anything", "ON"]:
                frappe.local.conf = {"hospitality_guest_alias": value}
                self.assertFalse(d.guest_alias_disabled(), repr(value))
                self.assertTrue(d.guest_alias_enabled_for_request(), repr(value))
            frappe.local.conf = {}
            self.assertFalse(d.guest_alias_disabled())
            self.assertTrue(d.guest_alias_enabled_for_request())

    def test_staff_alias_disabled_disables_guest(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            frappe.local.conf = {"hospitality_url_alias": "0"}
            self.assertFalse(d.guest_alias_enabled_for_request())
            frappe.local.conf = {"disable_hospitality_branding": "1"}
            self.assertFalse(d.guest_alias_enabled_for_request())

    def test_guest_alias_requires_supported_or_provisional(self):
        for mode_ok in [True, False]:
            with patch.object(d, "kamra_version_compatible", return_value=mode_ok):
                frappe.local.conf = {}
                self.assertEqual(d.guest_alias_enabled_for_request(), mode_ok)
                self.request(d.DISPLAY_BASE + "/book")
                if mode_ok:
                    d.serve_kamra_at_desk()
                else:
                    self.assertRedirect(d.serve_kamra_at_desk, d.INTERNAL_BASE + "/book")

    def test_excluded_guest_routes_fall_back(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            with patch.object(d, "GUEST_ALIAS_EXCLUDED_ROUTES", ("/hk",)):
                self.assertTrue(d.is_guest_alias_excluded(d.INTERNAL_BASE + "/hk"))
                self.assertTrue(d.is_guest_alias_excluded(d.DISPLAY_BASE + "/hk"))
                self.request(d.DISPLAY_BASE + "/hk")
                self.assertRedirect(d.serve_kamra_at_desk, d.INTERNAL_BASE + "/hk")
                self.request(d.DISPLAY_BASE + "/book")
                d.serve_kamra_at_desk()

    def test_guest_injection_alias_flag(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            response = FakeResponse('<html><head><title>Kamra PMS</title></head><body><div id="root"></div></body></html>')
            self.request(d.DISPLAY_BASE + "/book")
            d.add_kamra_assets(response, frappe.local.request)
            self.assertIn('"guest":true', response.html)
            self.assertIn("js/url-alias.js?v=", response.html)
            self.assertEqual(response.html.count("url-alias.js?v="), 1)
            self.assertEqual(response.html.count(d.ASSET_MARKER), 1)

    def test_guest_injection_when_guest_off(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            frappe.local.conf = {"hospitality_guest_alias": "0"}
            response = FakeResponse('<html><head><title>Kamra PMS</title></head><body><div id="root"></div></body></html>')
            self.request(d.INTERNAL_BASE + "/book")
            d.add_kamra_assets(response, frappe.local.request)
            self.assertNotIn("url-alias.js", response.html)
            self.assertIn("kamra-brand.js", response.html)

    def test_canonical_tag_handling(self):
        sample = '<html><head><meta name="robots" content="noindex" /><title>Kamra PMS</title></head><body></body></html>'
        def fake_with_meta(html, path):
            self.assertNotIn("noindex", html)
            self.assertEqual(path, d.INTERNAL_BASE + "/book/2026-12-05/2026-12-07/2/0")
            return html.replace("</head>", '<link rel="canonical" href="ORIG"/></head>')
        with patch("kamra.www.kamra._with_meta", fake_with_meta):
            with patch.object(d, "kamra_version_compatible", return_value=True):
                response = FakeResponse(sample)
                self.request(d.DISPLAY_BASE + "/book/2026-12-05/2026-12-07/2/0")
                d.add_kamra_assets(response, frappe.local.request)
                self.assertNotIn("noindex", response.html)
                self.assertIn("canonical", response.html)
                self.assertNotIn("canonical\" href=\"ORIG\" /><link rel=\"canonical", response.html)

    def test_canonical_internal_kamra_not_display(self):
        sample = '<html><head><title>Kamra PMS</title></head><body></body></html>'
        def fake_with_meta(html, path):
            return html.replace("</head>", '<link rel="canonical" href="CANON_' + path + '"/></head>')
        with patch("kamra.www.kamra._with_meta", fake_with_meta):
            with patch.object(d, "kamra_version_compatible", return_value=True):
                response = FakeResponse(sample)
                self.request(d.DISPLAY_BASE + "/book")
                d.add_kamra_assets(response, frappe.local.request)
                self.assertIn("CANON_" + d.INTERNAL_BASE + "/book", response.html)
                self.assertNotIn("CANON_" + d.DISPLAY_BASE, response.html)

    def test_idempotent_injection_guest(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            response = FakeResponse('<html><head><title>Kamra PMS</title></head><body></body></html>')
            self.request(d.DISPLAY_BASE + "/book")
            d.add_kamra_assets(response, frappe.local.request)
            first = response.html
            d.add_kamra_assets(response, frappe.local.request)
            self.assertEqual(response.html, first)
            self.assertEqual(response.html.count(d.ASSET_MARKER), 1)

    def test_error_safety_guest(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            original = '<html><head><title>Kamra PMS</title></head><body></body></html>'
            response = FakeResponse(original)
            self.request(d.DISPLAY_BASE + "/book")
            with patch.object(d, "_apply_guest_seo", side_effect=RuntimeError("boom")):
                d.add_kamra_assets(response, frappe.local.request)
            self.assertNotIn(d.ASSET_MARKER, response.html)
            self.assertEqual(response.html, original)

    def test_apply_guest_seo_error_returns_original(self):
        original = "<html><head></head><body></body></html>"
        with patch("kamra.www.kamra._with_meta", side_effect=RuntimeError("boom")):
            self.assertEqual(d._apply_guest_seo(original, d.INTERNAL_BASE + "/book"), original)

    def test_guest_seo_only_for_display_guest(self):
        with patch.object(d, "kamra_version_compatible", return_value=True):
            with patch.object(d, "_apply_guest_seo", wraps=d._apply_guest_seo) as spy:
                response = FakeResponse('<html><head><title>Kamra PMS</title></head><body></body></html>')
                self.request(d.INTERNAL_BASE + "/book")
                d.add_kamra_assets(response, frappe.local.request)
                self.assertFalse(spy.called)
                self.request(d.DISPLAY_BASE + "/reservations")
                d.add_kamra_assets(FakeResponse('<html><head></head><body></body></html>'), frappe.local.request)
                self.assertFalse(spy.called)

    def test_single_constants(self):
        self.assertEqual(d.INTERNAL_BASE, "/kamra")
        self.assertEqual(d.DISPLAY_BASE, "/qdynamics-hospitality")
        self.assertEqual(d.GUEST_ALIAS_DEFAULT, True)


if __name__ == "__main__":
    unittest.main()
