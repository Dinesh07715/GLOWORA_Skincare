'use client';
import { useRef, useState, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { api, errText } from '@/lib/api';
import { plural } from '@/lib/format';
import { Button, Modal, Notice } from './ui';
export function CsvImport({ path, title, help, example, label = 'Import', done }: { path: string; title: string; help: ReactNode; example: string; label?: string; done: () => void }) {
  const [open, setOpen] = useState(false), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [res, setRes] = useState<any>(null), [err, setErr] = useState(''), input = useRef<HTMLInputElement>(null);
  const close = () => { if (busy) return; setOpen(false); setFile(null); setRes(null); setErr(''); };
  const go = async () => { setBusy(true); setErr(''); try { const f = new FormData(); f.append('file', file!); setRes(await api(path, { body: f })); done(); } catch (e) { setErr(errText(e)); } setBusy(false); };
  return <><Button kind="line" onClick={() => setOpen(true)}><Upload size={17} />{label}</Button>{open && <Modal title={title} onClose={close} footer={res ? <Button onClick={close}>Done</Button> : <><Button kind="line" onClick={close}>Cancel</Button><Button busy={busy} disabled={!file} onClick={() => void go()}>Import file</Button></>}>{res ? <div className="space-y-3"><Notice tone="good">{[res.created !== undefined && `${res.created} added`, `${res.updated} updated`].filter(Boolean).join(', ')}</Notice>{res.errors.length > 0 && <Notice tone="warn" title={`${plural(res.errors.length, 'row')} had a problem and ${res.errors.length === 1 ? 'was' : 'were'} skipped`}><ul className="mt-1 max-h-60 overflow-y-auto">{res.errors.map((e: any, i: number) => <li key={i}>Row {e.row}: {e.message}</li>)}</ul></Notice>}</div>
    : <div className="space-y-4"><div>{help}</div><a className="link" download="example.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(example)}`}>Download an example file</a><div className="flex items-center gap-3"><Button kind="line" onClick={() => input.current?.click()}>Choose CSV file</Button><span className="min-w-0 truncate text-mute">{file?.name ?? 'No file chosen'}</span></div><input ref={input} type="file" hidden accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />{err && <Notice tone="bad">{err}</Notice>}</div>}</Modal>}</>;
}
