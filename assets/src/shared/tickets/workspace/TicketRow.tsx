import { CheckCircleOutlined, MessageOutlined, PlusCircleOutlined, UserOutlined } from "@ant-design/icons";
import type { TableColumnsType } from "antd";
import { Avatar, Button, Flex, Space, Tag, Tooltip, Typography } from "antd";
import { fullDate, priorityColors, relativeDate } from "../ticketUi";
import type { WorkspaceMode, WorkspaceTicket } from "./types";

const { Text } = Typography;

interface ColumnOptions {
	mode: WorkspaceMode;
	open: (ticket: WorkspaceTicket) => void;
	showCategories: boolean;
	statusLabels: Record<string, string>;
}

/** Agent, dates and reply state shown under the title when the Replies, Agent and Date columns are hidden. */
function TicketInlineMeta({ ticket, mode }: { ticket: WorkspaceTicket; mode: WorkspaceMode }) {
	const reply = ticket.last_reply_at || ticket.created_at;
	return (
		<Flex vertical gap={6} className="sbay-ticket-inline-meta">
			<Space size={[12, 4]} wrap>
				{mode === "staff" ? (
					<Text type="secondary">
						<UserOutlined /> {ticket.agent_name || "Unassigned"}
					</Text>
				) : null}
				<Tooltip title={`Replied: ${fullDate(reply)}`}>
					<Text type="secondary">
						<MessageOutlined /> {relativeDate(reply)}
					</Text>
				</Tooltip>
				<Tooltip title={`Created: ${fullDate(ticket.created_at)}`}>
					<Text type="secondary">
						<PlusCircleOutlined /> {relativeDate(ticket.created_at)}
					</Text>
				</Tooltip>
			</Space>
			{mode === "staff" ? (
				<Space size={6} wrap>
					<Tag variant="outlined" style={{ margin: 0 }}>
						{ticket.reply_count ?? 0}
					</Tag>
					{ticket.needs_reply ? <Tag color="red">Need Reply</Tag> : null}
				</Space>
			) : null}
		</Flex>
	);
}

export function ticketColumns({ mode, open, showCategories, statusLabels }: ColumnOptions): TableColumnsType<WorkspaceTicket> {
	const columns: TableColumnsType<WorkspaceTicket> = [
		{
			key: "ticket",
			title: mode === "customer" ? "Title" : "Ticket",
			render: (_, ticket) => (
				<Flex gap={12} align="flex-start" className="sbay-ticket-main">
					{mode === "staff" ? (
						<Avatar className="sbay-ticket-avatar" src={ticket.customer_avatar_url || undefined} icon={<UserOutlined />} />
					) : null}
					<Flex vertical gap={4} className="sbay-ticket-cell">
						<Space size={[8, 0]} wrap>
							<Button
								type="link"
								className="sbay-ticket-link"
								onClick={() => open(ticket)}
								style={{ padding: 0, height: "auto", whiteSpace: "normal", textAlign: "left", fontWeight: 600 }}
							>
								{ticket.subject}
							</Button>
							{ticket.customer_name ? (
								<Tooltip title={ticket.customer_name}>
									<Text>by {ticket.customer_name.trim().split(/\s+/)[0]}</Text>
								</Tooltip>
							) : null}
						</Space>
						{ticket.latest_reply_excerpt ? (
							<Text type="secondary" ellipsis>
								{ticket.latest_reply_excerpt}
							</Text>
						) : null}
						<Space size={[6, 4]} wrap>
							<Tooltip title="Status">
								<Tag
									icon={<CheckCircleOutlined />}
									color={ticket.status === "closed" ? "default" : "processing"}
									variant="filled"
								>
									{statusLabels[ticket.status] ?? ticket.status}
								</Tag>
							</Tooltip>
							<Tooltip title="Ticket Track ID">
								<Tag variant="filled">#{ticket.track_id}</Tag>
							</Tooltip>
							{mode === "customer" ? (
								<Tooltip title="Replies">
									<Tag variant="filled">{ticket.reply_count ?? 0}</Tag>
								</Tooltip>
							) : null}
							{mode === "customer" && ticket.has_support_reply ? <Tag color="green">Agent Replied</Tag> : null}
							{showCategories && ticket.category_name ? <Tag variant="outlined">{ticket.category_name}</Tag> : null}
							{ticket.priority !== "normal" ? (
								<Tooltip title="Priority">
									<Tag color={priorityColors[ticket.priority] ?? "default"} variant="filled">
										{ticket.priority}
									</Tag>
								</Tooltip>
							) : null}
							{mode === "staff"
								? ticket.tags?.map(tag => (
										<Tag key={tag.id} color={tag.color ?? undefined} variant="outlined">
											{tag.name}
										</Tag>
									))
								: null}
						</Space>
						<TicketInlineMeta ticket={ticket} mode={mode} />
					</Flex>
				</Flex>
			),
		},
	];
	if (mode === "staff") {
		columns.push({
			key: "replies",
			title: "Replies",
			width: 140,
			responsive: ["lg"],
			render: (_, ticket) => (
				<Flex vertical gap={4} align="flex-start">
					<Tag variant="outlined" style={{ margin: 0 }}>
						{ticket.reply_count ?? 0}
					</Tag>
					{ticket.needs_reply ? <Tag color="red">Need Reply</Tag> : null}
				</Flex>
			),
		});
		columns.push({
			key: "agent",
			title: "Agent",
			width: 160,
			responsive: ["lg"],
			render: (_, ticket) =>
				ticket.agent_name ? (
					<Tooltip title={ticket.agent_name}>
						<Text>{ticket.agent_name}</Text>
					</Tooltip>
				) : (
					<Text type="secondary">Unassigned</Text>
				),
		});
	}
	columns.push({
		key: "date",
		title: "Date",
		width: 170,
		responsive: ["lg"],
		render: (_, ticket) => {
			const reply = ticket.last_reply_at || ticket.created_at;
			const tip = (label: string, value: string) => (
				<div style={{ textAlign: "center" }}>
					{label}:
					<br />
					{fullDate(value)}
				</div>
			);
			return (
				<Flex vertical gap={4}>
					<Tooltip title={tip("Replied", reply)}>
						<Text>
							<MessageOutlined /> {relativeDate(reply)}
						</Text>
					</Tooltip>
					<Tooltip title={tip("Created", ticket.created_at)}>
						<Text type="secondary">
							<PlusCircleOutlined /> {relativeDate(ticket.created_at)}
						</Text>
					</Tooltip>
				</Flex>
			);
		},
	});
	return columns;
}
