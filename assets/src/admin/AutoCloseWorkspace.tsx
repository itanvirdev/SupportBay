import { App, Checkbox, Form, InputNumber, Steps, Switch, Typography } from 'antd';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface Settings { auto_close_enabled: boolean; close_after_days: number; excluded_tag_ids: number[]; auto_trash_enabled: boolean; trash_after_days: number; auto_delete_enabled: boolean; delete_after_days: number; tag_options: Array<{ id: number; name: string }> }

export function AutoCloseWorkspace() {
	const { message } = App.useApp();
	const [settings, setSettings] = useState<Settings | null>(null);
	const [saved, setSaved] = useState<Settings | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(() => {
		setError(null);
		return adminGet<Settings>('settings/auto-close').then(response => { setSettings(response.data); setSaved(response.data); }).catch(reason => setError(reason instanceof Error ? reason.message : 'Auto-close settings could not be loaded.'));
	}, []);
	useEffect(() => { void load(); }, [load]);

	if (!settings || !saved) return error ? <RequestState title="Auto-close settings unavailable" message={error} retry={() => void load()} /> : <Preloader label="Loading auto-close settings…" />;

	const change = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings({ ...settings, [key]: value });
	const save = async () => {
		setSaving(true);
		try {
			const response = await adminPut<Settings>('settings/auto-close', settings);
			setSettings(response.data);
			setSaved(response.data);
			void message.success('Auto-close lifecycle settings saved.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const stage = (title: string, description: string, enabled: 'auto_close_enabled' | 'auto_trash_enabled' | 'auto_delete_enabled', days: 'close_after_days' | 'trash_after_days' | 'delete_after_days', dayLabel: string, extra?: ReactNode) => (
		<div className="sbay-stage">
			<Form.Item label={title} extra={description}>
				<Switch checked={settings[enabled]} onChange={checked => change(enabled, checked)} />
			</Form.Item>
			{settings[enabled] ? (
				<div className="sbay-stage__body">
					<Form.Item label={dayLabel} extra="Minimum interval: 1 day.">
						<InputNumber min={1} max={3650} value={settings[days]} onChange={value => change(days, Math.max(1, Number(value ?? 1)))} />
					</Form.Item>
					{extra}
				</div>
			) : null}
		</div>
	);

	return (
		<SettingsPanel
			title="Auto Close & Delete"
			description="Move inactive tickets through Closed, Trash, and permanent deletion using independent daily policies."
			dirty={JSON.stringify(settings) !== JSON.stringify(saved)}
			saving={saving}
			onSave={() => void save()}
			onDiscard={() => setSettings(saved)}
		>
			<Steps size="small" current={-1} style={{ marginBottom: 24 }} items={[{ title: 'Active' }, { title: 'Closed' }, { title: 'Trashed' }, { title: 'Permanently Deleted' }]} />
			<Form layout="vertical">
				{stage('Auto-Close Inactive Tickets', 'Close active tickets after the customer has not replied for the configured period.', 'auto_close_enabled', 'close_after_days', 'Close After (days)',
					<Form.Item label="Exclude Tags">
						{settings.tag_options.length ? (
							<Checkbox.Group value={settings.excluded_tag_ids} onChange={values => change('excluded_tag_ids', values as number[])} options={settings.tag_options.map(tag => ({ value: tag.id, label: tag.name }))} />
						) : <Typography.Text type="secondary">No active tags are available.</Typography.Text>}
					</Form.Item>
				)}
				{stage('Auto-Trash Closed Tickets', 'Move closed tickets to recoverable trash after the configured period.', 'auto_trash_enabled', 'trash_after_days', 'Trash After (days)')}
				{stage('Auto-Delete Trashed Tickets', 'Permanently remove trashed tickets and all associated data. This action is irreversible.', 'auto_delete_enabled', 'delete_after_days', 'Delete After (days)')}
			</Form>
		</SettingsPanel>
	);
}
