import { useCallback, useState } from 'react';
import { portalApi } from '../../api/portal';
import { TicketWorkspace, ticketQueryString, type TicketPage, type TicketQueryParams, type WorkspaceTicket } from '../../../shared/tickets/TicketWorkspace';
import '../../../shared/tickets/workspace.scss';
import { getConfig } from '../../core/config';
import { NewTicketModal } from './NewTicketModal';

interface TicketsPageProps {
  navigate: (path: string) => void;
  /** Open the create-ticket popup on load (the /tickets/new/ link). */
  creating?: boolean;
}

export function TicketsPage({ navigate, creating = false }: TicketsPageProps) {
  const config=getConfig();
  const [open, setOpen] = useState(creating);
  const load = useCallback(async (query: TicketQueryParams): Promise<TicketPage> => {
    const response = await portalApi.tickets(ticketQueryString(query));
    return {
      items: response.data,
      page: Number(response.meta.page) || 1,
      total: Number(response.meta.total) || 0,
      totalPages: Number(response.meta.total_pages) || 1,
      showCategories: Boolean(response.meta.show_categories),
    };
  }, []);

  const close = () => {
    setOpen(false);
    if (/\/tickets\/new\/?$/.test(window.location.pathname)) navigate('/support/tickets/');
  };

  return (
    <section className="sbay-page">
      <TicketWorkspace
        mode="customer"
        load={load}
        openTicket={(ticket: WorkspaceTicket) => navigate(`/support/tickets/${ticket.id}/`)}
        createTicket={() => setOpen(true)}
        autoRefresh={{enabled:config.ticketListAutoRefreshEnabled,interval:config.ticketListAutoRefreshInterval}}
        statusLabels={config.ticketStatusLabels}
      />
      {open ? <NewTicketModal navigate={navigate} close={close} /> : null}
    </section>
  );
}
