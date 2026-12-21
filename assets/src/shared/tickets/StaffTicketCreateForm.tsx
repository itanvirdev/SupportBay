import { PlusOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Avatar, Button, Card, Flex, Form, Input, List, Modal, Select, Tag, Typography } from "antd";
import { useEffect, useMemo, useState } from "react";
import { FilePicker } from "../../react/components/FilePicker";
import { RichTextEditor } from "../editor/RichTextEditor";
import { CustomFieldInputs, type TicketCustomFieldOption } from "./CustomFieldInputs";
import { Preloader } from '../components/Preloader';

export interface CreateFormApi {
	get: <T>(path: string) => Promise<T>;
	post: <T>(path: string, body: object) => Promise<T>;
	upload: (path: string, file: File) => Promise<unknown>;
}

interface CustomerOption {
	id: number;
	name: string;
	email: string;
	avatar_url?: string;
}
interface PurchaseProvider {
	slug: string;
	name: string;
	purchase_field_label: string;
	license_required: boolean;
}
interface Options {
	customers: CustomerOption[];
	categories: Array<{ id: number; name: string }>;
	tags: Array<{ id: number; name: string; color: string | null }>;
	custom_fields: TicketCustomFieldOption[];
	purchase_providers?: PurchaseProvider[];
}
interface CustomerPurchase {
	id: number;
	provider: string;
	product_name: string | null;
	license_type: string | null;
	support_expires_at: string | null;
	support_expired: boolean;
	code_hint: string;
}

interface Props {
	api: CreateFormApi;
	close: () => void;
	created: (ticketId: number) => void;
}

const NEW_CODE = "new";
const NO_CODE = "none";
type PurchaseChoice = number | typeof NEW_CODE | typeof NO_CODE;

