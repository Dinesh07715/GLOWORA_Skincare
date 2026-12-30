'use client';
import { useState } from 'react';
import { get } from '@/lib/api';
import { STATES } from '@/lib/format';
import type { Addr } from '@/lib/types';
import { Field } from './ui';
export const blankAddr: Addr = { name: '', phone: '', line1: '', line2: '', landmark: '', city: '', state: '', pincode: '', type: 'home' };
export const cleanAddr = ({ name, phone, line1, line2, landmark, city, state, pincode, type }: Addr): Addr => ({ name, phone, line1, line2: line2 ?? '', landmark: landmark ?? '', city, state, pincode, type });
export function AddressFields({ value: v, onChange, errors = {}, prefix = '', noContact }: { value: Addr; onChange: (a: Addr) => void; errors?: Record<string, string>; prefix?: string; noContact?: boolean }) {
  const [auto, setAuto] = useState(''), f = (k: keyof Addr) => ({ value: (v[k] as string) ?? '', error: errors[prefix + k], onChange: (e: any) => onChange({ ...v, [k]: e.target.value }) });
  return <div className="grid gap-4 sm:grid-cols-2">{!noContact && <><Field label="Full name" required autoComplete="name" maxLength={80} {...f('name')} /><Field label="Mobile number" required type="tel" inputMode="tel" autoComplete="tel" maxLength={15} {...f('phone')} /></>}
    <Field label="PIN code" required inputMode="numeric" autoComplete="postal-code" {...f('pincode')} hint={auto} onChange={async (e) => { const p = e.target.value.replace(/\D/g, '').slice(0, 6), n = { ...v, pincode: p }; onChange(n); setAuto(''); if (p.length === 6) { const r = await get(`/pincode/${p}`).catch(() => null); if (r && !r.serviceable) setAuto('We do not deliver here yet'); if (r?.city || r?.state) onChange({ ...n, city: n.city || r.city || '', state: r.state && STATES.includes(r.state) ? r.state : n.state }); } }} />
    <Field label="City" required autoComplete="address-level2" maxLength={80} {...f('city')} />
    <Field className="sm:col-span-2" label="House number, building, street" required autoComplete="address-line1" maxLength={200} {...f('line1')} /><Field className="sm:col-span-2" label="Area" autoComplete="address-line2" maxLength={200} {...f('line2')} /><Field label="Landmark" maxLength={120} {...f('landmark')} />
    <Field label="State" as="select" required autoComplete="address-level1" {...f('state')}><option value="" disabled>Choose a state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Field></div>;
}
export const AddrText = ({ a }: { a: Addr }) => <address className="not-italic leading-relaxed"><strong className="font-semibold">{a.name}</strong><br />{[a.line1, a.line2, a.landmark].filter(Boolean).join(', ')}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</address>;
