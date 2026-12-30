'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { api, errText } from '@/lib/api';
import { consent } from '@/lib/analytics';
import { wa } from '@/lib/contact';
import { useStore } from './store';
import { Button } from './ui';

export function NewsletterForm({ source = 'footer', dark }: { source?: string; dark?: boolean }) {
  const [email, setEmail] = useState(''), [state, set] = useState<{ busy?: boolean; ok?: boolean; err?: string }>({});
  if (state.ok) return <p role="status" className="py-3 font-medium">Thank you. You are on the list.</p>;
  return <form className="w-full max-w-md" onSubmit={async (e) => { e.preventDefault(); set({ busy: true }); try { await api('/newsletter', { body: { email, source } }); set({ ok: true }); } catch (x) { set({ err: errText(x) }); } }}><div className="flex gap-2"><input type="email" required aria-label="Email address" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} className="field !rounded-full !text-ink" /><Button type="submit" busy={state.busy} className={dark ? '!bg-white !text-primary' : ''}>Join</Button></div>{state.err && <p role="alert" className="mt-2 text-sm">{state.err}</p>}<p className="mt-2 text-[13px] opacity-75">You can unsubscribe from any email. <Link href="/pages/privacy-policy" className="underline">Privacy policy</Link></p></form>;
}
const socials = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['pinterest', 'Pinterest'], ['x', 'X']] as const;
export function Footer() {
  const { config } = useStore(), { store, footer, social } = config, path = usePathname(), links = socials.filter(([k]) => social[k]);
  if (path.startsWith('/checkout')) return <footer className="border-t border-line py-6"><div className="wrap flex flex-wrap gap-5 text-sm text-mute"><Link href="/pages/shipping-policy">Shipping</Link><Link href="/pages/return-policy">Returns</Link><Link href="/pages/privacy-policy">Privacy</Link><Link href="/pages/terms-and-conditions">Terms</Link></div></footer>;
  return <><footer className="mt-10 bg-primary text-white"><div className="wrap grid gap-10 py-14 lg:grid-cols-[1.3fr_2fr]"><div className="max-w-sm"><p className="display text-4xl">{store.name}</p>{footer.about && <p className="mt-3 text-white/85">{footer.about}</p>}
    <address className="mt-5 space-y-1 text-[15px] not-italic text-white/85">{store.phone && <p><a href={`tel:${store.phone}`} className="hover:underline">{store.phone}</a></p>}{store.email && <p><a href={`mailto:${store.email}`} className="hover:underline">{store.email}</a></p>}{store.supportHours && <p>{store.supportHours}</p>}{store.address && <p>{[store.address, store.city, store.pincode].filter(Boolean).join(', ')}</p>}{store.grievanceOfficer && <p>Grievance officer: {store.grievanceOfficer}</p>}</address>
    {links.length > 0 && <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px]">{links.map(([k, n]) => <li key={k}><a href={social[k]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{n}</a></li>)}</ul>}</div>
    <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">{footer.columns.map((c) => <nav key={c.title} aria-label={c.title}><h2 className="!font-sans text-[15px] !font-semibold">{c.title}</h2><ul className="mt-2">{c.links.map((l) => <li key={l.label + l.link}><Link href={l.link} className="block py-1.5 text-[15px] text-white/85 hover:text-white hover:underline">{l.label}</Link></li>)}</ul></nav>)}</div></div>
    <div className="border-t border-white/20"><div className="wrap flex flex-wrap justify-between gap-3 py-5 text-sm text-white/80"><p>{footer.copyright || `© ${new Date().getFullYear()} ${store.legalName || store.name}`}</p>{config.seo.gaMeasurementId && <button type="button" className="underline" onClick={() => { try { localStorage.removeItem('gw_consent'); } catch { /* blocked */ } window.dispatchEvent(new Event('gw-consent')); }}>Cookie choices</button>}</div></div></footer>
    {store.whatsapp && !path.startsWith('/product/') && <a href={wa(store.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp" className="fixed bottom-5 right-4 z-30 grid size-13 place-items-center rounded-full bg-[#128c4b] text-white shadow-lg"><MessageCircle size={24} /></a>}</>;
}
export { consent, wa };
