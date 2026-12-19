import type { ReactNode } from "react";
import type { PortalOverview } from "../api/types";
import { getConfig } from "../core/config";
import { PortalShell, type PortalNavItem } from "./PortalShell";

export type PortalRoute = "tickets" | "purchases" | "profile" | "change-password" | "reset-password";

interface PortalLayoutProps {
	overview: PortalOverview;
	active: PortalRoute;
	navigate: (path: string) => void;
	children: ReactNode;
}

export function PortalLayout({ overview, active, navigate, children }: PortalLayoutProps) {
	const config = getConfig();

	const link = (route: PortalRoute, path: string, label: string): PortalNavItem => ({
		key: route,
		label,
		href: path,
		onClick: () => navigate(path),
	});

	const items: PortalNavItem[] = [
		{ key: "home", label: "Home", href: config.homeUrl },
		link("tickets", "/support/tickets/", "Tickets"),
		// Only customers with a connected purchase or license need this page.
		...(overview.summary.verifications > 0 ? [link("purchases", "/support/purchases/", "Purchases")] : []),
	];

	return (
		<PortalShell
			items={items}
			activeKey={active}
			notices={config.availabilityNotices}
		>
			{children}
		</PortalShell>
	);
}
