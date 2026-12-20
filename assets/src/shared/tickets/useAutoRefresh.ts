import { useEffect, useRef, useState } from "react";
import { notification } from "antd";

/** A refresh quicker than this stays invisible; a slower one shows the loading state. */
const SLOW_REFRESH_MS = 600;
const FAILED_KEY = "sbay-refresh-failed";

/**
 * Polls `callback` while the tab is visible. Polling stops when the tab is
 * hidden and, on return, refreshes right away if an interval has passed.
 *
 * `callback` resolves `false` (or rejects) when the refresh failed, which shows
 * one error notification until a refresh works again. Returns `true` while a
 * refresh is taking longer than usual, so the caller can show a loading state.
 */
export function useAutoRefresh(
	enabled: boolean,
	intervalSeconds: number,
	callback: () => Promise<boolean | void> | void,
	paused = false
): boolean {
	const [slow, setSlow] = useState(false);
	const callbackRef = useRef(callback);
	const pausedRef = useRef(paused);
	callbackRef.current = callback;
	pausedRef.current = paused;

	useEffect(() => {
		if (!enabled) return;
		const delay = Math.max(5, intervalSeconds) * 1000;
		let lastRun = Date.now();
		let timer: number | null = null;
		let busy = false;
		let active = true;

		const run = () => {
			if (pausedRef.current || busy) return;
			busy = true;
			lastRun = Date.now();
			const slowTimer = window.setTimeout(() => active && setSlow(true), SLOW_REFRESH_MS);
			Promise.resolve()
				.then(() => callbackRef.current())
				.then(ok => ok !== false)
				.catch(() => false)
				.then(ok => {
					if (!active) return;
					if (ok) {
						notification.destroy(FAILED_KEY);
					} else {
						notification.error({
							key: FAILED_KEY,
							title: "Tickets could not be refreshed",
							description: "Please reload the window.",
							duration: 0,
						});
					}
				})
				.finally(() => {
					window.clearTimeout(slowTimer);
					busy = false;
					if (active) setSlow(false);
				});
		};
		const stop = () => {
			if (timer === null) return;
			window.clearInterval(timer);
			timer = null;
		};
		const start = () => {
			stop();
			timer = window.setInterval(run, delay);
		};
		const resume = () => {
			if (document.hidden) return;
			if (Date.now() - lastRun >= delay) run();
			start();
		};
		const onVisibility = () => {
			if (document.hidden) stop();
			else resume();
		};

		if (!document.hidden) start();
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("focus", resume);
		return () => {
			active = false;
			stop();
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("focus", resume);
			notification.destroy(FAILED_KEY);
		};
	}, [enabled, intervalSeconds]);

	return slow && enabled;
}
