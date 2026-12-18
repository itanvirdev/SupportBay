import { App, ConfigProvider } from "antd";
import { useMemo } from "react";
import { buildSupportBayTheme, readBrandColors } from "./theme";

interface SupportBayConfigProviderProps {
	children: React.ReactNode;
}

/**
 * Class prefix for every Ant Design component rendered by SupportBay.
 *
 * It must differ from the plugin's own `sbay-*` classes (for example `.sbay-table`,
 * `.sbay-empty` or `.sbay-badge`), and keeps SupportBay's antd styles separate from
 * other antd copies that load on the same WordPress screen.
 */
export const SUPPORTBAY_ANT_PREFIX = "sbay-ant";

/**
 * SupportBay Ant Design ConfigProvider
 * Wraps the portal and the WordPress dashboard with the same theme and prefix.
 */
export function SupportBayConfigProvider({ children }: SupportBayConfigProviderProps) {
	const theme = useMemo(() => buildSupportBayTheme(readBrandColors()), []);
	return (
		<ConfigProvider
			theme={theme}
			prefixCls={SUPPORTBAY_ANT_PREFIX}
			getPopupContainer={trigger => (trigger?.parentNode as HTMLElement | undefined) ?? document.body}
		>
			<App component={false}>{children}</App>
		</ConfigProvider>
	);
}

export default SupportBayConfigProvider;
