import { Flex, Spin, theme } from 'antd';

interface PreloaderProps {
  label?: string;
  compact?: boolean;
}

/**
 * The one loading indicator for the whole plugin. Page-level loads use the same full-screen
 * Ant Design spinner as the tickets screens; `compact` is an inline spinner for panels.
 */
export function Preloader({ label = 'Loading…', compact = false }: PreloaderProps) {
  const { token } = theme.useToken();
  const indicator = { indicator: { color: token.colorPrimary } };
  if (compact) {
    return (
      <Flex justify="center" align="center" style={{ minHeight: 72 }} role="status" aria-live="polite" aria-label={label}>
        <Spin styles={indicator} />
      </Flex>
    );
  }
  return <Spin fullscreen styles={indicator} aria-label={label} />;
}
