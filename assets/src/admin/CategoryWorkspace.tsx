import { ColorPicker, Form, Input } from 'antd';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { CatalogManager, StatusField } from './CatalogManager';

interface Category { id: number; name: string; slug: string; description: string | null; status: 'active' | 'inactive'; color: string | null; sort_order: number }
const empty = (): Category => ({ id: 0, name: '', slug: '', description: null, status: 'active', color: '#216e52', sort_order: 0 });

export function CategoryWorkspace() {
	return (
		<CatalogManager<Category>
			title="Categories"
			noun="category"
			load={async () => (await adminGet<Category[]>('categories')).data.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)}
			empty={empty}
			titleCell={item => <strong>{item.name}</strong>}
			canSave={draft => draft.name.trim() !== ''}
			save={async draft => {
				const payload = { name: draft.name, description: draft.description, status: draft.status, color: draft.color };
				await (draft.id ? adminPut(`categories/${draft.id}`, payload) : adminPost('categories', payload));
			}}
			remove={async ids => { await Promise.all(ids.map(id => adminDelete(`categories/${id}`))); }}
			setStatus={async (item, status) => { await adminPut(`categories/${item.id}`, { status }); }}
			move={async (id, direction) => { await adminPost(`categories/${id}/move`, { direction }); }}
			renderForm={(draft, set) => (
				<>
					<Form.Item label="Title" required>
						<Input value={draft.name} onChange={event => set({ name: event.target.value })} autoFocus />
					</Form.Item>
					<Form.Item label="Description">
						<Input.TextArea rows={3} value={draft.description ?? ''} onChange={event => set({ description: event.target.value || null })} />
					</Form.Item>
					<Form.Item label="Color">
						<ColorPicker value={draft.color ?? '#216e52'} showText disabledAlpha onChange={color => set({ color: color.toHexString() })} />
					</Form.Item>
					<StatusField draft={draft} set={set} />
				</>
			)}
		/>
	);
}
