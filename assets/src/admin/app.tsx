import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { adminDownload, adminGet, adminPost, adminUpload } from './api';
import { getAdminConfig } from './config';
import './styles.scss';
import { StaffTicketsWorkspace, type StaffTicketsApi, type StaffTicketsNavigation } from '../shared/tickets/StaffTicketsWorkspace';
import { Preloader } from '../shared/components/Preloader';
import { SupportBayConfigProvider } from '../react/core/ConfigProvider';

const ReportsWorkspace = lazy(() => import('./ReportsWorkspace').then((module) => ({ default: module.ReportsWorkspace })));
const SettingsWorkspace = lazy(() => import('./SettingsWorkspace').then((module) => ({ default: module.SettingsWorkspace })));

const api: StaffTicketsApi = {
  get: async <T,>(path: string) => (await adminGet<T>(path)).data,
  getEnvelope: async <T,>(path: string) => adminGet<T>(path),
  post: async <T,>(path: string, body: object) => (await adminPost<T>(path, body)).data,
  postEnvelope: async <T,>(path: string, body: object) => adminPost<T>(path, body),
  upload: async <T,>(path: string, file: File) => (await adminUpload<T>(path, file)).data,
  download: adminDownload,
};

const sectionContent = {
  tickets: {
    eyebrow: 'Ticket workspace',
    title: 'Support Tickets',
    description: 'Review, filter, and manage customer conversations from one workspace.',
  },
  reports: {
    eyebrow: 'Support performance',
    title: 'Reports',
    description: 'Reporting filters, summaries, tables, and charts will live in this workspace.',
  },
  settings: {
    eyebrow: 'SupportBay configuration',
    title: 'Settings',
    description: 'Configure ticket behavior, access, notifications, providers, and integrations here.',
  },
} as const;

function AdminApp() {
  const config = getAdminConfig();
  const content = sectionContent[config.section];
  const nav: StaffTicketsNavigation = {
    current: () => Number(new URLSearchParams(window.location.search).get('ticket')) || null,
    toTicket: (id) => { window.location.href = `${config.adminUrl}&ticket=${id}`; },
    toList: () => { window.location.href = config.adminUrl; },
  };

  return (
    <main className={`sbay-admin-main sbay-admin-main--${config.section}`}>
      {config.section !== 'tickets' ? (
        <>
          <header className="sbay-admin-workspace-header">
            <div><small>{content.eyebrow}</small><h1>{content.title}</h1></div>
            <span>{config.userName || 'Administrator'}</span>
          </header>
          <p className="sbay-admin-intro">{content.description}</p>
        </>
      ) : null}

      {config.section === 'tickets' ? (
        <StaffTicketsWorkspace
          api={api}
          nav={nav}
          settings={{
            statusLabels: config.ticketStatusLabels,
            attachmentPopupPreviewEnabled: config.attachmentPopupPreviewEnabled,
            autoRefreshEnabled: config.ticketListAutoRefreshEnabled,
            autoRefreshInterval: config.ticketListAutoRefreshInterval,
            needReplyFilterEnabled: config.needReplyFilterEnabled,
          }}
        />
      ) : null}

      {config.section === 'reports' ? (
        <Suspense fallback={<Preloader label="Loading reports workspace…" />}><ReportsWorkspace /></Suspense>
      ) : null}

      {config.section === 'settings' ? (
        <Suspense fallback={<Preloader label="Loading settings workspace…" />}><SettingsWorkspace /></Suspense>
      ) : null}
    </main>
  );
}

const root = document.getElementById('supportbay-admin-app');

if (root) {
  createRoot(root).render(<StrictMode><SupportBayConfigProvider><AdminApp /></SupportBayConfigProvider></StrictMode>);
}
