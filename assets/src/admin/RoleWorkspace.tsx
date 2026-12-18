import { DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Flex, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminDelete, adminGet, adminPost, adminPut } from './api';
import { confirmProps } from './CatalogManager';
import './settings.scss';
import { Preloader, tableLoading } from '../shared/components/Preloader';

interface SupportRole {
	slug: string; name: string; description: string | null; status: 'active' | 'inactive';
	built_in: boolean; editable: boolean; support_role: boolean; capabilities: string[]; user_count: number;
}
type CapabilityGroups = Record<string, Record<string, string>>;
const emptyRole: SupportRole = { slug: '', name: '', description: null, status: 'active', built_in: false, editable: true, support_role: true, capabilities: [], user_count: 0 };

export function RoleWorkspace() {
	const { message } = App.useApp();
	const [roles, setRoles] = useState<SupportRole[]>([]);
	const [groups, setGroups] = useState<CapabilityGroups>({});
	const [required, setRequired] = useState<string[]>([]);
	const [editing, setEditing] = useState<SupportRole | null>(null);
	const [saving, setSaving] = useState(false);
	const [loading, setLoading] = useState(true);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const response = await adminGet<SupportRole[]>('roles');
			setRoles(response.data);
			setGroups((response.meta.capability_groups ?? {}) as CapabilityGroups);
			setRequired((response.meta.required_capabilities ?? []) as string[]);
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Roles could not be loaded.');
		} finally {
			setLoading(false);
		}
	}, [message]);
	useEffect(() => { void load(); }, [load]);

	const allCapabilities = useMemo(() => Object.values(groups).flatMap(group => Object.keys(group)), [groups]);
	const presets = roles.filter(role => ['sbay_agent', 'sbay_manager'].includes(role.slug));
	const isExisting = editing !== null && roles.some(role => role.slug === editing.slug);
	const change = (changes: Partial<SupportRole>) => setEditing(current => (current ? { ...current, ...changes } : current));
	const toggle = (capability: string) => {
		if (required.includes(capability) || !editing) return;
		change({ capabilities: editing.capabilities.includes(capability) ? editing.capabilities.filter(item => item !== capability) : [...editing.capabilities, capability] });
	};

	const save = async () => {
		if (!editing?.editable) return;
		setSaving(true);
		try {
			const payload = { name: editing.name, description: editing.description, status: editing.status, support_role: editing.support_role, capabilities: editing.support_role ? editing.capabilities : [] };
			const response = isExisting ? await adminPut<SupportRole>(`roles/${editing.slug}`, payload) : await adminPost<SupportRole>('roles', payload);
			setEditing(null);
			void message.success(`Role ${response.data.name} saved.`);
			await load();
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Role could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const remove = async (role: SupportRole) => {
		if (!role.editable || role.user_count) return;
		try {
			await adminDelete(`roles/${role.slug}`);
			void message.success('Role deleted.');
			await load();
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Role could not be deleted.');
		}
	};

	return (
		<section className="sbay-catalog">
			{saving ? <Preloader label="Saving…" /> : null}
			<Flex className="sbay-catalog__head" justify="space-between" align="center" gap={12} wrap>
				<div>
					<Typography.Title level={4} style={{ margin: 0 }}>User Roles</Typography.Title>
					<Typography.Text type="secondary">Configure SupportBay permissions. Assign team members through WordPress Users.</Typography.Text>
				</div>
				<Space size={8}>
					<Tooltip title="Reload"><Button icon={<ReloadOutlined />} onClick={() => void load()} aria-label="Reload User Roles" /></Tooltip>
					<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing({ ...emptyRole, capabilities: [...required] })}>Add New</Button>
				</Space>
			</Flex>
			<Table<SupportRole>
				size="middle"
				rowKey="slug"
				loading={tableLoading(loading)}
				pagination={false}
				dataSource={roles}
				columns={[
					{ title: 'Name', key: 'name', render: (_, role) => <Space><strong>{role.name}</strong>{role.built_in ? <Tag>Built-in</Tag> : null}</Space> },
					{ title: 'Users', dataIndex: 'user_count', key: 'users', width: 90 },
					{ title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (status: SupportRole['status']) => <Tag color={status === 'active' ? 'success' : 'default'}>{status === 'active' ? 'Active' : 'Inactive'}</Tag> },
					{
						title: 'Action', key: 'action', width: 120, align: 'right',
						render: (_, role) => (
							<Space size={8}>
								<Tooltip title={role.editable ? 'Edit' : 'View'}><Button size="small" color="primary" variant="outlined" icon={role.editable ? <EditOutlined /> : <EyeOutlined />} aria-label={role.editable ? 'Edit' : 'View'} onClick={() => setEditing({ ...role, capabilities: [...role.capabilities] })} /></Tooltip>
								{role.editable ? <Popconfirm {...confirmProps('Delete', 'Are you sure want to delete?', true)} disabled={role.user_count > 0} onConfirm={() => remove(role)}><Tooltip title={role.user_count ? 'Remove assigned users before deleting this role.' : 'Delete'}><Button size="small" danger icon={<DeleteOutlined />} aria-label="Delete" disabled={saving || role.user_count > 0} /></Tooltip></Popconfirm> : null}
							</Space>
						),
					},
				]}
			/>

			<Modal
				open={editing !== null}
				title={editing ? (editing.editable ? (isExisting ? 'Edit User Role' : 'Add User Role') : 'View User Role') : ''}
				width={720}
				okText="Save Role"
				onOk={() => void save()}
				onCancel={() => setEditing(null)}
				okButtonProps={{ loading: saving, disabled: !editing?.name.trim(), style: editing?.editable ? undefined : { display: 'none' } }}
				destroyOnHidden
			>
				{editing ? (
					<Form layout="vertical" disabled={!editing.editable}>
						<Form.Item label="Name" required><Input maxLength={190} value={editing.name} onChange={event => change({ name: event.target.value })} /></Form.Item>
						<Form.Item label="Description"><Input.TextArea rows={3} value={editing.description ?? ''} onChange={event => change({ description: event.target.value || null })} /></Form.Item>
						<Form.Item label="Support Agent or Manager">
							<Switch checked={editing.support_role} onChange={checked => change({ support_role: checked, capabilities: checked ? (editing.capabilities.length ? editing.capabilities : [...required]) : [] })} />
						</Form.Item>
						{editing.support_role ? (
							<div className="sbay-role-caps">
								<Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
									<Typography.Text strong>Capabilities</Typography.Text>
									<Space>
										<Checkbox
											checked={allCapabilities.length > 0 && allCapabilities.every(capability => editing.capabilities.includes(capability))}
											onChange={event => change({ capabilities: event.target.checked ? [...allCapabilities] : [...required] })}
										>All Capabilities</Checkbox>
										{editing.editable && presets.length ? (
											<Select
												style={{ width: 160 }}
												placeholder="Preset"
												value={undefined}
												onChange={slug => { const preset = roles.find(role => role.slug === slug); if (preset) change({ capabilities: [...preset.capabilities] }); }}
												options={presets.map(role => ({ value: role.slug, label: role.name }))}
											/>
										) : null}
									</Space>
								</Flex>
								{Object.entries(groups).map(([category, capabilities]) => (
									<fieldset key={category} className="sbay-role-caps__group">
										<legend>{category}</legend>
										<Flex vertical gap={6}>
											{Object.entries(capabilities).map(([capability, text]) => (
												<Checkbox key={capability} disabled={!editing.editable || required.includes(capability)} checked={editing.capabilities.includes(capability) || required.includes(capability)} onChange={() => toggle(capability)}>{text}</Checkbox>
											))}
										</Flex>
									</fieldset>
								))}
							</div>
						) : null}
						{editing.editable ? (
							<Form.Item label="Status" style={{ marginTop: 16 }}><Switch checked={editing.status === 'active'} onChange={checked => change({ status: checked ? 'active' : 'inactive' })} /></Form.Item>
						) : null}
					</Form>
				) : null}
			</Modal>
		</section>
	);
}
