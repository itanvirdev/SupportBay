import type { MenuProps } from "antd";
import { Alert, Flex, Layout, Menu } from "antd";
import type { ReactNode } from "react";
import { getConfig } from "../core/config";
import { PortalCopyright } from "./PortalCopyright";

const { Header, Content } = Layout;

export interface PortalNavItem {
	key: string;
	label: string;
	href: string;
	/** Handle the click in the single-page app instead of following the link. */
	onClick?: () => void;
}

export interface PortalNotice {
	type: string;
	message: string;
}

interface PortalShellProps {
	items: PortalNavItem[];
	activeKey: string;
	notices?: PortalNotice[];
	children: ReactNode;
}

/**
 * Shared front-end shell for the customer portal and the staff workspace:
 * logo and navigation header, page content and the copyright line.
 */
export function PortalShell({ items, activeKey, notices = [], children }: PortalShellProps) {
	const config = getConfig();

	const menuItems: MenuProps["items"] = items.map(item => ({
		key: item.key,
		label: (
			<a
				href={item.href}
				onClick={event => {
					if (!item.onClick) return;
					event.preventDefault();
					item.onClick();
				}}
			>
				{item.label}
			</a>
		),
	}));

	return (
		<Layout className="sbay-portal-layout">
			<Header>
				<Flex className="sbay-portal-container" align="center" justify="space-between" gap={24} style={{ height: "100%" }}>
					<a
						href={config.portalUrl}
						aria-label={`${config.siteName} support portal`}
						style={{ display: "flex", alignItems: "center", height: "100%" }}
					>
						<img className="sbay-portal-logo" src={config.portalLogoUrl} alt={config.siteName} style={{ display: "block", height: 36, width: "auto", maxWidth: "100%" }} />
					</a>
					<Flex align="center" gap={16} style={{ minWidth: 0 }}>
						<Menu className="sbay-portal-menu" mode="horizontal" disabledOverflow selectedKeys={[activeKey]} items={menuItems} style={{ flex: "auto", minWidth: 0 }} />
					</Flex>
				</Flex>
			</Header>
			<Content className="sbay-portal-content">
				<div className="sbay-portal-container">
					{notices.map(notice => (
						<Alert
							key={notice.type}
							type="warning"
							showIcon
							title={notice.message}
							role="status"
							style={{ marginBottom: 16 }}
						/>
					))}
					{children}
					<PortalCopyright />
				</div>
			</Content>
		</Layout>
	);
}
