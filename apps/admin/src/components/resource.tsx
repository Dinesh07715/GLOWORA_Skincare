'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { ApiError, api, del, errText, post, put } from '@/lib/api';
import { at, setAt } from '@/lib/format';
import { useAct } from './act';
import { Fields, IconBtn, type Field } from './fields';
import { Button, Empty, ListCard, Modal, Notice, Page, useList, useMe, useToast, type Col } from './ui';

export interface Resource { title: string; intro: string; path: string; module: string; one: string; cols: Col[]; fields: Field[]; blank?: any; load?: (doc: any) => any; save?: (v: any) => any; search?: string | false; filters?: (l: ReturnType<typeof useList>) => ReactNode; fixed?: any; reorder?: boolean; remove?: string; canRemove?: (r: any) => boolean; canEdit?: (r: any) => boolean; empty?: string; actions?: ReactNode; rowActions?: (r: any, reload: () => void) => ReactNode; head?: ReactNode; wide?: boolean; note?: (v: any) => ReactNode }
/** An emptied number box means "use the usual value" where the form gives one in "blank". */
export const fill = (fields: Field[], v: any): any => fields.reduce((o, f) => (['number', 'money', 'percent'].includes(f.type ?? '') && f.blank !== undefined && (at(o, f.k) ?? null) === null ? setAt(o, f.k, f.blank) : o), v);
const ids = (v: any): any => (Array.isArray(v) ? v.map(ids) : v && typeof v === 'object' && v._id && v.name !== undefined && Object.keys(v).length <= 3 ? v._id : v);
/** "Banner" becomes "banner", but "PIN code" stays as it is. */
const low = (x: string) => x.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
/** Warns before a page with unsaved typing is closed. */
export function useUnsaved(dirty: boolean) { useEffect(() => { if (!dirty) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [dirty]); }

export function Editor({ r, doc, close, saved, ro }: { r: Resource; doc: any | null; close: () => void; saved: () => void; ro?: boolean }) {
  const init = () => { const base = { ...r.blank, ...(doc ? Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, ids(v)])) : {}) }; return doc && r.load ? r.load(base) : base; };
  const [v, setV] = useState<any>(init), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null), toast = useToast(), act = useAct(); useUnsaved(dirty);
  const leave = () => (dirty ? act({ title: 'Leave without saving?', body: 'Your changes will be lost.', action: 'Leave', danger: true, done: false, run: close }) : close());
  const go = async () => { setBusy(true); setErr(null); try { const full = fill(r.fields, v), body = r.save ? r.save(full) : full; await (doc ? put(`${r.path}/${doc._id}`, body) : post(r.path, body)); toast(doc ? 'Changes saved' : `${r.one} added`); saved(); close(); } catch (e) { setErr(e); setBusy(false); } };
  return <Modal side size={r.wide ? 'lg' : 'md'} title={doc ? `${ro ? 'View' : 'Edit'} ${low(r.one)}` : `Add ${low(r.one)}`} onClose={leave} footer={ro ? <Button kind="line" onClick={close}>Close</Button> : <><Button kind="line" onClick={leave}>Cancel</Button><Button busy={busy} onClick={() => void go()}>{doc ? 'Save changes' : `Add ${low(r.one)}`}</Button></>}>{!!err && <div className="mb-4"><Notice tone="bad" title="Not saved yet">{errText(err)}</Notice></div>}{r.note?.(v)}<fieldset disabled={ro} className="min-w-0"><Fields fields={r.fields} value={v} errors={err instanceof ApiError ? err.details : undefined} onChange={(x) => { setV(x); setDirty(true); }} /></fieldset></Modal>;
}
export function ResourcePage(r: Resource) {
  const list = useList(r.path, { limit: r.reorder ? 100 : 20, ...r.fixed }), { can } = useMe(), write = can(`${r.module}:write`), [edit, setEdit] = useState<any | null | undefined>(undefined), act = useAct(), toast = useToast(), [moving, setMoving] = useState(false), reload = () => void list.mutate();
  const open = async (row: any) => { try { setEdit(await api(`${r.path}/${row._id}`)); } catch (e) { toast(errText(e), true); } };
  const sortable = r.reorder && write && !list.q.q && list.data?.pages === 1, move = async (i: number, d: number) => { const n = [...list.rows], [x] = n.splice(i, 1); n.splice(i + d, 0, x); setMoving(true); void list.mutate({ ...list.data, items: n }, false); try { await put(`${r.path}/reorder`, { ids: n.map((y) => y._id) }); } catch (e) { toast(errText(e), true); } await list.mutate(); setMoving(false); };
  const cols: Col[] = [...r.cols, { label: '', right: true, cell: (row, i) => <span className="flex justify-end gap-0.5">{sortable && <><IconBtn label="Move up" disabled={!i || moving} onClick={() => void move(i, -1)}><ArrowUp size={17} /></IconBtn><IconBtn label="Move down" disabled={i === list.rows.length - 1 || moving} onClick={() => void move(i, 1)}><ArrowDown size={17} /></IconBtn></>}{r.rowActions?.(row, reload)}{write && r.canEdit?.(row) !== false && <IconBtn label="Edit" onClick={() => void open(row)}><Pencil size={17} /></IconBtn>}{write && r.canRemove?.(row) !== false && <IconBtn label="Delete" onClick={() => act({ title: `Delete this ${low(r.one)}?`, body: <><strong className="text-ink">{row.name ?? row.title ?? row.question ?? row.pincode}</strong><br />{r.remove ?? 'This cannot be undone.'}</>, action: 'Delete', danger: true, done: 'Deleted', run: async () => { await del(`${r.path}/${row._id}`); reload(); } })}><Trash2 size={17} /></IconBtn>}</span> }];
  const add = write && <Button onClick={() => setEdit(null)}><Plus size={18} />Add {low(r.one)}</Button>;
  return <Page title={r.title} intro={r.intro} actions={<>{r.actions}{add}</>}>{r.head}<ListCard list={list} cols={cols} onRow={(row) => void open(row)} search={r.search} filters={r.filters?.(list)} empty={<Empty title={r.head ? `No ${low(r.one)}s yet` : `No ${low(r.title)} yet`} action={add}>{r.empty}</Empty>} />{edit !== undefined && <Editor r={r} doc={edit} ro={!write || (edit && r.canEdit?.(edit) === false)} close={() => setEdit(undefined)} saved={reload} />}</Page>;
}
export { api };
