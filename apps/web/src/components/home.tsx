'use client';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Pause, Play } from 'lucide-react';
import { api, errText, recent } from '@/lib/api';
import { cx, day, inr } from '@/lib/format';
import type { Offer, Pair } from '@/lib/types';
import { Button, Pic, Stars } from './ui';
import { ByIds, Rail, RowHead } from './product-card';
import { NewsletterForm } from './footer';
import { useStore } from './store';

export interface Banner { _id: string; title: string; subtitle: string; eyebrow: string; ctaLabel: string; link: string; image: string; mobileImage?: string; alt: string; theme: 'light' | 'dark' }
function BannerText({ b, big }: { b: Banner; big?: boolean }) {
  const H = big ? 'h1' : 'h2';
  return <div className={cx('max-w-[50%] sm:max-w-[46%]', b.theme === 'dark' ? 'text-white' : 'text-ink')}>{b.eyebrow && <p className="mb-1.5 text-[13px] font-bold uppercase tracking-[.18em] sm:text-base">{b.eyebrow}</p>}{b.title && <H className={cx('font-bold uppercase', big ? 'text-[22px] sm:text-4xl lg:text-[54px] lg:leading-[1.05]' : 'text-xl sm:text-3xl')}>{b.title}</H>}{b.subtitle && <p className={cx('mt-2.5 max-w-md max-sm:hidden', big && 'lg:text-lg')}>{b.subtitle}</p>}{b.ctaLabel && b.link && <span className={cx('btn mt-3 max-sm:min-h-9 max-sm:px-3.5 max-sm:text-[13px] sm:mt-5', b.theme === 'dark' ? 'bg-white text-ink' : 'bg-primary text-white')}>{b.ctaLabel}</span>}</div>;
}
export function Hero({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0), [paused, setPaused] = useState(false), n = banners.length, x0 = useRef(0);
  useEffect(() => { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true); }, []);
  useEffect(() => { if (n < 2 || paused) return; const t = setInterval(() => setI((v) => (v + 1) % n), 6500); return () => clearInterval(t); }, [n, paused]);
  const go = (d: number) => { setPaused(true); setI((v) => (v + d + n) % n); };
  return <section aria-roledescription="carousel" aria-label="Featured" className="relative overflow-hidden bg-petal" onTouchStart={(e) => { x0.current = e.touches[0]!.clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0]!.clientX - x0.current; if (Math.abs(d) > 50 && n > 1) go(d < 0 ? 1 : -1); }}>
    <div className="relative h-[69vw] sm:h-[36vw] sm:max-h-[640px] sm:min-h-[300px]">{banners.map((b, k) => { const body = <><Pic src={b.image} alt={b.alt} priority={k === 0} sizes="100vw" quality={85} className={cx('object-cover object-left sm:object-right', b.mobileImage && 'max-sm:hidden')} />{b.mobileImage && <Pic src={b.mobileImage} alt={b.alt} priority={k === 0} sizes="100vw" className="object-cover sm:hidden" />}<div className="wrap relative flex h-full items-center"><BannerText b={b} big={k === 0} /></div></>;
      const cls = cx('absolute inset-0 transition-opacity duration-700', k === i ? 'opacity-100' : 'pointer-events-none opacity-0');
      return b.link ? <Link key={b._id} href={b.link} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1} className={cls}>{body}</Link> : <div key={b._id} aria-hidden={k !== i} className={cls}>{body}</div>; })}</div>
    {n > 1 && <div className="absolute bottom-3 right-4 flex rounded-full bg-white/90 sm:bottom-6 sm:right-10">{([['Previous slide', <ChevronLeft key="p" size={19} />, () => go(-1)], [paused ? 'Play slides' : 'Pause slides', paused ? <Play key="s" size={16} /> : <Pause key="s" size={16} />, () => setPaused(!paused)], ['Next slide', <ChevronRight key="n" size={19} />, () => go(1)]] as const).map(([l, ic, f]) => <button key={l} type="button" aria-label={l} onClick={f} className="grid size-11 place-items-center">{ic}</button>)}</div>}
  </section>;
}
export function Strip({ banners }: { banners: Banner[] }) { return <section className="wrap grid gap-4 py-8 sm:grid-cols-2">{banners.map((b) => <Link key={b._id} href={b.link || '/shop'} className={cx('relative flex aspect-[2/1] items-center overflow-hidden rounded-xl p-5 sm:p-9', banners.length % 2 && 'last:sm:col-span-2 last:sm:aspect-[4/1]')}><Pic src={b.image} alt={b.alt} sizes="(min-width:640px) 50vw, 100vw" className="object-cover" /><div className="relative w-full [&_.btn]:max-sm:mt-3 [&_.btn]:max-sm:min-h-9 [&_.btn]:max-sm:px-4 [&>div]:!max-w-[56%]"><BannerText b={b} /></div></Link>)}</section>; }
export function Campaign({ banners }: { banners: Banner[] }) { return <section className="py-8">{banners.map((b) => <Link key={b._id} href={b.link || '/shop'} className="relative block min-h-[300px] overflow-hidden sm:min-h-[420px]"><Pic src={b.image} alt={b.alt} sizes="100vw" className="object-cover object-right max-sm:object-[78%]" />{b.theme === 'dark' && <span className="absolute inset-0 bg-gradient-to-r from-black/45 to-transparent sm:hidden" />}<div className="wrap relative flex min-h-[300px] items-center sm:min-h-[420px]"><BannerText b={b} /></div></Link>)}</section>; }
export function OfferCards({ offers }: { offers: Offer[] }) {
  const { toast } = useStore();
  return <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{offers.map((o) => <li key={o.id} className="flex flex-col rounded-2xl bg-blush p-6"><h3 className="text-lg font-semibold leading-snug">{o.name}</h3>{o.description && <p className="mt-1.5 text-[15px] text-mute">{o.description}</p>}<p className="mt-2 text-sm text-mute">{[!o.description && o.minOrder ? `On orders over ${inr(o.minOrder)}.` : '', !o.description && o.prepaidOnly ? 'Pay online to get it.' : '', o.endsAt ? `Ends ${day(o.endsAt)}.` : ''].filter(Boolean).join(' ')}</p><div className="mt-auto pt-5">{o.code ? <button type="button" onClick={() => navigator.clipboard.writeText(o.code!).then(() => toast(`${o.code} copied`), () => toast(`Use code ${o.code}`))} aria-label={`Copy code ${o.code}`} className="flex min-h-11 items-center gap-3 rounded-full border border-dashed border-primary px-5 font-semibold text-primary hover:bg-white">{o.code}<Copy size={15} /></button> : <p className="font-semibold text-good">Applied in your cart</p>}</div></li>)}</ul>;
}
export function PairCards({ pairs }: { pairs: Pair[] }) {
  const { setCart, setDrawer, toast } = useStore(), [busy, setBusy] = useState('');
  const add = async (p: Pair) => { setBusy(p.id); try { setCart(await api('/cart/bundle', { body: { variantIds: p.items.map((i) => i.quickVariant) } })); setDrawer(true); } catch (e) { toast(errText(e), 'bad'); } setBusy(''); };
  return <ul className="grid gap-4 sm:gap-5 lg:grid-cols-2">{pairs.map((p) => <li key={p.id} className="overflow-hidden rounded-xl border border-line p-3 sm:p-5"><div className="flex items-start gap-3">{p.items.map((i, k) => <Fragment key={i.id}>{k > 0 && <span aria-hidden className="mt-[18%] text-2xl text-mute">+</span>}<Link href={`/product/${i.slug}`} className="min-w-0 flex-1 text-[15px] font-medium"><span className="relative mb-2 block aspect-square overflow-hidden rounded-xl"><Pic src={i.images[0]?.url} alt="" sizes="(min-width:1024px) 22vw, 42vw" className="object-cover" /></span>{i.name}</Link></Fragment>)}</div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><div><h3 className="font-semibold">{p.name}</h3><p><strong>{inr(p.price)}</strong> <s className="text-sm text-mute">{inr(p.worth)}</s>{p.worth > p.price && <span className="ml-1 text-sm font-semibold text-good">Save {inr(p.worth - p.price)}</span>}</p></div><Button busy={busy === p.id} className="uppercase max-sm:w-full" onClick={() => void add(p)}>Add both to cart</Button></div></li>)}</ul>;
}
export function RecentlyViewed({ title = 'Recently viewed', not }: { title?: string; not?: string }) { const [ids, set] = useState<string[]>([]); useEffect(() => set(recent.read().filter((x) => x !== not)), [not]); return ids.length ? <ByIds ids={ids} title={title} /> : null; }

