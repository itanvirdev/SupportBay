import { getConfig } from "./config";

/** Full-page links for the signed-in account menu (customers and staff). */
export function accountLinks() {
	const config = getConfig();
	return {
		home: config.portalUrl,
		tickets: `${config.portalUrl}tickets/`,
		profile: config.wordpressProfileEnabled ? config.wordpressProfileUrl : `${config.portalUrl}profile/`,
		password: `${config.portalUrl}change-password/`,
		logout: config.logoutUrl,
	};
}
