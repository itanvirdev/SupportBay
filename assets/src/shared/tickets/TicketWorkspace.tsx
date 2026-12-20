import { ClearOutlined } from "@ant-design/icons";
import type { SelectProps } from "antd";
import { Alert, Badge, Button, Card, Divider, Flex, Input, Radio, Select, Skeleton, Space, Switch, Table, Tooltip, Typography } from "antd";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RequestState } from "../components/RequestState";
import { TicketQueueTabs } from "./workspace/TicketQueueTabs";
import { ticketColumns } from "./workspace/TicketRow";
import type { TicketPage, TicketQueryParams, TicketWorkspaceOptions, WorkspaceTicket } from "./workspace/types";
import { useAutoRefresh } from "./useAutoRefresh";
import { Preloader, tableLoading } from '../components/Preloader';
export type { TicketPage, TicketQueryParams, WorkspaceTicket } from "./workspace/types";

interface TicketWorkspaceProps {
	mode: "staff" | "customer";
	load: (query: TicketQueryParams) => Promise<TicketPage>;
	openTicket: (ticket: WorkspaceTicket) => void;
	createTicket?: () => void;
	options?: TicketWorkspaceOptions;
	bulk?: (ticketIds: number[], action: string, value: unknown) => Promise<{ updated: number; failed: number }>;
	autoRefresh?: { enabled: boolean; interval: number };
	statusLabels?: Record<string, string>;
}

export function ticketQueryString(query: TicketQueryParams): string {
	return new URLSearchParams({
		page: String(query.page),
		per_page: String(query.perPage),
		search: query.search,
		status: query.status,
		state: query.state,
		priority: query.priority,
		assignment: query.assignment,
		agent_id: query.agentId,
		category_id: query.categoryId,
		tag_ids: query.tagId,
		custom_field_id: query.customFieldId,
		custom_field_value: query.customFieldValue,
		need_reply: String(query.needReply),
		orderby: query.orderby,
		order: query.order,
	}).toString();
}

const defaults: TicketQueryParams = {
	page: 1,
	perPage: 20,
	search: "",
	status: "",
	state: "active",
	priority: "",
	assignment: "",
	agentId: "",
	categoryId: "",
	tagId: "",
	customFieldId: "",
	customFieldValue: "",
	needReply: false,
	orderby: "last_reply_at",
	order: "desc",
};

