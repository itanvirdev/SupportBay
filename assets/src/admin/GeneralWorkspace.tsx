import { DeleteOutlined, ExportOutlined, QuestionCircleOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Alert, Button, Checkbox, Form, Input, InputNumber, Select, Space, Switch, Tabs, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface GeneralSettings {
  registration_override:boolean;
  disable_registration_form:boolean;
  disable_guest_ticket_creation:boolean;
  allow_shared_purchase_codes:boolean;
  client_user_default_role:string;
  role_options:Array<{slug:string;name:string}>;
  support_portal_page_id:number;
  support_portal_url:string;
  shortcode_mode:boolean;
  footer_copyright_text:string;
  portal_page_title:string;
  remove_powered_by_branding:boolean;
  delete_data_on_uninstall:boolean;
  wordpress_auth_enabled:boolean;
  wordpress_login_url:string;
  wordpress_registration_url:string;
  wordpress_profile_enabled:boolean;
  sequential_track_id_enabled:boolean;
  sequential_track_id_prefix:string;
  sequential_track_id_length:number;
  ticket_list_auto_refresh_enabled:boolean;
  ticket_list_auto_refresh_interval:number;
  multiple_role_selector_enabled:boolean;
  customer_ticket_close_enabled:boolean;
  closed_ticket_reply_disabled:boolean;
  dashboard_logo_attachment_id:number;
  dashboard_logo_url:string;
  portal_logo_attachment_id:number;
  portal_logo_url:string;
  default_logo_url:string;
  file_upload_enabled:boolean;
  file_upload_max_size_mb:number;
  file_upload_allowed_groups:string[];
  attachment_popup_preview_enabled:boolean;
  ticket_status_labels:Record<'open'|'pending'|'answered'|'resolved'|'closed',string>;
  style_palette:string;
  style_palettes:Record<string,{name:string;primary:string;primary_hover:string;primary_active:string;primary_soft:string;link:string;button:string;button_hover:string;button_active:string;accent:string;dark:string}>;
  custom_css:string;
  purchase_provider_field_label:string;
  page_options:Array<{id:number;title:string;url:string}>;
  wordpress_registration_enabled:boolean;
  registration_enabled:boolean;
}

type GeneralDraft = Pick<GeneralSettings,
  'registration_override'|'disable_registration_form'|'disable_guest_ticket_creation'|'allow_shared_purchase_codes'|
  'client_user_default_role'|'support_portal_page_id'|'shortcode_mode'|
  'footer_copyright_text'|'portal_page_title'|'remove_powered_by_branding'|'wordpress_auth_enabled'|
  'delete_data_on_uninstall'|
  'wordpress_login_url'|'wordpress_registration_url'
  |'wordpress_profile_enabled'
  |'sequential_track_id_enabled'|'sequential_track_id_prefix'|'sequential_track_id_length'
  |'ticket_list_auto_refresh_enabled'|'ticket_list_auto_refresh_interval'
  |'multiple_role_selector_enabled'|'customer_ticket_close_enabled'|'closed_ticket_reply_disabled'
  |'dashboard_logo_attachment_id'|'dashboard_logo_url'
  |'portal_logo_attachment_id'|'portal_logo_url'
  |'file_upload_enabled'|'file_upload_max_size_mb'|'file_upload_allowed_groups'|'attachment_popup_preview_enabled'
  |'ticket_status_labels'
  |'style_palette'|'custom_css'
  |'purchase_provider_field_label'
>;

const fileGroups=[
  ['photos','Photos','JPG, JPEG, PNG, WEBP, GIF'],['videos','Videos','MP4, WEBM, MOV, AVI, OGV'],
  ['audios','Audios','MP3, WAV, AAC, OGG, FLAC, M4A, WMA'],['docs','Docs','DOC, DOCX, XLS, XLSX'],
  ['text','Text','TXT'],['csv','CSV','CSV'],['pdf','PDF','PDF'],['zip','Zip','ZIP'],
  ['json','JSON','JSON'],['models','3D Models','STL'],['medical','Medical Images','DCM'],
] as const;

interface MediaAttachment { id:number; type:string; url:string; }
interface MediaFrame {
  on:(event:'select',callback:()=>void)=>void;
  open:()=>void;
  state:()=>{get:(key:'selection')=>{first:()=>{toJSON:()=>MediaAttachment}}};
}
type MediaWindow = Window & typeof globalThis & {wp?:{media:(options:Record<string,unknown>)=>MediaFrame}};

const draftFrom = (settings:GeneralSettings):GeneralDraft => ({
  registration_override:settings.registration_override,
  disable_registration_form:settings.disable_registration_form,
  disable_guest_ticket_creation:settings.disable_guest_ticket_creation,
  allow_shared_purchase_codes:settings.allow_shared_purchase_codes,
  client_user_default_role:settings.client_user_default_role,
  support_portal_page_id:settings.support_portal_page_id,
  shortcode_mode:settings.shortcode_mode,
  footer_copyright_text:settings.footer_copyright_text,
  portal_page_title:settings.portal_page_title,
  remove_powered_by_branding:settings.remove_powered_by_branding,
  delete_data_on_uninstall:settings.delete_data_on_uninstall,
  wordpress_auth_enabled:settings.wordpress_auth_enabled,
  wordpress_login_url:settings.wordpress_login_url,
  wordpress_registration_url:settings.wordpress_registration_url,
  wordpress_profile_enabled:settings.wordpress_profile_enabled,
  sequential_track_id_enabled:settings.sequential_track_id_enabled,
  sequential_track_id_prefix:settings.sequential_track_id_prefix,
  sequential_track_id_length:settings.sequential_track_id_length,
  ticket_list_auto_refresh_enabled:settings.ticket_list_auto_refresh_enabled,
  ticket_list_auto_refresh_interval:settings.ticket_list_auto_refresh_interval,
  multiple_role_selector_enabled:settings.multiple_role_selector_enabled,
  customer_ticket_close_enabled:settings.customer_ticket_close_enabled,
  closed_ticket_reply_disabled:settings.closed_ticket_reply_disabled,
  dashboard_logo_attachment_id:settings.dashboard_logo_attachment_id,
  dashboard_logo_url:settings.dashboard_logo_url,
  portal_logo_attachment_id:settings.portal_logo_attachment_id,
  portal_logo_url:settings.portal_logo_url,
  file_upload_enabled:settings.file_upload_enabled,
  file_upload_max_size_mb:settings.file_upload_max_size_mb,
  file_upload_allowed_groups:settings.file_upload_allowed_groups,
  attachment_popup_preview_enabled:settings.attachment_popup_preview_enabled,
  ticket_status_labels:settings.ticket_status_labels,
  style_palette:settings.style_palette,
  custom_css:settings.custom_css,
  purchase_provider_field_label:settings.purchase_provider_field_label,
});

export function GeneralWorkspace() {
	const { message } = App.useApp();
	const [settings, setSettings] = useState<GeneralSettings | null>(null);
	const [draft, setDraft] = useState<GeneralDraft | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [activeTab, setActiveTab] = useState<string>('main');

	const load = useCallback(() => {
		setError(null);
		return adminGet<GeneralSettings>('settings/general')
			.then(response => { setSettings(response.data); setDraft(draftFrom(response.data)); })
			.catch(reason => setError(reason instanceof Error ? reason.message : 'General settings could not be loaded.'));
	}, []);
	useEffect(() => { void load(); }, [load]);

	const changed = useMemo(() => settings !== null && draft !== null && JSON.stringify(draft) !== JSON.stringify(draftFrom(settings)), [draft, settings]);
	const update = (changes: Partial<GeneralDraft>) => setDraft(current => (current ? { ...current, ...changes } : current));

	if (!settings || !draft) return error ? <RequestState title="General settings unavailable" message={error} retry={() => void load()} /> : <Preloader label="Loading general settings…" />;

	const save = async () => {
		setSaving(true);
		try {
			const response = await adminPut<GeneralSettings>('settings/general', draft);
			setSettings(response.data);
			setDraft(draftFrom(response.data));
			void message.success('General settings saved.');
			if (activeTab === 'logo') {
				const dashboardLogo = document.querySelector<HTMLImageElement>('.sbay-admin-php-brand img');
				if (dashboardLogo) dashboardLogo.src = response.data.dashboard_logo_url;
			}
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'General settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const chooseLogo = (kind: 'dashboard' | 'portal') => {
		const media = (window as MediaWindow).wp?.media;
		if (!media) { void message.error('The WordPress media library is unavailable.'); return; }
		const frame = media({ title: `Choose ${kind} logo`, button: { text: 'Use this logo' }, library: { type: 'image' }, multiple: false });
		frame.on('select', () => {
			const attachment = frame.state().get('selection').first().toJSON();
			if (attachment.type !== 'image') { void message.error('Please select an image.'); return; }
			update(kind === 'dashboard'
				? { dashboard_logo_attachment_id: attachment.id, dashboard_logo_url: attachment.url }
				: { portal_logo_attachment_id: attachment.id, portal_logo_url: attachment.url });
		});
		frame.open();
	};
	const removeLogo = (kind: 'dashboard' | 'portal') => update(kind === 'dashboard'
		? { dashboard_logo_attachment_id: 0, dashboard_logo_url: settings.default_logo_url }
		: { portal_logo_attachment_id: 0, portal_logo_url: settings.default_logo_url });

	const effectiveRegistration = !draft.disable_registration_form && (draft.registration_override || settings.wordpress_registration_enabled);
	const portalUrl = settings.page_options.find(page => page.id === draft.support_portal_page_id)?.url ?? settings.support_portal_url;
	const valid = draft.footer_copyright_text.trim() !== '' && draft.purchase_provider_field_label.trim() !== '' && !Object.values(draft.ticket_status_labels).some(label => label.trim() === '');
	const help = (text: ReactNode) => <Tooltip title={text}><QuestionCircleOutlined style={{ marginLeft: 6, color: 'rgba(0,0,0,.45)' }} /></Tooltip>;
	const toggle = (label: ReactNode, key: keyof GeneralDraft, extra?: ReactNode, tip?: ReactNode, disabled = false, href?: string) => (
		<Form.Item label={<span>{label}{extra || tip ? help(extra && tip ? <>{extra}<br />{tip}</> : (extra ?? tip)) : null}{href ? <a className="sbay-setting-link" href={href} target="_blank" rel="noreferrer" aria-label="Open in a new window"><ExportOutlined /></a> : null}</span>}>
			<Switch disabled={saving || disabled} checked={Boolean(draft[key])} onChange={checked => update({ [key]: checked } as Partial<GeneralDraft>)} />
		</Form.Item>
	);
	const text = (label: ReactNode, key: 'footer_copyright_text' | 'portal_page_title' | 'wordpress_login_url' | 'wordpress_registration_url' | 'purchase_provider_field_label', extra?: ReactNode, props: { maxLength?: number; placeholder?: string; type?: string } = {}) => (
		<Form.Item label={extra ? <span>{label}{help(extra)}</span> : label}>
			<Input disabled={saving} value={draft[key]} onChange={event => update({ [key]: event.target.value } as Partial<GeneralDraft>)} {...props} />
		</Form.Item>
	);

	const main = (
		<Form layout="vertical">
			<div className="sbay-setting-group">
			{toggle('Override WordPress registration setting.', 'registration_override', undefined, <>Allow SupportBay to create user accounts even if WordPress “Anyone can register” is off. Turn OFF to strictly follow WordPress&apos;s global setting.</>, false, new URL('options-general.php', window.location.href).href)}
			{toggle('Disable registration form.', 'disable_registration_form')}
			{toggle('Disable guest ticket creation.', 'disable_guest_ticket_creation')}
			</div>
			<div className="sbay-setting-group">
			<Form.Item label={<span>Client User Default Role{help("New SupportBay registrations receive this WordPress role. Choose a staff role only when public registration is intentionally restricted.")}</span>}>
				<Select disabled={saving} value={draft.client_user_default_role} onChange={value => update({ client_user_default_role: value })} options={settings.role_options.map(role => ({ value: role.slug, label: role.name }))} />
			</Form.Item>
			</div>
			<div className="sbay-setting-group">
			<Form.Item label="Support Portal Page" extra={<>Visit: <a href={portalUrl} target="_blank" rel="noreferrer">Support Portal</a></>}>
				<Select disabled={saving} value={draft.support_portal_page_id} onChange={value => update({ support_portal_page_id: value })} options={[{ value: 0, label: 'No portal page selected' }, ...settings.page_options.map(page => ({ value: page.id, label: page.title }))]} />
			</Form.Item>
			{toggle(<>Enable <code>[supportbay]</code> shortcode.</>, 'shortcode_mode')}
			{draft.shortcode_mode ? <Alert type="info" showIcon title={<>Add the shortcode <code>[supportbay]</code> to any WordPress page to show the support portal there. The selected Support Portal Page continues to work independently.</>} style={{ marginBottom: 16 }} /> : null}
			</div>
			<div className="sbay-setting-group">
			{text('Footer Copyright Text', 'footer_copyright_text', <>Use <code>{'{year}'}</code> for the current year and <code>{'{site_name}'}</code> for the clickable site name.</>)}
			{text('Portal Page Title', 'portal_page_title', <>Browser tab title shown on the front-end portal. Leave empty to use the default “<code>{'{site_name}'}</code> — Support Portal”.</>, { maxLength: 120 })}
			{toggle('Remove ‘powered by’ branding.', 'remove_powered_by_branding')}
			{toggle('Delete all SupportBay data when the plugin is uninstalled.', 'delete_data_on_uninstall', undefined, 'OFF preserves tickets, settings, roles, and attachments. ON permanently removes all SupportBay data only when the plugin is deleted from WordPress.')}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable WordPress login & registration.', 'wordpress_auth_enabled')}
			{draft.wordpress_auth_enabled ? (
				<>
					{text('Login Page Link', 'wordpress_login_url', 'Leave empty to use the native WordPress login page.', { type: 'url', placeholder: 'Native WordPress login' })}
					{text('Registration Link', 'wordpress_registration_url', 'Leave empty to use the native WordPress registration page.', { type: 'url', placeholder: 'Native WordPress registration' })}
				</>
			) : null}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable WordPress profile link.', 'wordpress_profile_enabled')}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable Sequential Ticket Track ID.', 'sequential_track_id_enabled')}
			{draft.sequential_track_id_enabled ? (
				<>
					<Form.Item label={<span>Prefix{help("Optional letters, numbers, hyphens, or underscores.")}</span>}>
						<Input maxLength={20} disabled={saving} value={draft.sequential_track_id_prefix} placeholder="TKT-" onChange={event => update({ sequential_track_id_prefix: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} />
					</Form.Item>
					<Form.Item label={<span>Length{help("Number of random uppercase hexadecimal characters.")}</span>}>
						<InputNumber min={6} max={32} disabled={saving} value={draft.sequential_track_id_length} onChange={value => update({ sequential_track_id_length: Math.min(32, Math.max(6, Number(value) || 6)) })} />
					</Form.Item>
					<Typography.Paragraph>Preview: <strong>{draft.sequential_track_id_prefix}{'1D4FF13D'.repeat(4).slice(0, draft.sequential_track_id_length)}</strong></Typography.Paragraph>
				</>
			) : null}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable ticket list auto-refresh.', 'ticket_list_auto_refresh_enabled')}
			{draft.ticket_list_auto_refresh_enabled ? (
				<Form.Item label={<span>Auto refresh interval{help('Minimum value is 5 seconds.')}</span>} required>
					<InputNumber style={{ width: 160 }} min={5} max={3600} disabled={saving} suffix="Seconds" value={draft.ticket_list_auto_refresh_interval} onChange={value => update({ ticket_list_auto_refresh_interval: Math.min(3600, Math.max(5, Number(value) || 5)) })} />
				</Form.Item>
			) : null}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable ticket close option for customers.', 'customer_ticket_close_enabled', undefined, 'Shows the Close and Submit & Close Ticket buttons on the customer ticket page.')}
			{toggle('Disable closed ticket reply.', 'closed_ticket_reply_disabled', undefined, 'When enabled, customers cannot reopen a closed ticket to reply.')}
			</div>
			<div className="sbay-setting-group">
			{toggle('Enable multiple role selector for users.', 'multiple_role_selector_enabled', undefined, 'Replaces the single Role dropdown on WordPress user profile screens with a checkbox list, so a user can hold several roles.')}
			</div>
			<div className="sbay-setting-group">
			{toggle('Allow the same purchase code on multiple customer accounts.', 'allow_shared_purchase_codes', undefined, 'A client, developer or manager of the same licence can each open tickets with one purchase code. Turn OFF to let only the first customer who uses a code create tickets with it.')}
			{text('Ticket Form Provider Field Label', 'purchase_provider_field_label', 'Displayed only when more than one purchase-verification provider is available.', { maxLength: 100 })}
			<Typography.Paragraph>Effective registration: <strong>{effectiveRegistration ? 'Enabled' : 'Disabled'}</strong></Typography.Paragraph>
			</div>
		</Form>
	);

	const logo = (kind: 'dashboard' | 'portal', title: string, description: string) => {
		const url = kind === 'dashboard' ? draft.dashboard_logo_url : draft.portal_logo_url;
		const id = kind === 'dashboard' ? draft.dashboard_logo_attachment_id : draft.portal_logo_attachment_id;
		return (
			<div className="sbay-logo-card">
				<div><Typography.Text strong>{title}</Typography.Text><div><Typography.Text type="secondary">{description}</Typography.Text></div></div>
				<figure><img src={url} alt={`${title} preview`} /></figure>
				<Space>
					<Button icon={<UploadOutlined />} disabled={saving} onClick={() => chooseLogo(kind)}>Upload</Button>
					<Button danger icon={<DeleteOutlined />} disabled={saving || id === 0} onClick={() => removeLogo(kind)}>Remove</Button>
				</Space>
			</div>
		);
	};

	const file = (
		<Form layout="vertical">
			<Form.Item label={<span>File upload{help("Turn this ON to allow customers to upload files while submitting tickets.")}</span>}>
				<Switch disabled={saving} checked={draft.file_upload_enabled} onChange={checked => update({ file_upload_enabled: checked, ...(!checked ? { attachment_popup_preview_enabled: false } : {}) })} />
			</Form.Item>
			<Form.Item label={<span>Max File Size{help("Set the maximum size for each customer upload.")}</span>}>
				<InputNumber min={1} max={100} suffix="MB" disabled={saving || !draft.file_upload_enabled} value={draft.file_upload_max_size_mb} onChange={value => update({ file_upload_max_size_mb: Math.min(100, Math.max(1, Number(value) || 1)) })} />
			</Form.Item>
			<Form.Item label={<span>Allowed File Types{help("Define permissible file formats.")}</span>}>
				<Checkbox.Group
					disabled={saving || !draft.file_upload_enabled}
					className="sbay-file-groups"
					value={draft.file_upload_allowed_groups}
					onChange={values => update({ file_upload_allowed_groups: values as string[] })}
					options={fileGroups.map(([slug, label, extensions]) => ({ value: slug, label: <span><strong>{label}</strong> <Typography.Text type="secondary" style={{ fontSize: 12 }}>{extensions}</Typography.Text></span> }))}
				/>
			</Form.Item>
			<Form.Item label="Popup for photos & PDF">
				<Switch disabled={saving || !draft.file_upload_enabled} checked={draft.attachment_popup_preview_enabled} onChange={checked => update({ attachment_popup_preview_enabled: checked })} />
			</Form.Item>
		</Form>
	);

	const status = (
		<Form layout="vertical">
			<Typography.Paragraph type="secondary">Rename ticket status labels to suit your workflow. Internal status values remain unchanged.</Typography.Paragraph>
			{(Object.keys(draft.ticket_status_labels) as Array<keyof typeof draft.ticket_status_labels>).map(key => (
				<Form.Item label={`${key.charAt(0).toUpperCase()}${key.slice(1)} status`} key={key}>
					<Input maxLength={50} disabled={saving} value={draft.ticket_status_labels[key]} onChange={event => update({ ticket_status_labels: { ...draft.ticket_status_labels, [key]: event.target.value } })} />
				</Form.Item>
			))}
		</Form>
	);

	const style = (
		<Form layout="vertical">
			<Form.Item label={<span>Color Palette{help("Choose a predefined color palette for the SupportBay interface.")}</span>}>
				<div className="sbay-palettes">
					{Object.entries(settings.style_palettes).map(([slug, palette]) => (
						<button type="button" key={slug} disabled={saving} className={`sbay-palettes__item${draft.style_palette === slug ? ' is-selected' : ''}`} onClick={() => update({ style_palette: slug })} aria-pressed={draft.style_palette === slug}>
							<span className="sbay-palettes__swatches" aria-hidden="true">
								<i style={{ backgroundColor: palette.primary }} /><i style={{ backgroundColor: palette.button }} /><i style={{ backgroundColor: palette.primary_soft }} /><i style={{ backgroundColor: palette.accent }} /><i style={{ backgroundColor: palette.dark }} />
							</span>
							<strong>{palette.name}</strong>
						</button>
					))}
				</div>
			</Form.Item>
			<Form.Item label={<span>Custom CSS{help("Loaded only on SupportBay admin and portal screens. HTML, imports, scripts, and unsafe CSS expressions are removed.")}</span>}>
				<Input.TextArea rows={14} maxLength={20000} disabled={saving} value={draft.custom_css} onChange={event => update({ custom_css: event.target.value })} placeholder={'.sbay-portal-layout {\n  /* Your styles */\n}'} />
			</Form.Item>
		</Form>
	);

	return (
		<SettingsPanel title="General" dirty={changed} saving={saving} canSave={valid} onSave={() => void save()} onDiscard={() => { setDraft(draftFrom(settings)); setError(null); }}>
			{error ? <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} /> : null}
			<Tabs
				activeKey={activeTab}
				onChange={setActiveTab}
				items={[
					{ key: 'main', label: 'Main', children: main },
					{ key: 'logo', label: 'Logo', children: <div className="sbay-logo-cards">{logo('dashboard', 'Dashboard Logo', 'Displayed in the SupportBay WordPress administration header.')}{logo('portal', 'Portal Logo', 'Upload the main logo displayed on the front-end ticket page.')}</div> },
					{ key: 'file', label: 'File', children: file },
					{ key: 'status', label: 'Status', children: status },
					{ key: 'style', label: 'Style', children: style },
				]}
			/>
		</SettingsPanel>
	);
}
