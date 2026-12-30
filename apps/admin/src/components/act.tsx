'use client';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ApiError, errText } from '@/lib/api';
import { Fields, type Field } from './fields';
import { Button, Modal, Notice, useToast } from './ui';

export interface Act { title: string; body?: ReactNode; fields?: Field[]; initial?: any; action?: string; danger?: boolean; run: (values: any) => Promise<any> | any; done?: string | false; wide?: boolean }
const Ctx = createContext<(a: Act) => void>(() => {});
/** Opens a window that asks first: a plain question, or a short form. Problems stay in the window so nothing typed is lost. */
export const useAct = () => useContext(Ctx);
function Win({ a, close }: { a: Act; close: () => void }) {
  const [v, setV] = useState<any>(a.initial ?? {}), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null), toast = useToast(), details = err instanceof ApiError ? err.details ?? {} : {};
  const go = async () => { setBusy(true); setErr(null); try { const r = await a.run(v); close(); if (a.done !== false) toast(a.done ?? r?.message ?? 'Saved'); } catch (e) { setErr(e); setBusy(false); } };
  return <Modal title={a.title} onClose={() => !busy && close()} size={a.wide ? 'lg' : 'md'} footer={<><Button kind="line" disabled={busy} onClick={close}>Cancel</Button><Button kind={a.danger ? 'danger' : 'primary'} busy={busy} onClick={() => void go()}>{a.action ?? 'Save'}</Button></>}><form onSubmit={(e) => { e.preventDefault(); if (!busy) void go(); }} className="space-y-4">{a.body && <div className="text-mute">{a.body}</div>}{a.fields && <Fields fields={a.fields} value={v} onChange={setV} errors={details} />}{!!err && <Notice tone="bad">{errText(err)}</Notice>}<button type="submit" hidden /></form></Modal>;
}
export function Acts({ children }: { children: ReactNode }) { const [a, set] = useState<(Act & { n: number }) | null>(null), open = useCallback((x: Act) => set({ ...x, n: Date.now() }), []); return <Ctx.Provider value={open}>{children}{a && <Win key={a.n} a={a} close={() => set(null)} />}</Ctx.Provider>; }
