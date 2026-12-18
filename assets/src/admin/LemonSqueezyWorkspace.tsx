import { App, Form, Input, InputNumber, Select, Switch } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPost, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface Provider { id: number; slug: string; name: string; status: 'enabled' | 'disabled' }
interface Field { key: string; label: string; type: 'text' | 'toggle'; required: boolean; description: string | null; value: string; group: string }
interface ProviderForm { provider: string; configured: boolean; fields: Field[] }
const toValues = (fields: Field[]) => Object.fromEntries(fields.map(field => [field.key, String(field.value ?? '')]));

export function LemonSqueezyWorkspace() {
	const { message } = App.useApp();
	const [provider, setProvider] = useState<Provider | null>(null);
	const [configuration, setConfiguration] = useState<ProviderForm | null>(null);
	const [values, setValues] = useState<Record<string, string>>({});
	const [saved, setSaved] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		setError(null);
		try {
			const providers = await adminGet<Provider[]>('providers');
			const item = providers.data.find(candidate => candidate.slug === 'lemonsqueezy') ?? null;
			setProvider(item);
			if (!item) return;
			const form = await adminGet<ProviderForm>(`providers/${item.id}/configuration`);
			setConfiguration(form.data);
			const next = toValues(form.data.fields);
			setValues(next);
			setSaved(next);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : 'Lemon Squeezy settings could not be loaded.');
		}
	}, []);
	useEffect(() => { void load(); }, [load]);

	if (error && !configuration) return <RequestState compact title="Lemon Squeezy settings unavailable" message={error} retry={() => void load()} />;
	if (!provider) return <RequestState compact title="Lemon Squeezy integration unavailable" message="Reload this page after updating SupportBay so the integration can be provisioned." />;
	if (!configuration) return <Preloader label="Loading Lemon Squeezy settings…" compact />;

	const enabled = values.purchase_verification_enabled === '1';
	const customExpiryEnabled = values.custom_support_expiry_enabled === '1';
	const enableField = configuration.fields.find(field => field.key === 'purchase_verification_enabled');
	const detailFields = configuration.fields.filter(field => field.key !== 'purchase_verification_enabled'
		&& (!['custom_support_expiry_amount', 'custom_support_expiry_unit'].includes(field.key) || customExpiryEnabled));
	const set = (changes: Record<string, string>) => setValues(current => ({ ...current, ...changes }));
	const valid = !enabled || detailFields.every(field => !field.required || field.type === 'toggle' || (values[field.key] ?? '').trim() !== '');

	const save = async () => {
		setSaving(true);
		try {
			const response = await adminPut<ProviderForm>(`providers/${provider.id}/configuration`, { settings: values });
			if (enabled && provider.status !== 'enabled') {
				await adminPost(`providers/${provider.id}/enable`, {});
				setProvider({ ...provider, status: 'enabled' });
			}
			const next = toValues(response.data.fields);
			setConfiguration(response.data);
			setValues(next);
			setSaved(next);
			void message.success('Lemon Squeezy settings saved.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Lemon Squeezy settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const toggle = (field: Field) => (
		<Form.Item key={field.key} label={field.label} extra={field.description}>
			<Switch disabled={saving} checked={values[field.key] === '1'} onChange={checked => set({ [field.key]: checked ? '1' : '0', ...(field.key === 'custom_support_expiry_enabled' && checked ? { check_support_expiry: '1' } : {}) })} />
		</Form.Item>
	);
	const input = (field: Field) => {
		if (field.key === 'custom_support_expiry_unit') {
			return (
				<Form.Item key={field.key} label="Duration Unit">
					<Select disabled={saving} value={values[field.key] || 'years'} onChange={value => set({ [field.key]: value })} options={[{ value: 'days', label: 'Days' }, { value: 'months', label: 'Months' }, { value: 'years', label: 'Years' }]} />
				</Form.Item>
			);
		}
		return (
			<Form.Item key={field.key} label={field.label} required={field.required} extra={field.description}>
				{field.key === 'custom_support_expiry_amount'
					? <InputNumber min={1} disabled={saving} value={Number(values[field.key]) || undefined} onChange={value => set({ [field.key]: value === null ? '' : String(value) })} />
					: <Input disabled={saving} value={values[field.key] ?? ''} onChange={event => set({ [field.key]: event.target.value })} />}
			</Form.Item>
		);
	};

	return (
		<SettingsPanel
			title="Lemon Squeezy"
			description="Validate customer license keys before allowing support tickets."
			dirty={JSON.stringify(values) !== JSON.stringify(saved)}
			saving={saving}
			canSave={valid}
			onSave={() => void save()}
			onDiscard={() => setValues(saved)}
		>
			<Form layout="vertical">
				{enableField ? toggle(enableField) : null}
				{enabled ? detailFields.map(field => (field.type === 'toggle' ? toggle(field) : input(field))) : null}
			</Form>
		</SettingsPanel>
	);
}
