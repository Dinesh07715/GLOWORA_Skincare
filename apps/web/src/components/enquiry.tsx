'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useForm } from './auth-forms';
import { useStore } from './store';
import { Button, Field, Problem } from './ui';
type Extra = { key: string; label: string; required?: boolean; type?: string };
export function EnquiryForm({ type, extra = [], subject, message = 'Your message', button = 'Send', askSubject }: { type: 'contact' | 'career' | 'influencer'; extra?: Extra[]; subject?: string; message?: string; button?: string; askSubject?: boolean }) {
  const sp = useSearchParams(), { me } = useStore(), order = sp.get('order') ?? '', { v, set, f, err, busy, run } = useForm({ name: '', email: '', phone: '', subject: subject ?? '', message: '', orderNumber: order, website: '' }), [x, setX] = useState<Record<string, string>>({}), [done, setDone] = useState('');
  useEffect(() => { if (me) set((s) => ({ ...s, name: s.name || me.name, email: s.email || me.email, phone: s.phone || me.phone })); }, [me, set]);
  if (done) return <div role="status" className="rounded-2xl bg-blush p-7"><h2 className="text-2xl">We have your message</h2><p className="mt-2">Your reference is {done}. We will reply by email.</p></div>;
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await api('/enquiries', { body: { ...v, orderNumber: v.orderNumber || undefined, type: type === 'contact' && v.orderNumber ? 'order' : type, extra: x } }); setDone(r.number); }); }}>{err && <div className="sm:col-span-2"><Problem text={err} /></div>}
    <Field label="Full name" required autoComplete="name" maxLength={80} {...f('name')} /><Field label="Email" type="email" required autoComplete="email" {...f('email')} /><Field label="Mobile number" type="tel" autoComplete="tel" {...f('phone')} />{type === 'contact' && <Field label="Order number" maxLength={30} {...f('orderNumber')} />}{askSubject && <Field label="Subject" maxLength={150} className="sm:col-span-2" {...f('subject')} />}
    {extra.map((k) => <Field key={k.key} label={k.label} required={k.required} type={k.type} maxLength={500} value={x[k.key] ?? ''} onChange={(e) => setX({ ...x, [k.key]: e.target.value })} />)}<Field as="textarea" rows={6} label={message} required maxLength={4000} className="sm:col-span-2" {...f('message')} />
    <input tabIndex={-1} aria-hidden autoComplete="off" name="website" value={v.website} onChange={(e) => set({ ...v, website: e.target.value })} className="absolute -left-[9999px] h-0 w-0" /><Button type="submit" busy={busy} className="justify-self-start">{button}</Button></form>;
}
