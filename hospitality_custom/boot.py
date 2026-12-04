from hospitality_custom.desk_integration import alias_enabled_for_request, branding_disabled, guest_alias_enabled_for_request


def boot_session(bootinfo):
	if branding_disabled():
		bootinfo.hospitality_custom_disabled = 1
		return
	bootinfo.hospitality_custom_disabled = 0
	bootinfo.hospitality_url_alias_enabled = 1 if alias_enabled_for_request() else 0
	bootinfo.hospitality_guest_alias_enabled = 1 if guest_alias_enabled_for_request() else 0