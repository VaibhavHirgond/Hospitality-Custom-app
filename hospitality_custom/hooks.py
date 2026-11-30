from hospitality_custom.desk_integration import asset_url

app_name = "hospitality_custom"
app_title = "Hospitality Custom"
app_publisher = "Vaibhav Hirgond"
app_description = "Quantumberg branding and integrations for Kamra PMS v2.8.3"
app_email = "vaibhavhirgond2004@gmail.com"
app_license = "mit"
required_apps = []

app_include_js = [asset_url("js/desk-nav-redirect.js")]

before_request = [
	"hospitality_custom.desk_integration.serve_kamra_at_desk",
	"hospitality_custom.desk_integration.redirect_kamra_login_to_frappe",
]
after_request = ["hospitality_custom.desk_integration.add_kamra_assets"]
