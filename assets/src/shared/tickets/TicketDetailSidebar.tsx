import { EditOutlined, LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Avatar, Button, Card, Descriptions, Empty, Flex, Form, Modal, Select, Space, Tag, Timeline, Tooltip, Typography } from "antd";
import { useState } from "react";
import type { ConversationTicket, TicketContext } from "./TicketConversation";
import { fullDate, priorityColors, priorityLabel, relativeDate, shortDate } from "./ticketUi";
import { Preloader } from '../components/Preloader';

const { Text } = Typography;

interface Props {
	ticket: ConversationTicket;
	context: TicketContext;
	statusLabels: Record<string, string>;
	mutate: (action: string, value: unknown) => Promise<void>;
	transition: (action: "resolve" | "close" | "reopen") => Promise<void>;
	openCustomer?: (id: number) => void;
	audience?: "staff" | "customer";
}

export function TicketDetailSidebar({ ticket, context, statusLabels, mutate, transition, openCustomer, audience = "staff" }: Props) {
	const staffView = audience === "staff";
	const [editing, setEditing] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const permissions = context.permissions;
	const canEditInformation =
		staffView &&
		(permissions.assign || permissions.category || permissions.priority || permissions.status || permissions.tags);
	const run = async (task: () => Promise<void>, fallback: string) => {
		setBusy(true);
		setError(null);
		try {
			await task();
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : fallback);
		} finally {
			setBusy(false);
		}
	};
	const update = (action: string, value: unknown) =>
		run(() => mutate(action, value), "Ticket information could not be updated.");
	const updateStatus = (status: string) =>
		run(async () => {
			if (status === "resolved") await transition("resolve");
			else if (status === "closed") await transition("close");
			else if (["resolved", "closed"].includes(ticket.status)) await transition("reopen");
		}, "Ticket status could not be updated.");
	const editButton = canEditInformation ? (
		<Button
			size="small"
			variant="outlined"
			color="primary"
			icon={<EditOutlined />}
			aria-label="Edit Information"
			onClick={() => setEditing(true)}
		/>
	) : null;
	const cardStyles = { header: { background: "#fafafa", minHeight: 38, fontWeight: 500 } };
	const statusText = statusLabels[ticket.status] ?? context.information.status;

	return (
		<Flex vertical gap={16} className="sbay-conversation-sidebar">
			{busy ? <Preloader label="Updating…" /> : null}
			<Card size="small">
				<Flex justify="space-between" align="center">
					<Text strong>#{ticket.track_id}</Text>
					{staffView ? (
						<Tooltip title="Private ticket">
							<LockOutlined aria-label="Private ticket" />
						</Tooltip>
					) : null}
				</Flex>
			</Card>
			{staffView ? (
			<Card size="small" title="Ticket User" styles={cardStyles}>
				{context.customer ? (
					<Flex vertical gap={4} align="flex-start">
						<Space size={8}>
							<Avatar src={context.customer.avatar_url || undefined}>{context.customer.name.charAt(0)}</Avatar>
							<Text strong>{context.customer.name}</Text>
						</Space>
						{context.customer.email ? (
							<Typography.Link href={`mailto:${context.customer.email}`}>
								<MailOutlined /> {context.customer.email}
							</Typography.Link>
						) : null}
						{openCustomer ? (
							<Button type="link" size="small" style={{ padding: 0 }} onClick={() => openCustomer(context.customer!.id)}>
								View customer profile
							</Button>
						) : null}
					</Flex>
				) : (
					<Text type="secondary">No linked customer</Text>
				)}
			</Card>
			) : null}
			<Card size="small" title="Information" styles={cardStyles} extra={editButton}>
				<Descriptions
					column={1}
					size="small"
					items={[
						...(staffView ? [{ key: "agent", label: "Agent", children: context.information.agent || "Unassigned" }] : []),
						{
							key: "category",
							label: "Category",
							children:
								context.information.category && context.information.category !== "Uncategorized" ? (
									context.information.category
								) : (
									<Text type="secondary">N/A</Text>
								),
						},
						...(staffView
							? [
									{
										key: "priority",
										label: "Priority",
										children: (
											<Tag color={priorityColors[context.information.priority] ?? "default"} variant="filled">
												{priorityLabel(context.information.priority)}
											</Tag>
										),
									},
								]
							: []),
						{ key: "status", label: "Status", children: statusText },
						...(context.tags.length
							? [
									{
										key: "tags",
										label: "Tags",
										children: (
											<Space size={[4, 4]} wrap>
												{context.tags.map(tag => (
													<Tag key={tag.id} color={tag.color ?? undefined} variant="outlined">
														{tag.name}
													</Tag>
												))}
											</Space>
										),
									},
								]
							: []),
					]}
				/>
			</Card>
			{context.purchase ? (
				<Card size="small" title="Additional Data" styles={cardStyles}>
					<Descriptions
						column={1}
						size="small"
						items={[
							{ key: "code", label: "Purchase Code/Key", children: context.purchase.reference },
							{
								key: "product",
								label: "Product Name",
								children: context.purchase.product_name || context.purchase.product_id || "—",
							},
							{ key: "license", label: "License Type", children: context.purchase.license_type || "—" },
							{ key: "support", label: "Support Time", children: shortDate(context.purchase.support_expires_at) },
							{ key: "provider", label: "Provider", children: context.purchase.provider },
						]}
					/>
				</Card>
			) : null}
			{staffView ? (
			<Card size="small" title={`Ticket Logs (${context.activities.length})`} styles={cardStyles}>
				{context.activities.length ? (
					<Timeline
						items={context.activities.map(activity => ({
							key: activity.id,
							content: (
								<Flex vertical>
									<Text strong>{activity.label}</Text>
									{activity.description && activity.description.replace(/\.$/, "") !== activity.label ? <Text type="secondary">{activity.description}</Text> : null}
									<Tooltip title={fullDate(activity.created_at)}>
										<Text type="secondary" style={{ fontSize: 12 }}>
											{relativeDate(activity.created_at)}
										</Text>
									</Tooltip>
								</Flex>
							),
						}))}
					/>
				) : (
					<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No activity yet" />
				)}
			</Card>
			) : null}

			<Modal open={editing} title="Edit Information" footer={null} onCancel={() => setEditing(false)} destroyOnHidden>
				<Form layout="vertical">
					{permissions.assign ? (
						<Form.Item label="Agent">
							<Select
								disabled={busy}
								value={ticket.assigned_agent_id ? String(ticket.assigned_agent_id) : ""}
								onChange={value => void update("assignment", value)}
								options={[
									{ value: "", label: "Unassigned" },
									...context.options.agents.map(item => ({ value: String(item.id), label: item.name })),
								]}
							/>
						</Form.Item>
					) : null}
					{permissions.category ? (
						<Form.Item label="Category">
							<Select
								disabled={busy}
								value={ticket.category_id ? String(ticket.category_id) : ""}
								onChange={value => void update("category", value)}
								options={[
									{ value: "", label: "Uncategorized" },
									...context.options.categories.map(item => ({ value: String(item.id), label: item.name })),
								]}
							/>
						</Form.Item>
					) : null}
					{permissions.priority ? (
						<Form.Item label="Priority">
							<Select
								disabled={busy}
								value={ticket.priority}
								onChange={value => void update("priority", value)}
								options={["normal", "medium", "high", "urgent"].map(item => ({ value: item, label: priorityLabel(item) }))}
							/>
						</Form.Item>
					) : null}
					{permissions.status ? (
						<Form.Item label="Status">
							<Select
								disabled={busy}
								value={ticket.status}
								onChange={value => void updateStatus(value)}
								options={["open", "resolved", "closed"].map(item => ({
									value: item,
									label: statusLabels[item] ?? priorityLabel(item),
								}))}
							/>
						</Form.Item>
					) : null}
					{permissions.tags ? (
						<Form.Item label="Tags">
							<Select
								mode="multiple"
								disabled={busy}
								placeholder="Add tag…"
								value={context.tags.map(tag => tag.id)}
								onSelect={(id: number) => void update("tag_add", id)}
								onDeselect={(id: number) => void update("tag_remove", id)}
								options={context.options.tags.map(tag => ({ value: tag.id, label: tag.name }))}
								optionFilterProp="label"
							/>
						</Form.Item>
					) : null}
					{error ? <Alert type="error" showIcon title={error} /> : null}
				</Form>
				<Flex justify="flex-end" style={{ marginTop: 16 }}>
					<Button type="primary" loading={busy} onClick={() => setEditing(false)}>
						Done
					</Button>
				</Flex>
			</Modal>
		</Flex>
	);
}
