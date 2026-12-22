import { Alert, Button, Flex, Form, Input, Modal, Select, Typography } from "antd";
import { useMemo, useState } from "react";
import { Preloader } from "../components/Preloader";

export interface PurchaseProviderOption {
	slug: string;
	name: string;
	purchase_field_label: string;
}

export interface SavedPurchaseOption {
	id: number;
	provider: string;
	product_name: string | null;
	code_hint: string;
}

export interface PurchaseSelection {
	provider: string;
	/** A purchase the customer already connected. */
	verificationId?: number;
	/** A newly typed purchase code. */
	reference?: string;
}

interface Props {
	providers: PurchaseProviderOption[];
	purchases: SavedPurchaseOption[];
	submit: (selection: PurchaseSelection) => Promise<void>;
	close: () => void;
}

const NEW_CODE = 0;

/** Add a purchase code to a ticket: pick one already connected to the customer, or type a new one. */
export function PurchaseCodeModal({ providers, purchases, submit, close }: Props) {
	const [provider, setProvider] = useState(providers.length === 1 ? providers[0].slug : "");
	const [choice, setChoice] = useState<number>(NEW_CODE);
	const [reference, setReference] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const activeProvider = providers.find(item => item.slug === provider);
	const saved = useMemo(() => purchases.filter(item => item.provider === provider), [purchases, provider]);
	const usingNewCode = choice === NEW_CODE || saved.length === 0;
	const canSave = provider !== "" && (usingNewCode ? reference.trim() !== "" : choice > 0);

	const save = async () => {
		setSaving(true);
		setError(null);
		try {
			await submit(usingNewCode ? { provider, reference: reference.trim() } : { provider, verificationId: choice });
			close();
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "The purchase code could not be saved.");
			setSaving(false);
		}
	};

	return (
		<>
			{saving ? <Preloader label="Saving…" /> : null}
			<Modal open title="Edit Additional Data" footer={null} onCancel={saving ? undefined : close} destroyOnHidden width={520}>
				{error ? <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} /> : null}
				<Form layout="vertical">
					{providers.length > 1 ? (
						<Form.Item label="Provider" required>
							<Select
								value={provider || undefined}
								placeholder="-- Select Provider --"
								onChange={(value: string) => {
									setProvider(value);
									setChoice(NEW_CODE);
									setReference("");
								}}
								options={providers.map(item => ({ value: item.slug, label: item.name }))}
							/>
						</Form.Item>
					) : null}
					{saved.length > 0 ? (
						<Form.Item label="Purchase" extra="Use an item already connected to this account, or enter a different code.">
							<Select
								value={choice}
								onChange={(value: number) => setChoice(value)}
								options={[
									...saved.map(item => ({
										value: item.id,
										label: (
											<Flex justify="space-between" gap={8}>
												<span>{item.product_name ?? activeProvider?.name ?? item.provider}</span>
												<Typography.Text type="secondary">{item.code_hint}</Typography.Text>
											</Flex>
										),
									})),
									{ value: NEW_CODE, label: "Use a different code" },
								]}
							/>
						</Form.Item>
					) : null}
					{usingNewCode ? (
						<Form.Item label={activeProvider?.purchase_field_label ?? "Purchase Code"} required>
							<Input
								value={reference}
								onChange={event => setReference(event.target.value)}
								placeholder="Enter your purchase code"
								autoComplete="off"
								disabled={provider === ""}
							/>
						</Form.Item>
					) : null}
					<Flex gap={8}>
						<Button type="primary" onClick={() => void save()} loading={saving} disabled={!canSave || saving}>
							Save Changes
						</Button>
						<Button onClick={close} disabled={saving}>
							Cancel
						</Button>
					</Flex>
				</Form>
			</Modal>
		</>
	);
}
