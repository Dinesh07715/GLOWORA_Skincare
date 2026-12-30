'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Heart, Star } from 'lucide-react';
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
    <Button className="mt-5 w-full" busy={busy} disabled={!v.inStock} onClick={async () => { setBusy(true); if (await add(v.id)) onClose(); setBusy(false); }}>{v.inStock ? 'Add to bag' : 'Sold out'}</Button></div></div>}</Sheet>;
}
export function ProductCard({ p, priority, className }: { p: Card; priority?: boolean; className?: string }) {
  const { add } = useStore(), [pick, setPick] = useState(false), [busy, setBusy] = useState(false), href = `/product/${p.slug}`, two = p.images[1];
  return <article className={cx('group relative flex flex-col', className)}>
    <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-blush"><Link href={href} aria-hidden tabIndex={-1} className="absolute inset-0"><Pic src={p.images[0]?.url} alt="" sizes="(min-width:1024px) 25vw, 50vw" priority={priority} className={cx('object-cover transition duration-500', two && 'sm:group-hover:opacity-0', !p.inStock && 'opacity-55')} />{two && <Pic src={two.url} alt="" sizes="(min-width:1024px) 25vw, 50vw" className="hidden object-cover opacity-0 transition duration-500 group-hover:opacity-100 sm:block" />}</Link>
      <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1">{p.badges.slice(0, 1).map((b) => <span key={b} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-primary">{b}</span>)}{!p.inStock && <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">Sold out</span>}</div>
      <HeartButton id={p.id} name={p.name} className="absolute right-1.5 top-1.5" />
      {p.onDeal && p.dealEnd && <div className="absolute inset-x-0 bottom-0 bg-accent px-3 py-1.5 text-center text-[13px] font-semibold text-white">Ends in <Countdown to={p.dealEnd} /></div>}</div>
    <div className="flex flex-1 flex-col pt-3">{p.reviews > 0 && <p className="mb-1 flex items-center gap-1 text-[13px] text-mute"><Star size={13} className="fill-accent text-accent" aria-hidden /><span><span className="sr-only">Rated </span>{p.rating} ({p.reviews})</span></p>}
      <h3 className="text-[15px] font-medium leading-snug"><Link href={href} className="line-clamp-2 hover:text-primary">{p.name}</Link></h3>
      <div className="mt-1"><Price price={p.minPrice} mrp={p.mrp} max={p.maxPrice} /></div>
      {p.shades.length > 1 && <Link href={href} className="mt-2 flex items-center gap-1.5 text-[13px] text-mute" aria-label={`${p.shades.length} shades of ${p.name}`}>{p.shades.slice(0, 5).map((s) => <span key={s.variant} title={s.name} className="size-4 rounded-full border border-black/10" style={{ background: s.hex ?? '#ddd' }} />)}{p.shades.length > 5 && `+${p.shades.length - 5}`}</Link>}
      <div className="mt-auto pt-3">{p.inStock ? <Button tone="line" busy={busy} className="w-full !px-3 text-sm" aria-label={p.variantCount > 1 ? `Choose an option of ${p.name}` : `Add ${p.name} to bag`} onClick={async () => { if (p.variantCount > 1 || !p.quickVariant) return setPick(true); setBusy(true); await add(p.quickVariant); setBusy(false); }}>{p.variantCount > 1 ? (p.shades.length > 1 ? 'Choose shade' : 'Choose option') : 'Add to bag'}</Button> : <Link href={href} className="btn-line w-full !px-3 text-sm">Notify me</Link>}</div></div>
    {pick && <QuickPick slug={p.slug} name={p.name} onClose={() => setPick(false)} />}
  </article>;
}
export function Rail({ title, subtitle, link, products, more = 'View all' }: { title: string; subtitle?: string; link?: string; products: Card[]; more?: string }) {
  if (!products.length) return null;
  return <section className="wrap py-9 sm:py-12"><div className="mb-5 flex items-end justify-between gap-4"><div><h2 className="text-[28px] sm:text-4xl">{title}</h2>{subtitle && <p className="mt-1.5 text-mute">{subtitle}</p>}</div>{link && <Link href={link} aria-label={`${more}: ${title}`} className="link shrink-0 pb-1 text-[15px]">{more}</Link>}</div>
    <ul className="rail">{products.map((p) => <li key={p.id} className="flex w-[44vw] max-w-[290px] shrink-0 snap-start sm:w-[30vw] lg:w-[calc((100%-80px)/5)]"><ProductCard p={p} className="w-full" /></li>)}</ul></section>;
}
export function ByIds({ ids, title }: { ids: string[]; title: string }) { const { data } = useSWR<{ products: Card[] }>(ids.length ? `/products/by-ids?ids=${ids.slice(0, 12).join(',')}` : null); return data?.products.length ? <Rail title={title} products={data.products} /> : null; }
export { inr };
