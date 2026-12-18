import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, DatePicker, Flex, Form, Input, Select, Switch, Tabs, TimePicker, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { Preloader } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { adminGet, adminPut } from './api';
import { SettingsPanel } from './SettingsPanel';

interface Day { day: number; all_day: boolean; start: string; end: string }
interface Holiday { name: string; start_date: string; end_date: string }
interface Settings {
	weekend_enabled: boolean; weekend_days: Day[]; weekend_portal_notice_enabled: boolean; weekend_portal_notice: string; weekend_email_enabled: boolean; weekend_email_content: string;
	holiday_enabled: boolean; holidays: Holiday[]; holiday_portal_notice_enabled: boolean; holiday_portal_notice: string; holiday_email_enabled: boolean; holiday_email_content: string; timezone: string;
}
const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const tabFromUrl = () => (new URLSearchParams(window.location.search).get('tab') === 'holiday' ? 'holiday' : 'weekend');
type Tab = 'weekend' | 'holiday';

export function WeekendHolidayWorkspace() {
	const { message } = App.useApp();
	const [tab, setTab] = useState<Tab>(tabFromUrl());
	const [settings, setSettings] = useState<Settings | null>(null);
	const [saved, setSaved] = useState<Settings | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(() => {
		setError(null);
		return adminGet<Settings>('settings/weekend-holiday').then(response => { setSettings(response.data); setSaved(response.data); }).catch(reason => setError(reason instanceof Error ? reason.message : 'Settings could not be loaded.'));
	}, []);
	useEffect(() => { void load(); }, [load]);
	useEffect(() => {
		const pop = () => setTab(tabFromUrl());
		window.addEventListener('popstate', pop);
		return () => window.removeEventListener('popstate', pop);
	}, []);

	if (!settings || !saved) return error ? <RequestState title="Weekend and holiday settings unavailable" message={error} retry={() => void load()} /> : <Preloader label="Loading weekend and holiday settings…" />;

	const navigate = (next: string) => {
		const url = new URL(window.location.href);
		url.searchParams.set('tab', next);
		window.history.pushState({}, '', url);
		setTab(next as Tab);
	};
	const change = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings(current => (current ? { ...current, [key]: value } : current));
	const save = async () => {
		setSaving(true);
		try {
			const response = await adminPut<Settings>('settings/weekend-holiday', settings);
			setSettings(response.data);
			setSaved(response.data);
			void message.success('Weekend and holiday settings saved.');
		} catch (reason) {
			void message.error(reason instanceof Error ? reason.message : 'Settings could not be saved.');
		} finally {
			setSaving(false);
		}
	};
	const notices = (prefix: 'weekend' | 'holiday') => {
		const portalOn = `${prefix}_portal_notice_enabled` as const;
		const portal = `${prefix}_portal_notice` as const;
		const emailOn = `${prefix}_email_enabled` as const;
		const email = `${prefix}_email_content` as const;
		return (
			<>
				<Form.Item label="Show Portal Notice"><Switch checked={settings[portalOn]} onChange={checked => change(portalOn, checked)} /></Form.Item>
				{settings[portalOn] ? <Form.Item label="Portal Notice Content"><Input.TextArea rows={4} value={settings[portal]} onChange={event => change(portal, event.target.value)} /></Form.Item> : null}
				<Form.Item label="Send Email Notice"><Switch checked={settings[emailOn]} onChange={checked => change(emailOn, checked)} /></Form.Item>
				{settings[emailOn] ? (
					<Form.Item label="Email Content" extra={`Variables: {{ticket_user}}, {{site_name}}`}>
						<Input.TextArea rows={9} value={settings[email]} onChange={event => change(email, event.target.value)} />
					</Form.Item>
				) : null}
			</>
		);
	};
	const setDay = (index: number, changes: Partial<Day>) => change('weekend_days', settings.weekend_days.map((item, i) => (i === index ? { ...item, ...changes } : item)));
	const setHoliday = (index: number, changes: Partial<Holiday>) => change('holidays', settings.holidays.map((item, i) => (i === index ? { ...item, ...changes } : item)));

	const weekend = (
		<Form layout="vertical">
			<Form.Item label="Weekend Status"><Switch checked={settings.weekend_enabled} onChange={checked => change('weekend_enabled', checked)} /></Form.Item>
			{settings.weekend_enabled ? (
				<>
					<Flex justify="space-between" align="center" style={{ marginBottom: 12 }}>
						<Typography.Text strong>Weekend Days</Typography.Text>
						<Button icon={<PlusOutlined />} onClick={() => change('weekend_days', [...settings.weekend_days, { day: 6, all_day: true, start: '', end: '' }])}>Add Weekend Day</Button>
					</Flex>
					{settings.weekend_days.map((row, index) => (
						<Flex key={index} gap={8} align="center" wrap style={{ marginBottom: 10 }}>
							<Select style={{ width: 150 }} value={row.day} onChange={value => setDay(index, { day: value })} options={names.map((name, day) => ({ value: day, label: name }))} />
							<Checkbox checked={row.all_day} onChange={event => setDay(index, { all_day: event.target.checked })}>All day</Checkbox>
							{!row.all_day ? (
								<TimePicker.RangePicker
									format="HH:mm"
									value={row.start && row.end ? [dayjs(row.start, 'HH:mm'), dayjs(row.end, 'HH:mm')] : null}
									onChange={values => setDay(index, { start: values?.[0]?.format('HH:mm') ?? '', end: values?.[1]?.format('HH:mm') ?? '' })}
								/>
							) : null}
							<Button danger icon={<DeleteOutlined />} aria-label="Remove weekend day" onClick={() => change('weekend_days', settings.weekend_days.filter((_, i) => i !== index))} />
						</Flex>
					))}
					{notices('weekend')}
				</>
			) : null}
		</Form>
	);
	const holiday = (
		<Form layout="vertical">
			<Form.Item label="Holiday Status"><Switch checked={settings.holiday_enabled} onChange={checked => change('holiday_enabled', checked)} /></Form.Item>
			{settings.holiday_enabled ? (
				<>
					<Flex justify="space-between" align="center" style={{ marginBottom: 12 }}>
						<Typography.Text strong>Holiday Date Ranges</Typography.Text>
						<Button icon={<PlusOutlined />} onClick={() => change('holidays', [...settings.holidays, { name: '', start_date: '', end_date: '' }])}>Add Holiday</Button>
					</Flex>
					{settings.holidays.map((row, index) => (
						<Flex key={index} gap={8} align="center" wrap style={{ marginBottom: 10 }}>
							<Input style={{ width: 200 }} placeholder="Holiday name" value={row.name} onChange={event => setHoliday(index, { name: event.target.value })} />
							<DatePicker.RangePicker
								value={row.start_date && row.end_date ? [dayjs(row.start_date), dayjs(row.end_date)] : null}
								onChange={values => setHoliday(index, { start_date: values?.[0]?.format('YYYY-MM-DD') ?? '', end_date: values?.[1]?.format('YYYY-MM-DD') ?? '' })}
							/>
							<Button danger icon={<DeleteOutlined />} aria-label="Remove holiday" onClick={() => change('holidays', settings.holidays.filter((_, i) => i !== index))} />
						</Flex>
					))}
					{notices('holiday')}
				</>
			) : null}
		</Form>
	);

	return (
		<SettingsPanel
			title="Weekend & Holiday"
			description={<>Times use the WordPress timezone: <strong>{settings.timezone}</strong>.</>}
			dirty={JSON.stringify(settings) !== JSON.stringify(saved)}
			saving={saving}
			onSave={() => void save()}
			onDiscard={() => setSettings(saved)}
		>
			<Tabs activeKey={tab} onChange={navigate} items={[{ key: 'weekend', label: 'Weekend', children: weekend }, { key: 'holiday', label: 'Holiday', children: holiday }]} />
		</SettingsPanel>
	);
}
