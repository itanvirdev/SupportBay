import { Form, Select } from 'antd';
import { useState } from 'react';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { CatalogManager, StatusField } from './CatalogManager';

const ALL = 'all' as const;
type RuleType = 'role' | 'agent' | 'notify' | 'priority';
interface Rule { id: number; rule_type: RuleType; target_role: string | null; target_agent_id: number | null; target_priority: string | null; category_ids: number[]; all_categories: boolean; status: 'active' | 'inactive' }
interface Role { slug: string; name: string }
interface Agent { id: number; name: string; email: string }
interface Category { id: number; name: string }
interface Priority { value: string; label: string }
interface Options { roles: Role[]; agents: Agent[]; categories: Category[]; priorities: Priority[]; types: Array<{ value: RuleType; label: string }> }

export function AssignRuleWorkspace() {
	const [options, setOptions] = useState<Options>({ roles: [], agents: [], categories: [], priorities: [], types: [] });
	const categoryName = (id: number) => options.categories.find(item => item.id === id)?.name ?? `#${id}`;
	const target = (rule: Rule) => (rule.rule_type === 'priority'
		? (options.priorities.find(item => item.value === rule.target_priority)?.label ?? rule.target_priority)
		: rule.rule_type === 'role'
		? (options.roles.find(item => item.slug === rule.target_role)?.name ?? rule.target_role)
		: (options.agents.find(item => item.id === rule.target_agent_id)?.name ?? `User #${rule.target_agent_id}`));

	return (
		<CatalogManager<Rule>
			title="Assign Rules"
			noun="assign rule"
			titleLabel="Rule Type"
			load={async () => {
				const response = await adminGet<Rule[]>('admin/assign-rules');
				setOptions({
					roles: (response.meta.roles ?? []) as Role[],
					agents: (response.meta.agents ?? []) as Agent[],
					categories: (response.meta.categories ?? []) as Category[],
					priorities: (response.meta.priorities ?? []) as Priority[],
					types: (response.meta.types ?? []) as Options['types'],
				});
				return response.data;
			}}
			empty={() => ({ id: 0, rule_type: 'role', target_role: options.roles[0]?.slug ?? null, target_agent_id: options.agents[0]?.id ?? null, target_priority: options.priorities[0]?.value ?? null, category_ids: [], all_categories: true, status: 'active' })}
			titleCell={rule => <strong>{options.types.find(type => type.value === rule.rule_type)?.label ?? rule.rule_type}</strong>}
			extraColumns={[
				{ title: 'Role / Agent / Priority', key: 'target', render: (_, rule) => target(rule) },
				{ title: 'Categories', key: 'categories', render: (_, rule) => (rule.all_categories ? 'All Categories' : rule.category_ids.map(categoryName).join(', ')) },
			]}
			canSave={draft => (draft.all_categories || draft.category_ids.length > 0) && (draft.rule_type === 'priority' ? !!draft.target_priority : draft.rule_type === 'role' ? !!draft.target_role : !!draft.target_agent_id)}
			save={async draft => { await (draft.id ? adminPut<Rule>(`admin/assign-rules/${draft.id}`, draft) : adminPost<Rule>('admin/assign-rules', draft)); }}
			remove={async ids => { await Promise.all(ids.map(id => adminDelete(`admin/assign-rules/${id}`))); }}
			setStatus={async (rule, status) => { await adminPut<Rule>(`admin/assign-rules/${rule.id}`, { ...rule, status }); }}
			renderForm={(draft, set) => (
				<>
					<Form.Item label="Rule Type">
						<Select value={draft.rule_type} onChange={value => set({ rule_type: value })} options={options.types.map(type => ({ value: type.value, label: type.label }))} />
					</Form.Item>
					{draft.rule_type === 'priority' ? (
						<Form.Item label="Select Priority" required>
							<Select placeholder="Choose priority" value={draft.target_priority ?? undefined} onChange={value => set({ target_priority: value ?? null })} options={options.priorities.map(priority => ({ value: priority.value, label: priority.label }))} />
						</Form.Item>
					) : draft.rule_type === 'role' ? (
						<Form.Item label="Select Role" required>
							<Select placeholder="Choose role" value={draft.target_role ?? undefined} onChange={value => set({ target_role: value ?? null })} options={options.roles.map(role => ({ value: role.slug, label: role.name }))} />
						</Form.Item>
					) : (
						<Form.Item label="Select Agent" required>
							<Select
								showSearch={{ optionFilterProp: 'label' }}
								placeholder="Choose agent"
								value={draft.target_agent_id ?? undefined}
								onChange={value => set({ target_agent_id: value ?? null })}
								options={options.agents.map(agent => ({ value: agent.id, label: `${agent.name} — ${agent.email}` }))}
							/>
						</Form.Item>
					)}
					<Form.Item label="Choose Category" required>
						<Select
							mode="multiple"
							allowClear
							showSearch={{ optionFilterProp: 'label' }}
							placeholder="Search categories…"
							value={draft.all_categories ? [ALL] : draft.category_ids}
							onChange={(value: Array<number | typeof ALL>) => {
								const previouslyAll = draft.all_categories;
								if (value.includes(ALL) && !previouslyAll) { set({ all_categories: true, category_ids: [] }); return; }
								const ids = value.filter((item): item is number => item !== ALL);
								set({ all_categories: false, category_ids: ids });
							}}
							options={[{ value: ALL, label: 'All Categories' }, ...options.categories.map(category => ({ value: category.id, label: category.name }))]}
						/>
					</Form.Item>
					<StatusField draft={draft} set={set} />
				</>
			)}
		/>
	);
}
