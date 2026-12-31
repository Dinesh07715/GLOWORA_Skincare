'use client';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import { consent } from '@/lib/analytics';
import { useStore } from './store';
/** Analytics loads only after a yes. Nothing is shown when the store has no measurement ID. */
export function Consent() {
  const id = useStore().config.seo.gaMeasurementId, [v, setV] = useState<string | null | undefined>(undefined), path = usePathname();
  useEffect(() => { const f = () => setV(consent.get()); f(); window.addEventListener('gw-consent', f); return () => window.removeEventListener('gw-consent', f); }, []);
  useEffect(() => { const w = window as any; if (v === 'yes' && id && w.gtag) w.gtag('event', 'page_view', { page_path: path }); }, [path, v, id]);
  if (!id || v === undefined) return null;
  if (v === 'yes') return <><Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" /><Script id="ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config','${id}',{send_page_view:true});`}</Script></>;
  if (v === 'no') return null;
  return <div role="region" aria-label="Cookie choices" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-line bg-white p-5 shadow-xl"><p className="text-[15px]">May we use Google Analytics to see which pages work well? Your cart and sign-in work either way.</p><div className="mt-3 flex gap-2"><button type="button" className="btn-primary" onClick={() => consent.set('yes')}>Allow</button><button type="button" className="btn-line" onClick={() => consent.set('no')}>No thanks</button></div></div>;
}
