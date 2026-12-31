'use client';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Copy, Pause, Play } from 'lucide-react';
import { api, errText, recent } from '@/lib/api';
import { cx, day, inr } from '@/lib/format';
import type { Offer, Pair } from '@/lib/types';
import { Button, Pic, Stars } from './ui';
import { ByIds, Rail } from './product-card';
import { NewsletterForm } from './footer';
import { useStore } from './store';

export interface Banner { _id: string; title: string; subtitle: string; eyebrow: string; ctaLabel: string; link: string; image: string; mobileImage?: string; alt: string; theme: 'light' | 'dark' }
function BannerText({ b, big }: { b: Banner; big?: boolean }) {
  const H = big ? 'h1' : 'h2';
  return <div className={cx('max-w-[92%] sm:max-w-[48%]', b.theme === 'dark' ? 'text-white' : 'text-ink')}>{b.eyebrow && <p className="mb-2 font-semibold">{b.eyebrow}</p>}{b.title && <H className={big ? 'text-[40px] sm:text-5xl lg:text-[64px]' : 'text-[26px] sm:text-4xl'}>{b.title}</H>}{b.subtitle && <p className={cx('mt-3 max-w-md', big ? 'max-sm:hidden lg:text-lg' : 'text-[15px]')}>{b.subtitle}</p>}{b.ctaLabel && b.link && <span className={cx('btn mt-5', b.theme === 'dark' ? 'bg-white text-ink' : 'bg-ink text-white')}>{b.ctaLabel}</span>}</div>;
}
export function Hero({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0), [paused, setPaused] = useState(false), n = banners.length, x0 = useRef(0);
  useEffect(() => { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true); }, []);
  useEffect(() => { if (n < 2 || paused) return; const t = setInterval(() => setI((v) => (v + 1) % n), 6500); return () => clearInterval(t); }, [n, paused]);
  const go = (d: number) => { setPaused(true); setI((v) => (v + d + n) % n); };
  return <section aria-roledescription="carousel" aria-label="Featured" className="relative overflow-hidden bg-petal" onTouchStart={(e) => { x0.current = e.touches[0]!.clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0]!.clientX - x0.current; if (Math.abs(d) > 50 && n > 1) go(d < 0 ? 1 : -1); }}>
    <div className="relative h-[min(620px,130vw)] sm:h-[46vw] sm:max-h-[640px] sm:min-h-[380px]">{banners.map((b, k) => { const body = <><Pic src={b.image} alt={b.alt} priority={k === 0} sizes="100vw" quality={85} className={cx('object-cover object-right', b.mobileImage && 'hidden sm:block')} />{b.mobileImage && <Pic src={b.mobileImage} alt={b.alt} priority={k === 0} sizes="100vw" className="object-cover object-bottom sm:hidden" />}<div className="wrap relative flex h-full items-start pt-9 sm:items-center sm:pt-0"><BannerText b={b} big={k === 0} /></div></>;
      const cls = cx('absolute inset-0 transition-opacity duration-700', k === i ? 'opacity-100' : 'pointer-events-none opacity-0');
      return b.link ? <Link key={b._id} href={b.link} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1} className={cls}>{body}</Link> : <div key={b._id} aria-hidden={k !== i} className={cls}>{body}</div>; })}</div>
    {n > 1 && <div className="absolute bottom-3 right-4 flex rounded-full bg-white/90 sm:bottom-6 sm:right-10">{([['Previous slide', <ChevronLeft key="p" size={19} />, () => go(-1)], [paused ? 'Play slides' : 'Pause slides', paused ? <Play key="s" size={16} /> : <Pause key="s" size={16} />, () => setPaused(!paused)], ['Next slide', <ChevronRight key="n" size={19} />, () => go(1)]] as const).map(([l, ic, f]) => <button key={l} type="button" aria-label={l} onClick={f} className="grid size-11 place-items-center">{ic}</button>)}</div>}
  </section>;
}
export function Strip({ banners }: { banners: Banner[] }) { return <section className="wrap grid gap-4 py-8 sm:grid-cols-2">{banners.map((b) => <Link key={b._id} href={b.link || '/shop'} className={cx('relative flex aspect-[2/1] items-center overflow-hidden rounded-2xl p-6 sm:p-9', banners.length % 2 && 'last:sm:col-span-2 last:sm:aspect-[4/1]')}><Pic src={b.image} alt={b.alt} sizes="(min-width:640px) 50vw, 100vw" className="object-cover" /><div className="relative w-full [&_.btn]:max-sm:mt-3 [&_.btn]:max-sm:min-h-9 [&_.btn]:max-sm:px-4 [&>div]:max-w-[56%]"><BannerText b={b} /></div></Link>)}</section>; }
export function Campaign({ banners }: { banners: Banner[] }) { return <section className="py-8">{banners.map((b) => <Link key={b._id} href={b.link || '/shop'} className="relative block min-h-[300px] overflow-hidden sm:min-h-[420px]"><Pic src={b.image} alt={b.alt} sizes="100vw" className="object-cover object-right max-sm:object-[78%]" />{b.theme === 'dark' && <span className="absolute inset-0 bg-gradient-to-r from-black/45 to-transparent sm:hidden" />}<div className="wrap relative flex min-h-[300px] items-center sm:min-h-[420px]"><BannerText b={b} /></div></Link>)}</section>; }
export function OfferCards({ offers }: { offers: Offer[] }) {
  const { toast } = useStore();
  return <ul className="grid gap-4 md:grid-cols-3">{offers.map((o) => <li key={o.id} className="flex flex-col rounded-2xl bg-blush p-6"><h3 className="text-lg font-semibold leading-snug">{o.name}</h3>{o.description && <p className="mt-1.5 text-[15px] text-mute">{o.description}</p>}<p className="mt-2 text-sm text-mute">{[!o.description && o.minOrder ? `On orders over ${inr(o.minOrder)}.` : '', !o.description && o.prepaidOnly ? 'Pay online to get it.' : '', o.endsAt ? `Ends ${day(o.endsAt)}.` : ''].filter(Boolean).join(' ')}</p><div className="mt-auto pt-5">{o.code ? <button type="button" onClick={() => navigator.clipboard.writeText(o.code!).then(() => toast(`${o.code} copied`), () => toast(`Use code ${o.code}`))} aria-label={`Copy code ${o.code}`} className="flex min-h-11 items-center gap-3 rounded-full border border-dashed border-primary px-5 font-semibold text-primary hover:bg-white">{o.code}<Copy size={15} /></button> : <p className="font-semibold text-good">Applied in your bag</p>}</div></li>)}</ul>;
}
export function PairCards({ pairs }: { pairs: Pair[] }) {
  const { setCart, setDrawer, toast } = useStore(), [busy, setBusy] = useState('');
  const add = async (p: Pair) => { setBusy(p.id); try { setCart(await api('/cart/bundle', { body: { variantIds: p.items.map((i) => i.quickVariant) } })); setDrawer(true); } catch (e) { toast(errText(e), 'bad'); } setBusy(''); };
  return <ul className="grid gap-5 lg:grid-cols-2">{pairs.map((p) => <li key={p.id} className="rounded-2xl border border-line p-5"><div className="flex items-start gap-3">{p.items.map((i, k) => <Fragment key={i.id}>{k > 0 && <span aria-hidden className="mt-[18%] text-2xl text-mute">+</span>}<Link href={`/product/${i.slug}`} className="min-w-0 flex-1 text-[15px] font-medium"><span className="relative mb-2 block aspect-square overflow-hidden rounded-xl"><Pic src={i.images[0]?.url} alt="" sizes="(min-width:1024px) 22vw, 42vw" className="object-cover" /></span>{i.name}</Link></Fragment>)}</div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><div><h3 className="font-semibold">{p.name}</h3><p><strong>{inr(p.price)}</strong> <s className="text-sm text-mute">{inr(p.worth)}</s>{p.worth > p.price && <span className="ml-1 text-sm font-semibold text-good">Save {inr(p.worth - p.price)}</span>}</p></div><Button busy={busy === p.id} onClick={() => void add(p)}>Add both</Button></div></li>)}</ul>;
}
export function RecentlyViewed({ title = 'Recently viewed', not }: { title?: string; not?: string }) { const [ids, set] = useState<string[]>([]); useEffect(() => set(recent.read().filter((x) => x !== not)), [not]); return ids.length ? <ByIds ids={ids} title={title} /> : null; }

