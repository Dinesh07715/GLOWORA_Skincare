'use client';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, ImageOff, Loader2, Search, X, SlidersHorizontal } from 'lucide-react';
import { ApiError, api, errText } from '@/lib/api';
import { cx, label, num, STATUS, type Tone } from '@/lib/format';

/* ---------- Who is signed in ---------- */
export interface Me { id: string; name: string; email: string; role: { name: string; key: string }; totpEnabled: boolean; mustChangePassword: boolean; permissions: string[] }
export const MeCtx = createContext<Me | null>(null);
export const useMe = () => { const me = useContext(MeCtx); return { me: me!, can: (p?: string) => !p || !!me?.permissions.includes(p) }; };

/* ---------- Short messages ---------- */
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: ReactNode }) {
  const [list, set] = useState<{ id: number; text: string; bad?: boolean }[]>([]), box = useRef<HTMLDivElement>(null);
  const add = useCallback((text: string, bad?: boolean) => { const id = Date.now() + Math.random(); set((l) => [...l.slice(-2), { id, text, bad }]); setTimeout(() => set((l) => l.filter((x) => x.id !== id)), bad ? 8000 : 4000); }, []);
  // Shown again for every message, so that it sits above any window that is open.
  useEffect(() => { const e = box.current; if (!e?.showPopover) return; if (e.matches(':popover-open')) e.hidePopover(); if (list.length) e.showPopover(); }, [list]);
  return <ToastCtx.Provider value={add}>{children}<div ref={box} popover="manual" role="status" aria-live="polite" className="fixed inset-auto bottom-4 left-1/2 m-0 w-[min(92vw,26rem)] -translate-x-1/2 space-y-2 overflow-visible bg-transparent p-0">{list.map((t) => <div key={t.id} className={cx('flex items-start gap-2.5 rounded-lg px-4 py-3 text-white shadow-lg', t.bad ? 'bg-bad' : 'bg-ink')}>{t.bad ? <AlertCircle size={19} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={19} className="mt-0.5 shrink-0" />}<span className="flex-1">{t.text}</span><button aria-label="Dismiss" onClick={() => set((l) => l.filter((x) => x.id !== t.id))}><X size={17} /></button></div>)}</div></ToastCtx.Provider>;
}

/* ---------- Small pieces ---------- */
export function Button({ busy, kind = 'primary', className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; kind?: 'primary' | 'line' | 'danger' | 'text' }) { return <button type="button" {...p} disabled={busy || p.disabled} aria-busy={busy || undefined} className={cx(`btn-${kind}`, className)}>{busy && <Loader2 size={17} className="animate-spin" />}{children}</button>; }
const TONE: Record<Tone, string> = { good: 'bg-goodbg text-good', warn: 'bg-warnbg text-warn', bad: 'bg-badbg text-bad', info: 'bg-infobg text-info', plain: 'bg-[#eeeaec] text-[#544a4f]' };
export const Badge = ({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) => <span className={cx('inline-block rounded-md px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap', TONE[tone])}>{children}</span>;
export const Status = ({ s }: { s?: string }) => (s ? <Badge tone={STATUS[s]?.[1]}>{label(s)}</Badge> : null);
export const OnOff = ({ on, yes = 'On', no = 'Off' }: { on: boolean; yes?: string; no?: string }) => <Badge tone={on ? 'good' : 'plain'}>{on ? yes : no}</Badge>;
export const Thumb = ({ src, size = 44 }: { src?: string; size?: number }) => src ? <img src={src} alt="" loading="lazy" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-lg border border-line object-cover" /> : <span style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-lg bg-page text-mute"><ImageOff size={17} /></span>;
export function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children?: ReactNode }) { return <div className={cx('rounded-lg px-4 py-3', TONE[tone])} role={tone === 'bad' ? 'alert' : undefined}>{title && <p className="font-semibold">{title}</p>}{children && <div className="text-[15px]">{children}</div>}</div>; }
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) { return <div className="px-6 py-14 text-center"><p className="text-lg font-semibold">{title}</p>{children && <p className="mx-auto mt-1 max-w-md text-mute">{children}</p>}{action && <div className="mt-4">{action}</div>}</div>; }
export function Failed({ error, retry }: { error: unknown; retry?: () => void }) { const no = error instanceof ApiError && error.status === 403; return <div className="px-6 py-12 text-center" role="alert"><p className="text-lg font-semibold">{no ? 'You do not have access to this' : 'This could not be loaded'}</p><p className="mt-1 text-mute">{no ? 'Ask an administrator to add it to your role.' : errText(error)}</p>{retry && !no && <Button kind="line" className="mt-4" onClick={retry}>Try again</Button>}</div>; }
export const Loading = ({ rows = 6 }: { rows?: number }) => <div role="status" aria-label="Loading" className="space-y-3 p-4">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-10" />)}</div>;
export function Page({ title, intro, back, actions, children, wide }: { title: ReactNode; intro?: ReactNode; back?: [string, string]; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => { if (typeof title === 'string') document.title = `${title} | Glowora dashboard`; }, [title]);
  return <div className={cx('mx-auto w-full', wide ? 'max-w-[1500px]' : 'max-w-[1240px]')}><header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3"><div className="min-w-0">{back && <Link href={back[0]} className="no-print mb-1 inline-flex items-center gap-1 text-mute hover:text-ink"><ChevronLeft size={16} />{back[1]}</Link>}<h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold tracking-tight">{title}</h1>{intro && <p className="mt-1 max-w-2xl text-mute">{intro}</p>}</div>{actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}</header>{children}</div>;
}
export const Card = ({ title, intro, actions, children, className, pad = true }: { title?: ReactNode; intro?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; pad?: boolean }) => <section className={cx('card', className)}>{title && <div className={cx('flex flex-wrap items-center justify-between gap-2 px-5 pt-4', !pad && 'pb-3')}><div><h2 className="text-[17px] font-bold">{title}</h2>{intro && <p className="text-[14px] text-mute">{intro}</p>}</div>{actions}</div>}<div className={pad ? 'p-5' : ''}>{children}</div></section>;
export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => <dl className="space-y-2">{rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => <div key={k} className="flex justify-between gap-6"><dt className="shrink-0 text-mute">{k}</dt><dd className="min-w-0 text-right break-words">{v}</dd></div>)}</dl>;
export function Tabs({ tabs, value, onChange }: { tabs: [string, ReactNode, string?][]; value: string; onChange?: (v: string) => void }) {
  const css = (on: boolean) => cx('-mb-px shrink-0 border-b-2 px-3 py-2.5 font-semibold whitespace-nowrap', on ? 'border-primary text-primary' : 'border-transparent text-mute hover:text-ink');
  return <div className="no-print mb-4 flex overflow-x-auto border-b border-line">{tabs.map(([k, l, href]) => href ? <Link key={k} href={href} aria-current={k === value ? 'page' : undefined} className={css(k === value)}>{l}</Link> : <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange?.(k)} className={css(k === value)}>{l}</button>)}</div>;
}

