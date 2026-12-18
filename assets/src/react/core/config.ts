export interface SupportBayConfig {
  restUrl: string;
  restNonce: string;
  portalUrl: string;
  logoutUrl: string;
  siteName: string;
  pageTitle: string;
  portalLogoUrl: string;
  homeUrl: string;
  footerCopyrightText: string;
  removePoweredByBranding: boolean;
  wordpressAuthEnabled: boolean;
  wordpressLoginUrl: string;
  wordpressRegistrationUrl: string;
  wordpressProfileEnabled: boolean;
  wordpressProfileUrl: string;
  ticketListAutoRefreshEnabled: boolean;
  ticketListAutoRefreshInterval: number;
  customerTicketCloseEnabled: boolean;
  closedTicketReplyDisabled: boolean;
  fileUploadEnabled: boolean;
  fileUploadMaxSizeMb: number;
  fileUploadAllowedExtensions: string[];
  attachmentPopupPreviewEnabled: boolean;
  ticketStatusLabels: Record<string,string>;
  resetPasswordUrl: string;
  registrationEnabled: boolean;
  guestTicketCreationEnabled: boolean;
  recaptchaSiteKey: string;
  recaptchaLoginEnabled: boolean;
  recaptchaRegistrationEnabled: boolean;
  recaptchaGuestTicketEnabled: boolean;
  purchaseProviderFieldLabel: string;
  oauthLoginProviders: Array<{slug:string;name:string;url:string}>;
  availabilityNotices: Array<{type:'weekend'|'holiday';message:string}>;
  authenticated: boolean;
  currentUserName: string;
  currentUserAvatarUrl: string;
  /** Site timezone offset from UTC in minutes; API timestamps are in site time. */
  siteUtcOffsetMinutes?: number;
  staffDashboardUrl: string;
  staffDashboardAccess: boolean;
}

declare global {
  interface Window {
    supportBayPortal?: SupportBayConfig;
  }
}

export function getConfig(): SupportBayConfig {
  if (!window.supportBayPortal) {
    throw new Error('SupportBay portal configuration is unavailable.');
  }

  return window.supportBayPortal;
}
