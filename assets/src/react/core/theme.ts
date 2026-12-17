import type { ThemeConfig } from "antd";

/**
 * SupportBay Ant Design Theme Configuration
 *
 * Color Palette:
 * - Primary (Green): #216e52 - Brand color, buttons, links
 * - Success (Lime): #dff369 - Accent highlights
 * - Error (Red): #9c342d - Error states
 * - Background: #f2f6f3 - Page background
 * - Text: #16231f - Primary text
 * - Muted: #697770 - Secondary text
 */
export const supportBayTheme: ThemeConfig = {
	token: {
		// Brand colors
		colorPrimary: "#216e52",
		// colorSuccess: "#67c23a",
		// colorWarning: "#e6a23c",
		// colorError: "#9c342d",
		// colorInfo: "#1890ff",

		// Typography
		fontFamily:
			"-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji'",
		fontSize: 14,
		fontSizeHeading1: 38,
		fontSizeHeading2: 30,
		fontSizeHeading3: 24,
		fontSizeHeading4: 20,
		fontSizeHeading5: 16,

		// Border radius
		// borderRadius: 6,
		// borderRadiusLG: 8,
		// borderRadiusSM: 4,

		// Colors
		colorBgContainer: "#ffffff",
		colorBgMask: "rgba(0, 0, 0, 0.45)",
		// WordPress admin bar and menu sit near z-index 99999; popups must open above them.
		zIndexPopupBase: 100000,
		// colorBgLayout: "#f2f6f3",
		// colorBgElevated: "#ffffff",
		colorBorder: "#dfe7e2",
		// colorBorderSecondary: "#e5e9e7",
		colorText: "rgba(0, 0, 0, 0.75)",
		colorTextHeading: "rgba(0,0,0,0.88)",
		// colorTextSecondary: "#697770",
		// colorTextTertiary: "#8a9992",
		// colorTextQuaternary: "#b3bdb7",

		// List item states (Select options, menus)
		controlItemBgHover: "#f5f5f5",
		controlItemBgActive: "#e8f5ee",
		controlItemBgActiveHover: "#dcefe5",

		// Link
		colorLink: "#216e52",
		colorLinkHover: "#2f8f6b",
		colorLinkActive: "#1a5840",

		// Box Shadow
		// boxShadow: "0 2px 0 rgba(0,0,0,0.02)",
		// boxShadowSecondary: "0 4px 16px rgba(22, 35, 31, 0.12)",
	},
	components: {
		Button: {
			colorBorder: "#d9d9d9",
			colorText: "rgba(0,0,0,0.88)",
			primaryShadow: "0 2px 0 rgba(0,0,0,0.02)",
		},
		Input: {
			activeShadow: "0 0 0 2px rgba(33, 110, 82, 0.1)",
		},
		Card: {
			borderRadius: 8,
			colorBorder: "#f0f0f0",
		},
		Select: {
			optionSelectedBg: "#e8f5ee",
			optionSelectedColor: "rgba(0,0,0,0.88)",
			optionSelectedFontWeight: 600,
			optionActiveBg: "#f5f5f5",
		},
		// Table: {
		// 	borderRadius: 8,
		// },
		// Modal: {
		// 	borderRadiusLG: 8,
		// },
		Layout: {
			bodyBg: "transparent",
			headerBg: "#ffffff",
			headerHeight: 64,
			headerPadding: 0,
		},
		Menu: {
			itemColor: "rgba(0,0,0,0.88)",
			horizontalLineHeight: "62px",
			activeBarBorderWidth: 0,
		},
		Tabs: {
			itemColor: "rgba(0,0,0,0.88)",
			fontWeightStrong: 500,
		},
	},
};

export default supportBayTheme;