/* ---------- Windows ---------- */
export function Modal({ title, intro, onClose, children, footer, side, size = 'md' }: { title: ReactNode; intro?: ReactNode; onClose: () => void; children?: ReactNode; footer?: ReactNode; side?: boolean; size?: 'md' | 'lg' }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), down = useRef(false);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }} onMouseDown={(e) => { down.current = e.target === ref.current; }} onClick={(e) => { if (down.current && e.target === ref.current) onClose(); e.stopPropagation(); }} className={cx('bg-transparent p-0', side ? 'ml-auto h-dvh' : 'm-auto max-h-[92dvh]', size === 'lg' ? 'w-[min(100vw,48rem)]' : side ? 'w-[min(100vw,38rem)]' : 'w-[min(94vw,31rem)]')}>
    <div className={cx('flex w-full flex-col bg-white', side ? 'h-dvh' : 'max-h-[92dvh] rounded-xl')}><div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4"><div><h2 id={id} className="text-lg font-bold">{title}</h2>{intro && <p className="text-mute">{intro}</p>}</div><button type="button" aria-label="Close" onClick={onClose} className="-m-1 grid size-9 place-items-center rounded-lg hover:bg-page"><X size={20} /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>{footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}</div>
  </dialog>;
}

/* ---------- Lists ---------- */
export interface Col<T = any> { label: string; cell: (row: T, i: number) => ReactNode; right?: boolean; hide?: boolean }
export function Table<T = any>({ rows, cols, onRow, rowKey = (r: any) => r._id ?? r.id }: { rows: T[]; cols: Col<T>[]; onRow?: (r: T) => void; rowKey?: (r: any) => string }) {
  const show = cols.filter((c) => !c.hide);
  return <div className="overflow-x-auto"><table className="grid-table"><thead><tr>{show.map((c, i) => <th key={i} scope="col" className={c.right ? 'text-right!' : ''}>{c.label}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={rowKey(r) ?? i} onClick={onRow && ((e) => { if (!(e.target as HTMLElement).closest('a,button,input,select,label,dialog')) onRow(r); })} className={onRow && 'cursor-pointer hover:bg-page/70'}>{show.map((c, k) => <td key={k} data-label={k === 0 ? '' : c.label} className={c.right ? 'text-right tabular-nums' : ''}>{c.cell(r, i)}</td>)}</tr>)}</tbody></table></div>;
}
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) { return <div className="no-print flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-mute"><span>{num(total)} {total === 1 ? 'result' : 'results'}</span>{pages > 1 && <span className="flex items-center gap-1"><button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="grid size-9 place-items-center rounded-lg hover:bg-page disabled:opacity-35"><ChevronLeft size={19} /></button>Page {page} of {pages}<button aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className="grid size-9 place-items-center rounded-lg hover:bg-page disabled:opacity-35"><ChevronRight size={19} /></button></span>}</div>; }
/** A paged list whose search and filters live in the address bar, so a view can be bookmarked and Back works. */
export function useList(path: string | null, fixed: Record<string, any> = {}) {
  const sp = useSearchParams(), router = useRouter(), here = usePathname(), q: Record<string, string> = Object.fromEntries(sp.entries());
  const all = new URLSearchParams(Object.entries({ ...fixed, ...q }).filter(([k, v]) => k !== 'tab' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const swr = useSWR(path && `${path}${all ? `?${all}` : ''}`, { keepPreviousData: true });
  const set = (p: Record<string, string | number | undefined>) => { const n = new URLSearchParams(window.location.search); if (!('page' in p)) n.delete('page'); for (const [k, v] of Object.entries(p)) v === '' || v == null ? n.delete(k) : n.set(k, String(v)); router.replace(`${here}${n.size ? `?${n}` : ''}`, { scroll: false }); };
  return { ...swr, q, set, qs: all, rows: (swr.data?.items ?? []) as any[] };
}
export type List = ReturnType<typeof useList>;
export function SearchBox({ value = '', onChange, placeholder = 'Search' }: { value?: string; onChange: (v: string) => void; placeholder?: string }) {
  const [v, set] = useState(value), t = useRef<ReturnType<typeof setTimeout>>(undefined), sent = useRef(value); useEffect(() => { if (value !== sent.current) { set(value); sent.current = value; } }, [value]);
  const go = (x: string) => { clearTimeout(t.current); sent.current = x.trim(); onChange(x.trim()); };
  return <label className="relative block w-full sm:w-72"><span className="sr-only">{placeholder}</span><Search size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" /><input type="search" value={v} placeholder={placeholder} onChange={(e) => { const x = e.target.value; set(x); clearTimeout(t.current); t.current = setTimeout(() => go(x), 350); }} onKeyDown={(e) => e.key === 'Enter' && go(v)} className="field pl-9!" /></label>;
}
export function Pick({ label: l, value = '', options, onChange }: { label: string; value?: string; options: [string, string][]; onChange: (v: string) => void }) { return <label className="block"><span className="sr-only">{l}</span><select value={value} onChange={(e) => onChange(e.target.value)} className="field w-auto! max-w-full pr-8!"><option value="">{l}</option>{options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>; }
export function ListCard({ list, cols, onRow, empty, filters, search, before }: { list: List; cols: Col[]; onRow?: (r: any) => void; empty: ReactNode; filters?: ReactNode; search?: string | false; before?: ReactNode }) {
  const { data, error, rows, q, set, mutate, isLoading } = list, on = Object.entries(q).filter(([k, v]) => v && !['page', 'open', 'tab', 'q', 'stage'].includes(k)).length, filtered = Object.entries(q).some(([k, v]) => v && !['page', 'open', 'tab'].includes(k)), [show, setShow] = useState(false);
  return <div className="card">{(search !== false || filters) && <div className="no-print flex flex-wrap items-center gap-2 border-b border-line p-3">{search !== false && <SearchBox value={q.q} onChange={(v) => set({ q: v })} placeholder={search ?? 'Search'} />}{filters && <><button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="btn-line sm:hidden"><SlidersHorizontal size={16} />{show ? 'Hide filters' : on ? `Filters (${on})` : 'Filters'}</button><div className={cx('sm:contents', show ? 'max-sm:grid max-sm:w-full max-sm:gap-2 max-sm:[&_select]:w-full!' : 'max-sm:hidden')}>{filters}</div></>}{filtered && <Button kind="text" onClick={() => set(Object.fromEntries(Object.keys(q).filter((k) => k !== 'tab').map((k) => [k, ''])))}>Clear filters</Button>}</div>}{before}
    {error && !data ? <Failed error={error} retry={() => void mutate()} /> : isLoading && !data ? <Loading /> : !rows.length ? (filtered ? <Empty title="Nothing matches">Try fewer words or clear the filters.</Empty> : empty) : <Table rows={rows} cols={cols} onRow={onRow} />}{data && data.total > 0 && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(n) => set({ page: n })} />}</div>;
}
/** Loads one thing and handles waiting and problems the same way everywhere. */
export function Load({ path, children }: { path: string; children: (data: any, reload: () => Promise<any>) => ReactNode }) { const { data, error, mutate } = useSWR(path, { refreshInterval: (d: any) => (d?.refunds?.some?.((r: any) => r.status === 'processing' && r.destination !== 'manual') ? 4000 : 0) }); return error && !data ? <div className="card"><Failed error={error} retry={() => void mutate()} /></div> : !data ? <div className="card"><Loading /></div> : <>{children(data, () => mutate())}</>; }
export const Export = ({ path, qs = '', name = 'Export' }: { path: string; qs?: string; name?: string }) => <span className="inline-flex overflow-hidden rounded-lg border border-[#cfc6ca] bg-white">{(['csv', 'xlsx'] as const).map((f, i) => <a key={f} href={`/api/admin${path}?${qs}${qs ? '&' : ''}format=${f}`} className={cx('inline-flex min-h-[38px] items-center px-3 font-semibold hover:bg-page', i && 'border-l border-line')}>{i ? 'Excel' : `${name} CSV`}</a>)}</span>;
export { api };
