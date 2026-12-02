import frappe


@frappe.whitelist()
def get_desk_theme():
	user = frappe.session.user
	if not user or user == "Guest":
		return {"desk_theme": ""}
	value = frappe.db.get_value("User", user, "desk_theme") or ""
	return {"desk_theme": value}
