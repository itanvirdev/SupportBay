import type { ThemeConfig } from "antd";

/**
 * SupportBay Ant Design Theme Configuration
 *
 * Color Palette:
 * - Primary (Green): #0bbc5c - Brand colour from the SupportBay logo (toggles, focus, highlights)
 * - Button: #0a8440 - Filled buttons, white text (4.8:1 contrast)
 * - Link: #0a8440 - Primary shade for text on white (4.5:1 contrast)
 * - Accent: #c8f2da - Soft highlight
 * - Error (Red): #9c342d - Error states
 * - Background: #f2f6f3 - Page background
 * - Text: #16231f - Primary text
 * - Muted: #697770 - Secondary text
 */
const DEFAULT_PRIMARY = "#0bbc5c";

const channels = (hex: string): [number, number, number] => {
	const value = hex.replace("#", "");
	const full = value.length === 3 ? value.split("").map(char => char + char).join("") : value;
	return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16)) as [number, number, number];
};

/** Mixes `hex` with `target` (0 = hex, 1 = target) and returns a hex colour. */
const mix = (hex: string, target: string, amount: number): string => {
	const from = channels(hex);
	const to = channels(target);
	return `#${from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount).toString(16).padStart(2, "0")).join("")}`;
};

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
const cssColor = (name: string, fallback: string): string => {
	if (typeof document === "undefined") return fallback;
	const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	return HEX.test(value) ? value : fallback;
};

/** The brand colour chosen in General settings (a CSS variable set by the server), or the default green. */
export function readBrandColor(): string {
	return cssColor("--sbay-green", DEFAULT_PRIMARY);
}

/** Every colour of the chosen palette. Missing values are derived from the primary colour. */
export interface BrandColors {
	primary: string;
	hover: string;
	active: string;
	soft: string;
	/** Primary colour used for text and links on white (always readable). */
	link: string;
	/** Background of filled buttons. White text on it always has at least 4.5:1 contrast. */
	button: string;
	buttonHover: string;
	buttonActive: string;
}

export function readBrandColors(): BrandColors {
	const primary = readBrandColor();
	const link = cssColor("--sbay-link", primary);
	return {
		primary,
		hover: cssColor("--sbay-green-hover", mix(primary, "#ffffff", 0.15)),
		active: cssColor("--sbay-green-active", mix(primary, "#000000", 0.15)),
		soft: cssColor("--sbay-green-soft", mix(primary, "#ffffff", 0.9)),
		link,
		button: cssColor("--sbay-button", link),
		buttonHover: cssColor("--sbay-button-hover", mix(link, "#ffffff", 0.15)),
		buttonActive: cssColor("--sbay-button-active", mix(link, "#000000", 0.15)),
	};
}

/** Builds the Ant Design theme around the chosen palette. */
export function buildSupportBayTheme(brand: string | BrandColors = DEFAULT_PRIMARY): ThemeConfig {
	const colors: BrandColors = typeof brand === "string"
		? { primary: brand, hover: mix(brand, "#ffffff", 0.15), active: mix(brand, "#000000", 0.15), soft: mix(brand, "#ffffff", 0.9), link: brand, button: brand, buttonHover: mix(brand, "#ffffff", 0.15), buttonActive: mix(brand, "#000000", 0.15) }
		: brand;
	const [red, green, blue] = channels(colors.primary);
	return {
		...baseTheme,
		token: {
			...baseTheme.token,
			colorPrimary: colors.primary,
			colorPrimaryHover: colors.buttonHover,
			colorPrimaryActive: colors.buttonActive,
			colorSuccess: colors.link,
			colorSuccessBg: colors.soft,
			colorSuccessBorder: mix(colors.primary, "#ffffff", 0.6),
			colorLink: colors.link,
			colorLinkHover: mix(colors.link, "#ffffff", 0.2),
			colorLinkActive: mix(colors.link, "#000000", 0.2),
			controlItemBgActive: colors.soft,
			controlItemBgActiveHover: mix(colors.primary, "#ffffff", 0.84),
		},
		components: {
			...baseTheme.components,
			Button: { ...baseTheme.components?.Button, colorPrimary: colors.button, colorPrimaryHover: colors.buttonHover, colorPrimaryActive: colors.buttonActive, primaryColor: "#ffffff" },
			Input: { activeShadow: `0 0 0 2px rgba(${red}, ${green}, ${blue}, 0.15)`, activeBorderColor: colors.link, hoverBorderColor: colors.buttonHover },
			Select: { ...baseTheme.components?.Select, optionSelectedBg: colors.soft, activeBorderColor: colors.link, hoverBorderColor: colors.buttonHover },
			Switch: { colorPrimary: colors.button, colorPrimaryHover: colors.buttonHover },
			Checkbox: { colorPrimary: colors.button, colorPrimaryHover: colors.buttonHover },
			Radio: { ...baseTheme.components?.Radio, buttonSolidCheckedColor: "#ffffff", buttonSolidCheckedBg: colors.button, buttonSolidCheckedHoverBg: colors.buttonHover, buttonSolidCheckedActiveBg: colors.buttonActive },
			Menu: { ...baseTheme.components?.Menu, horizontalItemSelectedColor: colors.link, horizontalItemHoverColor: colors.link, itemHoverColor: colors.link, itemSelectedColor: colors.link, itemSelectedBg: colors.soft },
			Tabs: { ...baseTheme.components?.Tabs, inkBarColor: colors.link, itemSelectedColor: colors.link, itemHoverColor: colors.link, itemActiveColor: colors.link },
		},
	};
}

const baseTheme: ThemeConfig = {
	token: {
		// Brand colors
		colorPrimary: "#0bbc5c",
		colorSuccess: "#0a8440",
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
		controlItemBgActive: "#e7f8ef",
		controlItemBgActiveHover: "#d4f2e2",

		// Link
		colorLink: "#0a8440",
		colorLinkHover: "#2f9a64",
		colorLinkActive: "#086a33",

		// Box Shadow
		// boxShadow: "0 2px 0 rgba(0,0,0,0.02)",
		// boxShadowSecondary: "0 4px 16px rgba(22, 35, 31, 0.12)",
	},
	components: {
		Button: {
			colorBorder: "#d9d9d9",
			colorText: "rgba(0,0,0,0.88)",
			primaryShadow: "0 2px 0 rgba(0,0,0,0.02)",
			primaryColor: "#ffffff",
		},
		Input: {
			activeShadow: "0 0 0 2px rgba(11, 188, 92, 0.15)",
		},
		Card: {
			borderRadius: 8,
			colorBorder: "#f0f0f0",
		},
		Select: {
			optionSelectedBg: "#e7f8ef",
			optionSelectedColor: "rgba(0,0,0,0.88)",
			optionSelectedFontWeight: 600,
			optionActiveBg: "#f5f5f5",
		},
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

/** Default (emerald) theme, kept for code that does not read the settings. */
export const supportBayTheme: ThemeConfig = buildSupportBayTheme();

export default supportBayTheme;
