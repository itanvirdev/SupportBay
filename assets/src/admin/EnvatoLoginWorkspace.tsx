import { CheckOutlined, CopyOutlined } from '@ant-design/icons';
import { App, Button, Form, Input, Space, Switch, Tabs, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPost, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface ProviderItem { id: number; slug: string; name: string; status: 'enabled' | 'disabled' }
interface ConfigurationField {
	key: string; label: string; type: 'text' | 'secret' | 'url' | 'toggle' | 'readonly';
	required: boolean; description: string | null; value: string; configured: boolean | null; group: 'main' | 'oauth';
}
interface ConfigurationForm { provider: string; configured: boolean; fields: ConfigurationField[] }

const configuredSecretMask = '••••••••••••';
const formValues = (form: ConfigurationForm) => Object.fromEntries(
	form.fields.map(field => [field.key, field.type === 'secret' && field.configured ? configuredSecretMask : String(field.value ?? '')])
);
const permissions = [
	'View and search Envato sites', 'View the user’s Envato Account username', 'View the user’s email address',
	'View the user’s account profile details', 'View the user’s account financial history',
	'Download the user’s purchased items', 'View the user’s items’ sales history',
	'Verify purchases of the user’s items', 'List purchases the user has made',
	'Verify purchases the user has made', 'View the user’s purchases of the app creator’s items',
];

interface EnvatoLoginWorkspaceProps { tab: 'main' | 'oauth'; onTabChange: (tab: 'main' | 'oauth') => void }

export function EnvatoLoginWorkspace({ tab, onTabChange }: EnvatoLoginWorkspaceProps) {
	const { message } = App.useApp();
	const [provider, setProvider] = useState<ProviderItem | null>(null);
	const [configuration, setConfiguration] = useState<ConfigurationForm | null>(null);
	const [values, setValues] = useState<Record<string, string>>({});
	const [savedValues, setSavedValues] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		setError(null);
		try {
			const providers = await adminGet<ProviderItem[]>('providers');
			const envato = providers.data.find(item => item.slug === 'envato') ?? null;
			setProvider(envato);
			if (!envato) return;
			const response = await adminGet<ConfigurationForm>(`providers/${envato.id}/configuration`);
			const next = formValues(response.data);
			setConfiguration(response.data);
			setValues(next);
			setSavedValues(next);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : 'Envato settings could not be loaded.');
		}
	}, []);
	useEffect(() => { void load(); }, [load]);

	const changed = useMemo(() => JSON.stringify(values) !== JSON.stringify(savedValues), [values, savedValues]);
	const fields = configuration?.fields.filter(field => field.group === tab) ?? [];
	const enableKey = tab === 'main' ? 'purchase_verification_enabled' : 'oauth_login_enabled';
	const enabled = values[enableKey] === '1';
	const enableField = fields.find(field => field.key === enableKey);
	const detailFields = fields.filter(field => field.key !== enableKey);
	const valid = !enabled || detailFields.every(field => !field.required || field.type === 'toggle' || field.type === 'readonly' || (values[field.key] ?? '').trim() !== '');

	if (error && !configuration) return <RequestState compact title="Envato settings unavailable" message={error} retry={() => void load()} />;
	if (!provider) return <RequestState compact title="Envato integration unavailable" message="The Envato integration is not registered on this installation." />;
	if (!configuration) return <Preloader label="Loading Envato settings…" compact />;

	const save = async () => {
		setSaving(true);
		try {
			const settings = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === configuredSecretMask ? '' : value]));
			const response = await adminPut<ConfigurationForm>(`providers/${provider.id}/configuration`, { settings });
			if ((values.oauth_login_enabled === '1' || values.purchase_verification_enabled === '1') && provider.status !== 'enabled') {
				await adminPost(`providers/${provider.id}/enable`, {});
				setProvider({ ...provider, status: 'enabled' });
			}
			const next = formValues(response.data);
			setConfiguration(response.data);
			setValues(next);
			setSavedValues(next);
			void message.success('Envato settings saved.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Envato settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const copy = async (value: string) => {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(value);
			} else {
				const textarea = document.createElement('textarea');
				textarea.value = value; textarea.style.position = 'fixed'; textarea.style.opacity = '0';
				document.body.appendChild(textarea); textarea.select();
				const copied = document.execCommand('copy');
				textarea.remove();
				if (!copied) throw new Error('Copy failed');
			}
			void message.success('Confirmation URL copied.');
		} catch {
			void message.error('Confirmation URL could not be copied.');
		}
	};
	const set = (key: string, value: string) => setValues(current => ({ ...current, [key]: value }));

	const control = (field: ConfigurationField) => {
		if (field.type === 'toggle') {
			return <Form.Item key={field.key} label={field.label}><Switch disabled={saving} checked={values[field.key] === '1'} onChange={checked => set(field.key, checked ? '1' : '0')} /></Form.Item>;
		}
		const common = { disabled: saving, name: `sbay_envato_${field.key}`, spellCheck: false as const, value: values[field.key] ?? '' };
		return (
			<Form.Item key={field.key} label={field.label} required={field.required} extra={field.description}>
				{field.type === 'readonly' ? (
					<Space.Compact style={{ width: '100%' }}>
						<Input {...common} readOnly />
						<Button icon={<CopyOutlined />} aria-label="Copy confirmation URL" onClick={() => void copy(values[field.key] ?? '')} />
					</Space.Compact>
				) : field.type === 'secret' ? (
					<Input.Password
						{...common}
						autoComplete="new-password"
						placeholder="Enter the Secret Application Key"
						onFocus={() => { if (values[field.key] === configuredSecretMask) set(field.key, ''); }}
						onBlur={() => { if (field.configured && values[field.key] === '') set(field.key, configuredSecretMask); }}
						onChange={event => set(field.key, event.target.value)}
					/>
				) : (
					<Input {...common} autoComplete="off" type={field.type === 'url' ? 'url' : 'text'} onChange={event => set(field.key, event.target.value)} />
				)}
			</Form.Item>
		);
	};

	return (
		<SettingsPanel
			title="Envato"
			description="Configure Envato purchase verification, login, and registration."
			dirty={changed}
			saving={saving}
			canSave={valid}
			onSave={() => void save()}
			onDiscard={() => setValues(savedValues)}
		>
			<Tabs activeKey={tab} onChange={key => onTabChange(key as 'main' | 'oauth')} items={[{ key: 'main', label: 'Main' }, { key: 'oauth', label: 'Login with Envato' }]} />
			<Form layout="vertical">
				{enableField ? control(enableField) : null}
				{tab === 'main' && enabled ? (
					<div className="sbay-token-guide">
						<Typography.Title level={5}>Step 2: Create an Envato API Token</Typography.Title>
						<Typography.Paragraph>Visit <a href="https://build.envato.com/" target="_blank" rel="noreferrer">Envato API Website</a> and sign in to your account. Navigate to <strong>My Apps</strong>, scroll to <strong>Your Personal Tokens</strong>, then select <strong>Create a new token</strong>.</Typography.Paragraph>
						<Typography.Text strong>Permissions to select while creating the token:</Typography.Text>
						<ul>{permissions.map(permission => <li key={permission}><CheckOutlined style={{ color: 'var(--sbay-green, #216e52)', marginRight: 6 }} />{permission}</li>)}</ul>
					</div>
				) : null}
				{enabled ? detailFields.map(control) : null}
			</Form>
		</SettingsPanel>
	);
}