/** Staff "Add New Ticket" popup. Shared by the portal and wp-admin through the `api` adapter. */
export function StaffTicketCreateForm({ api, close, created }: Props) {
	const [options, setOptions] = useState<Options | null>(null);
	const [customerId, setCustomerId] = useState<number | null>(null);
	const [pickerOpen, setPickerOpen] = useState(false);
	const [userSearch, setUserSearch] = useState("");
	const [subject, setSubject] = useState("");
	const [content, setContent] = useState("");
	const [categoryId, setCategoryId] = useState<number | null>(null);
	const [tagIds, setTagIds] = useState<number[]>([]);
	const [priority, setPriority] = useState("normal");
	const [customFields, setCustomFields] = useState<Record<number, string>>({});
	const [purchases, setPurchases] = useState<CustomerPurchase[]>([]);
	const [purchaseChoice, setPurchaseChoice] = useState<PurchaseChoice>(NEW_CODE);
	const [provider, setProvider] = useState("");
	const [reference, setReference] = useState("");
	const [files, setFiles] = useState<File[]>([]);
	const [uploaded, setUploaded] = useState<number | undefined>(undefined);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		api.get<Options>("admin/tickets/create-options")
			.then(setOptions)
			.catch(reason => setError(reason instanceof Error ? reason.message : "Ticket creation options could not be loaded."));
	}, [api]);

	const providers = options?.purchase_providers ?? [];
	const customer = options?.customers.find(item => item.id === customerId) ?? null;

	// The customer's earlier purchase codes can be reused on a new ticket instead of typing them again.
	useEffect(() => {
		setPurchases([]);
		setPurchaseChoice(NEW_CODE);
		setReference("");
		if (customerId === null || providers.length === 0) return;
		api.get<{ items: CustomerPurchase[] }>(`admin/tickets/customer-purchases?customer_id=${customerId}`)
			.then(result => {
				setPurchases(result.items);
				if (result.items.length > 0) setPurchaseChoice(NO_CODE);
			})
			.catch(() => setPurchases([]));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [customerId, api, providers.length]);

	useEffect(() => {
		if (!provider && providers.length === 1) setProvider(providers[0].slug);
	}, [providers, provider]);

	const activeProvider = providers.find(item => item.slug === provider) ?? null;
	const usingNewCode = purchaseChoice === NEW_CODE;
	// Purchase codes are optional for staff; a provider is only needed when a code is typed.
	const codeMissing = providers.length > 0 && usingNewCode && reference.trim() !== "" && provider === "";

	const filteredCustomers = useMemo(() => {
		const needle = userSearch.trim().toLowerCase();
		return (options?.customers ?? []).filter(item => needle === "" || item.name.toLowerCase().includes(needle) || item.email.toLowerCase().includes(needle));
	}, [options, userSearch]);

	const canSubmit = !saving && customerId !== null && ((options?.categories.length ?? 0) === 0 || categoryId !== null) && subject.trim() !== "" && content.replace(/<[^>]*>/g, "").trim() !== "" && !codeMissing;

	const submit = async () => {
		setSaving(true);
		setError(null);
		try {
			const body: Record<string, unknown> = {
				customer_id: customerId,
				subject,
				content,
				category_id: categoryId,
				tag_ids: tagIds,
				priority,
				custom_fields: customFields,
			};
			if (providers.length > 0) {
				if (usingNewCode) {
					body.provider = provider;
					body.purchase_reference = reference.trim();
				} else if (purchaseChoice !== NO_CODE) {
					body.purchase_verification_id = purchaseChoice;
				}
			}
			const ticket = await api.post<{ id: number; opening_message_id?: number }>("admin/tickets/create-for-customer", body);
			if (files.length > 0 && ticket.opening_message_id) {
				setUploaded(0);
				for (const file of files) {
					await api.upload(`admin/tickets/${ticket.id}/messages/${ticket.opening_message_id}/attachments`, file);
					setUploaded(count => (count ?? 0) + 1);
				}
			}
			created(ticket.id);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "Ticket could not be created.");
			setUploaded(undefined);
		} finally {
			setSaving(false);
		}
	};

	return (
		<>
		{saving ? <Preloader label="Creating ticket…" /> : null}
		<Modal
			open
			title="Add New Ticket"
			width={800}
			onCancel={close}
			destroyOnHidden
			footer={
				<Flex justify="flex-end" gap={8}>
					<Button onClick={close} disabled={saving}>Cancel</Button>
					<Button type="primary" onClick={() => void submit()} loading={saving} disabled={!canSubmit}>
						Create
					</Button>
				</Flex>
			}
		>
			{!options ? (
				error ? <Alert type="error" showIcon title={error} /> : <Typography.Text type="secondary">Loading…</Typography.Text>
			) : (
				<Form layout="vertical" requiredMark>
					<Form.Item
						label={
							<Flex justify="space-between" align="center" style={{ width: "100%" }}>
								<span>Ticket User</span>
							</Flex>
						}
						required
						extra={null}
					>
						<Card size="small">
							<Flex align="center" justify="space-between" gap={12}>
								<Flex align="center" gap={12}>
									<Avatar size={40} src={customer?.avatar_url || undefined} icon={<UserOutlined />} />
									{customer ? (
										<div>
											<Typography.Text strong>{customer.name}</Typography.Text>
											<br />
											<Typography.Text type="secondary">{customer.email}</Typography.Text>
										</div>
									) : (
										<Typography.Text type="secondary">No user selected</Typography.Text>
									)}
								</Flex>
								<Button onClick={() => setPickerOpen(true)}>{customer ? "Change User" : "Select User"}</Button>
							</Flex>
						</Card>
					</Form.Item>

					<Form.Item label="Subject" required>
						<Input value={subject} onChange={event => setSubject(event.target.value)} maxLength={255} />
					</Form.Item>

					<Flex gap={16} wrap>
						{options.categories.length ? (
							<Form.Item label="Category" required style={{ flex: 1, minWidth: 220 }}>
								<Select
									value={categoryId ?? undefined}
									placeholder="-- Select Category --"
									onChange={(value: number) => {
										setCategoryId(value);
										setCustomFields({});
									}}
									options={options.categories.map(category => ({ value: category.id, label: category.name }))}
								/>
							</Form.Item>
						) : null}
						<Form.Item label="Priority" style={{ flex: 1, minWidth: 220 }}>
							<Select
								value={priority}
								onChange={setPriority}
								options={[
									{ value: "normal", label: "Normal" },
									{ value: "medium", label: "Medium" },
									{ value: "high", label: "High" },
									{ value: "urgent", label: "Urgent" },
								]}
							/>
						</Form.Item>
					</Flex>

					{options.tags.length > 0 ? (
						<Form.Item label="Tags">
							<Select
								mode="multiple"
								value={tagIds}
								placeholder="-- Select Tags --"
								onChange={(value: number[]) => setTagIds(value)}
								options={options.tags.map(tag => ({ value: tag.id, label: tag.name }))}
							/>
						</Form.Item>
					) : null}

					{providers.length > 0 ? (
						<Form.Item
							label={activeProvider?.purchase_field_label ?? "Purchase Code"}
							extra={purchases.length > 0 ? "Optional. Reuse a purchase code this customer already added on another ticket, or enter a new one." : undefined}
						>
							<Flex vertical gap={8}>
								{purchases.length > 0 ? (
									<Select
										value={purchaseChoice}
										onChange={(value: PurchaseChoice) => setPurchaseChoice(value)}
										options={[
											{ value: NO_CODE, label: <Typography.Text type="secondary">No purchase code</Typography.Text> },
											...purchases.map(purchase => ({
												value: purchase.id,
												label: (
													<Flex align="center" gap={8}>
														<span>{purchase.product_name ?? purchase.provider}</span>
														<Typography.Text type="secondary">{purchase.code_hint}</Typography.Text>
														{purchase.support_expired ? <Tag color="red" variant="filled">Support expired</Tag> : null}
													</Flex>
												),
											})),
											{ value: NEW_CODE, label: <span><PlusOutlined /> Enter a new purchase code</span> },
										]}
									/>
								) : null}
								{usingNewCode ? (
									<Flex gap={8}>
										{providers.length > 1 ? (
											<Select
												style={{ width: 200, flex: "none" }}
												value={provider || undefined}
												placeholder="Provider"
												onChange={setProvider}
												options={providers.map(item => ({ value: item.slug, label: item.name }))}
											/>
										) : null}
										<Input
											style={{ flex: 1 }}
											value={reference}
											onChange={event => setReference(event.target.value)}
											placeholder={`Enter ${(activeProvider?.purchase_field_label ?? "purchase code").toLowerCase()} (optional)`}
											autoComplete="off"
										/>
									</Flex>
								) : null}
							</Flex>
						</Form.Item>
					) : null}

					<CustomFieldInputs
						fields={options.custom_fields}
						categoryId={categoryId}
						values={customFields}
						change={(id, value) => setCustomFields(current => ({ ...current, [id]: value }))}
					/>

					<Form.Item label="Description" required>
						<RichTextEditor value={content} onChange={setContent} disabled={saving} />
					</Form.Item>

					<FilePicker files={files} onChange={setFiles} disabled={saving} uploadedCount={uploaded} />

					{error ? <Alert type="error" showIcon title={error} style={{ marginTop: 16 }} /> : null}
				</Form>
			)}

			<Modal open={pickerOpen} title="Choose User" width={560} footer={null} onCancel={() => setPickerOpen(false)} destroyOnHidden>
				<Input.Search placeholder="Search by name or email" allowClear value={userSearch} onChange={event => setUserSearch(event.target.value)} style={{ marginBottom: 12 }} />
				<List
					bordered
					style={{ maxHeight: 360, overflow: "auto" }}
					dataSource={filteredCustomers}
					locale={{ emptyText: "No users found" }}
					renderItem={item => (
						<List.Item
							key={item.id}
							style={{ cursor: "pointer" }}
							onClick={() => {
								setCustomerId(item.id);
								setPickerOpen(false);
							}}
						>
							<List.Item.Meta avatar={<Avatar src={item.avatar_url || undefined} icon={<UserOutlined />} />} title={item.name} description={item.email} />
						</List.Item>
					)}
				/>
			</Modal>
		</Modal>
		</>
	);
}
