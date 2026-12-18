import { Form, Input } from 'antd';
import { useRef, useState } from 'react';
import { RichTextEditor } from '../shared/editor/RichTextEditor';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { CatalogManager, StatusField } from './CatalogManager';

interface SavedReply { id: number; title: string; content: string; category: string | null; status: 'active' | 'inactive'; usage_count: number; last_used_at: string | null; last_used_by: number | null; updated_at: string }
interface Placeholder { key: string; label: string }
const empty = (): SavedReply => ({ id: 0, title: '', content: '', category: null, status: 'active', usage_count: 0, last_used_at: null, last_used_by: null, updated_at: '' });
const plain = (html: string) => html.replace(/<[^>]*>/g, '').trim();

export function SavedReplyWorkspace() {
	const [placeholders, setPlaceholders] = useState<string[]>([]);
	const keys = useRef<string[]>([]);
	keys.current = placeholders;

	return (
		<CatalogManager<SavedReply>
			title="Saved Replies"
			noun="saved reply"
			modalWidth={860}
			load={async () => {
				const [active, inactive] = await Promise.all([adminGet<SavedReply[]>('saved-replies?status=active'), adminGet<SavedReply[]>('saved-replies?status=inactive')]);
				setPlaceholders(Array.isArray(active.meta.placeholders) ? (active.meta.placeholders as Placeholder[]).map(item => item.key) : []);
				return [...active.data, ...inactive.data].sort((left, right) => left.id - right.id);
			}}
			empty={empty}
			titleCell={item => <strong>{item.title}</strong>}
			canSave={draft => draft.title.trim() !== '' && plain(draft.content) !== ''}
			save={async draft => {
				const payload = { title: draft.title, content: draft.content, category: draft.category, status: draft.status };
				await (draft.id ? adminPut(`saved-replies/${draft.id}`, payload) : adminPost('saved-replies', payload));
			}}
			remove={async ids => { await Promise.all(ids.map(id => adminDelete(`saved-replies/${id}`))); }}
			setStatus={async (item, status) => { await adminPut(`saved-replies/${item.id}`, { title: item.title, content: item.content, category: item.category, status }); }}
			renderForm={(draft, set) => (
				<>
					<Form.Item label="Title" required>
						<Input maxLength={190} value={draft.title} onChange={event => set({ title: event.target.value })} autoFocus />
					</Form.Item>
					<Form.Item label="Content" required>
						<RichTextEditor key={draft.id || 'new'} value={draft.content} onChange={content => set({ content })} placeholderOptions={keys.current} />
					</Form.Item>
					<StatusField draft={draft} set={set} />
				</>
			)}
		/>
	);
}
