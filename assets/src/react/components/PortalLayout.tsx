import type { ReactNode } from "react";
import type { PortalOverview } from "../api/types";
import { getConfig } from "../core/config";
import { PortalShell, type PortalNavItem } from "./PortalShell";

export type PortalRoute = "overview" | "tickets" | "purchases" | "profile" | "change-password" | "reset-password";

interface PortalLayoutProps {
	overview: PortalOverview;
	active: PortalRoute;
	navigate: (path: string) => void;
	/** Hide the header account menu where the page already provides one. */
	showAccount?: boolean;
	children: ReactNode;
}

export function PortalLayout({ overview, active, navigate, showAccount = true, children }: PortalLayoutProps) {
	const config = getConfig();
	const name = overview.customer.company ?? "Customer";

	const link = (route: PortalRoute, path: string, label: string): PortalNavItem => ({
		key: route,
		label,
		href: path,
		onClick: () => navigate(path),
	});

	const items: PortalNavItem[] = [
		link("overview", "/support/", "Overview"),
		link("tickets", "/support/tickets/", "Tickets"),
		link("purchases", "/support/purchases/", "Purchases"),
		config.wordpressProfileEnabled
			? { key: "profile", label: "Profile", href: config.wordpressProfileUrl }
			: link("profile", "/support/profile/", "Profile"),
	];

	return (
		<PortalShell
			items={items}
			activeKey={active}
			account={showAccount ? { name, avatarUrl: overview.customer.avatar_url } : undefined}
			notices={config.availabilityNotices}
		>
			{children}
		</PortalShell>
	);
}
