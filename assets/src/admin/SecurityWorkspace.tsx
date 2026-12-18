import { QuestionCircleOutlined } from '@ant-design/icons';
import { App, Checkbox, Form, Input, Switch, Tooltip } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface SecuritySettings { recaptcha_v3_enabled: boolean; recaptcha_v3_site_key: string; recaptcha_v3_secret_key: string; recaptcha_v3_secret_configured: boolean; recaptcha_v3_show_login: boolean; recaptcha_v3_show_guest_ticket: boolean; recaptcha_v3_show_registration: boolean; recaptcha_v3_hide_badge: boolean }
type Draft = Omit<SecuritySettings, 'recaptcha_v3_secret_configured'>;
const draftFrom = (s: SecuritySettings): Draft => ({ recaptcha_v3_enabled: s.recaptcha_v3_enabled, recaptcha_v3_site_key: s.recaptcha_v3_site_key, recaptcha_v3_secret_key: '', recaptcha_v3_show_login: s.recaptcha_v3_show_login, recaptcha_v3_show_guest_ticket: s.recaptcha_v3_show_guest_ticket, recaptcha_v3_show_registration: s.recaptcha_v3_show_registration, recaptcha_v3_hide_badge: s.recaptcha_v3_hide_badge });

export function SecurityWorkspace() {
	const { message } = App.useApp();
	const [settings, setSettings] = useState<SecuritySettings | null>(null);
	const [draft, setDraft] = useState<Draft | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(() => {
		setError(null);
		return adminGet<SecuritySettings>('settings/general').then(r => { setSettings(r.data); setDraft(draftFrom(r.data)); }).catch(e => setError(e instanceof Error ? e.message : 'Security settings could not be loaded.'));
	}, []);
	useEffect(() => { void load(); }, [load]);
	const changed = useMemo(() => (settings && draft ? JSON.stringify(draft) !== JSON.stringify(draftFrom(settings)) : false), [settings, draft]);

	if (!settings || !draft) return error ? <RequestState title="Security settings unavailable" message={error} retry={() => void load()} /> : <Preloader label="Loading security settings…" />;

	const update = (c: Partial<Draft>) => setDraft(v => (v ? { ...v, ...c } : v));
	const valid = !draft.recaptcha_v3_enabled || (draft.recaptcha_v3_site_key.trim() !== '' && (draft.recaptcha_v3_secret_key.trim() !== '' || settings.recaptcha_v3_secret_configured));
	const off = saving || !draft.recaptcha_v3_enabled;
	const save = async () => {
		setSaving(true);
		try {
			const r = await adminPut<SecuritySettings>('settings/general', draft);
			setSettings(r.data);
			setDraft(draftFrom(r.data));
			void message.success('Security settings saved.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Security settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};

	return (
		<SettingsPanel title="Security" description="reCAPTCHA (v3) abuse protection." dirty={changed} saving={saving} canSave={valid} onSave={() => void save()} onDiscard={() => setDraft(draftFrom(settings))}>
			<Form layout="vertical">
				<Form.Item label="reCAPTCHA (v3)" extra={draft.recaptcha_v3_enabled ? 'Click to disable.' : 'Click to enable.'}>
					<Switch disabled={saving} checked={draft.recaptcha_v3_enabled} onChange={checked => update({ recaptcha_v3_enabled: checked })} />
				</Form.Item>
				<Form.Item label="Site Key" required>
					<Input autoComplete="off" disabled={off} value={draft.recaptcha_v3_site_key} onChange={e => update({ recaptcha_v3_site_key: e.target.value })} />
				</Form.Item>
				<Form.Item
					label={<span>Secret Key <Tooltip title="Stored encrypted. Leave blank to keep the configured secret."><QuestionCircleOutlined /></Tooltip></span>}
					required
				>
					<Input.Password autoComplete="new-password" disabled={off} value={draft.recaptcha_v3_secret_key} placeholder={settings.recaptcha_v3_secret_configured ? 'Configured — enter to replace' : ''} onChange={e => update({ recaptcha_v3_secret_key: e.target.value })} />
				</Form.Item>
				<Form.Item label="Display Options">
					<Checkbox.Group
						disabled={off}
						style={{ display: 'grid', gap: 8 }}
						value={[draft.recaptcha_v3_show_login && 'login', draft.recaptcha_v3_show_guest_ticket && 'ticket', draft.recaptcha_v3_show_registration && 'registration'].filter(Boolean) as string[]}
						onChange={values => update({ recaptcha_v3_show_login: values.includes('login'), recaptcha_v3_show_guest_ticket: values.includes('ticket'), recaptcha_v3_show_registration: values.includes('registration') })}
						options={[{ value: 'login', label: 'Show in Login Form' }, { value: 'ticket', label: 'Show in Ticket Form (If not logged in)' }, { value: 'registration', label: 'Show in Registration Form' }]}
					/>
				</Form.Item>
				<Form.Item label="Hide reCAPTCHA Badge">
					<Switch disabled={off} checked={draft.recaptcha_v3_hide_badge} onChange={checked => update({ recaptcha_v3_hide_badge: checked })} />
				</Form.Item>
			</Form>
		</SettingsPanel>
	);
}
