import frappe


def before_install():
	try:
		frappe.get_app_path("kamra")
	except Exception:
		frappe.throw("hospitality_custom requires Kamra to be installed first. Install payments, then kamra, then hospitality_custom.")