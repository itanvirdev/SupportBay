import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, InfoCircleOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Flex, Form, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import './settings.scss';
import { Preloader, tableLoading } from '../shared/components/Preloader';

export type CatalogStatus = 'active' | 'inactive';

export interface CatalogConfig<T extends { id: number; status: CatalogStatus }> {
	title: string;
	/** Singular name used in messages, for example "category". */
	noun: string;
	load: () => Promise<T[]>;
	empty: () => T;
	titleCell: (item: T) => ReactNode;
	extraColumns?: ColumnsType<T>;
	renderForm: (draft: T, set: (changes: Partial<T>) => void) => ReactNode;
	canSave: (draft: T) => boolean;
	save: (draft: T) => Promise<void>;
	remove: (ids: number[]) => Promise<void>;
	setStatus: (item: T, status: CatalogStatus) => Promise<void>;
	/** When given, an Order column with up/down buttons is shown. */
	move?: (id: number, direction: 'up' | 'down') => Promise<void>;
	headerExtra?: ReactNode;
	modalWidth?: number;
	/** Change this number to reload the list from outside. */
	reloadSignal?: number;
	titleLabel?: string;
}

/** Status switch used by every catalog form. */
export function StatusField<T extends { status: CatalogStatus }>({ draft, set }: { draft: T; set: (changes: Partial<T>) => void }) {
	return (
		<Form.Item label="Status">
			<Switch checked={draft.status === 'active'} onChange={checked => set({ status: checked ? 'active' : 'inactive' } as Partial<T>)} />
		</Form.Item>
	);
}

/**
 * One list-and-popup screen for the Settings catalogs (categories, tags, saved replies, ...):
 * sortable table, bulk actions, an Ant Design popup for add/edit and confirmation dialogs.
 */
/** Shared props for the small confirmation popover used by delete and reorder actions. */
export const confirmProps = (title: string, description: string, danger: boolean) => ({
	title,
	description,
	okText: 'Yes',
	cancelText: 'No',
	okButtonProps: danger ? { danger: true } : undefined,
	icon: <InfoCircleOutlined style={{ color: danger ? '#ff4d4f' : '#faad14' }} />,
});

