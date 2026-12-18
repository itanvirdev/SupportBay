import {
	BarChartOutlined,
	ClearOutlined,
	DownloadOutlined,
	InfoCircleOutlined,
	LineChartOutlined,
	ReloadOutlined,
} from '@ant-design/icons';
import { Alert, Button, DatePicker, Flex, Input, Select, Space, Table, Tooltip, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminDownloadFile, adminGet } from './api';
import { getAdminConfig } from './config';
import { Preloader, tableLoading } from '../shared/components/Preloader';
import { RequestState } from '../shared/components/RequestState';
import { ReportChart, reportSeries } from './ReportChart';
import './reports.scss';

interface MetricRow { tickets: number; responses: number; need_reply: number; closed: number }
interface TicketReport {
	range: { from: string; to: string };
	summary: MetricRow & { resolved: number };
	daily: Array<MetricRow & { date: string }>;
	categories: Array<MetricRow & { category: string }>;
	tags: Array<MetricRow & { tag: string }>;
	custom_fields: Array<MetricRow & { value: string }>;
	agents: Array<MetricRow & { agent: string }>;
}
interface ReportCustomField { id: number; name: string; type: string; options: string[]; category_ids: number[] }
interface ReportOptions {
	categories: Array<{ id: number; name: string }>;
	tags: Array<{ id: number; name: string }>;
	custom_fields: ReportCustomField[];
	agents: Array<{ id: number; name: string }>;
}
type Dimension = 'category' | 'agent' | 'tag' | 'custom_field';
interface Filters { dimension: Dimension; value: string; customFieldValue: string; priority: string; from: string; to: string }
interface TableRow extends MetricRow { key: string; name: string; note?: string }

const FORMAT = 'YYYY-MM-DD';
const defaultRange = (): [string, string] => [dayjs().subtract(29, 'day').format(FORMAT), dayjs().format(FORMAT)];
const makeDefaults = (): Filters => { const [from, to] = defaultRange(); return { dimension: 'category', value: '', customFieldValue: '', priority: '', from, to }; };
const dimensionLabels: Record<Dimension, { title: string; all: string }> = {
	category: { title: 'Category', all: 'All Categories' },
	agent: { title: 'Agent', all: 'All Agents' },
	tag: { title: 'Tag', all: 'All Tags' },
	custom_field: { title: 'Custom Field', all: 'All Custom Fields' },
};
const presets = [
	{ label: 'Today', value: [dayjs(), dayjs()] as [Dayjs, Dayjs] },
	{ label: 'Last 7 Days', value: [dayjs().subtract(6, 'day'), dayjs()] as [Dayjs, Dayjs] },
	{ label: 'Last 14 Days', value: [dayjs().subtract(13, 'day'), dayjs()] as [Dayjs, Dayjs] },
	{ label: 'Last 30 Days', value: [dayjs().subtract(29, 'day'), dayjs()] as [Dayjs, Dayjs] },
	{ label: 'Last 60 Days', value: [dayjs().subtract(59, 'day'), dayjs()] as [Dayjs, Dayjs] },
	{ label: 'This Month', value: [dayjs().startOf('month'), dayjs()] as [Dayjs, Dayjs] },
];
const tileStyles = [
	{ key: 'tickets', label: 'Tickets', color: '#7ea8f8', tip: '' },
	{ key: 'responses', label: 'Responses', color: '#8fdede', tip: '' },
	{ key: 'need_reply', label: 'Need Reply', color: '#f5c96a', tip: 'Active tickets where the customer sent the last message.' },
	{ key: 'closed', label: 'Closed', color: '#5fd16f', tip: 'Tickets that are resolved or closed.' },
] as const;

