import type { TicketUserActions, TicketUserItem } from "./TicketUserCard";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PortalPageLoading } from "../../react/components/PortalPageLoading";
import { RequestState } from "../components/RequestState";
import type { SavedReply } from "./savedReply";
import {
	TicketConversation,
	type ConversationMessage,
	type ConversationTicket,
	type TicketAttachment,
	type TicketContext,
} from "./TicketConversation";
import { StaffTicketCreateForm } from "./StaffTicketCreateForm";
import { useAutoRefresh } from "./useAutoRefresh";
import {
	TicketWorkspace,
	ticketQueryString,
	type TicketPage,
	type TicketQueryParams,
	type WorkspaceTicket,
} from "./TicketWorkspace";
import "./workspace.scss";

const MESSAGE_PAGE = 20;

function mergeMessages(current: ConversationMessage[], incoming: ConversationMessage[]): ConversationMessage[] {
	const byId = new Map<number, ConversationMessage>();
	current.forEach(message => byId.set(message.id, message));
	incoming.forEach(message => byId.set(message.id, message));
	return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

export interface Envelope<T> {
	data: T;
	meta: Record<string, unknown>;
}

/** REST helpers supplied by the screen that hosts the workspace (front-end portal or wp-admin). */
export interface StaffTicketsApi {
	get: <T>(path: string) => Promise<T>;
	getEnvelope: <T>(path: string) => Promise<Envelope<T>>;
	post: <T>(path: string, body: object) => Promise<T>;
	postEnvelope: <T>(path: string, body: object) => Promise<Envelope<T>>;
	upload: <T>(path: string, file: File) => Promise<T>;
	download: (path: string) => Promise<Blob>;
}

/** How the host screen moves between the ticket list and a single ticket. */
export interface StaffTicketsNavigation {
	current: () => number | null;
	toTicket: (id: number) => void;
	/** Link target for a ticket, so links show their address and open in a new tab. */
	ticketUrl?: (id: number) => string;
	toList: () => void;
}

export interface StaffTicketsSettings {
	statusLabels: Record<string, string>;
	attachmentPopupPreviewEnabled: boolean;
	autoRefreshEnabled: boolean;
	autoRefreshInterval: number;
}

interface StaffDetail {
	ticket: ConversationTicket;
	messages: ConversationMessage[];
	messagesTotal: number;
	context: TicketContext;
}

interface Props {
	api: StaffTicketsApi;
	nav: StaffTicketsNavigation;
	settings: StaffTicketsSettings;
	/** Optional frame around every state (the portal adds its header here). */
	wrap?: (content: ReactNode, state: { ticketId: number | null; toList: () => void }) => ReactNode;
}

/**
 * Staff ticket list, ticket conversation and "Add New Ticket" popup.
 * The front-end portal and the wp-admin dashboard both render this component, so they
 * stay identical. What each staff member can see or do is still enforced by the REST API.
 */
export function StaffTicketsWorkspace({ api, nav, settings, wrap }: Props) {
	const [ticketId, setTicketId] = useState<number | null>(nav.current());
	const [options, setOptions] = useState<TicketContext["options"]>();
	const [detail, setDetail] = useState<StaffDetail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [creating, setCreating] = useState(false);
	const requestId = useRef(0);
	const mutationPending = useRef(false);

	// Keep the view in step with the browser's Back and Forward buttons.
	useEffect(() => {
		const onPopState = () => {
			setTicketId(nav.current());
			setDetail(null);
			setError(null);
		};
		window.addEventListener("popstate", onPopState);
		return () => window.removeEventListener("popstate", onPopState);
	}, [nav]);

	useEffect(() => {
		if (ticketId !== null) return;
		api.get<TicketContext["options"]>("admin/tickets/options")
			.then(setOptions)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Ticket filters could not be loaded."));
	}, [api, ticketId]);

	const loadDetail = useCallback(
		async (background = false) => {
			if (ticketId === null) return;
			const id = ++requestId.current;
			if (!background) {
				setError(null);
				setDetail(null);
			}
			try {
				const [ticket, latest, context] = await Promise.all([
					api.get<ConversationTicket>(`tickets/${ticketId}`),
					api.getEnvelope<ConversationMessage[]>(`tickets/${ticketId}/messages?limit=${MESSAGE_PAGE}`),
					api.get<TicketContext>(`admin/tickets/${ticketId}/context`),
				]);
				if (id !== requestId.current) return;
				const total = Number(latest.meta.total) || latest.data.length;
				// A refresh keeps older messages the agent already loaded and only updates the latest ones.
				setDetail(current => ({
					ticket,
					messages: background && current ? mergeMessages(current.messages, latest.data) : latest.data,
					messagesTotal: total,
					context,
				}));
				return true;
			} catch (reason) {
				if (!background && id === requestId.current) {
					setError(reason instanceof Error ? reason.message : "Ticket could not be loaded.");
				}
				return false;
			}
		},
		[api, ticketId]
	);

	useEffect(() => {
		void loadDetail();
	}, [loadDetail]);

	const autoRefreshing = useAutoRefresh(ticketId !== null && settings.autoRefreshEnabled, settings.autoRefreshInterval, () => {
		if (!mutationPending.current) return loadDetail(true);
	});

	const openTicket = (id: number) => {
		nav.toTicket(id);
		setTicketId(id);
		setDetail(null);
	};

	const toList = () => {
		nav.toList();
		setTicketId(null);
		setDetail(null);
		setError(null);
	};

	const loadTickets = async (query: TicketQueryParams): Promise<TicketPage> => {
		const response = await api.getEnvelope<WorkspaceTicket[]>(`tickets?${ticketQueryString(query)}`);
		return {
			items: response.data,
			page: Number(response.meta.page) || 1,
			total: Number(response.meta.total) || 0,
			totalPages: Number(response.meta.total_pages) || 1,
		};
	};

	const loadSavedReplies = () => api.get<SavedReply[]>("saved-replies?orderby=usage");
	const trackSavedReply = async (id: number) => {
		await api.post(`saved-replies/${id}/use`, {});
	};

	const submit = async (
		content: string,
		type: "reply" | "internal_note",
		files: File[],
		close: boolean,
		onUploaded?: (count: number) => void
	) => {
		if (!detail || ticketId === null) return;
		mutationPending.current = true;
		requestId.current++;
		try {
			const message = await api.post<ConversationMessage>(`tickets/${ticketId}/messages`, { content, type });
			let finished = 0;
			const uploads = await Promise.all(
				files.map(file =>
					api.upload<TicketAttachment>(`admin/tickets/${ticketId}/messages/${message.id}/attachments`, file).then(attachment => {
						onUploaded?.(++finished);
						return attachment;
					})
				)
			);
			let ticket = detail.ticket;
			if (close) ticket = await api.post<ConversationTicket>(`tickets/${ticketId}/close`, {});
			setDetail({
				...detail,
				ticket,
				messages: [...detail.messages, message],
				messagesTotal: detail.messagesTotal + 1,
				context: { ...detail.context, attachments: [...detail.context.attachments, ...uploads] },
			});
		} finally {
			mutationPending.current = false;
		}
	};

	const transition = async (action: "resolve" | "close" | "reopen") => {
		if (!detail || ticketId === null) return;
		mutationPending.current = true;
		try {
			const ticket = await api.post<ConversationTicket>(`tickets/${ticketId}/${action}`, {});
			setDetail({ ...detail, ticket });
		} finally {
			mutationPending.current = false;
		}
	};

	const mutate = async (action: string, value: unknown) => {
		if (!detail || ticketId === null) return;
		mutationPending.current = true;
		try {
			const ticket = await api.post<ConversationTicket>(`admin/tickets/${ticketId}/actions`, { action, value });
			const context = await api.get<TicketContext>(`admin/tickets/${ticketId}/context`);
			setDetail({ ...detail, ticket, context });
		} finally {
			mutationPending.current = false;
		}
	};

	const loadEarlier = async () => {
		if (!detail || ticketId === null || detail.messages.length < 2) return;
		const before = detail.messages[1].id;
		const older = await api.get<ConversationMessage[]>(`tickets/${ticketId}/messages?limit=${MESSAGE_PAGE}&before_id=${before}`);
		setDetail(current => (current ? { ...current, messages: mergeMessages(current.messages, older) } : current));
	};

	const userActions: TicketUserActions = {
		search: term => api.get<TicketUserItem[]>(`admin/tickets/customers?search=${encodeURIComponent(term)}`),
		create: values => api.post<TicketUserItem>("admin/tickets/customers", values),
		update: async (id, values) => {
			await api.post<unknown>(`admin/tickets/customers/${id}`, values);
			await loadDetail(true);
		},
		change: async customerId => {
			if (ticketId === null) return;
			await api.post<unknown>(`admin/tickets/${ticketId}/customer`, { customer_id: customerId });
			await loadDetail(true);
		},
	};

	const permDelete = async () => {
		if (!detail || ticketId === null) return;
		mutationPending.current = true;
		try {
			await api.post<void>(`admin/tickets/${ticketId}/delete`, {});
			toList();
		} finally {
			mutationPending.current = false;
		}
	};

	const bulk = async (ticketIds: number[], action: string, value: unknown) => {
		const response = await api.postEnvelope<unknown>("admin/tickets/bulk-actions", { ticket_ids: ticketIds, action, value });
		return {
			updated: Number(response.meta.updated) || 0,
			failed: Number(response.meta.failed) || 0,
		};
	};

	const frame = (content: ReactNode) => (wrap ? wrap(content, { ticketId, toList }) : content);

	if (ticketId !== null) {
		if (detail) {
			return frame(
				<section className="sbay-staff-portal">
					<TicketConversation
						ticket={detail.ticket}
						messages={detail.messages}
						context={detail.context}
						statusLabels={settings.statusLabels}
						back={toList}
						openTicket={openTicket}
						ticketUrl={nav.ticketUrl}
						autoRefreshing={autoRefreshing}
						refresh={async () => {
							await loadDetail(true);
						}}
						submit={submit}
						transition={transition}
						download={file => api.download(`admin/attachments/${file.id}/download`)}
						previewAttachments={settings.attachmentPopupPreviewEnabled}
						mutate={mutate}
						userActions={userActions}
						hiddenCount={Math.max(0, detail.messagesTotal - detail.messages.length)}
						loadEarlier={loadEarlier}
						permDelete={permDelete}
						loadSavedReplies={loadSavedReplies}
						trackSavedReply={trackSavedReply}
					/>
				</section>
			);
		}
		if (error) return frame(<RequestState title="Ticket could not be loaded" message={error} retry={() => void loadDetail()} />);
		return frame(<PortalPageLoading message="Loading ticket conversation…" />);
	}

	return frame(
		<>
			{error ? (
				<RequestState title="Ticket filters could not be loaded" message={error} retry={() => window.location.reload()} />
			) : (
				<TicketWorkspace
					mode="staff"
					load={loadTickets}
					options={options}
					bulk={bulk}
					openTicket={ticket => openTicket(ticket.id)}
					createTicket={() => setCreating(true)}
					autoRefresh={{ enabled: settings.autoRefreshEnabled, interval: settings.autoRefreshInterval }}
					statusLabels={settings.statusLabels}
				/>
			)}
			{creating ? (
				<StaffTicketCreateForm
					api={api}
					close={() => setCreating(false)}
					created={id => {
						setCreating(false);
						openTicket(id);
					}}
				/>
			) : null}
		</>
	);
}
