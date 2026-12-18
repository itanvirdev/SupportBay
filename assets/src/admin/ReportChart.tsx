import { useMemo, useState } from 'react';

export interface ChartRow { date: string; tickets: number; responses: number; need_reply: number; closed: number }
type SeriesKey = 'tickets' | 'responses' | 'need_reply' | 'closed';

export const reportSeries: Array<{ key: SeriesKey; label: string; color: string }> = [
	{ key: 'tickets', label: 'Tickets', color: '#7ea8f8' },
	{ key: 'responses', label: 'Responses', color: '#8fdede' },
	{ key: 'need_reply', label: 'Need Reply', color: '#f5c96a' },
	{ key: 'closed', label: 'Closed', color: '#5fd16f' },
];

const WIDTH = 1000;
const HEIGHT = 340;
const PLOT = { left: 48, right: 90, top: 16, bottom: 86 };

const dateLabel = (value: string) =>
	new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

/** Bar or line chart of the daily report rows, with a hover tooltip and legend toggles. */
export function ReportChart({ rows, type }: { rows: ChartRow[]; type: 'bar' | 'line' }) {
	const [hidden, setHidden] = useState<SeriesKey[]>([]);
	const [active, setActive] = useState<number | null>(null);
	const visible = reportSeries.filter((item) => !hidden.includes(item.key));
	const plotWidth = WIDTH - PLOT.left - PLOT.right;
	const plotHeight = HEIGHT - PLOT.top - PLOT.bottom;
	const maximum = Math.max(1, ...rows.flatMap((row) => visible.map((item) => row[item.key])));
	const top = Math.max(4, Math.ceil(maximum / 4) * 4);
	const ticks = useMemo(() => Array.from({ length: 5 }, (_, index) => (top / 4) * index), [top]);
	const slot = plotWidth / Math.max(1, rows.length);
	const y = (value: number) => PLOT.top + plotHeight - (value / top) * plotHeight;
	const centre = (index: number) => PLOT.left + index * slot + slot / 2;
	const toggle = (key: SeriesKey) => setHidden((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
	const row = active === null ? null : rows[active];

	return (
		<div>
			<div className="sbay-reports__chart">
				<svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Daily tickets, responses, need reply and closed" onMouseLeave={() => setActive(null)}>
					{ticks.map((tick) => (
						<g key={tick}>
							<line className="grid" x1={PLOT.left} x2={WIDTH - PLOT.right} y1={y(tick)} y2={y(tick)} />
							<text x={PLOT.left - 8} y={y(tick) + 4} textAnchor="end">{tick}</text>
						</g>
					))}
					{type === 'bar'
						? rows.map((item, index) => {
								const barWidth = Math.max(1, Math.min(14, (slot * 0.8) / Math.max(1, visible.length)));
								const start = centre(index) - (barWidth * visible.length) / 2;
								return visible.map((series, seriesIndex) => {
									const height = (item[series.key] / top) * plotHeight;
									return <rect key={`${item.date}-${series.key}`} x={start + seriesIndex * barWidth} y={PLOT.top + plotHeight - height} width={Math.max(1, barWidth - 1)} height={Math.max(item[series.key] ? 1 : 0, height)} rx={2} fill={series.color} />;
								});
							})
						: visible.map((series) => (
								<g key={series.key}>
									<polyline fill="none" stroke={series.color} strokeWidth={2.5} strokeLinejoin="round" points={rows.map((item, index) => `${centre(index)},${y(item[series.key])}`).join(' ')} />
									{rows.map((item, index) => <circle key={item.date} cx={centre(index)} cy={y(item[series.key])} r={active === index ? 4.5 : 2.5} fill="#fff" stroke={series.color} strokeWidth={2} />)}
								</g>
							))}
					{rows.map((item, index) => (
						<g key={`${item.date}-label`}>
							<rect className={`slot${active === index ? ' is-active' : ''}`} x={PLOT.left + index * slot} y={PLOT.top} width={slot} height={plotHeight} onMouseEnter={() => setActive(index)} />
							<text className="is-date" transform={`translate(${centre(index) - 3} ${PLOT.top + plotHeight + 14}) rotate(45)`}>{dateLabel(item.date)}</text>
						</g>
					))}
				</svg>
				{row && active !== null ? (
					<div className="sbay-reports__tooltip" style={{ left: `${Math.min(80, Math.max(2, ((centre(active) / WIDTH) * 100)))}%`, top: 8 }}>
						<b>{dateLabel(row.date)}</b>
						{reportSeries.map((series) => <span key={series.key}><i style={{ background: series.color }} />{series.label}<em>{row[series.key]}</em></span>)}
					</div>
				) : null}
			</div>
			<div className="sbay-reports__legend">
				{reportSeries.map((series) => (
					<button type="button" key={series.key} className={hidden.includes(series.key) ? 'is-off' : undefined} onClick={() => toggle(series.key)} aria-pressed={!hidden.includes(series.key)}>
						<i style={{ background: series.color }} />{series.label}
					</button>
				))}
			</div>
		</div>
	);
}
