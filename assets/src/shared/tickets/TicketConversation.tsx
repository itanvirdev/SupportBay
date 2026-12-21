import {
	ArrowLeftOutlined,
	DeleteOutlined,
	EllipsisOutlined,
	FlagOutlined,
	PaperClipOutlined,
	MenuFoldOutlined,
	ReloadOutlined,
	RollbackOutlined,
	UserOutlined,
} from "@ant-design/icons";
import { Alert, Avatar, Button, Card, Col, Divider, Drawer, Dropdown, Empty, Flex, Grid, List, Modal, Popconfirm, Row, Skeleton, Space, Spin, Tag, Tooltip, Typography } from "antd";
import type { MenuProps } from "antd";
import { Fragment, FormEvent, useEffect, useRef, useState } from "react";
import { FilePicker } from "../../react/components/FilePicker";
import { RichTextEditor } from "../editor/RichTextEditor";
import {
	AttachmentPreviewModal,
	ConversationMessageBlock,
	type AttachmentPreviewState,
	type MessageRole,
} from "./ConversationMessageBlock";
import type { SavedReply } from "./savedReply";
import { renderSavedReply } from "./savedReplyRenderer";
import { TicketDetailSidebar } from "./TicketDetailSidebar";
import type { PurchaseProviderOption, PurchaseSelection, SavedPurchaseOption } from "./PurchaseCodeModal";
import type { TicketUserActions } from "./TicketUserCard";
import { priorityColors, priorityLabel } from "./ticketUi";
import { Preloader } from '../components/Preloader';

export interface ConversationTicket { id:number;track_id:string;subject:string;status:string;state?:string;priority:string;source:string;created_at:string;category_id?:number|null;assigned_agent_id?:number|null }
export interface ConversationMessage { id:number;author_type:string;author_name?:string|null;author_avatar_url?:string|null;type:string;content:string;created_at:string }
export interface TicketAttachment { id:number;message_id:number;original_name:string;file_size:number;mime_type:string }
export interface TicketCustomField { id:number;name:string;type:'text'|'textarea'|'number'|'select'|'checkbox'|'date'|'email'|'url';options:string[];is_required:boolean;is_active:boolean;value:string|null }
export interface TicketContext {
  customer:{id:number;name:string;email:string|null;first_name?:string;last_name?:string;avatar_url:string|null;state:string}|null;
  other_tickets?:Array<{id:number;subject:string;status:string;needs_reply:boolean}>;
  purchase_options?:{providers:PurchaseProviderOption[];purchases:SavedPurchaseOption[]}|null;
  information:{agent:string|null;agent_avatar_url?:string|null;category:string|null;priority:string;status:string;source:string};
  purchase:{provider:string;reference:string;product_id:string|null;product_name:string|null;license_type:string|null;purchased_at:string|null;support_expires_at:string|null;status:string}|null;
  activities:Array<{id:number;label:string;description:string|null;actor_type:string;created_at:string}>;
  attachments:TicketAttachment[];
  tags:Array<{id:number;name:string;color:string|null}>;
  custom_fields:TicketCustomField[];
  options:{categories:Array<{id:number;name:string}>;tags:Array<{id:number;name:string;color:string|null}>;custom_fields:Array<{id:number;name:string;type:string;options:string[];category_ids:number[]}>;agents:Array<{id:number;name:string;avatar_url?:string|null}>};
  permissions:{reply:boolean;internal_note:boolean;assign:boolean;category:boolean;tags:boolean;custom_fields:boolean;priority:boolean;status:boolean;email:boolean;verification:boolean;purchase?:boolean;delete:boolean;user?:boolean};
}
interface Props { ticket:ConversationTicket;messages:ConversationMessage[];context?:TicketContext;statusLabels?:Record<string,string>;back:()=>void;refresh?:()=>void|Promise<void>;submit:(content:string,type:'reply'|'internal_note',files:File[],close:boolean,onUploaded?:(count:number)=>void)=>Promise<void>;transition:(action:'resolve'|'close'|'reopen')=>Promise<void>;download:(file:TicketAttachment)=>Promise<Blob>;previewAttachments?:boolean;mutate:(action:string,value:unknown)=>Promise<void>;permDelete?:()=>Promise<void>;loadSavedReplies?:()=>Promise<SavedReply[]>;trackSavedReply?:(id:number)=>Promise<void>;openCustomer?:(id:number)=>void;openTicket?:(id:number)=>void;ticketUrl?:(id:number)=>string;addPurchase?:(selection:PurchaseSelection)=>Promise<void>;audience?:'staff'|'customer';fileUpload?:{enabled:boolean;maxSizeMb:number;allowedExtensions:string[]};notices?:Array<{type:'info'|'warning'|'error';text:string}>;customerActions?:{close:boolean;reopen:boolean};userActions?:TicketUserActions;hiddenCount?:number;loadEarlier?:()=>Promise<void>;autoRefreshing?:boolean }

