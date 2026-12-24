import { BellOutlined, BgColorsOutlined, EditOutlined, InfoCircleOutlined, QuestionCircleOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { App, Button, Flex, Form, Input, Modal, Table, Tag, Tooltip, Typography, Switch } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { EmailDesignModal } from './EmailDesignModal';
import { RichTextEditor } from '../shared/editor/RichTextEditor';
import { adminGet, adminPut } from './api';
import './settings.scss';
import { Preloader, tableLoading } from '../shared/components/Preloader';

interface NotificationTemplate {
	key: string; name: string; event: string; recipient_type: 'customer' | 'agent' | 'manager'; status: 'active' | 'inactive'; subject: string; html_content: string; plain_text_content: string;
}
interface StaffEmailSettings { staff_email_admin_copy: boolean; staff_email_manager_copy_assigned: boolean }
interface TemplateMeta { placeholders?: string[] }

const recipientLabel: Record<NotificationTemplate['recipient_type'], string> = { agent: 'Admin or Agent', manager: 'Support Manager', customer: 'Customer (Ticket Portal)' };
const groupOrder: Record<NotificationTemplate['recipient_type'], number> = { agent: 0, manager: 0, customer: 1 };
const eventLabel = (event: string) => event.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
const plainText = (html: string) => html.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

export function NotificationTemplateWorkspace() {
	const { message } = App.useApp();
	const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
	const [placeholders, setPlaceholders] = useState<string[]>([]);
	const [draft, setDraft] = useState<NotificationTemplate | null>(null);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [designOpen, setDesignOpen] = useState(false);
	const [staffSettings, setStaffSettings] = useState<StaffEmailSettings | null>(null);
	const [staffSaving, setStaffSaving] = useState(false);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const response = await adminGet<NotificationTemplate[]>('admin/notification-templates');
			setTemplates(response.data);
			const meta = response.meta as TemplateMeta;
			setPlaceholders(Array.isArray(meta.placeholders) ? meta.placeholders : []);
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Email notifications could not be loaded.');
		} finally {
			setLoading(false);
		}
	}, [message]);
	useEffect(() => { void load(); }, [load]);
	useEffect(() => {
		adminGet<StaffEmailSettings>('settings/general')
			.then(response => setStaffSettings({ staff_email_admin_copy: response.data.staff_email_admin_copy, staff_email_manager_copy_assigned: response.data.staff_email_manager_copy_assigned }))
			.catch(() => undefined);
	}, []);
	const changeStaff = async (changes: Partial<StaffEmailSettings>) => {
		if (!staffSettings) return;
		const previous = staffSettings;
		setStaffSettings({ ...staffSettings, ...changes });
		setStaffSaving(true);
		try {
			await adminPut('settings/general', changes);
			void message.success('Staff email recipients updated.');
		} catch (reason) {
			setStaffSettings(previous);
			void message.error(reason instanceof Error ? reason.message : 'Staff email recipients could not be saved.');
		} finally {
			setStaffSaving(false);
		}
	};

	const change = (changes: Partial<NotificationTemplate>) => setDraft(current => (current ? { ...current, ...changes } : current));
	const save = async () => {
		if (!draft) return;
		setSaving(true);
		try {
			const response = await adminPut<NotificationTemplate>(`admin/notification-templates/${draft.event}/${draft.recipient_type}`, {
				status: draft.status, subject: draft.subject, html_content: draft.html_content, plain_text_content: plainText(draft.html_content),
			});
			setTemplates(current => current.map(template => (template.key === response.data.key ? response.data : template)));
			setDraft(null);
			void message.success('Email notification updated.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Email notification could not be updated.');
		} finally {
			setSaving(false);
		}
	};

	return (
		<section className="sbay-catalog">
			{saving ? <Preloader label="Saving…" /> : null}
			<Flex className="sbay-catalog__head" justify="space-between" align="center" gap={12} wrap>
				<Typography.Title level={4} style={{ margin: 0 }}>Email Notifications</Typography.Title>
			</Flex>
			{staffSettings ? (
				<Form layout="vertical" className="sbay-staff-email-settings">
					<div className="sbay-setting-group">
						<Form.Item label={<span>Send staff emails to the admin address<Tooltip title="Also sends new-ticket and customer-reply emails to the WordPress admin email. Turn OFF on larger teams: unassigned tickets then go to Support Managers and assigned tickets go to the assigned agent. If nobody else can receive an email, the admin address is still used."><QuestionCircleOutlined style={{ marginLeft: 6, color: 'rgba(0,0,0,.45)' }} /></Tooltip></span>}>
							<Switch disabled={staffSaving} checked={staffSettings.staff_email_admin_copy} onChange={checked => void changeStaff({ staff_email_admin_copy: checked })} />
						</Form.Item>
						<Form.Item label={<span>Also copy Support Managers on assigned tickets<Tooltip title="Support Managers always receive emails for unassigned tickets. Turn ON to also copy them once a ticket is assigned to an agent."><QuestionCircleOutlined style={{ marginLeft: 6, color: 'rgba(0,0,0,.45)' }} /></Tooltip></span>}>
							<Switch disabled={staffSaving} checked={staffSettings.staff_email_manager_copy_assigned} onChange={checked => void changeStaff({ staff_email_manager_copy_assigned: checked })} />
						</Form.Item>
					</div>
				</Form>
			) : null}
			<Flex className="sbay-catalog__actions" gap={8} justify="flex-end" style={{ marginBottom: 12 }}>
					<Button icon={<BgColorsOutlined />} onClick={() => setDesignOpen(true)}>Email Design</Button>
					<Tooltip title="Reload"><Button icon={<ReloadOutlined />} onClick={() => void load()} aria-label="Reload Email Notifications" /></Tooltip>
				</Flex>
			<Table<NotificationTemplate>
				size="middle"
				rowKey="key"
				loading={tableLoading(loading)}
				pagination={false}
				dataSource={[...templates].sort((left, right) => groupOrder[left.recipient_type] - groupOrder[right.recipient_type])}
				columns={[
					{ title: 'Title', key: 'title', render: (_, template) => <Flex gap={10} align="center"><span className={`sbay-notice-icon sbay-notice-icon--${template.recipient_type === 'customer' ? 'customer' : 'agent'}`}>{template.recipient_type === 'customer' ? <SendOutlined /> : <BellOutlined />}</span><strong>{eventLabel(template.event)}</strong></Flex> },
					{ title: 'Recipient', key: 'recipient', render: (_, template) => (
						<Flex gap={6} align="center">{recipientLabel[template.recipient_type]}{template.recipient_type !== 'customer' && template.event === 'ticket_created' ? <Tooltip title={<>Staff emails go to the assigned agent, or to Support Managers while a ticket is unassigned. Use the switches above the table to also copy the admin address and Support Managers.</>}><InfoCircleOutlined style={{ color: '#d46b08', cursor: 'pointer' }} /></Tooltip> : null}</Flex>
					) },
					{ title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (status: NotificationTemplate['status']) => <Tag color={status === 'active' ? 'success' : 'default'}>{status === 'active' ? 'Active' : 'Inactive'}</Tag> },
					{ title: 'Action', key: 'action', width: 90, align: 'right', render: (_, template) => <Tooltip title="Edit"><Button size="small" color="primary" variant="outlined" icon={<EditOutlined />} aria-label={`Edit ${eventLabel(template.event)} notification`} onClick={() => setDraft({ ...template })} /></Tooltip> },
				]}
			/>
			<Modal
				open={draft !== null}
				title={draft ? <>Edit Email Notification<div style={{ fontSize: 13, fontWeight: 400, color: 'rgba(0,0,0,.45)' }}><strong>{eventLabel(draft.event)}</strong> — {recipientLabel[draft.recipient_type]}</div></> : ''}
				width={860}
				okText="Update"
				onOk={() => void save()}
				onCancel={() => setDraft(null)}
				okButtonProps={{ loading: saving, disabled: !draft || !draft.subject.trim() || !plainText(draft.html_content) }}
				destroyOnHidden
			>
				{draft ? (
					<Form layout="vertical">
						<Form.Item label="Subject" required><Input value={draft.subject} onChange={event => change({ subject: event.target.value })} autoFocus /></Form.Item>
						<Form.Item label="Content" required><RichTextEditor key={draft.key} value={draft.html_content} onChange={html_content => change({ html_content })} disabled={saving} placeholderOptions={placeholders} /></Form.Item>
						<Form.Item label="Status"><Switch checked={draft.status === 'active'} onChange={checked => change({ status: checked ? 'active' : 'inactive' })} /></Form.Item>
					</Form>
				) : null}
			</Modal>
			<EmailDesignModal open={designOpen} onClose={() => setDesignOpen(false)} />
		</section>
	);
}
