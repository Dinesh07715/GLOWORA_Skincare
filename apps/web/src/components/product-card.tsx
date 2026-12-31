'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Heart, Star, Zap } from 'lucide-react';
import useSWR from 'swr';
import type { Card, Product } from '@/lib/types';
import { cx, inr } from '@/lib/format';
import { Button, Countdown, Pic, Price, Sheet } from './ui';
import { useStore } from './store';

export function HeartButton({ id, name, className, size = 19 }: { id: string; name: string; className?: string; size?: number }) {
  const { wish, toggleWish } = useStore(), on = wish.includes(id);
  return <button type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`} onClick={() => void toggleWish(id, name)} className={cx('grid size-11 place-items-center rounded-full bg-white/85 hover:bg-white', className)}><Heart size={size} strokeWidth={1.6} className={on ? 'fill-accent text-accent' : ''} /></button>;
}
function QuickPick({ slug, name, onClose }: { slug: string; name: string; onClose: () => void }) {
  const { data } = useSWR<{ product: Product }>(`/products/${slug}`), { add } = useStore(), [pick, setPick] = useState(''), [busy, setBusy] = useState(false);
  const vs = data?.product.variants ?? [], v = vs.find((x) => x.id === pick) ?? vs.find((x) => x.inStock) ?? vs[0];
  return <Sheet open side="center" title={name} onClose={onClose}>{!v ? <div className="skeleton h-40" /> : <div className="grid grid-cols-[110px_1fr] gap-5"><div className="relative aspect-square overflow-hidden rounded-xl bg-blush"><Pic src={v.images[0]?.url ?? data!.product.images[0]?.url} alt={v.title} sizes="110px" className="object-cover" /></div><div><Price price={v.price} mrp={v.mrp} big /><p className="mt-1 text-sm text-mute">{v.title}</p>
    <div role="group" aria-label="Choose an option" className="mt-4 flex flex-wrap gap-2">{vs.map((x) => <button key={x.id} type="button" aria-pressed={x.id === v.id} disabled={!x.inStock} onClick={() => setPick(x.id)} className={cx('flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm disabled:opacity-40', x.id === v.id ? 'border-primary ring-1 ring-primary' : 'border-ink/20')}>{x.shadeHex && <span className="size-5 rounded-full border border-black/10" style={{ background: x.shadeHex }} />}{x.title}{!x.inStock && ' (sold out)'}</button>)}</div>
    <Button className="mt-5 w-full" busy={busy} disabled={!v.inStock} onClick={async () => { setBusy(true); if (await add(v.id)) onClose(); setBusy(false); }}>{v.inStock ? 'Add to cart' : 'Sold out'}</Button></div></div>}</Sheet>;
}
const TAB = (b: string) => (/best/i.test(b) ? 'bg-[#1668c7]' : /new/i.test(b) ? 'bg-[#457f1b]' : /trend/i.test(b) ? 'bg-[#6a3fc0]' : 'bg-ink');
export const Tab = ({ children, tone }: { children: string; tone?: string }) => <span className={cx('absolute left-0 top-0 z-10 min-w-1/2 rounded-br-2xl px-3 py-0.5 text-center text-xs font-bold tracking-wide text-white', tone ?? TAB(children))}>{children}</span>;
export type Look = 'dark' | 'deal' | 'pair' | undefined;
export function ProductCard({ p, priority, className, look }: { p: Card; priority?: boolean; className?: string; look?: Look }) {
  const { add } = useStore(), [pick, setPick] = useState(false), [busy, setBusy] = useState(false), href = `/product/${p.slug}`, two = p.images[1], btn = cx('w-full !min-h-11 !px-2 text-sm uppercase sm:text-[15px]', look === 'dark' && 'gold'), many = p.shades.length;
  return <article className={cx('group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white', className)}>
    {p.onDeal && p.dealEnd ? <div className="absolute inset-x-0 top-0 z-10 flex min-h-6 items-center justify-center gap-1 bg-deal px-2 text-xs font-bold"><Zap size={12} className="fill-ink" aria-hidden /><span className="sr-only">Deal ends in </span><Countdown to={p.dealEnd} /></div> : !p.inStock ? <Tab tone="bg-ink">Sold out</Tab> : p.badges[0] ? <Tab>{p.badges[0]}</Tab> : null}
    <div className="relative aspect-square overflow-hidden bg-blush"><Link href={href} aria-hidden tabIndex={-1} className="absolute inset-0"><Pic src={p.images[0]?.url} alt="" sizes="(min-width:1024px) 25vw, 50vw" priority={priority} className={cx('object-cover transition duration-500', two && 'sm:group-hover:opacity-0', !p.inStock && 'opacity-55')} />{two && <Pic src={two.url} alt="" sizes="(min-width:1024px) 25vw, 50vw" className="hidden object-cover opacity-0 transition duration-500 group-hover:opacity-100 sm:block" />}</Link>
      <HeartButton id={p.id} name={p.name} className="absolute right-1.5 top-8 !size-9 !bg-white/80" />
      {many > 1 && <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-primary shadow-sm">{many} shades</span>}</div>
    <div className="flex flex-1 flex-col px-2 pb-2 pt-2 text-center">{p.highlights[0] && <p className="glint truncate rounded-full px-1.5 py-0.5 text-[11.5px] sm:px-3 sm:text-[13px] font-bold">{p.highlights[0]}</p>}
      <h3 className="mt-2 px-1 font-display text-[15px] font-medium leading-snug"><Link href={href} className="line-clamp-2 hover:text-primary">{p.name}</Link></h3>
      {p.reviews > 0 && <p className="mt-1 flex items-center justify-center gap-1 text-[13px] text-mute"><Star size={13} className="fill-primary text-primary" aria-hidden /><span><span className="sr-only">Rated </span>{p.rating} | {p.reviews} review{p.reviews > 1 && 's'}</span></p>}
      <div className="mt-1 flex justify-center"><Price price={p.minPrice} mrp={p.mrp} max={p.maxPrice} first /></div>
      <div className="mt-auto pt-3">{p.inStock ? <Button busy={busy} className={btn} aria-label={p.variantCount > 1 ? `Add to cart: choose an option of ${p.name}` : `Add to cart: ${p.name}`} onClick={async () => { if (p.variantCount > 1 || !p.quickVariant) return setPick(true); setBusy(true); await add(p.quickVariant); setBusy(false); }}>Add to cart</Button> : <Link href={href} className={cx('btn-line', btn)}>Notify me</Link>}</div></div>
    {pick && <QuickPick slug={p.slug} name={p.name} onClose={() => setPick(false)} />}
  </article>;
}
/** The heading above a row. Deals and pairs get a coloured ribbon, black rows a gold one. */
export function RowHead({ title, subtitle, link, more = 'View all', look }: { title: string; subtitle?: string; link?: string; more?: string; look?: Look }) {
  const flag = look === 'deal' ? 'bg-deal' : look === 'pair' ? 'bg-pair' : '';
  return <div className="mb-4 flex items-center gap-3 sm:mb-5"><div className="min-w-0"><h2 className={cx('rowtitle', flag && `${flag} -ml-4 py-1.5 pl-4 pr-9 [clip-path:polygon(0_0,100%_0,calc(100%-14px)_50%,100%_100%,0_100%)] sm:-ml-6 sm:pl-6 lg:-ml-10 lg:pl-10`, look === 'dark' && 'text-[#f0d892]')}>{title}</h2>{subtitle && <p className={cx('mt-1 text-sm', look === 'dark' ? 'text-white/75' : 'text-mute')}>{subtitle}</p>}</div>
    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-ink/40 to-transparent sm:invisible" />{link && <Link href={link} aria-label={`${more}: ${title}`} className={cx('flex min-h-11 shrink-0 items-center gap-1 text-[15px] tracking-wide hover:underline', look === 'dark' ? 'text-white' : look ? '' : 'text-primary')}>{more}<ChevronRight size={16} aria-hidden /></Link>}</div>;
}
export function Rail({ title, subtitle, link, products, more, look, centred }: { title: string; subtitle?: string; link?: string; products: Card[]; more?: string; look?: Look; centred?: boolean }) {
  const ref = useRef<HTMLUListElement>(null), [bar, setBar] = useState({ w: 100, x: 0 });
  useEffect(() => { const e = ref.current; if (!e) return; const f = () => setBar({ w: (e.clientWidth / e.scrollWidth) * 100, x: (e.scrollLeft / e.scrollWidth) * 100 }); f(); e.addEventListener('scroll', f, { passive: true }); const o = new ResizeObserver(f); o.observe(e); return () => { e.removeEventListener('scroll', f); o.disconnect(); }; }, [products.length]);
  if (!products.length) return null;
  const fill = look === 'dark' ? 'bg-[#e0bd68]' : look === 'deal' ? 'bg-deal' : 'bg-ink/60';
  return <section className={cx(look === 'dark' && 'bg-black')}><div className="wrap py-6 sm:py-8">{centred ? <h2 className="centred">{title}</h2> : <RowHead title={title} subtitle={subtitle} link={link} more={more} look={look} />}
    <ul ref={ref} className="rail">{products.map((p) => <li key={p.id} className="flex w-[45vw] max-w-[320px] shrink-0 snap-start sm:w-[31vw] lg:w-[calc((100%-60px)/4)]"><ProductCard p={p} look={look} className="w-full" /></li>)}</ul>
    {bar.w < 99 && <div aria-hidden className={cx('mx-auto mt-4 h-[3px] w-[78%] overflow-hidden rounded-full lg:w-[94%]', look === 'dark' ? 'bg-white/25' : 'bg-ink/15')}><div className={cx('h-full rounded-full', fill)} style={{ width: `${bar.w}%`, marginLeft: `${bar.x}%` }} /></div>}</div></section>;
}
export function ByIds({ ids, title }: { ids: string[]; title: string }) { const { data } = useSWR<{ products: Card[] }>(ids.length ? `/products/by-ids?ids=${ids.slice(0, 12).join(',')}` : null); return data?.products.length ? <Rail title={title} products={data.products} /> : null; }
export { inr };