const H = ({ s }: { s: any }) => (s.title ? <RowHead title={s.title} subtitle={s.subtitle} link={s.link} more={s.ctaLabel || undefined} look={s.look} /> : null);
const Centred = ({ s }: { s: any }) => <>{s.title && <h2 className="centred">{s.title}</h2>}{s.subtitle && <p className="-mt-3 mb-6 text-center text-mute">{s.subtitle}</p>}</>;
/** Round links on black, directly under the header. Extra menu links come first, as coloured circles. */
function Rounds({ s }: { s: any }) {
  const extra = useStore().config.navigation.promoLinks, tone = ['from-[#8d1030] to-[#3f0714]', 'from-[#ff2a7f] to-[#c3005a]', 'from-[#b98a2b] to-[#5d4210]'], ring = 'relative mx-auto grid size-[76px] place-items-center overflow-hidden rounded-full border-2 border-white/85 sm:size-[104px]', label = 'mt-2 block text-[11px] uppercase tracking-wide sm:text-xs';
  return <section className="bg-black text-white">{s.title && <h2 className="sr-only">{s.title}</h2>}<ul className="flex gap-3 overflow-x-auto px-4 pb-4 pt-1 [scrollbar-width:none] [justify-content:safe_center] sm:gap-5">{extra.map((l, i) => <li key={l.link} className="w-[84px] shrink-0 text-center sm:w-[112px]"><Link href={l.link} className="group block"><span aria-hidden className={cx(ring, 'bg-gradient-to-br px-1 font-display text-[15px] font-extrabold uppercase italic leading-none sm:text-xl', tone[i % 3])}>{l.label}</span><span className={label}>{l.label}</span></Link></li>)}
    {s.categories.map((c: any) => <li key={c.slug} className="w-[84px] shrink-0 text-center sm:w-[112px]"><Link href={`/category/${c.slug}`} className="group block"><span className={ring}><Pic src={c.image} alt="" sizes="110px" className="object-cover transition duration-500 group-hover:scale-110" /></span><span className={label}>{c.name}</span></Link></li>)}</ul></section>;
}
export function Section({ s: raw }: { s: any }) {
  const s = { ...raw, look: raw.style === 'dark' ? 'dark' : raw.type === 'daily_deals' ? 'deal' : raw.type === 'pairs' ? 'pair' : undefined }, box = 'wrap py-6 sm:py-8';
  switch (s.type) {
    case 'hero': return <Hero banners={s.banners} />;
    case 'banner_strip': return <Strip banners={s.banners} />;
    case 'campaign': return <Campaign banners={s.banners} />;
    case 'categories': return s.style === 'tiles' ? <section className={box}><Centred s={s} /><ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{s.categories.map((c: any) => <li key={c.slug}><Link href={`/category/${c.slug}`} className="group flex h-20 items-center overflow-hidden rounded-xl border border-line bg-blush sm:h-28"><span className="flex-1 px-3 font-display text-[15px] font-medium uppercase leading-tight group-hover:text-primary sm:px-5 sm:text-lg">{c.name}</span><span className="relative h-full w-20 shrink-0 overflow-hidden sm:w-32"><Pic src={c.image} alt="" sizes="130px" className="object-cover transition duration-500 group-hover:scale-105" /></span></Link></li>)}</ul></section> : <Rounds s={s} />;
    case 'best_sellers': case 'new_arrivals': case 'trending': case 'daily_deals': case 'collection': case 'products': case 'recommended': return <Rail title={s.title} subtitle={s.subtitle} link={s.link} more={s.ctaLabel || undefined} products={s.products ?? []} look={s.look} />;
    case 'pairs': return <section className={box}><H s={s} /><PairCards pairs={s.pairs} /></section>;
    case 'offers': return <section className={box}><H s={{ ...s, link: s.link || '/offers' }} /><OfferCards offers={s.offers} /></section>;
    case 'featured_collections': return <section className={box}><Centred s={s} /><ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{s.collections.map((c: any) => <li key={c.slug}><Link href={`/collections/${c.slug}`} className="group relative flex aspect-square items-end overflow-hidden rounded-lg bg-ink text-white"><Pic src={c.image} alt="" sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" /><span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 to-transparent" /><span className="relative p-3 font-display text-[15px] uppercase sm:p-6 sm:text-xl">{c.name}</span></Link></li>)}</ul></section>;
    case 'recently_viewed': return <RecentlyViewed title={s.title || undefined} />;
    case 'rich_text': case 'usp': return s.body ? <section className={box}><Centred s={s} /><div className="rich mx-auto max-w-5xl" dangerouslySetInnerHTML={{ __html: s.body }} /></section> : null;
    case 'blog': return <section className={box}><H s={{ ...s, link: s.link || '/blog' }} /><ul className="grid gap-6 md:grid-cols-3">{s.posts.map((p: any) => <li key={p.slug}><PostCard p={p} /></li>)}</ul></section>;
    case 'reviews': return <section className={box}><Centred s={s} /><ul className="grid gap-4 md:grid-cols-3">{s.reviews.map((r: any) => <li key={r.id} className="rounded-xl border border-line p-5"><Stars value={r.rating} />{r.title && <p className="mt-2 font-semibold">{r.title}</p>}<p className="mt-1 line-clamp-5">{r.body}</p><p className="mt-3 text-sm text-mute">{r.name}{r.verified && ', verified buyer'} on <Link className="underline" href={`/product/${r.product.slug}`}>{r.product.name}</Link></p></li>)}</ul></section>;
    case 'newsletter': return <section className="mt-6 bg-petal"><div className="wrap flex flex-col items-start justify-between gap-6 py-10 md:flex-row md:items-center"><div><h2 className="rowtitle">{s.title || 'Newsletter'}</h2>{s.subtitle && <p className="mt-2 max-w-md">{s.subtitle}</p>}</div><NewsletterForm source="home" /></div></section>;
  }
  return null;
}
export function PostCard({ p }: { p: any }) { return <Link href={`/blog/${p.slug}`} className="group block"><span className="relative block aspect-[3/2] overflow-hidden rounded-2xl bg-blush"><Pic src={p.image} alt="" sizes="(min-width:768px) 33vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" /></span><span className="mt-3 block text-sm text-mute">{[p.category, day(p.publishAt ?? p.createdAt)].filter(Boolean).join(', ')}</span><span className="display mt-1 block text-2xl group-hover:text-primary">{p.title}</span>{p.excerpt && <span className="mt-1.5 line-clamp-2 block text-mute">{p.excerpt}</span>}</Link>; }
