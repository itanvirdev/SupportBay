import { Flex, Spin, theme } from 'antd';
import { createPortal } from 'react-dom';

interface PreloaderProps {
  label?: string;
  compact?: boolean;
}

/** One size for every loading indicator in the plugin. */
export const PRELOADER_SIZE = 'default';

/** Table `loading` prop that uses the same spinner size as the Preloader. */
export const tableLoading = (spinning: boolean) => ({ spinning, size: PRELOADER_SIZE } as const);

/**
 * The one loading indicator for the whole plugin. Render it while anything loads, saves or submits.
 * Page-level use covers the screen; `compact` is the same spinner inline for panels.
 */
export function Preloader({ label = 'Loading…', compact = false }: PreloaderProps) {
  const { token } = theme.useToken();
  const indicator = { indicator: { color: token.colorPrimary } };
  if (compact) {
    return (
      <Flex justify="center" align="center" style={{ minHeight: 72 }} role="status" aria-live="polite" aria-label={label}>
        <Spin size={PRELOADER_SIZE} styles={indicator} />
      </Flex>
    );
  }
  // A dialog already dims the screen and its own button shows the progress; a second dark layer would only double it.
  if (typeof document !== 'undefined' && document.querySelector('[class*="-modal-wrap"]:not([style*="display: none"]), [class*="-drawer-open"]')) {
    return null;
  }
  // Inside wp-admin the overlay covers only the SupportBay page, never the WordPress menu and admin bar.
  const host = typeof document === 'undefined' ? null : document.querySelector('.sbay-admin-page');
  if (host) {
    return createPortal(
      <div className="sbay-preloader" role="status" aria-live="polite" aria-label={label}>
        <Spin size={PRELOADER_SIZE} styles={indicator} />
      </div>,
      host,
    );
  }
  return <Spin fullscreen size={PRELOADER_SIZE} styles={indicator} aria-label={label} />;
}
