'use client';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { Printer } from 'lucide-react';
import { Bars, Trend } from '@/components/charts';
import { RangePicker, rangeQs, type Range } from '@/components/range';
import { Button, Card, Empty, Export, Failed, Loading, Page, Table } from '@/components/ui';
import { day, dayTime, inr, label, METHOD, num, STATUS } from '@/lib/format';
const NOW = ['inventory', 'low_stock'], CODES = new Set(['status', 'paymentStatus', 'paymentMethod', 'type', 'direction', 'provider', 'destination', 'channel']);
export default function ReportPage() {
  const { key } = useParams<{ key: string }>(), [range, setRange] = useState<Range>({ range: 'last30' }), q = NOW.includes(key) ? '' : rangeQs(range), { data: r, error, mutate, isLoading } = useSWR(`/reports/${key}?${q}`, { keepPreviousData: true });
  const show = (c: any, v: any) => (v === null || v === undefined || v === '' ? '' : c.type === 'money' ? inr(v) : c.type === 'number' ? num(v) : c.type === 'percent' ? `${v}%` : c.type === 'date' ? dayTime(v) : c.key === 'date' ? day(v) : CODES.has(c.key) ? METHOD[v] ?? STATUS[v]?.[0] ?? label(String(v)) : String(v));
  const money = (k: string) => r?.columns.find((c: any) => c.key === k)?.type === 'money', name = (k: string) => r.columns.find((c: any) => c.key === k)?.label ?? k;
  return <Page title={r?.title ?? 'Report'} wide back={['/reports', 'Reports']} intro={r && !NOW.includes(key) ? `${day(r.from)} to ${day(new Date(+new Date(r.to) - 1))}` : undefined} actions={<>{!NOW.includes(key) && <RangePicker value={range} onChange={setRange} />}<Export path={`/reports/${key}`} qs={q} /><Button kind="line" onClick={() => window.print()}><Printer size={17} />Print</Button></>}>
    {error && !r ? <div className="card"><Failed error={error} retry={() => void mutate()} /></div> : !r || (isLoading && !r) ? <div className="card"><Loading rows={10} /></div> : <>{r.totals?.length > 0 && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{r.totals.map((t: any) => <div key={t.label} className="card p-4"><p className="text-mute">{t.label}</p><p className="text-xl font-bold tabular-nums">{show({ type: t.type ?? 'number' }, t.value)}</p></div>)}</div>}
      {r.chart && r.rows.length > 0 && <Card className="mb-4" title={r.chart.y.map(name).join(' and ')}>{r.chart.x === 'date' ? <Trend rows={r.rows} series={r.chart.y.map((k: string) => ({ key: k, label: name(k) }))} money={money(r.chart.y[0])} /> : <Bars rows={[...r.rows].sort((a, b) => b[r.chart.y[0]] - a[r.chart.y[0]]).slice(0, 10).map((x) => ({ ...x, name: String(x[r.chart.x] ?? '') }))} value={r.chart.y[0]} money={money(r.chart.y[0])} />}</Card>}
      <div className="card">{r.rows.length ? <Table rows={r.rows} rowKey={() => undefined as any} cols={r.columns.map((c: any) => ({ label: c.label, right: ['money', 'number', 'percent'].includes(c.type), cell: (x: any) => show(c, x[c.key]) }))} /> : <Empty title="Nothing to report">Choose other dates.</Empty>}</div><p className="mt-3 text-mute">{r.note}{r.rowCount > r.rows.length && ` The first ${num(r.rows.length)} of ${num(r.rowCount)} rows are shown. Download the file for all of them.`}</p></>}</Page>;
}
