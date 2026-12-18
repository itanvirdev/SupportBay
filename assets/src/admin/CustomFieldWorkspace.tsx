import { Checkbox, Col, Form, Input, Radio, Row, Select, Tag } from 'antd';
import { useState } from 'react';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { CatalogManager, StatusField } from './CatalogManager';

type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'date' | 'email' | 'url';
interface Category { id: number; name: string }
interface Field { id: number; name: string; slug: string; type: FieldType; options: string[]; placeholder: string | null; is_required: boolean; form_location: 'ticket' | 'registration'; audience: 'both' | 'admin_only'; category_ids: number[]; status: 'active' | 'inactive'; sort_order: number }
const types: FieldType[] = ['text', 'textarea', 'number', 'select', 'checkbox', 'date', 'email', 'url'];
const empty = (): Field => ({ id: 0, name: '', slug: '', type: 'text', options: [], placeholder: null, is_required: false, form_location: 'ticket', audience: 'both', category_ids: [], status: 'active', sort_order: 0 });
const slugify = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const label = (type: string) => type.charAt(0).toUpperCase() + type.slice(1);

export function CustomFieldWorkspace() {
	const [categories, setCategories] = useState<Category[]>([]);

	return (
		<CatalogManager<Field>
			title="Custom Fields"
			noun="custom field"
			modalWidth={680}
			load={async () => {
				const [fields, cats] = await Promise.all([adminGet<Field[]>('custom-fields'), adminGet<Category[]>('categories?status=active')]);
				setCategories(cats.data);
				return fields.data.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
			}}
			empty={empty}
			titleCell={item => (
				<div>
					<strong>{item.name}</strong>
					<div style={{ marginTop: 2 }}>
						<Tag>{item.type}</Tag>
						<Tag>{item.form_location === 'ticket' ? 'Ticket Form' : 'Registration Form'}</Tag>
						<Tag>{item.audience === 'both' ? 'Clients & Admin' : 'Admin Only'}</Tag>
						{item.is_required ? <Tag color="warning">Required</Tag> : null}
					</div>
				</div>
			)}
			canSave={draft => draft.name.trim() !== '' && (draft.type !== 'select' || draft.options.some(value => value.trim() !== ''))}
			save={async draft => {
				const payload = {
					name: draft.name,
					type: draft.type,
					options: draft.type === 'select' ? draft.options : [],
					placeholder: draft.placeholder,
					is_required: draft.is_required,
					form_location: draft.form_location,
					audience: draft.audience,
					category_ids: draft.form_location === 'ticket' ? draft.category_ids : [],
					status: draft.status,
				};
				await (draft.id ? adminPut(`custom-fields/${draft.id}`, payload) : adminPost('custom-fields', payload));
			}}
			remove={async ids => { await Promise.all(ids.map(id => adminDelete(`custom-fields/${id}`))); }}
			setStatus={async (item, status) => { await adminPut(`custom-fields/${item.id}`, { status }); }}
			move={async (id, direction) => { await adminPost(`custom-fields/${id}/move`, { direction }); }}
			renderForm={(draft, set) => (
				<>
					<Row gutter={16}>
						<Col span={12}>
							<Form.Item label="Field Type" required>
								<Select value={draft.type} onChange={value => set({ type: value })} options={types.map(type => ({ value: type, label: label(type) }))} />
							</Form.Item>
						</Col>
						<Col span={12}>
							<Form.Item label="Field Label" required>
								<Input value={draft.name} onChange={event => set({ name: event.target.value, slug: slugify(event.target.value) })} autoFocus />
							</Form.Item>
						</Col>
					</Row>
					<Form.Item label="Field Slug"><Input readOnly value={draft.slug || slugify(draft.name)} /></Form.Item>
					<Form.Item label="Placeholder"><Input value={draft.placeholder ?? ''} onChange={event => set({ placeholder: event.target.value || null })} /></Form.Item>
					{draft.type === 'select' ? (
						<Form.Item label="Options" required extra="One option per line.">
							<Input.TextArea rows={5} value={draft.options.join('\n')} onChange={event => set({ options: event.target.value.split('\n') })} />
						</Form.Item>
					) : null}
					<Form.Item label="Form Options">
						<Checkbox checked={draft.is_required} onChange={event => set({ is_required: event.target.checked })}>Required Field</Checkbox>
					</Form.Item>
					<Form.Item label="Create Where">
						<Radio.Group
							value={draft.form_location}
							onChange={event => set(event.target.value === 'registration' ? { form_location: 'registration', category_ids: [] } : { form_location: 'ticket' })}
							options={[{ value: 'ticket', label: 'Ticket Form' }, { value: 'registration', label: 'Registration Form' }]}
						/>
					</Form.Item>
					<Form.Item label="Create For">
						<Radio.Group value={draft.audience} onChange={event => set({ audience: event.target.value })} options={[{ value: 'both', label: 'Both (Clients & Admin)' }, { value: 'admin_only', label: 'Admin Only' }]} />
					</Form.Item>
					{draft.form_location === 'ticket' ? (
						<Form.Item label="Choose Category" extra="Leave empty to show on all categories.">
							<Select
								mode="multiple"
								allowClear
								showSearch={{ optionFilterProp: 'label' }}
								placeholder="All Categories"
								value={draft.category_ids}
								onChange={value => set({ category_ids: value })}
								options={categories.map(category => ({ value: category.id, label: category.name }))}
							/>
						</Form.Item>
					) : null}
					<StatusField draft={draft} set={set} />
				</>
			)}
		/>
	);
}
