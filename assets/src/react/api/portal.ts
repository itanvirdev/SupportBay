import { apiDelete, apiDownload, apiGet, apiGetResponse, apiPost, apiPostForm, apiUpload } from './client';
import type {
  ChangePasswordInput,
  CreateTicketInput,
  CreatedPortalTicket,
  PortalCategory,
  PortalCustomField,
  PortalAccount,
  PortalAttachment,
  PortalMessage,
  PortalOverview,
  PortalProfile,
  PortalTicket,
  PortalTicketDetail,
  PortalVerification,
  PortalPurchaseProvider,
  PortalProviderConnection,
  PortalTag,
  UpdateProfileInput,
} from './types';

export const portalApi = {
  overview: () => apiGet<PortalOverview>('portal'),
  profile: () => apiGet<PortalProfile>('portal/profile'),
  updateProfile: (input: UpdateProfileInput) =>
    apiPost<PortalProfile>('portal/profile', input),
  account: () => apiGet<PortalAccount>('portal/account'),
  updateName: (firstName: string, lastName: string) =>
    apiPost<PortalAccount>('portal/account/name', { first_name: firstName, last_name: lastName }),
  uploadAvatar: (file: File) => {
    const body = new FormData();
    body.append('avatar', file);
    return apiPostForm<PortalAccount>('portal/account/avatar', body);
  },
  removeAvatar: () => apiDelete<PortalAccount>('portal/account/avatar'),
  changePassword: (input: ChangePasswordInput) =>
    apiPost<Record<string, never>>('portal/account/password', input),
  providerConnections: () =>
    apiGet<PortalProviderConnection[]>('portal/providers'),
  tickets: (query = '') => apiGetResponse<PortalTicket[]>(`portal/tickets${query ? `?${query}` : ''}`),
  createTicket: (input: CreateTicketInput) =>
    apiPost<CreatedPortalTicket>('portal/tickets', input),
  ticket: (ticketId: number) =>
    apiGet<PortalTicketDetail>(`portal/tickets/${ticketId}`),
  ticketMessages: (ticketId: number, beforeId: number) =>
    apiGet<PortalMessage[]>(`portal/tickets/${ticketId}/messages?before_id=${beforeId}`),
  addPurchase: (ticketId: number, input: { provider: string; purchase_reference?: string; purchase_verification_id?: number }) =>
    apiPost<PortalTicket>(`portal/tickets/${ticketId}/purchase`, input),
  reply: (ticketId: number, content: string) =>
    apiPost<PortalMessage>(`portal/tickets/${ticketId}/replies`, { content }),
  closeTicket: (ticketId: number) =>
    apiPost<PortalTicket>(`portal/tickets/${ticketId}/close`, {}),
  reopenTicket: (ticketId: number) =>
    apiPost<PortalTicket>(`portal/tickets/${ticketId}/reopen`, {}),
  uploadAttachment: (ticketId: number, messageId: number, file: File) =>
    apiUpload<PortalAttachment>(
      `portal/tickets/${ticketId}/messages/${messageId}/attachments`,
      file,
    ),
  downloadAttachment: (attachmentId: number) =>
    apiDownload(`portal/attachments/${attachmentId}/download`),
  categories: () => apiGet<PortalCategory[]>('portal/categories'),
  tags: () => apiGet<PortalTag[]>('portal/tags'),
  customFields: (categoryId: number | null) => apiGet<PortalCustomField[]>(
    `portal/custom-fields${categoryId ? `?category_id=${categoryId}` : ''}`,
  ),
  verifications: () =>
    apiGet<PortalVerification[]>('portal/verifications'),
  deleteVerification: (id: number) => apiDelete<{ id: number }>(`portal/verifications/${id}`),
  purchaseProviders: () =>
    apiGet<PortalPurchaseProvider[]>('portal/purchase-providers'),
};
