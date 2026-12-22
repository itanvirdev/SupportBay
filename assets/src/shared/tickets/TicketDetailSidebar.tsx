import { CheckCircleOutlined, EditOutlined, LockOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Descriptions, Empty, Flex, Form, Modal, Select, Space, Tag, Timeline, Tooltip, Typography } from "antd";
import { useState } from "react";
import type { ConversationTicket, TicketContext } from "./TicketConversation";
import { fullDate, priorityColors, priorityLabel, relativeDate, shortDate } from "./ticketUi";
import { PurchaseCodeModal, type PurchaseSelection } from "./PurchaseCodeModal";
import { TicketUserCard, type TicketUserActions } from "./TicketUserCard";
import { Preloader } from '../components/Preloader';

const { Text } = Typography;

interface Props {
	ticket: ConversationTicket;
	context: TicketContext;
	statusLabels: Record<string, string>;
	mutate: (action: string, value: unknown) => Promise<void>;
	transition: (action: "resolve" | "close" | "reopen") => Promise<void>;
	openCustomer?: (id: number) => void;
	openTicket?: (id: number) => void;
	ticketUrl?: (id: number) => string;
	/** Customer view: connect a purchase code to a ticket that has none. */
	addPurchase?: (selection: PurchaseSelection) => Promise<void>;
	userActions?: TicketUserActions;
	audience?: "staff" | "customer";
}

export function TicketDetailSidebar({ ticket, context, statusLabels, mutate, transition, openCustomer, openTicket, ticketUrl, addPurchase, userActions, audience = "staff" }: Props) {
	const staffView = audience === "staff";
	const [editing, setEditing] = useState(false);
	const [purchaseOpen, setPurchaseOpen] = useState(false);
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
	const purchaseProviders = context.purchase_options?.providers ?? [];
	// Staff and the ticket owner can add or replace the code.
	const savePurchase: ((selection: PurchaseSelection) => Promise<void>) | null =
		purchaseProviders.length === 0
			? null
			: staffView
				? permissions.purchase && context.customer
					? async selection => {
							await mutate("purchase", {
								provider: selection.provider,
								verification_id: selection.verificationId,
								reference: selection.reference,
							});
						}
					: null
				: addPurchase
					? addPurchase
					: null;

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
			{staffView ? <TicketUserCard context={context} openCustomer={openCustomer} actions={userActions} /> : null}
			{staffView && context.other_tickets?.length ? (
				<Card size="small" title={`Other Tickets (${context.other_tickets.length})`} styles={cardStyles}>
					<Flex vertical className="sbay-other-tickets">
						{context.other_tickets.map(other => (
							<Flex key={other.id} vertical gap={6} className="sbay-other-ticket">
								<a
									className="sbay-other-ticket__title"
									href={ticketUrl?.(other.id)}
									onClick={event => {
										// Let the browser handle new-tab clicks; plain clicks open the ticket in place.
										if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
										event.preventDefault();
										openTicket?.(other.id);
									}}
								>
									{other.subject}
								</a>
								<Space size={6} wrap>
									<Tooltip title="Status">
										<Tag icon={<CheckCircleOutlined />} color={other.status === "closed" ? "default" : "processing"} variant="filled">
											{statusLabels[other.status] ?? other.status}
										</Tag>
									</Tooltip>
									{other.needs_reply ? <Tag color="red">Need Reply</Tag> : null}
								</Space>
							</Flex>
						))}
					</Flex>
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
			{context.purchase || purchaseProviders.length > 0 ? (
				<Card
					size="small"
					title="Additional Data"
					styles={cardStyles}
					extra={
						savePurchase ? (
							<Button
								size="small"
								variant="outlined"
								color="primary"
								icon={<EditOutlined />}
								aria-label="Edit Additional Data"
								onClick={() => setPurchaseOpen(true)}
							/>
						) : null
					}
				>
					{!context.purchase ? <Text type="secondary">No additional data.</Text> : null}
					{context.purchase ? (
						<div className="sbay-data-list">
							{[
								{ key: "code", label: "Purchase Code", value: context.purchase.reference, stacked: true },
								{ key: "product", label: "Product Name", value: context.purchase.product_name || context.purchase.product_id || "—", stacked: true },
								{ key: "license", label: "License Type", value: context.purchase.license_type || "—" },
								{
									key: "support",
									label: "Support Time",
									value: (
										<>
											{shortDate(context.purchase.support_expires_at)}
											{context.purchase.support_expired ? <Tag color="red" variant="filled" style={{ marginInlineStart: 8 }}>Expired</Tag> : null}
										</>
									),
								},
								...(staffView && context.purchase.shared_with
									? [{ key: "shared", label: "Also Used By", value: `${context.purchase.shared_with} other customer${context.purchase.shared_with === 1 ? "" : "s"}` }]
									: []),
								{ key: "site", label: "Site", value: context.purchase.site || `${context.purchase.provider.charAt(0).toUpperCase()}${context.purchase.provider.slice(1)}` },
							].map(row => (
								<div key={row.key} className={`sbay-data-row${row.stacked ? " is-stacked" : ""}`}>
									<span className="sbay-data-label">{row.label}:</span>
									<span className="sbay-data-value">{row.value}</span>
								</div>
							))}
						</div>
					) : null}
				</Card>
			) : null}
			{purchaseOpen && savePurchase ? (
				<PurchaseCodeModal
					providers={purchaseProviders}
					purchases={context.purchase_options?.purchases ?? []}
					submit={savePurchase}
					close={() => setPurchaseOpen(false)}
				/>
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
