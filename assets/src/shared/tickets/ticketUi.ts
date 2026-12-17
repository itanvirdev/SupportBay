/** API timestamps are site-local ("Y-m-d H:i:s"); convert them using the site's UTC offset. */
export const parseDate = (value: string) => {
	if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) return new Date(value);
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/);
	const offset = window.supportBayPortal?.siteUtcOffsetMinutes ?? (window as { supportBayAdmin?: { siteUtcOffsetMinutes?: number } }).supportBayAdmin?.siteUtcOffsetMinutes;
	if (!match || offset === undefined) return new Date(value.replace(" ", "T"));
	const [, y, mo, d, h, mi, s] = match;
	return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)) - offset * 60000);
};

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"} ago`;

export const relativeDate = (value: string) => {
	const seconds = Math.max(0, Math.floor((Date.now() - parseDate(value).getTime()) / 1000));
	if (seconds < 60) return "1 minute ago";
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return plural(minutes, "minute");
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return plural(hours, "hour");
	const days = Math.floor(hours / 24);
	if (days < 30) return plural(days, "day");
	const months = Math.floor(days / 30);
	if (months < 12) return plural(months, "month");
	return plural(Math.floor(days / 365), "year");
};

export const fullDate = (value: string) => {
	const date = parseDate(value);
	const day = date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
	const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
	return `${day} at ${time}`;
};

export const shortDate = (value: string | null) =>
	value ? parseDate(value).toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" }) : "—";

export const priorityColors: Record<string, string> = { medium: "blue", high: "orange", urgent: "red" };
export const priorityLabel = (priority: string) => `${priority.charAt(0).toUpperCase()}${priority.slice(1)}`;
