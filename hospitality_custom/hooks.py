from hospitality_custom.desk_integration import DISPLAY_BASE, asset_url

app_name = "hospitality_custom"
app_title = "Hospitality Custom"
app_publisher = "Vaibhav Hirgond"
app_description = "Quantumberg branding and integrations for Kamra PMS"
app_email = "vaibhavhirgond2004@gmail.com"
app_license = "mit"
required_apps = []

app_include_js = [asset_url("js/desk-nav-redirect.js")]

before_install = "hospitality_custom.install.before_install"
boot_session = "hospitality_custom.boot.boot_session"

website_route_rules = [
	{"from_route": DISPLAY_BASE + "/<path:app_path>", "to_route": "kamra"},
	{"from_route": DISPLAY_BASE, "to_route": "kamra"},
]

before_request = [
	"hospitality_custom.desk_integration.serve_kamra_at_desk",
	"hospitality_custom.desk_integration.redirect_kamra_login_to_frappe",
]
after_request = ["hospitality_custom.desk_integration.add_kamra_assets"]
