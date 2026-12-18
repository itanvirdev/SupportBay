import { Preloader } from "../../shared/components/Preloader";

interface PortalStateProps {
	title?: string;
	message: string;
	loading?: boolean;
}

export function PortalState({ title, message, loading }: PortalStateProps) {
	return (
		<>
			{loading ? (
				<Preloader label={message} />
			) : (
				<main className="sbay-state" role="alert">
					{title ? <h1>{title}</h1> : null}
					<p>{message}</p>
					<button type="button" onClick={() => window.location.reload()}>
						Try again
					</button>
				</main>
			)}
		</>
	);
}
