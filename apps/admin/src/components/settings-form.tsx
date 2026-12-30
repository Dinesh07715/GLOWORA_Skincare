'use client';
import { useState } from 'react';
import { mutate as globalMutate } from 'swr';
import { ApiError, errText, put } from '@/lib/api';
import { Fields, type Field } from './fields';
import { fill, useUnsaved } from './resource';
import { Button, Card, Load, Notice, useMe, useToast } from './ui';
interface P { k: string; title: string; intro?: string; fields: Field[]; perms?: string[]; load?: (v: any) => any; save?: (v: any) => any }
function Form({ p, value }: { p: P; value: any }) {
  const [v, setV] = useState(p.load ? p.load(value) : value), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null), toast = useToast(), { can } = useMe(), write = ['settings:write', ...(p.perms ?? [])].some((x) => can(x)); useUnsaved(dirty);
  const go = async () => { setBusy(true); setErr(null); try { const full = fill(p.fields, v), saved = await put(`/settings/${p.k}`, p.save ? p.save(full) : full); setV(p.load ? p.load(saved) : saved); setDirty(false); void globalMutate('/settings'); toast('Saved. The website updates within a minute'); } catch (e) { setErr(e); } setBusy(false); };
  return <Card title={p.title} intro={p.intro}>{!write && <div className="mb-4"><Notice>You can see these settings but your role cannot change them.</Notice></div>}<form onSubmit={(e) => { e.preventDefault(); void go(); }}><fieldset disabled={!write} className="min-w-0"><Fields fields={p.fields} value={v} errors={err instanceof ApiError ? err.details : undefined} onChange={(x) => { setV(x); setDirty(true); }} /></fieldset>{!!err && <div className="mt-4"><Notice tone="bad" title="Not saved yet">{errText(err)}</Notice></div>}{write && <div className="mt-5 flex items-center gap-3"><Button type="submit" busy={busy} disabled={!dirty}>Save changes</Button>{dirty && <span className="text-mute">You have unsaved changes</span>}</div>}</form></Card>;
}
/** One group of store settings. It reads the saved values, checks them on the server and shows any problem beside its box. */
export function SettingsForm(p: P) { return <Load path="/settings">{(all) => (all[p.k] ? <Form key={p.k} p={p} value={all[p.k]} /> : <Notice tone="warn">Your role does not include these settings.</Notice>)}</Load>; }
