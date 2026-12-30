'use client';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { RANGES } from '@/lib/format';
export interface Range { range: string; from?: string; to?: string }
export const rangeQs = (r: Range) => qs({ ...r });
/** Dates are kept while they are being typed; the figures reload once both are complete. */
export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const [d, setD] = useState<Range>(value), set = (n: Range) => { setD(n); if (n.range !== 'custom' || (n.from && n.to)) onChange(n); };
  return <div className="no-print flex flex-wrap items-center gap-2"><label><span className="sr-only">Dates</span><select className="field w-auto! pr-8!" value={d.range} onChange={(e) => set(e.target.value === 'custom' ? { range: 'custom', from: d.from, to: d.to } : { range: e.target.value })}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>{d.range === 'custom' && <><input type="date" aria-label="From" className="field w-auto!" value={d.from ?? ''} max={d.to} onChange={(e) => set({ ...d, from: e.target.value })} /><span>to</span><input type="date" aria-label="To" className="field w-auto!" value={d.to ?? ''} min={d.from} onChange={(e) => set({ ...d, to: e.target.value })} /></>}</div>;
}