export function TicketWorkspace({
	mode,
	load,
	openTicket,
	createTicket,
	options,
	bulk,
	autoRefresh,
	statusLabels = {},
}: TicketWorkspaceProps) {
	const [query, setQuery] = useState(defaults);
	const [draftSearch, setDraftSearch] = useState("");
	const [result, setResult] = useState<TicketPage | null>(null);
	const [selected, setSelected] = useState<number[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [bulkNotice, setBulkNotice] = useState<string | null>(null);
	const [refresh, setRefresh] = useState(0);
	const [bulkAction, setBulkAction] = useState("");
	const [bulkCustomFieldValue, setBulkCustomFieldValue] = useState("");
	const [bulkTagIds, setBulkTagIds] = useState<number[]>([]);
	const [bulkPending, setBulkPending] = useState(false);
	const [loading, setLoading] = useState(true);
	const requestId = useRef(0);
	const workspaceRef = useRef<HTMLElement | null>(null);
	const filterCustomFields = useMemo(
		() =>
			options?.custom_fields.filter(
				field =>
					!query.categoryId || field.category_ids.length === 0 || field.category_ids.includes(Number(query.categoryId))
			) ?? [],
		[options, query.categoryId]
	);
	const selectedCustomField = options?.custom_fields.find(field => field.id === Number(query.customFieldId));
	const bulkCustomFieldId = bulkAction.startsWith("custom_field:") ? Number(bulkAction.split(":")[1]) : 0;
	const bulkCustomField = options?.custom_fields.find(field => field.id === bulkCustomFieldId);
	const showCategories = mode === "staff" ? (options?.categories.length ?? 0) > 0 : Boolean(result?.showCategories);
	const showTags = mode === "staff" && (options?.tags.length ?? 0) > 0;
	const showCustomFields = mode === "staff" && (options?.custom_fields.length ?? 0) > 0;

	const update = (changes: Partial<TicketQueryParams>) =>
		setQuery(current => ({ ...current, ...changes, page: changes.page ?? 1 }));
	const toggleNeedReply = () =>
		setQuery(current => {
			const enabled = !current.needReply;
			return {
				...current,
				needReply: enabled,
				// Longest-waiting ticket first while filtering; back to newest first afterwards.
				orderby: "last_reply_at",
				order: enabled ? "asc" : "desc",
				page: 1,
			};
		});
	const reload = useCallback(
		(background = false) => {
			const currentRequest = ++requestId.current;
			if (!background) setLoading(true);
			if (!background) setError(null);
			// Resolves false when the load failed; a background failure is reported by the auto-refresh notification.
			return load(query)
				.then(response => {
					if (currentRequest === requestId.current) setResult(response);
					return true;
				})
				.catch((reason: unknown) => {
					if (currentRequest === requestId.current && !background)
						setError(reason instanceof Error ? reason.message : "Tickets could not be loaded.");
					return false;
				})
				.finally(() => {
					if (!background && currentRequest === requestId.current) setLoading(false);
				});
		},
		[load, query]
	);

	useEffect(() => {
		reload(false);
	}, [reload, refresh]);
	const autoRefreshing = useAutoRefresh(!!autoRefresh?.enabled, autoRefresh?.interval ?? 0, () => reload(true), bulkPending || selected.length > 0);
	useEffect(() => {
		setSelected([]);
	}, [result]);

	const applyBulkAction = async () => {
		if (!bulk || !selected.length || !bulkAction) return;
		const [action, value = ""] = bulkAction.split(":");
		const payload = action === "custom_field" ? { field_id: Number(value), value: bulkCustomFieldValue } : value;
		setBulkPending(true);
		setError(null);
		setBulkNotice(null);
		try {
			const outcomes =
				action === "tags_add"
					? await Promise.all(bulkTagIds.map(tagId => bulk(selected, "tag_add", tagId)))
					: [await bulk(selected, action, payload)];
			const outcome = outcomes.reduce(
				(total, current) => ({
					updated: Math.max(total.updated, current.updated),
					failed: total.failed + current.failed,
				}),
				{ updated: 0, failed: 0 }
			);
			setBulkNotice(
				`Bulk action updated ${outcome.updated} ticket${outcome.updated === 1 ? "" : "s"}${outcome.failed ? `; ${outcome.failed} failed` : "."}`
			);
			setSelected([]);
			setBulkAction("");
			setBulkCustomFieldValue("");
			setBulkTagIds([]);
			setRefresh(current => current + 1);
		} catch (reason: unknown) {
			setError(reason instanceof Error ? reason.message : "Bulk ticket action failed.");
		} finally {
			setBulkPending(false);
		}
	};
	const hasFilters = Boolean(
		query.search ||
			query.priority ||
			query.status ||
			query.assignment ||
			query.agentId ||
			query.categoryId ||
			query.tagId ||
			query.customFieldId ||
			query.needReply
	);
	const filtersPristine =
		query.search === "" &&
		query.priority === "" &&
		query.status === "" &&
		query.state === "active" &&
		query.assignment === "" &&
		query.agentId === "" &&
		query.categoryId === "" &&
		query.tagId === "" &&
		query.customFieldId === "" &&
		!query.needReply;
	const resetFilters = () => {
		setDraftSearch("");
		setQuery(defaults);
	};
	const first = result && result.total ? (result.page - 1) * query.perPage + 1 : 0;
	const last = result ? Math.min(result.page * query.perPage, result.total) : 0;

	const tagOptions: SelectProps["options"] = (options?.tags ?? []).map(tag => ({
		value: tag.id,
		label: (
			<Space size={6}>
				<span className="sbay-tag-dot" style={{ background: tag.color ?? "#a7b2ac" }} />
				{tag.name}
			</Space>
		),
		title: tag.name,
	}));
	const optionList = (items: Array<{ id: number; name: string }> | undefined, first: SelectProps["options"] = []) => [
		...first,
		...(items ?? []).map(item => ({ value: String(item.id), label: item.name })),
	];
	const valueControl = (
		field: typeof selectedCustomField,
		value: string,
		change: (value: string) => void,
		emptyLabel: string,
		checkedLabel: [string, string]
	) => {
		if (field?.type === "select")
			return (
				<Select
					aria-label="Custom field value"
					style={{ minWidth: 160 }}
					value={value}
					onChange={change}
					options={[{ value: "", label: emptyLabel }, ...field.options.map(option => ({ value: option, label: option }))]}
				/>
			);
		if (field?.type === "checkbox")
			return (
				<Select
					aria-label="Custom field value"
					style={{ minWidth: 160 }}
					value={value}
					onChange={change}
					options={[
						{ value: "", label: emptyLabel },
						{ value: "1", label: checkedLabel[0] },
						{ value: "0", label: checkedLabel[1] },
					]}
				/>
			);
		return field ? (
			<Input
				aria-label="Custom field value"
				style={{ width: 200 }}
				type={["number", "date", "email", "url"].includes(field.type) ? field.type : "text"}
				value={value}
				onChange={event => change(event.target.value)}
				placeholder={emptyLabel === "Any Value" ? "Exact custom field value" : "Leave empty to clear"}
				allowClear
			/>
		) : null;
	};

	const bulkOptions: SelectProps["options"] = [
		{
			label: "Assignment",
			options: [
				{ value: "assignment:me", label: "Assign to Me" },
				{ value: "assignment:0", label: "Unassign" },
				...(options?.agents ?? []).map(agent => ({ value: `assignment:${agent.id}`, label: `Assign to ${agent.name}` })),
			],
		},
		...(showCategories
			? [
					{
						label: "Category",
						options: [
							{ value: "category:0", label: "Clear Category" },
							...(options?.categories ?? []).map(category => ({
								value: `category:${category.id}`,
								label: `Category: ${category.name}`,
							})),
						],
					},
				]
			: []),
		...(showTags
			? [
					{
						label: "Tags",
						options: [
							{ value: "tags_add", label: "Add Tags…" },
							...(options?.tags ?? []).map(tag => ({ value: `tag_remove:${tag.id}`, label: `Remove tag: ${tag.name}` })),
						],
					},
				]
			: []),
		...(showCustomFields
			? [
					{
						label: "Custom Fields",
						options: (options?.custom_fields ?? []).map(field => ({
							value: `custom_field:${field.id}`,
							label: `Set field: ${field.name}`,
						})),
					},
				]
			: []),
		{
			label: "Priority",
			options: ["normal", "medium", "high", "urgent"].map(priority => ({
				value: `priority:${priority}`,
				label: `Priority: ${priority.charAt(0).toUpperCase()}${priority.slice(1)}`,
			})),
		},
		{
			label: "State",
			options: [
				{ value: "state:trash", label: "Move to Trash" },
				{ value: "state:active", label: "Restore" },
			],
		},
	];

	let currentRadioValue = "all";
	if (query.status === "closed") currentRadioValue = "closed";
	else if (query.state === "active" && !query.status) currentRadioValue = "active";
	else if (query.state === "inactive" && !query.status) currentRadioValue = "inactive";
	const handleRadioChange = (value: string) => {
		if (value === "active") update({ state: "active", status: "" });
		else if (value === "inactive") update({ state: "inactive", status: "" });
		else if (value === "closed") update({ state: "", status: "closed" });
		else update({ state: "", status: "" });
	};
	const showNeedReplySwitch =
		mode === "staff" && (currentRadioValue === "active" || currentRadioValue === "all");

	const columns = useMemo(
		() => ticketColumns({ mode, open: openTicket, showCategories, statusLabels }),
		[mode, openTicket, showCategories, statusLabels]
	);
	const emptyNode = autoRefreshing ? (
		<Skeleton active title={false} paragraph={{ rows: 8 }} className="sbay-refresh-skeleton" />
	) : loading ? (
		<span />
	) : error && !result ? (
		<RequestState compact title="Tickets could not be loaded" message={error} retry={() => reload(false)} />
	) : (
		<RequestState
			compact
			title={hasFilters ? "No matching tickets" : "No tickets yet"}
			message={
				hasFilters
					? "Adjust or reset the filters to see other conversations."
					: mode === "customer"
						? "Your support conversations will appear here after you create a ticket."
						: "New customer conversations will appear here."
			}
			action={hasFilters ? resetFilters : createTicket}
			actionLabel={hasFilters ? "Reset filters" : createTicket ? "Create ticket" : undefined}
		/>
	);

	return (
		<section ref={workspaceRef} className={`sbay-ticket-workspace sbay-ticket-workspace--${mode}`}>
			<TicketQueueTabs
				mode={mode}
				query={query}
				update={update}
				refresh={() => setRefresh(value => value + 1)}
				createTicket={createTicket}
			/>

			<Card size="small" className="sbay-ticket-filters">
				<Flex align="center" gap={8} wrap>
					<Radio.Group
						value={currentRadioValue}
						onChange={event => handleRadioChange(event.target.value)}
						buttonStyle="solid"
						options={[
							{ value: "active", label: "Active" },
							{ value: "inactive", label: "Inactive" },
							{ value: "closed", label: statusLabels?.closed ?? "Closed" },
							{ value: "all", label: "All" },
						]}
						optionType="button"
					/>
					{showNeedReplySwitch ? (
						<Space size="small" className="sbay-filter-need-reply">
							<Switch size="small" checked={query.needReply} onChange={toggleNeedReply} aria-label="Need Reply" />
							<Typography.Text onClick={toggleNeedReply} style={{ cursor: "pointer", userSelect: "none" }}>
								Need Reply
							</Typography.Text>
						</Space>
					) : null}
					<Input.Search
						className="sbay-filter-search"
						style={{ marginLeft: "auto", width: 260, maxWidth: "100%" }}
						placeholder="Search keyword"
						aria-label="Search tickets"
						value={draftSearch}
						onChange={event => setDraftSearch(event.target.value)}
						enterButton
						allowClear
						onSearch={value => {
							setDraftSearch(value);
							update({ search: value.trim() });
						}}
						onClear={() => {
							setDraftSearch("");
							update({ search: "" });
						}}
					/>
				</Flex>
				<Divider style={{ margin: "12px 0" }} />
				<Flex gap={8} wrap align="center">
					{showCategories ? (
						<Select
							aria-label="Category"
							style={{ minWidth: 160 }}
							value={query.categoryId}
							onChange={value => update({ categoryId: value, customFieldId: "", customFieldValue: "" })}
							options={optionList(options?.categories, [
								{ value: "", label: "All Categories" },
								{ value: "uncategorized", label: "Uncategorized" },
							])}
						/>
					) : null}
					{showTags ? (
						<Select
							mode="multiple"
							aria-label="Tag Filter"
							style={{ minWidth: 180 }}
							maxTagCount="responsive"
							placeholder="All Tags"
							value={query.tagId ? query.tagId.split(",").map(Number).filter(Boolean) : []}
							onChange={(ids: number[]) => update({ tagId: ids.join(",") })}
							options={tagOptions}
							optionFilterProp="title"
						/>
					) : null}
					{showCustomFields ? (
						<Select
							aria-label="Custom field"
							style={{ minWidth: 170 }}
							value={query.customFieldId}
							onChange={value => update({ customFieldId: value, customFieldValue: "" })}
							options={optionList(
								filterCustomFields.map(field => ({ id: field.id, name: field.name })),
								[{ value: "", label: "All Custom Fields" }]
							)}
						/>
					) : null}
					{mode === "staff" && query.customFieldId
						? valueControl(
								selectedCustomField,
								query.customFieldValue,
								value => update({ customFieldValue: value }),
								"Any Value",
								["Checked", "Not Checked"]
							)
						: null}
					{mode === "staff" && query.assignment !== "mine" ? (
						<Select
							aria-label="Agent"
							style={{ minWidth: 150 }}
							value={query.agentId}
							onChange={value => update({ agentId: value, assignment: "" })}
							options={optionList(options?.agents, [{ value: "", label: "All Agents" }])}
						/>
					) : null}
					{mode === "staff" ? (
					<Select
						aria-label="Priority"
						style={{ minWidth: 150 }}
						value={query.priority}
						onChange={value => update({ priority: value })}
						options={[
							{ value: "", label: "All Priorities" },
							{ value: "normal", label: "Normal" },
							{ value: "medium", label: "Medium" },
							{ value: "high", label: "High" },
							{ value: "urgent", label: "Urgent" },
						]}
					/>
					) : null}
					<Select
						aria-label="Sort tickets"
						style={{ minWidth: 260 }}
						value={`${query.orderby}:${query.order}`}
						onChange={value => {
							const [orderby, order] = value.split(":");
							update({ orderby, order });
						}}
						options={[
							{ value: "last_reply_at:desc", label: "Sort: Reply Date (Newest First)" },
							{ value: "last_reply_at:asc", label: "Sort: Reply Date (Oldest First)" },
							{ value: "created_at:desc", label: "Sort: Opening Date (Newest First)" },
							{ value: "created_at:asc", label: "Sort: Opening Date (Oldest First)" },
						]}
					/>
					<Flex align="center" gap={8} style={{ marginLeft: "auto" }}>
						<Tooltip title="Total tickets">
							<Badge count={result?.total ?? 0} showZero overflowCount={999999} color="#8c8c8c" />
						</Tooltip>
						<Button danger={!filtersPristine} icon={<ClearOutlined />} disabled={filtersPristine} onClick={resetFilters}>
							Reset Filters
						</Button>
					</Flex>
				</Flex>
			</Card>

			{bulkNotice ? (
				<Alert type="success" showIcon closable title={bulkNotice} onClose={() => setBulkNotice(null)} className="sbay-ticket-alert" />
			) : null}
			{error && result ? <Alert type="error" showIcon title={error} className="sbay-ticket-alert" /> : null}

			{bulkPending ? <Preloader label="Applying…" /> : null}
			<Table<WorkspaceTicket>
				className="sbay-ticket-table"
				rowKey="id"
				columns={columns}
				dataSource={autoRefreshing ? [] : (result?.items ?? [])}
				loading={tableLoading(loading)}
				tableLayout="fixed"
				rowClassName="sbay-ticket-row"
				onRow={ticket => ({
					onClick: event => {
						if ((event.target as HTMLElement).closest('button, a, [class*="selection-column"], input')) return;
						openTicket(ticket);
					},
				})}
				locale={{ emptyText: emptyNode }}
				footer={() => (
					<Flex justify="space-between" align="center" gap={12} wrap>
						{mode === "staff" ? (
							<Flex gap={8} wrap align="center">
												<Select
													aria-label="Bulk actions"
													style={{ minWidth: 220 }}
													placeholder="Bulk Actions"
													disabled={!selected.length || bulkPending}
													value={bulkAction || undefined}
													onChange={value => {
														setBulkAction(value);
														setBulkCustomFieldValue("");
														setBulkTagIds([]);
													}}
													options={bulkOptions}
												/>
												{bulkAction === "tags_add" ? (
													<Select
														mode="multiple"
														aria-label="Tags to add"
														style={{ minWidth: 200 }}
														placeholder="Select tags"
														value={bulkTagIds}
														onChange={(ids: number[]) => setBulkTagIds(ids)}
														options={tagOptions}
														optionFilterProp="title"
													/>
												) : (
													valueControl(bulkCustomField, bulkCustomFieldValue, setBulkCustomFieldValue, "Clear value", ["Checked", "Not checked"])
												)}
												<Button
													type="primary"
													loading={bulkPending}
													disabled={!bulkAction || (bulkAction === "tags_add" && !bulkTagIds.length)}
													onClick={applyBulkAction}
												>
													{bulkPending ? "Applying…" : "Apply"}
												</Button>
												{selected.length ? <Typography.Text type="secondary">{selected.length} selected</Typography.Text> : null}
											</Flex>
						) : (
							<span />
						)}
						<Typography.Text>
							Showing {first}–{last} of {result?.total ?? 0}
						</Typography.Text>
					</Flex>
				)}
				rowSelection={
					mode === "staff"
						? { selectedRowKeys: selected, onChange: keys => setSelected(keys.map(Number)) }
						: undefined
				}
				pagination={{
					current: result?.page ?? query.page,
					pageSize: query.perPage,
					total: result?.total ?? 0,
					showSizeChanger: false,
					hideOnSinglePage: false,
					onChange: page => {
						update({ page });
						workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
					},
				}}
			/>
		</section>
	);
}
