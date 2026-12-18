import { PlusOutlined } from '@ant-design/icons';
import { App, Button, ColorPicker, Form, Input, Modal, Select, Typography } from 'antd';
import { useState } from 'react';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { CatalogManager, StatusField } from './CatalogManager';
import { Preloader } from '../shared/components/Preloader';

interface Tag { id: number; name: string; slug: string; color: string | null; show_on: 'both' | 'admin_only'; status: 'active' | 'inactive'; updated_at: string }
const empty = (): Tag => ({ id: 0, name: '', slug: '', color: '#0bbc5c', show_on: 'both', status: 'active', updated_at: '' });

export function TagWorkspace() {
	const { message } = App.useApp();
	const [bulkOpen, setBulkOpen] = useState(false);
	const [bulkText, setBulkText] = useState('');
	const [saving, setSaving] = useState(false);
	const [reload, setReload] = useState(0);

	const saveBulk = async () => {
		setSaving(true);
		try {
			const trimmed = bulkText.trim();
			const parsed: unknown = trimmed.startsWith('[') ? JSON.parse(trimmed) : trimmed.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
			if (!Array.isArray(parsed)) throw new Error('Enter one tag per line or a JSON array.');
			await adminPost('tags/bulk', { items: parsed });
			setBulkOpen(false);
			setBulkText('');
			void message.success('Tags added or updated.');
			setReload(value => value + 1);
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Bulk tags could not be saved.');
		} finally {
			setSaving(false);
		}
	};

	return (
		<>
			{saving ? <Preloader label="Saving…" /> : null}
			<CatalogManager<Tag>
				title="Tags"
				noun="tag"
				reloadSignal={reload}
				load={async () => (await adminGet<Tag[]>('tags')).data}
				empty={empty}
				titleCell={item => (
					<div>
						<strong><i style={{ display: 'inline-block', width: 10, height: 10, marginRight: 8, borderRadius: '50%', background: item.color ?? '#a7b2ac' }} />{item.name}</strong>
						<div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{item.slug}</Typography.Text></div>
					</div>
				)}
				extraColumns={[{ title: 'Show On', dataIndex: 'show_on', key: 'show_on', render: (value: Tag['show_on']) => (value === 'both' ? 'Clients & Admin' : 'Admin Only') }]}
				canSave={draft => draft.name.trim() !== ''}
				save={async draft => {
					const payload = { name: draft.name, color: draft.color, show_on: draft.show_on, status: draft.status };
					await (draft.id ? adminPut(`tags/${draft.id}`, payload) : adminPost('tags', payload));
				}}
				remove={async ids => { await Promise.all(ids.map(id => adminDelete(`tags/${id}`))); }}
				setStatus={async (item, status) => { await adminPut(`tags/${item.id}`, { status }); }}
				headerExtra={<Button icon={<PlusOutlined />} onClick={() => setBulkOpen(true)}>Bulk Add/Update</Button>}
				renderForm={(draft, set) => (
					<>
						<Form.Item label="Tag Name" required extra="The slug is generated automatically.">
							<Input maxLength={150} value={draft.name} onChange={event => set({ name: event.target.value })} autoFocus />
						</Form.Item>
						<Form.Item label="Show On">
							<Select value={draft.show_on} onChange={value => set({ show_on: value })} options={[{ value: 'both', label: 'Both (Clients & Admin)' }, { value: 'admin_only', label: 'Admin Only' }]} />
						</Form.Item>
						<Form.Item label="Color">
							<ColorPicker value={draft.color ?? '#0bbc5c'} showText disabledAlpha onChange={color => set({ color: color.toHexString() })} />
						</Form.Item>
						<StatusField draft={draft} set={set} />
					</>
				)}
			/>
			<Modal
				open={bulkOpen}
				title="Bulk Add/Update Tags"
				okText="Save"
				onOk={() => void saveBulk()}
				onCancel={() => setBulkOpen(false)}
				okButtonProps={{ loading: saving, disabled: !bulkText.trim() }}
				destroyOnHidden
			>
				<Form layout="vertical">
					<Form.Item label="Tags" extra="Enter one tag per line or a JSON array. Existing tags with matching generated slugs are updated.">
						<Input.TextArea rows={10} value={bulkText} onChange={event => setBulkText(event.target.value)} placeholder={'vip\nongoing\nwaiting-on-vendor'} />
					</Form.Item>
				</Form>
			</Modal>
		</>
	);
}
