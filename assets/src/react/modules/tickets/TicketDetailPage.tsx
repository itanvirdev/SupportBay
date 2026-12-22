import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { portalApi } from "../../api/portal";
import type { PortalTicketDetail } from "../../api/types";
import { PortalPageLoading } from "../../components/PortalPageLoading";
import { getConfig } from "../../core/config";
import { RequestState } from "../../../shared/components/RequestState";
import { useAutoRefresh } from "../../../shared/tickets/useAutoRefresh";
import {
	TicketConversation,
	type ConversationMessage,
	type ConversationTicket,
	type TicketAttachment,
	type TicketContext,
} from "../../../shared/tickets/TicketConversation";
import "../../../shared/tickets/workspace.scss";

interface TicketDetailPageProps {
	ticketId: number;
	navigate: (path: string) => void;
}

/**
 * Customer ticket page. It uses the same conversation view as staff; the customer's
 * permissions below decide which controls are shown.
 */
export function TicketDetailPage({ ticketId, navigate }: TicketDetailPageProps) {
	const config = getConfig();
	const [detail, setDetail] = useState<PortalTicketDetail | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [creationWarning] = useState<string | null>(() => {
		const key = `sbay-ticket-attachment-warning:${ticketId}`;
		const warning = window.sessionStorage.getItem(key);
		window.sessionStorage.removeItem(key);
		return warning;
	});
	const requestId = useRef(0);
	const mutationPending = useRef(false);

	const loadDetail = useCallback(
		async (background = false) => {
			const current = ++requestId.current;
			if (!background) setLoadError(null);
			try {
				const response = await portalApi.ticket(ticketId);
				if (current !== requestId.current) return;
				// A refresh keeps older messages the customer already loaded and only updates the latest ones.
				setDetail(previous => {
					if (!background || !previous) return response;
					const byId = new Map(previous.messages.map(message => [message.id, message]));
					response.messages.forEach(message => byId.set(message.id, message));
					return { ...response, messages: Array.from(byId.values()).sort((a, b) => a.id - b.id) };
				});
				return true;
			} catch (reason) {
				if (!background && current === requestId.current) {
					setLoadError(reason instanceof Error ? reason.message : "The ticket conversation could not be loaded.");
				}
				return false;
			}
		},
		[ticketId]
	);

	useEffect(() => {
		void loadDetail(false);
	}, [loadDetail]);

	const autoRefreshing = useAutoRefresh(config.ticketListAutoRefreshEnabled, config.ticketListAutoRefreshInterval, () => {
		if (!mutationPending.current) return loadDetail(true);
	});

	const view = useMemo(() => {
		if (!detail) return null;
		const { ticket, messages, verification } = detail;
		const canReply = ["open", "pending", "answered"].includes(ticket.status);
		const conversationTicket: ConversationTicket = {
			id: ticket.id,
			track_id: ticket.track_id,
			subject: ticket.subject,
			status: ticket.status,
			priority: ticket.priority,
			source: ticket.source,
			created_at: ticket.created_at,
			category_id: ticket.category_id ?? null,
		};
		const conversationMessages: ConversationMessage[] = messages.map(message => ({
			id: message.id,
			author_type: message.author_type,
			author_name: message.author_name,
			author_avatar_url: message.author_avatar_url,
			type: message.type,
			content: message.content,
			created_at: message.created_at,
		}));
		const attachments: TicketAttachment[] = messages.flatMap(message =>
			message.attachments.map(file => ({
				id: file.id,
				message_id: file.message_id,
				original_name: file.original_name,
				file_size: file.file_size,
				mime_type: file.mime_type,
			}))
		);
		const context: TicketContext = {
			customer: null,
			information: {
				agent: null,
				category: detail.information.category,
				priority: ticket.priority,
				status: ticket.status,
				source: ticket.source,
			},
			purchase: verification
				? {
						provider: verification.provider,
						reference: verification.reference || "—",
						product_id: verification.product_id,
						product_name: verification.product_name,
						license_type: verification.license_type,
						site: verification.site,
						support_expired: verification.support_expired,
						purchased_at: verification.purchased_at,
						support_expires_at: verification.support_expires_at,
						status: verification.status,
					}
				: null,
			purchase_options: detail.purchase_options
				? {
						providers: detail.purchase_options.providers,
						purchases: detail.purchase_options.purchases.map(item => ({
							id: item.id,
							provider: item.provider,
							product_name: item.product_name,
							code_hint: item.reference ?? "",
						})),
					}
				: null,
			activities: [],
			attachments,
			tags: detail.tags.map(tag => ({ id: tag.id, name: tag.name, color: tag.color })),
			custom_fields: [],
			options: { categories: [], tags: [], custom_fields: [], agents: [] },
			permissions: {
				reply: canReply,
				internal_note: false,
				assign: false,
				category: false,
				tags: false,
				custom_fields: false,
				priority: false,
				status: true,
				email: false,
				verification: false,
				delete: false,
			},
		};
		return { ticket: conversationTicket, messages: conversationMessages, context, canReply };
	}, [detail]);

	if (!detail && loadError) {
		return <RequestState title="Ticket unavailable" message={loadError} retry={() => void loadDetail(false)} />;
	}
	if (!detail || !view) return <PortalPageLoading message="Loading ticket conversation…" />;

	const guard = async <T,>(task: () => Promise<T>): Promise<T> => {
		mutationPending.current = true;
		requestId.current++;
		try {
			return await task();
		} finally {
			mutationPending.current = false;
		}
	};

	const submit = (content: string, _type: "reply" | "internal_note", files: File[], close: boolean, onUploaded?: (count: number) => void) =>
		guard(async () => {
			const message = await portalApi.reply(ticketId, content);
			let finished = 0;
			const attachments = await Promise.all(
				files.map(file =>
					portalApi.uploadAttachment(ticketId, message.id, file).then(attachment => {
						onUploaded?.(++finished);
						return attachment;
					})
				)
			);
			const ticket = close ? await portalApi.closeTicket(ticketId) : detail.ticket;
			setDetail({ ...detail, ticket, messages: [...detail.messages, { ...message, attachments }], messages_total: (detail.messages_total ?? detail.messages.length) + 1 });
		});

	const loadEarlier = async () => {
		if (!detail || detail.messages.length < 2) return;
		const older = await portalApi.ticketMessages(ticketId, detail.messages[1].id);
		setDetail(previous => {
			if (!previous) return previous;
			const byId = new Map(previous.messages.map(message => [message.id, message]));
			older.forEach(message => byId.set(message.id, message));
			return { ...previous, messages: Array.from(byId.values()).sort((a, b) => a.id - b.id) };
		});
	};

	const transition = (action: "resolve" | "close" | "reopen") =>
		guard(async () => {
			const ticket = action === "reopen" ? await portalApi.reopenTicket(ticketId) : await portalApi.closeTicket(ticketId);
			setDetail({ ...detail, ticket });
		});

	const notices: Array<{ type: "info" | "warning"; text: string }> = [];
	if (creationWarning) notices.push({ type: "warning", text: creationWarning });
	if (!view.canReply) {
		notices.push({
			type: "info",
			text: config.closedTicketReplyDisabled
				? "This ticket is closed and can no longer be replied to."
				: "This ticket is closed. Reopen it to reply.",
		});
	}

	return (
		<TicketConversation
			audience="customer"
			autoRefreshing={autoRefreshing}
			ticket={view.ticket}
			messages={view.messages}
			hiddenCount={Math.max(0, (detail.messages_total ?? detail.messages.length) - detail.messages.length)}
			loadEarlier={loadEarlier}
			context={view.context}
			statusLabels={config.ticketStatusLabels}
			back={() => navigate("/support/tickets/")}
			refresh={async () => {
				await loadDetail(true);
			}}
			submit={submit}
			transition={transition}
			download={file => portalApi.downloadAttachment(file.id)}
			previewAttachments={config.attachmentPopupPreviewEnabled}
			mutate={async () => undefined}
			addPurchase={selection =>
				guard(async () => {
					await portalApi.addPurchase(ticketId, {
						provider: selection.provider,
						purchase_reference: selection.reference,
						purchase_verification_id: selection.verificationId,
					});
					await loadDetail(true);
				})
			}
			fileUpload={{
				enabled: config.fileUploadEnabled,
				maxSizeMb: config.fileUploadMaxSizeMb,
				allowedExtensions: config.fileUploadAllowedExtensions,
			}}
			notices={notices}
			customerActions={{ close: config.customerTicketCloseEnabled, reopen: !config.closedTicketReplyDisabled }}
		/>
	);
}
