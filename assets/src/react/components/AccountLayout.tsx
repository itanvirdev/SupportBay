import { HomeOutlined, LockOutlined, ProfileOutlined, UserOutlined } from "@ant-design/icons";
import { Avatar, Button, Card, Divider, Flex, Tooltip, Typography } from "antd";
import type { ReactNode } from "react";
import { accountLinks } from "../core/accountLinks";
import "../styles/account.scss";

interface Props {
	active: "profile" | "password";
	title: string;
	person: { name: string; email: string; avatarUrl: string | null };
	children: ReactNode;
}

/** Shared frame for the Profile and Change Password pages. */
export function AccountLayout({ active, title, person, children }: Props) {
	const links = accountLinks();

	return (
		<Card className="sbay-account-card">
			<Flex justify="space-between" align="center" gap={12} wrap>
				<Flex gap={8}>
					<Tooltip title="Home">
						<Button icon={<HomeOutlined />} href={links.home} aria-label="Home" />
					</Tooltip>
					{active === "profile" ? (
						<Button icon={<LockOutlined />} href={links.password}>
							Change Password
						</Button>
					) : (
						<Button icon={<UserOutlined />} href={links.profile}>
							Profile
						</Button>
					)}
				</Flex>
				<Button variant="outlined" color="primary" icon={<ProfileOutlined />} href={links.tickets}>
					Back to Tickets
				</Button>
			</Flex>
			<Divider />
			<Typography.Title level={4}>{title}</Typography.Title>
			<Card size="small" className="sbay-account-person">
				<Flex gap={16} align="center">
					<Avatar size={56} src={person.avatarUrl || undefined} icon={<UserOutlined />} />
					<Flex vertical>
						<Typography.Text strong>{person.name}</Typography.Text>
						<Typography.Text type="secondary">{person.email}</Typography.Text>
					</Flex>
				</Flex>
			</Card>
			{children}
		</Card>
	);
}
