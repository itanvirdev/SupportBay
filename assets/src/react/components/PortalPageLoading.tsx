import { Preloader } from "../../shared/components/Preloader";

/**
 * Loading state for content that sits inside the portal shell: the header, footer and white card are
 * already on screen, so the spinner shows inside the card instead of covering the whole page.
 */
export function PortalPageLoading({ message = "Loading…" }: { message?: string }) {
	return (
		<section className="sbay-page sbay-page--loading">
			<Preloader compact label={message} />
		</section>
	);
}