export function CatalogManager<T extends { id: number; status: CatalogStatus }>(config: CatalogConfig<T>) {
	const { message } = App.useApp();
	const [items, setItems] = useState<T[]>([]);
	const [draft, setDraft] = useState<T | null>(null);
	const [selected, setSelected] = useState<number[]>([]);
	const [bulk, setBulk] = useState<string>('');
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [page, setPage] = useState(1);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const loaded = await config.load();
			setItems(loaded);
			setPage(current => Math.min(current, Math.max(1, Math.ceil(loaded.length / 10))));
			setSelected([]);
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : `The ${config.noun} list could not be loaded.`);
		} finally {
			setLoading(false);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [config.reloadSignal]);
	useEffect(() => {
		void load();
	}, [load]);

	const run = async (task: () => Promise<void>, success: string, failure: string): Promise<boolean> => {
		setSaving(true);
		try {
			await task();
			void message.success(success);
			return true;
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : failure);
			return false;
		} finally {
			setSaving(false);
		}
	};
	const set = (changes: Partial<T>) => setDraft(current => (current ? { ...current, ...changes } : current));
	const submit = async () => {
		if (!draft || !config.canSave(draft)) return;
		const editing = draft.id > 0;
		const ok = await run(() => config.save(draft), `${capital(config.noun)} ${editing ? 'updated' : 'created'}.`, `${capital(config.noun)} could not be saved.`);
		if (ok) {
			setDraft(null);
			await load();
		}
	};
	const doDelete = async (ids: number[]) => {
		const ok = await run(() => config.remove(ids), ids.length === 1 ? `${capital(config.noun)} deleted.` : `${plural(config.noun)} deleted.`, `${capital(config.noun)} could not be deleted.`);
		if (ok) await load();
	};
	const applyBulk = async () => {
		if (!bulk || !selected.length) return;
		if (bulk === 'delete') return;
		const status = bulk as CatalogStatus;
		const ok = await run(
			() => Promise.all(selected.map(id => config.setStatus(items.find(item => item.id === id)!, status))).then(() => undefined),
			`${plural(config.noun)} ${status === 'active' ? 'activated' : 'deactivated'}.`,
			'The bulk action could not be completed.'
		);
		if (ok) {
			setBulk('');
			await load();
		}
	};
	const doMove = async (item: T, direction: 'up' | 'down') => {
		const ok = await run(() => config.move!(item.id, direction), 'Order updated.', 'The order could not be changed.');
		if (ok) await load();
	};

	const columns: ColumnsType<T> = [
		{ title: 'ID', dataIndex: 'id', key: 'id', width: 90, sorter: (a, b) => a.id - b.id },
		{ title: config.titleLabel ?? 'Title', key: 'title', render: (_, item) => config.titleCell(item) },
		...(config.extraColumns ?? []),
		{
			title: 'Status',
			dataIndex: 'status',
			key: 'status',
			width: 110,
			render: (status: CatalogStatus) => <Tag color={status === 'active' ? 'success' : 'default'}>{status === 'active' ? 'Active' : 'Inactive'}</Tag>,
		},
		...(config.move
			? [
					{
						title: 'Order',
						key: 'order',
						width: 120,
						render: (_: unknown, item: T) => {
							const index = items.findIndex(row => row.id === item.id);
							return (
							<Space size={4}>
								<Popconfirm {...confirmProps('Order Up', 'Are you sure want to change order?', false)} onConfirm={() => doMove(item, 'up')}><Button size="small" icon={<ArrowUpOutlined />} disabled={saving || index === 0} aria-label="Move up" /></Popconfirm>
								<Typography.Text>{index + 1}</Typography.Text>
								<Popconfirm {...confirmProps('Order Down', 'Are you sure want to change order?', false)} onConfirm={() => doMove(item, 'down')}><Button size="small" icon={<ArrowDownOutlined />} disabled={saving || index === items.length - 1} aria-label="Move down" /></Popconfirm>
							</Space>
							);
						},
					},
				]
			: []),
		{
			title: 'Action',
			key: 'action',
			width: 110,
			align: 'right',
			render: (_, item) => (
				<Space size={8}>
					<Tooltip title="Edit"><Button size="small" color="primary" variant="outlined" icon={<EditOutlined />} aria-label="Edit" onClick={() => setDraft({ ...item })} /></Tooltip>
					<Popconfirm {...confirmProps('Delete', 'Are you sure want to delete?', true)} onConfirm={() => doDelete([item.id])}><Tooltip title="Delete"><Button size="small" danger icon={<DeleteOutlined />} aria-label="Delete" /></Tooltip></Popconfirm>
				</Space>
			),
		},
	];

	return (
		<section className="sbay-catalog">
			{saving ? <Preloader label="Saving…" /> : null}
			<Flex className="sbay-catalog__head" justify="space-between" align="center" gap={12} wrap>
				<Typography.Title level={4} style={{ margin: 0 }}>{config.title}</Typography.Title>
				<Space size={8} wrap>
					<Tooltip title="Reload"><Button icon={<ReloadOutlined />} loading={loading && items.length > 0} onClick={() => void load()} aria-label={`Reload ${config.title}`} /></Tooltip>
					{config.headerExtra}
					<Button type="primary" icon={<PlusOutlined />} onClick={() => setDraft(config.empty())}>Add New</Button>
				</Space>
			</Flex>

			<Table<T>
				size="middle"
				rowKey="id"
				loading={tableLoading(loading)}
				columns={columns}
				dataSource={items}
				showSorterTooltip={false}
				rowSelection={{ selectedRowKeys: selected, onChange: keys => setSelected(keys as number[]) }}
				pagination={{ pageSize: 10, current: page, onChange: setPage, showSizeChanger: false }}
				locale={{ emptyText: `No ${config.noun}s yet.` }}
				footer={() => (
					<Flex justify="space-between" align="center" wrap gap={8}>
						<Space>
							<Select
								style={{ width: 160 }}
								placeholder="Bulk Actions"
								value={bulk || undefined}
								allowClear
								onChange={value => setBulk(value ?? '')}
								options={[{ value: 'active', label: 'Activate' }, { value: 'inactive', label: 'Deactivate' }, { value: 'delete', label: 'Delete' }]}
							/>
							<Popconfirm {...confirmProps('Delete', 'Are you sure want to delete?', true)} disabled={bulk !== 'delete'} onConfirm={() => doDelete([...selected])}>
								<Button disabled={!bulk || !selected.length || saving} onClick={bulk === 'delete' ? undefined : () => void applyBulk()}>Apply</Button>
							</Popconfirm>
						</Space>
						<Typography.Text type="secondary">Showing {items.length ? `${(page - 1) * 10 + 1} - ${Math.min(page * 10, items.length)}` : '0'} of {items.length}</Typography.Text>
					</Flex>
				)}
			/>

			<Modal
				open={draft !== null}
				title={draft ? `${draft.id ? 'Edit' : 'Add New'} ${capital(config.noun)}` : ''}
				width={config.modalWidth ?? 560}
				okText={draft?.id ? 'Update' : 'Create'}
				onOk={() => void submit()}
				onCancel={() => setDraft(null)}
				okButtonProps={{ loading: saving, disabled: !draft || !config.canSave(draft) }}
				cancelButtonProps={{ disabled: saving }}
				destroyOnHidden
			>
				{draft ? <Form layout="vertical" onFinish={() => void submit()}>{config.renderForm(draft, set)}</Form> : null}
			</Modal>
		</section>
	);
}

const plural = (value: string) => capital(value.replace(/y$/, 'ie')) + 's';
const capital = (value: string) => value.replace(/(^|\s)\S/g, match => match.toUpperCase());
