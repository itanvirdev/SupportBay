import type { ReactNode } from "react";
import type { PortalOverview } from "../api/types";
import { getConfig } from "../core/config";
import { PortalShell, type PortalNavItem } from "./PortalShell";

export type PortalRoute = "tickets" | "purchases" | "profile" | "change-password" | "reset-password";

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
	const name = config.currentUserName || overview.customer.company || "Customer";
	const avatarUrl = overview.customer.avatar_url || config.currentUserAvatarUrl || undefined;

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
			account={showAccount ? { name, avatarUrl } : undefined}
			notices={config.availabilityNotices}
		>
			{children}
		</PortalShell>
	);
}
