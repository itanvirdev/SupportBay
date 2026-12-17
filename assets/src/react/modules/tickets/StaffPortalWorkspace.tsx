import { useMemo } from "react";
import { StaffTicketsWorkspace, type StaffTicketsApi, type StaffTicketsNavigation } from "../../../shared/tickets/StaffTicketsWorkspace";
import { apiDownload, apiGet, apiGetResponse, apiPost, apiPostResponse, apiUpload } from "../../api/client";
import { PortalShell } from "../../components/PortalShell";
import { getConfig } from "../../core/config";
import { ChangePasswordPage } from "../profile/ChangePasswordPage";
import { ProfilePage } from "../profile/ProfilePage";

interface Props {
	navigate: (path: string) => void;
}

const api: StaffTicketsApi = {
	get: apiGet,
	getEnvelope: apiGetResponse,
	post: apiPost,
	postEnvelope: apiPostResponse,
	upload: apiUpload,
	download: apiDownload,
};

function currentTicketId(): number | null {
	const match = window.location.pathname.match(/\/tickets\/(\d+)\/?$/);
	return match ? Number(match[1]) : null;
}

/** Front-end staff tickets: the shared workspace inside the portal header. */
export function StaffPortalWorkspace({ navigate }: Props) {
	const config = getConfig();
	const nav = useMemo<StaffTicketsNavigation>(
		() => ({
			current: currentTicketId,
			toTicket: id => navigate(`/support/tickets/${id}/`),
			toList: () => navigate("/support/tickets/"),
		}),
		[navigate]
	);

	const shell = (content: React.ReactNode, ticketId: number | null = null, toList?: () => void) => (
		<PortalShell
			items={[
				{ key: "home", label: "Home", href: config.homeUrl },
				{ key: "tickets", label: "Tickets", href: `${config.portalUrl}tickets/`, onClick: toList },
			]}
			activeKey="tickets"
			// The tickets list already has its own account menu in the queue tabs.
			account={ticketId !== null ? { name: config.currentUserName || "Support staff", avatarUrl: config.currentUserAvatarUrl } : undefined}
		>
			{content}
		</PortalShell>
	);

	const accountPage = window.location.pathname.match(/\/(profile|change-password)\/?$/)?.[1];
	if (accountPage === "change-password") return shell(<ChangePasswordPage />);
	if (accountPage === "profile") return shell(<ProfilePage showProviders={false} />);

	return (
		<StaffTicketsWorkspace
			api={api}
			nav={nav}
			settings={{
				statusLabels: config.ticketStatusLabels,
				attachmentPopupPreviewEnabled: config.attachmentPopupPreviewEnabled,
				autoRefreshEnabled: config.ticketListAutoRefreshEnabled,
				autoRefreshInterval: config.ticketListAutoRefreshInterval,
			}}
			wrap={(content, state) => shell(content, state.ticketId, state.toList)}
		/>
	);
}