const H = ({ s }: { s: any }) => s.title ? <div className="mb-5 flex items-end justify-between gap-4"><div><h2 className="text-[28px] sm:text-4xl">{s.title}</h2>{s.subtitle && <p className="mt-1.5 text-mute">{s.subtitle}</p>}</div>{s.link && <Link href={s.link} className="link shrink-0 pb-1 text-[15px]" aria-label={`View all: ${s.title}`}>{s.ctaLabel || 'View all'}</Link>}</div> : null;
export function Section({ s }: { s: any }) {
  switch (s.type) {
    case 'hero': return <Hero banners={s.banners} />;
    case 'banner_strip': return <Strip banners={s.banners} />;
    case 'campaign': return <Campaign banners={s.banners} />;
    case 'categories': return <section className="wrap py-9 sm:py-12"><H s={s} /><ul className={cx('grid gap-3 sm:gap-5', s.categories.length > 6 ? 'grid-cols-4 text-sm sm:text-base lg:grid-cols-8' : 'grid-cols-3 sm:grid-cols-6')}>{s.categories.map((c: any) => <li key={c.slug}><Link href={`/category/${c.slug}`} className="group block text-center"><span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-blush"><Pic src={c.image} alt="" sizes="(min-width:640px) 16vw, 33vw" className="object-cover transition duration-500 group-hover:scale-105" /></span><span className="mt-2.5 block font-medium group-hover:text-primary">{c.name}</span></Link></li>)}</ul></section>;
    case 'best_sellers': case 'new_arrivals': case 'trending': case 'daily_deals': case 'collection': case 'products': case 'recommended': return <Rail title={s.title} subtitle={s.subtitle} link={s.link} more={s.ctaLabel || undefined} products={s.products ?? []} />;
    case 'pairs': return <section className="wrap py-9 sm:py-12"><H s={s} /><PairCards pairs={s.pairs} /></section>;
    case 'offers': return <section className="wrap py-9 sm:py-12"><H s={{ ...s, link: s.link || '/offers' }} /><OfferCards offers={s.offers} /></section>;
    case 'featured_collections': return <section className="wrap py-9 sm:py-12"><H s={{ ...s, link: s.link || '/collections' }} /><ul className="grid gap-4 md:grid-cols-3">{s.collections.map((c: any) => <li key={c.slug}><Link href={`/collections/${c.slug}`} className="group block"><span className="relative block aspect-[3/2] overflow-hidden rounded-2xl bg-blush"><Pic src={c.image} alt="" sizes="(min-width:768px) 33vw, 100vw" className="object-cover object-bottom transition duration-500 group-hover:scale-105" /></span><span className="mt-3 flex items-center gap-2 text-lg font-semibold">{c.name}<ArrowRight size={17} className="transition group-hover:translate-x-1" /></span>{c.description && <span className="mt-0.5 block text-[15px] text-mute">{c.description}</span>}</Link></li>)}</ul></section>;
    case 'recently_viewed': return <RecentlyViewed title={s.title || undefined} />;
    case 'rich_text': case 'usp': return s.body ? <section className="wrap max-w-3xl py-9">{<H s={s} />}<div className="rich" dangerouslySetInnerHTML={{ __html: s.body }} /></section> : null;
    case 'blog': return <section className="wrap py-9 sm:py-12"><H s={{ ...s, link: s.link || '/blog' }} /><ul className="grid gap-6 md:grid-cols-3">{s.posts.map((p: any) => <li key={p.slug}><PostCard p={p} /></li>)}</ul></section>;
    case 'reviews': return <section className="wrap py-9 sm:py-12"><H s={s} /><ul className="grid gap-4 md:grid-cols-3">{s.reviews.map((r: any) => <li key={r.id} className="rounded-2xl border border-line p-5"><Stars value={r.rating} />{r.title && <p className="mt-2 font-semibold">{r.title}</p>}<p className="mt-1 line-clamp-5">{r.body}</p><p className="mt-3 text-sm text-mute">{r.name}{r.verified && ', verified buyer'} on <Link className="underline" href={`/product/${r.product.slug}`}>{r.product.name}</Link></p></li>)}</ul></section>;
    case 'newsletter': return <section className="my-8 bg-petal"><div className="wrap flex flex-col items-start justify-between gap-6 py-12 md:flex-row md:items-center"><div><h2 className="text-4xl">{s.title || 'Newsletter'}</h2>{s.subtitle && <p className="mt-2 max-w-md">{s.subtitle}</p>}</div><NewsletterForm source="home" /></div></section>;
  }
  return null;
}
export function PostCard({ p }: { p: any }) { return <Link href={`/blog/${p.slug}`} className="group block"><span className="relative block aspect-[3/2] overflow-hidden rounded-2xl bg-blush"><Pic src={p.image} alt="" sizes="(min-width:768px) 33vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" /></span><span className="mt-3 block text-sm text-mute">{[p.category, day(p.publishAt ?? p.createdAt)].filter(Boolean).join(', ')}</span><span className="display mt-1 block text-2xl group-hover:text-primary">{p.title}</span>{p.excerpt && <span className="mt-1.5 line-clamp-2 block text-mute">{p.excerpt}</span>}</Link>; }
