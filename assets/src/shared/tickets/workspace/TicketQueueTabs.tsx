import {
	ContainerOutlined,
	DeleteOutlined,
	EyeOutlined,
	LogoutOutlined,
	PlusOutlined,
	ReloadOutlined,
	UserOutlined,
} from "@ant-design/icons";
import type { MenuProps, TabsProps } from "antd";
import { Avatar, Button, Dropdown, Space, Tabs } from "antd";
import { getConfig } from "../../../react/core/config";
import type { TicketQueryParams, WorkspaceMode } from "./types";

interface Props {
	mode: WorkspaceMode;
	query: TicketQueryParams;
	update: (changes: Partial<TicketQueryParams>) => void;
	refresh: () => void;
	createTicket?: () => void;
	onProfileClick?: () => void;
	onPasswordClick?: () => void;
	onLogoutClick?: () => void;
}

export function TicketQueueTabs({ mode, query, update, refresh, createTicket }: Props) {
	const config = getConfig();

	// Calculate active visual tab key based on incoming query state
	let activeKey = "T";
	if (query.state === "trash") {
		activeKey = "D";
	} else if (query.assignment === "mine") {
		activeKey = "MY";
	} else if (query.assignment === "unassigned") {
		activeKey = "UN";
	}

	// Map keys to your typed update payloads
	const handleTabClick = (key: string) => {
		switch (key) {
			case "T":
				update({ assignment: "", agentId: "", state: "active", status: "" });
				break;
			case "MY":
				update({ assignment: "mine", agentId: "", state: "active", status: "" });
				break;
			case "UN":
				update({ assignment: "unassigned", agentId: "", state: "active", status: "" });
				break;
			case "D":
				update({ assignment: "", state: "trash", status: "" });
				break;
			default:
				break;
		}
	};

	// Build strictly typed items array for Ant Design Tabs
	const items: TabsProps["items"] = [
		{
			key: "T",
			icon: <ContainerOutlined />,
			label: "All Tickets",
		},
		...(mode === "staff"
			? [
					{
						key: "MY",
						icon: <UserOutlined />,
						label: "My Tickets",
					},
					{
						key: "UN",
						icon: <EyeOutlined />,
						label: "Unassigned",
					},
					{
						key: "D",
						icon: <DeleteOutlined />,
						label: "Trashed",
					},
				]
			: []),
	];

	// 1. Define the Avatar dropdown items array structure
	const avatarMenuItems: MenuProps["items"] = [
		{
			key: "profile",
			label: "Profile",
			// onClick: onProfileClick,
		},
		{
			key: "password",
			label: "Change Password",
			// onClick: onPasswordClick,
		},
		{
			type: "divider", // Adds a clean line above destructive actions like logout
		},
		{
			key: "logout",
			danger: true,
			icon: <LogoutOutlined />,
			label: (
				<a href={config.logoutUrl} style={{ transition: "none" }}>
					Logout
				</a>
			),
		},
	];

	// Render native action layout slot
	const renderExtraActions = () => (
		<Space align={"center"} style={{ gap: "16px" }}>
			<Space size={"small"}>
				<Space>
					<Button variant={"solid"} ghost icon={<ReloadOutlined />} onClick={refresh} />
				</Space>
				<Space>
					<Button variant={"solid"} icon={<PlusOutlined />} onClick={createTicket}>
						Add Ticket
					</Button>
				</Space>
			</Space>
			<Space>
				<Dropdown menu={{ items: avatarMenuItems }} arrow={true} trigger={["click"]}>
					<Avatar size={"medium"} icon={<UserOutlined />} style={{ cursor: "pointer" }} />
				</Dropdown>
			</Space>
		</Space>
	);

	return (
		<Tabs
			activeKey={activeKey}
			items={items}
			onTabClick={handleTabClick}
			tabBarExtraContent={renderExtraActions()}
			style={{ margin: "0px 0px 16px" }}
		/>
	);
}