export function TicketConversation({
	ticket,
	messages,
	context,
	statusLabels = {},
	back,
	refresh,
	submit,
	transition,
	download,
	previewAttachments = false,
	mutate,
	permDelete,
	loadSavedReplies,
	trackSavedReply,
	openCustomer,
	openTicket,
	ticketUrl,
	addPurchase,
	audience = "staff",
	fileUpload,
	notices = [],
	customerActions = { close: true, reopen: true },
	userActions,
	hiddenCount = 0,
	autoRefreshing = false,
	loadEarlier,
}: Props) {
	const [loadingEarlier, setLoadingEarlier] = useState(false);
	const screens = Grid.useBreakpoint();
	// Below the large breakpoint the sidebar moves into a drawer opened from the header.
	const sideInDrawer = screens.lg === false;
	const [dataOpen, setDataOpen] = useState(false);
	const showEarlier = async () => {
		if (!loadEarlier) return;
		setLoadingEarlier(true);
		try {
			await loadEarlier();
		} finally {
			setLoadingEarlier(false);
		}
	};
	const customerView = audience === "customer";
	const [drafts, setDrafts] = useState({ reply: "", internal_note: "" });
	const [type, setType] = useState<"reply" | "internal_note">(
		context && !context.permissions.reply && context.permissions.internal_note ? "internal_note" : "reply"
	);
	const [files, setFiles] = useState<File[]>([]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [preview, setPreview] = useState<AttachmentPreviewState | null>(null);
	const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
	const [savedRepliesOpen, setSavedRepliesOpen] = useState(false);
	const [composerOpen, setComposerOpen] = useState(false);
	const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [refreshing, setRefreshing] = useState(false);

	const openAttachment = async (file: TicketAttachment) => {
		try {
			const blob = await download(file);
			const url = URL.createObjectURL(blob);
			if (previewAttachments && (file.mime_type.startsWith("image/") || file.mime_type === "application/pdf")) {
				setPreview({ url, name: file.original_name, mime: file.mime_type });
				return;
			}
			const link = document.createElement("a");
			link.href = url;
			link.download = file.original_name;
			link.click();
			window.setTimeout(() => URL.revokeObjectURL(url), 0);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "Attachment could not be opened.");
		}
	};
	const [uploaded, setUploaded] = useState(0);
	const [pending, setPending] = useState<{ close: boolean; progress: number } | null>(null);
	// Staff get a short Undo window before a message is sent; customers send straight away.
	const UNDO_SECONDS = customerView ? 0 : 5;
	const pendingTimer = useRef<number | null>(null);
	const clearPending = () => {
		if (pendingTimer.current !== null) window.clearInterval(pendingTimer.current);
		pendingTimer.current = null;
		setPending(null);
	};
	useEffect(() => () => {
		if (pendingTimer.current !== null) window.clearInterval(pendingTimer.current);
	}, []);
	/** Starts the short "Undo" window, then sends. */
	const queueSend = (event: FormEvent, close = false) => {
		event.preventDefault();
		if (pendingTimer.current !== null) return;
		if (UNDO_SECONDS === 0) {
			void send(undefined, close);
			return;
		}
		const startedAt = Date.now();
		setPending({ close, progress: 0 });
		pendingTimer.current = window.setInterval(() => {
			const progress = Math.min(100, ((Date.now() - startedAt) / (UNDO_SECONDS * 1000)) * 100);
			if (progress >= 100) {
				clearPending();
				void send(undefined, close);
			} else {
				setPending({ close, progress });
			}
		}, 100);
	};
	const sendNow = () => {
		const close = pending?.close ?? false;
		clearPending();
		void send(undefined, close);
	};
	const send = async (event?: FormEvent, close = false) => {
		event?.preventDefault();
		setBusy(true);
		setError(null);
		setUploaded(0);
		try {
			await submit(drafts[type], type, files, close, setUploaded);
			setDrafts(current => ({ ...current, [type]: "" }));
			setFiles([]);
			setComposerOpen(false);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "Message could not be sent.");
		} finally {
			setBusy(false);
		}
	};
	const information = context?.information ?? {
		agent: null,
		category: null,
		priority: ticket.priority,
		status: ticket.status,
		source: ticket.source,
	};
	const savedReplyContext = {
		customer_name: context?.customer?.name ?? "Ticket User",
		customer_email: context?.customer?.email,
		ticket_id: ticket.id,
		track_id: ticket.track_id,
		ticket_subject: ticket.subject,
		ticket_priority: ticket.priority,
		ticket_status: ticket.status,
		agent_name: information.agent,
		category_name: information.category,
		product_name: context?.purchase?.product_name,
		license_type: context?.purchase?.license_type,
		support_expires_at: context?.purchase?.support_expires_at,
	};
	const savedReplyPreview = (content: string) =>
		renderSavedReply(content, savedReplyContext)
			.replace(/<[^>]*>/g, " ")
			.replace(/&nbsp;/g, " ")
			.trim();
	useEffect(() => {
		if (!loadSavedReplies || !trackSavedReply) return;
		loadSavedReplies()
			.then(setSavedReplies)
			.catch(() => setSavedReplies([]));
	}, [loadSavedReplies, trackSavedReply]);
	const insertSavedReply = (saved: SavedReply) =>
		void trackSavedReply?.(saved.id)
			.then(() => {
				setDrafts(current => ({ ...current, reply: renderSavedReply(saved.content, savedReplyContext) }));
				setSavedRepliesOpen(false);
			})
			.catch(reason => setError(reason instanceof Error ? reason.message : "Saved reply insertion could not be recorded."));

	const permissions = context?.permissions;
	const closed = ticket.status === "closed" || ticket.status === "resolved";
	const canCompose = !["resolved", "closed"].includes(ticket.status) && (permissions?.reply || permissions?.internal_note);
	const changeStatus = (action: "close" | "reopen") =>
		transition(action).catch(reason => setError(reason instanceof Error ? reason.message : "Ticket status could not be changed."));
	const openComposer = (next: "reply" | "internal_note") => {
		setType(next);
		setComposerOpen(true);
	};
	const toggleComposer = (next: "reply" | "internal_note") => {
		if (composerOpen && type === next) setComposerOpen(false);
		else openComposer(next);
	};
	const priorityMenu: MenuProps = {
		selectable: true,
		selectedKeys: [ticket.priority],
		items: ["normal", "medium", "high", "urgent"].map(key => ({ key, label: priorityLabel(key) })),
		onClick: ({ key }) => void mutate("priority", key),
	};
	const assignMenu: MenuProps = {
		selectable: true,
		selectedKeys: [String(ticket.assigned_agent_id ?? 0)],
		items: [
			{ key: "0", label: "Unassigned" },
			...(context?.options.agents ?? []).map(agent => ({
				key: String(agent.id),
				icon: <Avatar size={20} src={agent.avatar_url || undefined} icon={<UserOutlined />} />,
				label: agent.name,
			})),
		],
		onClick: ({ key }) => void mutate("assignment", key === "0" ? "" : Number(key)),
	};
	const moreItems: MenuProps["items"] = [
		...(permissions?.status && !customerView
			? [
					{
						key: "state",
						icon: ticket.state === "trash" ? <RollbackOutlined /> : <DeleteOutlined />,
						label: ticket.state === "trash" ? "Restore Ticket" : "Move to Trash",
						onClick: () => void mutate("state", ticket.state === "trash" ? "active" : "trash"),
					},
				]
			: []),
		...(permissions?.delete && !customerView
			? [
					{
						key: "delete",
						danger: true,
						icon: <DeleteOutlined />,
						label: "Delete Ticket",
						onClick: () => setDeleteConfirmOpen(true),
					},
				]
			: []),
	];

	return (
		<section className={`sbay-conversation sbay-detail-card${customerView ? " sbay-detail-card--customer" : ""}`}>
			{busy || deleting ? <Preloader label="Saving…" /> : null}
			<Row gutter={[0, 16]} className="sbay-detail-columns">
				<Col xs={24} lg={context ? 18 : 24} className="sbay-detail-main">
					<Flex vertical gap={16}>
						<div className="sbay-conversation-header">
							<Flex align="center" gap={12} className="sbay-conversation-title">
								<Button type="text" icon={<ArrowLeftOutlined />} onClick={back} aria-label="Back to tickets" />
								<Typography.Title level={4} style={{ margin: 0 }}>
									{ticket.subject}
								</Typography.Title>
							</Flex>
							<Divider style={{ margin: "12px 0" }} />
							<Flex justify="space-between" align="center" gap={8} wrap className="sbay-conversation-actions">
								<Space size={8} wrap className="sbay-conversation-actions__left">
									{permissions?.reply ? (
										<Button className={composerOpen && type === "reply" ? "is-active" : undefined} onClick={() => toggleComposer("reply")}>Reply</Button>
									) : null}
									{permissions?.internal_note ? <Button className={composerOpen && type === "internal_note" ? "is-active" : undefined} onClick={() => toggleComposer("internal_note")}>Note</Button> : null}
									{customerView ? null : permissions?.priority ? (
										<Dropdown menu={priorityMenu} trigger={["click"]}>
											<Tooltip title={`Priority: ${priorityLabel(ticket.priority)}`}>
												<Button icon={<FlagOutlined />} aria-label="Change priority" />
											</Tooltip>
										</Dropdown>
									) : (
										<Tooltip title={`Priority: ${priorityLabel(ticket.priority)}`}>
											<Tag icon={<FlagOutlined />} color={priorityColors[ticket.priority] ?? "default"}>
												{priorityLabel(ticket.priority)}
											</Tag>
										</Tooltip>
									)}
									{permissions?.assign ? (
										<Dropdown menu={assignMenu} trigger={["click"]}>
											<Tooltip title={`Agent: ${context?.information.agent || "Unassigned"}`}>
												<Avatar style={{ cursor: "pointer" }} src={context?.information.agent_avatar_url || undefined} icon={<UserOutlined />} aria-label="Assign agent" />
											</Tooltip>
										</Dropdown>
									) : null}
								</Space>
								<Space size={8} wrap>
									{refresh ? (
							<Button
								icon={<ReloadOutlined />}
								loading={refreshing}
								aria-label="Reload ticket"
								onClick={() => {
									setRefreshing(true);
									// Keep the spinner visible long enough to notice, even on a fast reload.
									void Promise.all([Promise.resolve(refresh()), new Promise(resolve => window.setTimeout(resolve, 500))]).finally(() => setRefreshing(false));
								}}
							/>
						) : null}
									{permissions?.status && (!customerView || (closed ? customerActions.reopen : customerActions.close)) ? (
										closed ? (
											<Popconfirm
												disabled={!customerView}
												title="Reopen ticket"
												description="Reopen this ticket and continue the conversation?"
												okText="Reopen"
												onConfirm={() => changeStatus("reopen")}
											>
												<Button onClick={customerView ? undefined : () => void changeStatus("reopen")}>Reopen</Button>
											</Popconfirm>
										) : (
											<Popconfirm
												disabled={!customerView}
												title="Close ticket"
												description="Close this ticket? You will not be able to reply until it is reopened."
												okText="Close ticket"
												onConfirm={() => changeStatus("close")}
											>
												<Button onClick={customerView ? undefined : () => void changeStatus("close")}>Close</Button>
											</Popconfirm>
										)
									) : null}
									{moreItems.length ? (
										<Dropdown menu={{ items: moreItems }} trigger={["click"]}>
											<Button icon={<EllipsisOutlined />} aria-label="More ticket actions" />
										</Dropdown>
									) : null}
									{context && sideInDrawer ? (
										<Tooltip title="Ticket Data">
											<Button icon={<MenuFoldOutlined />} aria-label="Ticket Data" className="sbay-ticket-data-toggle" onClick={() => setDataOpen(true)} />
										</Tooltip>
									) : null}
								</Space>
							</Flex>
						</div>
						{notices.map(item => (
							<Alert key={item.text} type={item.type} showIcon title={item.text} />
						))}
						{composerOpen && canCompose ? (
							<Card size="small" className={`sbay-composer is-${type}`}>
								<form onSubmit={queueSend}>
									<RichTextEditor
										key={type}
										value={drafts[type]}
										onChange={value => setDrafts(current => ({ ...current, [type]: value }))}
										disabled={busy || pending !== null}
										showSavedReplies={type === "reply" && Boolean(trackSavedReply) && savedReplies.length > 0}
										onSavedRepliesClick={() => setSavedRepliesOpen(true)}
									/>
									{type === "reply" ? (
										pending ? (
											<div className="sbay-pending-files">
												{files.map(file => (
													<Typography.Text key={`${file.name}-${file.lastModified}`}>
														<PaperClipOutlined /> {file.name}
													</Typography.Text>
												))}
											</div>
										) : (
											fileUpload?.enabled === false ? null : (
												<FilePicker
													files={files}
													onChange={setFiles}
													disabled={busy}
													uploadedCount={busy ? uploaded : undefined}
													maxSizeMb={fileUpload?.maxSizeMb}
													allowedExtensions={fileUpload?.allowedExtensions}
												/>
											)
										)
									) : null}
									{error ? <Alert type="error" showIcon title={error} style={{ marginTop: 12 }} /> : null}
									{pending ? (
										<>
											<div className="sbay-undo-bar" role="progressbar" aria-valuenow={Math.round(pending.progress)}>
												<span style={{ width: `${pending.progress}%` }} />
											</div>
											<Space wrap>
												<Button type="primary" onClick={clearPending}>
													Undo
												</Button>
												<Button type="primary" ghost onClick={sendNow}>
													Submit Now
												</Button>
											</Space>
										</>
									) : (
										<Space style={{ marginTop: 16 }} wrap>
											<Button type="primary" htmlType="submit" loading={busy} disabled={drafts[type].trim() === ""}>
												{busy ? "Sending…" : type === "reply" ? "Submit Reply" : "Add Internal Note"}
											</Button>
											{type === "reply" && (!customerView || customerActions.close) ? (
												<Button
													type="primary"
													danger
													disabled={busy || drafts[type].trim() === ""}
													onClick={event => queueSend(event, true)}
												>
													Submit & Close Ticket
												</Button>
											) : null}
											<Button
												type="text"
												danger
												disabled={busy}
												onClick={() => {
													setDrafts(current => ({ ...current, [type]: "" }));
													setFiles([]);
													setComposerOpen(false);
												}}
											>
												Cancel
											</Button>
										</Space>
									)}
								</form>
							</Card>
						) : error ? (
							<Alert type="error" showIcon closable title={error} onClose={() => setError(null)} />
						) : null}

						<Spin spinning={refreshing}>
						<div className="sbay-thread">
						{autoRefreshing ? (
							<Card className="sbay-refresh-skeleton">
								<Skeleton active avatar paragraph={{ rows: 3 }} />
							</Card>
						) : (<>
						{messages
							.map((message, index) => ({ message, index }))
							.reverse()
							.map(({ message, index }) => {
							const customer = message.author_type === "customer" || message.author_type === "guest";
							const note = message.type === "internal_note";
							// The first message opens the ticket, whoever wrote it (staff can create a ticket for a customer).
							const role: MessageRole = note ? "note" : index === 0 ? "starter" : customer ? "customer" : "agent";
							// Guest messages have no WordPress user, so fall back to the ticket owner.
							const ownName = customerView ? window.supportBayPortal?.currentUserName || "You" : context?.customer?.name || "Customer";
							const name = message.author_name || (customer ? ownName : "Support team");
							const avatar =
								message.author_avatar_url ||
								(customer
									? customerView
										? window.supportBayPortal?.currentUserAvatarUrl || undefined
										: context?.customer?.avatar_url
									: undefined);
							return (
								<Fragment key={message.id}>
								{index === 0 && hiddenCount > 0 && loadEarlier ? (
									<Flex justify="center" className="sbay-thread-earlier">
										<Button loading={loadingEarlier} onClick={() => void showEarlier()}>
											Load earlier messages ({hiddenCount})
										</Button>
									</Flex>
								) : null}
								<ConversationMessageBlock
									role={role}
									name={name}
									avatarUrl={avatar}
									time={message.created_at}
									html={message.content}
									attachments={context?.attachments
										.filter(file => file.message_id === message.id)
										.map(file => ({
											id: file.id,
											name: file.original_name,
											sizeKb: file.file_size / 1024,
											open: () => void openAttachment(file),
										}))}
								/>
								</Fragment>
							);
						})}
						{!messages.length ? <Empty description="No messages have been added yet." /> : null}
						</>)}
						</div>
						</Spin>

					</Flex>
				</Col>
				{context && !sideInDrawer ? (
					<Col xs={24} lg={6} className="sbay-detail-side">
						<TicketDetailSidebar
							ticket={ticket}
							context={context}
							statusLabels={statusLabels}
							mutate={mutate}
							transition={transition}
							openCustomer={openCustomer}
							openTicket={openTicket}
							ticketUrl={ticketUrl}
							addPurchase={addPurchase}
							userActions={userActions}
							audience={audience}
						/>
					</Col>
				) : null}
			</Row>

			{context && sideInDrawer ? (
				<Drawer
					title="Ticket Data"
					placement="right"
					size={420}
					open={dataOpen}
					onClose={() => setDataOpen(false)}
					closable={{ placement: "start" }}
					destroyOnHidden
					rootClassName="sbay-ticket-data-drawer"
				>
					<TicketDetailSidebar
						ticket={ticket}
						context={context}
						statusLabels={statusLabels}
						mutate={mutate}
						transition={transition}
						openCustomer={openCustomer}
						openTicket={openTicket}
						ticketUrl={ticketUrl}
							addPurchase={addPurchase}
						userActions={userActions}
						audience={audience}
					/>
				</Drawer>
			) : null}

			<AttachmentPreviewModal preview={preview} close={() => setPreview(null)} />
			<Modal
				open={savedRepliesOpen}
				title="Insert Saved Replies"
				footer={null}
				onCancel={() => setSavedRepliesOpen(false)}
				destroyOnHidden
			>
				{savedReplies.length ? (
					<List
						bordered
						dataSource={savedReplies}
						renderItem={reply => (
							<Popconfirm
								key={reply.id}
								disabled={drafts.reply.trim() === ""}
								title="Replace draft?"
								description="Replace the current draft with this saved reply?"
								okText="Replace"
								onConfirm={() => insertSavedReply(reply)}
							>
								<List.Item className="sbay-saved-reply-item" onClick={drafts.reply.trim() === "" ? () => insertSavedReply(reply) : undefined}>
									<Typography.Text strong>{reply.title}</Typography.Text>
									<Typography.Text type="secondary" ellipsis>
										{savedReplyPreview(reply.content)}
									</Typography.Text>
								</List.Item>
							</Popconfirm>
						)}
					/>
				) : (
					<Empty description="No saved replies are available." />
				)}
			</Modal>
			<Modal
				open={deleteConfirmOpen}
				title="Delete Ticket"
				okText="Delete"
				okButtonProps={{ danger: true, loading: deleting }}
				onCancel={() => setDeleteConfirmOpen(false)}
				onOk={() => {
					setDeleting(true);
					void permDelete?.()
						.then(() => setDeleteConfirmOpen(false))
						.catch(reason => setError(reason instanceof Error ? reason.message : "Ticket could not be deleted."))
						.finally(() => setDeleting(false));
				}}
			>
				<Typography.Paragraph>
					Are you sure you want to permanently delete this ticket? This action cannot be undone.
				</Typography.Paragraph>
			</Modal>
		</section>
	);
}
