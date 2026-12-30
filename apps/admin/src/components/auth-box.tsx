'use client';
import { useState, type ReactNode } from 'react';
import { ApiError, errText } from '@/lib/api';
import { Fields, type Field } from './fields';
import { Button, Notice } from './ui';
export function AuthBox({ title, intro, fields, action, run, children }: { title: string; intro?: ReactNode; fields: Field[]; action: string; run: (v: any) => Promise<void>; children?: ReactNode }) {
  const [v, setV] = useState<any>({}), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null);
  return <main className="grid min-h-dvh place-items-center px-4 py-10"><div className="w-full max-w-sm"><p className="mb-6 text-2xl font-bold text-primary">Glowora <span className="text-base font-semibold text-mute">Dashboard</span></p><form className="card p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { await run(v); } catch (x) { setErr(x); } setBusy(false); }}><h1 className="text-xl font-bold">{title}</h1>{intro && <div className="mt-1 text-mute">{intro}</div>}<div className="mt-5"><Fields fields={fields} value={v} onChange={setV} errors={err instanceof ApiError ? err.details : undefined} /></div>{!!err && <div className="mt-4"><Notice tone="bad">{errText(err)}</Notice></div>}{fields.length > 0 && <Button type="submit" busy={busy} className="mt-5 w-full">{action}</Button>}{children && <div className="mt-4 text-center">{children}</div>}</form></div></main>;
}