export function TicketReportWorkspace() {
	const canExport = getAdminConfig().canExportReports;
	const [filters, setFilters] = useState<Filters>(makeDefaults);
	const [options, setOptions] = useState<ReportOptions>({ categories: [], tags: [], custom_fields: [], agents: [] });
	const [report, setReport] = useState<TicketReport | null>(null);
	const [previous, setPrevious] = useState<MetricRow | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [exporting, setExporting] = useState(false);
	const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
	const requestId = useRef(0);

	const query = useCallback((range?: { from: string; to: string }) => {
		const params = new URLSearchParams({ date_from: range?.from ?? filters.from, date_to: range?.to ?? filters.to });
		if (filters.dimension === 'category' && filters.value) params.set('category_id', filters.value);
		if (filters.dimension === 'tag' && filters.value) params.set('tag_id', filters.value);
		if (filters.dimension === 'agent' && filters.value) params.set('assigned_agent_id', filters.value);
		if (filters.dimension === 'custom_field' && filters.value) {
			params.set('custom_field_id', filters.value);
			if (filters.customFieldValue) params.set('custom_field_value', filters.customFieldValue);
		}
		if (filters.priority) params.set('priority', filters.priority);
		return params;
	}, [filters]);

	useEffect(() => {
		adminGet<ReportOptions>('admin/tickets/options').then((response) => setOptions(response.data))
			.catch((reason) => setError(reason instanceof Error ? reason.message : 'Report filters could not be loaded.'));
	}, []);

	const load = useCallback(async () => {
		const current = ++requestId.current;
		setLoading(true); setError(null);
		try {
			const days = dayjs(filters.to).diff(dayjs(filters.from), 'day') + 1;
			const prior = { from: dayjs(filters.from).subtract(days, 'day').format(FORMAT), to: dayjs(filters.from).subtract(1, 'day').format(FORMAT) };
			const [response, before] = await Promise.all([
				adminGet<TicketReport>(`reports/tickets?${query()}`),
				adminGet<TicketReport>(`reports/tickets?${query(prior)}`).catch(() => null),
			]);
			if (current !== requestId.current) return;
			setReport(response.data);
			setPrevious(before ? { ...before.data.summary, closed: before.data.summary.resolved + before.data.summary.closed } : null);
		} catch (reason) {
			if (current === requestId.current) setError(reason instanceof Error ? reason.message : 'Ticket report could not be loaded.');
		} finally {
			if (current === requestId.current) setLoading(false);
		}
	}, [filters, query]);

	useEffect(() => {
		const timer = window.setTimeout(() => void load(), 200);
		return () => window.clearTimeout(timer);
	}, [load]);

	const selectedField = options.custom_fields.find((field) => String(field.id) === filters.value);
	const valueOptions = useMemo(() => {
		const all = { value: '', label: dimensionLabels[filters.dimension].all };
		if (filters.dimension === 'category') return [all, { value: 'uncategorized', label: 'Uncategorized' }, ...options.categories.map((item) => ({ value: String(item.id), label: item.name }))];
		if (filters.dimension === 'agent') return [all, ...options.agents.map((item) => ({ value: String(item.id), label: item.name }))];
		if (filters.dimension === 'tag') return [all, ...options.tags.map((item) => ({ value: String(item.id), label: item.name }))];
		return [all, ...options.custom_fields.map((item) => ({ value: String(item.id), label: item.name }))];
	}, [filters.dimension, options]);
	const dimensionOptions = (Object.keys(dimensionLabels) as Dimension[])
		.filter((key) => key === 'category' || key === 'agent' || (key === 'tag' && options.tags.length) || (key === 'custom_field' && options.custom_fields.length))
		.map((key) => ({ value: key, label: dimensionLabels[key].title }));

	const rows: TableRow[] = useMemo(() => {
		if (!report) return [];
		const map = (source: readonly object[], field: string, note?: (name: string) => string | undefined): TableRow[] =>
			(source as Array<MetricRow & Record<string, unknown>>).map((item) => { const name = String(item[field]); return { key: name, name, note: note?.(name), tickets: item.tickets, responses: item.responses, need_reply: item.need_reply, closed: item.closed }; });
		if (filters.dimension === 'category') return map(report.categories, 'category', (name) => (name === 'Uncategorized' ? 'Tickets without a category.' : undefined));
		if (filters.dimension === 'agent') return map(report.agents, 'agent', (name) => (name === 'Unassigned' ? 'Tickets that have no agent assigned.' : undefined));
		if (filters.dimension === 'tag') return map(report.tags, 'tag');
		return report.custom_fields.map((item) => ({ key: item.value, name: selectedField?.type === 'checkbox' ? (item.value === '1' ? 'Checked' : item.value === '0' ? 'Not checked' : item.value) : item.value, tickets: item.tickets, responses: item.responses, need_reply: item.need_reply, closed: item.closed }));
	}, [report, filters.dimension, selectedField]);

	const changed = JSON.stringify(filters) !== JSON.stringify(makeDefaults());
	const summary: MetricRow | null = report ? { ...report.summary, closed: report.summary.resolved + report.summary.closed } : null;

	const exportReport = async () => {
		setExporting(true); setError(null);
		try {
			const file = await adminDownloadFile(`reports/tickets/export?${query()}`);
			const url = URL.createObjectURL(file.blob); const link = document.createElement('a');
			link.href = url; link.download = file.filename || 'supportbay-ticket-report.csv'; link.click();
			window.setTimeout(() => URL.revokeObjectURL(url), 0);
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : 'Ticket report could not be exported.');
		} finally { setExporting(false); }
	};

	const delta = (key: keyof MetricRow) => {
		if (!summary || !previous) return null;
		const before = previous[key]; const now = summary[key];
		if (before === 0 && now === 0) return null;
		const percent = before === 0 ? 100 : Math.round(((now - before) / before) * 100);
		const good = key === 'need_reply' ? percent <= 0 : percent >= 0;
		return <Tooltip title={`Previous period: ${before}`}><Typography.Text className="sbay-reports__delta" type={percent === 0 ? 'secondary' : good ? 'success' : 'danger'}>{percent > 0 ? '▲' : percent < 0 ? '▼' : '•'} {Math.abs(percent)}%</Typography.Text></Tooltip>;
	};

	const header = (title: string, tip?: string) => <span>{title}{tip ? <> <Tooltip title={tip}><InfoCircleOutlined /></Tooltip></> : null}</span>;
	const numberColumn = (key: keyof MetricRow, title: string, tip?: string) => ({ title: header(title, tip), dataIndex: key, key, align: 'center' as const, sorter: (a: TableRow, b: TableRow) => a[key] - b[key] });

	return (
		<section className="sbay-reports">
			<h2 className="sbay-reports__title">Support Tickets Report</h2>
			<p className="sbay-reports__description">Track ticket activity, response performance, and user interactions to improve support quality and team efficiency.</p>

			<div className="sbay-reports__bar">
				<div className="sbay-reports__bar-group">
					<span className="sbay-reports__based">Based On</span>
					<Select style={{ width: 150 }} value={filters.dimension} options={dimensionOptions} onChange={(dimension: Dimension) => setFilters({ ...filters, dimension, value: '', customFieldValue: '' })} aria-label="Based on" />
					<Select style={{ width: 200 }} value={filters.value} options={valueOptions} showSearch optionFilterProp="label" onChange={(value: string) => setFilters({ ...filters, value, customFieldValue: '' })} aria-label="Report value" />
					{filters.dimension === 'custom_field' && selectedField ? (
						selectedField.type === 'select' || selectedField.type === 'checkbox' ? (
							<Select style={{ width: 170 }} value={filters.customFieldValue} onChange={(customFieldValue: string) => setFilters({ ...filters, customFieldValue })}
								options={[{ value: '', label: 'Any value' }, ...(selectedField.type === 'checkbox' ? [{ value: '1', label: 'Checked' }, { value: '0', label: 'Not checked' }] : selectedField.options.map((option) => ({ value: option, label: option })))]} />
						) : (
							<Input style={{ width: 170 }} allowClear placeholder="Any value" value={filters.customFieldValue} onChange={(event) => setFilters({ ...filters, customFieldValue: event.target.value })} />
						)
					) : null}
					<Select style={{ width: 150 }} value={filters.priority} onChange={(priority: string) => setFilters({ ...filters, priority })} aria-label="Priority"
						options={[{ value: '', label: 'All Priorities' }, { value: 'normal', label: 'Normal' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }, { value: 'urgent', label: 'Urgent' }]} />
				</div>
				<div className="sbay-reports__bar-group">
					<DatePicker.RangePicker
						allowClear={false}
						presets={presets}
						value={[dayjs(filters.from), dayjs(filters.to)]}
						disabledDate={(date) => date.isAfter(dayjs(), 'day')}
						onChange={(range) => { if (range?.[0] && range[1]) setFilters({ ...filters, from: range[0].format(FORMAT), to: range[1].format(FORMAT) }); }}
					/>
					<Tooltip title={chartType === 'bar' ? 'Line chart' : 'Bar chart'}><Button icon={chartType === 'bar' ? <LineChartOutlined /> : <BarChartOutlined />} onClick={() => setChartType(chartType === 'bar' ? 'line' : 'bar')} aria-label="Switch chart type" /></Tooltip>
					<Tooltip title="Clear filters"><Button icon={<ClearOutlined />} disabled={!changed} onClick={() => setFilters(makeDefaults())} aria-label="Clear report filters" /></Tooltip>
					{canExport ? <Tooltip title="Export"><Button icon={<DownloadOutlined />} loading={exporting} onClick={() => void exportReport()} aria-label="Export report" /></Tooltip> : null}
					<Tooltip title="Reload"><Button icon={<ReloadOutlined />} loading={loading && !!report} onClick={() => void load()} aria-label="Reload report" /></Tooltip>
				</div>
			</div>

			{error && report ? <Alert style={{ marginTop: 16 }} type="error" showIcon closable title={error} onClose={() => setError(null)} /> : null}
			{error && !report && !loading ? <RequestState title="Ticket report could not be loaded" message={error} retry={() => void load()} /> : loading && !report ? <Preloader label="Loading ticket performance…" /> : report && summary ? (
				<>
					<div className="sbay-reports__tiles">
						{tileStyles.map((tile) => (
							<div className="sbay-reports__tile" key={tile.key}>
								<span className="sbay-reports__tile-icon" style={{ background: tile.color }}><BarChartOutlined /></span>
								<div>
									<div className="sbay-reports__tile-label">{tile.label}{tile.tip ? <Tooltip title={tile.tip}><InfoCircleOutlined /></Tooltip> : null}</div>
									<div className="sbay-reports__tile-value">{summary[tile.key]}{delta(tile.key)}</div>
								</div>
							</div>
						))}
					</div>

					<Table<TableRow>
						className="sbay-reports__table"
						size="middle"
						bordered
						showSorterTooltip={false}
						loading={tableLoading(loading)}
						rowKey="key"
						dataSource={rows}
						pagination={rows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
						locale={{ emptyText: 'No data in this range.' }}
						columns={[
							{ title: dimensionLabels[filters.dimension].title, dataIndex: 'name', key: 'name', sorter: (a, b) => a.name.localeCompare(b.name), render: (name: string, row) => <Space size={4}>{name}{row.note ? <Tooltip title={row.note}><InfoCircleOutlined /></Tooltip> : null}</Space> },
							numberColumn('tickets', 'Tickets'),
							numberColumn('responses', 'Responses'),
							numberColumn('need_reply', 'Need Reply', 'Active tickets where the customer sent the last message.'),
							numberColumn('closed', 'Closed', 'Tickets that are resolved or closed.'),
						]}
						summary={rows.length > 1 ? () => (
							<Table.Summary.Row>
								<Table.Summary.Cell index={0}><b>Total</b></Table.Summary.Cell>
								{(['tickets', 'responses', 'need_reply', 'closed'] as const).map((key, index) => <Table.Summary.Cell key={key} index={index + 1} align="center"><b>{rows.reduce((sum, row) => sum + row[key], 0)}</b></Table.Summary.Cell>)}
							</Table.Summary.Row>
						) : undefined}
					/>

					<div className="sbay-reports__panel" aria-busy={loading} style={{ opacity: loading ? 0.7 : 1 }}>
						<Flex className="sbay-reports__chart-head" align="center" justify="space-between">
							<h3>Daily support activity</h3>
							<Typography.Text type="secondary">{report.range.from} — {report.range.to}</Typography.Text>
						</Flex>
						<ReportChart rows={report.daily} type={chartType} />
					</div>
				</>
			) : null}
		</section>
	);
}
