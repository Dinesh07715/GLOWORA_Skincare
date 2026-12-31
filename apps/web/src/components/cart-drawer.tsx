'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Gift, Trash2 } from 'lucide-react';
import useSWR from 'swr';
import { api, errText } from '@/lib/api';
import { cx, inr } from '@/lib/format';
import type { Card, Line, Quote } from '@/lib/types';
import { useStore } from './store';
import { Button, Pic, Qty, Sheet } from './ui';

export function FreeShipping({ q }: { q: Quote }) {
  const { freeAbove, toFree, fee } = q.shipping; if (freeAbove == null || !q.subtotal) return null;
  const done = toFree <= 0 && fee === 0, pct = done ? 100 : Math.min(96, Math.round(((freeAbove - toFree) / freeAbove) * 100));
  return <div className="rounded-xl bg-blush p-3.5"><p className="text-[15px]">{done ? <strong className="font-semibold text-good">You have free delivery</strong> : <>Add <strong className="font-semibold">{inr(toFree)}</strong> more for free delivery</>}</p><div role="progressbar" aria-label="Progress to free delivery" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className={cx('h-full rounded-full transition-all', done ? 'bg-good' : 'bg-accent')} style={{ width: `${pct}%` }} /></div></div>;
}
function Swap({ l }: { l: Line }) {
  const { setCart, toast } = useStore(), { data } = useSWR<{ options: { id: string; title: string; inStock: boolean }[] }>(`/cart/items/${l.variantId}/options`), [busy, setBusy] = useState(false);
  if (!l.title) return null; if (!data || data.options.length < 2) return <p className="text-sm text-mute">{l.title}</p>;
  return <select aria-label={`Option for ${l.name}`} disabled={busy} value={l.variantId} onChange={async (e) => { setBusy(true); try { setCart(await api(`/cart/items/${l.variantId}/swap`, { body: { variantId: e.target.value } })); } catch (x) { toast(errText(x), 'bad'); } setBusy(false); }} className="mt-1 h-9 max-w-full rounded-lg border border-ink/20 bg-white px-2 text-sm">{data.options.map((o) => <option key={o.id} value={o.id} disabled={!o.inStock}>{o.title}{o.inStock ? '' : ' (sold out)'}</option>)}</select>;
}
export function BagLine({ l }: { l: Line }) {
  const { setCart, toast, me, toggleWish, wish } = useStore(), [busy, setBusy] = useState(false);
  const set = async (qty: number) => { setBusy(true); try { setCart(qty ? await api(`/cart/items/${l.variantId}`, { method: 'PUT', body: { qty } }) : await api(`/cart/items/${l.variantId}`, { method: 'DELETE' })); } catch (e) { toast(errText(e), 'bad'); } setBusy(false); };
  return <li className="flex gap-4 py-4"><Link href={`/product/${l.slug}?variant=${l.variantId}`} tabIndex={-1} aria-hidden className="relative size-22 shrink-0 overflow-hidden rounded-xl bg-blush"><Pic src={l.image} sizes="88px" className="object-cover" /></Link>
    <div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><Link href={`/product/${l.slug}?variant=${l.variantId}`} className="text-[15px] font-medium leading-snug hover:text-primary">{l.name}</Link><p className="shrink-0 text-[15px] font-semibold">{l.gift ? 'Free' : inr(l.subtotal)}</p></div>
      {l.gift ? <p className="mt-1 flex items-center gap-1.5 text-sm text-good"><Gift size={15} />{l.title ? `${l.title}, f` : 'F'}ree gift with your order</p> : <><Swap l={l} />{l.issue && <p role="alert" className="mt-1.5 text-sm text-bad">{l.issue.message}</p>}
        <div className="mt-2 flex items-center justify-between">{l.issue && l.max < 1 ? <span /> : <Qty label={`Quantity of ${l.name}`} value={l.qty} max={l.max} disabled={busy} onChange={(n) => void set(n)} />}<div className="flex items-center">{me && !wish.includes(l.productId) && <button type="button" className="px-2 py-2 text-sm text-mute underline" onClick={async () => { await toggleWish(l.productId, l.name); await set(0); }}>Save for later</button>}<button type="button" aria-label={`Remove ${l.name}`} disabled={busy} onClick={() => void set(0)} className="grid size-11 place-items-center rounded-full text-mute hover:bg-blush hover:text-bad"><Trash2 size={17} /></button></div></div></>}</div></li>;
}
/** Not a form: at checkout it sits inside the order form, and its submit would place the order. */
export function CouponBox({ onChange }: { onChange?: (q: Quote) => void }) {
  const { cart, setCart, me } = useStore(), [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), { data } = useSWR<{ coupons?: { code: string; name: string }[]; offers?: { code: string | null; name: string }[] }>(me ? '/my-coupons' : '/offers');
  const list = (data?.coupons ?? data?.offers ?? []).filter((c) => c.code), done = (q: Quote) => { setCart(q); onChange?.(q); };
  const apply = async (c: string) => { setBusy(true); setErr(''); try { done(await api('/cart/coupon', { body: { code: c } })); setCode(''); } catch (e) { setErr(errText(e)); } setBusy(false); };
  if (cart?.coupon) return <div className={cx('flex items-center justify-between rounded-xl border border-dashed p-3.5', cart.coupon.ok ? 'border-good bg-good/5' : 'border-bad bg-bad/5')}><div><p className="font-semibold">{cart.coupon.code}</p><p className="text-sm text-mute">{cart.coupon.ok ? 'Coupon applied' : cart.coupon.message}</p></div><button type="button" disabled={busy} className="link min-h-11 px-2 text-sm" onClick={async () => { setBusy(true); try { done(await api('/cart/coupon', { method: 'DELETE' })); } catch (e) { setErr(errText(e)); } setBusy(false); }}>Remove</button></div>;
  return <div><div className="flex gap-2"><input aria-label="Coupon code" placeholder="Coupon code" value={code} maxLength={40} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (code.trim() && !busy) void apply(code); }} className="field" /><Button type="button" tone="line" busy={busy} onClick={() => { if (code.trim()) void apply(code); }}>Apply</Button></div>{err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}{list.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{list.slice(0, 4).map((c) => <button key={c.code} type="button" onClick={() => void apply(c.code!)} title={c.name} className="min-h-9 rounded-full border border-dashed border-primary/50 px-3 text-sm font-semibold text-primary hover:bg-blush">{c.code}</button>)}</div>}</div>;
}
export function Totals({ q, final }: { q: Quote; final?: boolean }) {
  const Row = ({ a, b, good }: { a: string; b: string; good?: boolean }) => <div className={cx('flex justify-between gap-4', good && 'text-good')}><dt>{a}</dt><dd className="shrink-0 tabular-nums">{b}</dd></div>;
  return <dl className="space-y-2 text-[15px]"><Row a="MRP total" b={inr(q.mrpTotal)} />{q.mrpTotal > q.subtotal && <Row good a="Discount on MRP" b={`− ${inr(q.mrpTotal - q.subtotal)}`} />}{q.promotions.map((p) => <Row key={p.promotion} good a={p.code ? `Coupon ${p.code}` : p.name} b={p.amount ? `− ${inr(p.amount)}` : p.freeShipping ? 'Free delivery' : 'Applied'} />)}<Row a="Delivery" b={q.shipping.fee ? inr(q.shipping.fee) : 'Free'} />{q.codFee > 0 && <Row a="Cash on delivery fee" b={inr(q.codFee)} />}{!q.taxInclusive && <Row a="Tax" b={inr(q.taxTotal)} />}{q.wallet.used > 0 && <Row good a="From your wallet" b={`− ${inr(q.wallet.used)}`} />}
    <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold"><dt>{final ? 'To pay' : 'Total'}</dt><dd className="tabular-nums">{inr(final ? q.amountDue : q.total)}</dd></div>{q.taxInclusive && <p className="text-[13px] text-mute">Includes {inr(q.taxTotal)} tax</p>}</dl>;
}
export function Suggestions({ small }: { small?: boolean }) {
  const { cart, add } = useStore(), { data } = useSWR<{ products: Card[] }>(cart?.lines.length ? `/cart/suggestions?for=${cart.lines.map((l) => l.productId).join('')}` : null, { keepPreviousData: true }), ps = data?.products.filter((p) => p.quickVariant).slice(0, small ? 3 : 6) ?? [];
  if (!ps.length) return null;
  return <section className="mt-6"><h3 className="mb-2 font-semibold">Goes well with your cart</h3><ul className="space-y-2">{ps.map((p) => <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-2"><Link href={`/product/${p.slug}`} aria-hidden tabIndex={-1} className="relative size-14 shrink-0 overflow-hidden rounded-lg"><Pic src={p.images[0]?.url} sizes="56px" className="object-cover" /></Link><div className="min-w-0 flex-1"><Link href={`/product/${p.slug}`} className="line-clamp-1 text-sm font-medium">{p.name}</Link><p className="text-sm text-mute">{inr(p.minPrice)}</p></div>{p.variantCount > 1 ? <Link href={`/product/${p.slug}`} className="btn-soft !min-h-10 !px-4 text-sm">Choose</Link> : <Button tone="soft" className="!min-h-10 !px-4 text-sm" aria-label={`Add ${p.name}`} onClick={() => void add(p.quickVariant!, 1, false)}>Add</Button>}</li>)}</ul></section>;
}
export function CartDrawer() {
  const { cart, drawer, setDrawer } = useStore(), path = usePathname(), close = () => setDrawer(false), some = !!cart?.lines.length;
  if (path === '/cart' || path.startsWith('/checkout')) return drawer ? <Sheet open onClose={close} title="Your cart"><p>Your cart is on this page.</p></Sheet> : null;
  return <Sheet open={drawer} onClose={close} title={`Your cart${cart?.count ? ` (${cart.count})` : ''}`} footer={some && <div className="space-y-3"><div className="flex justify-between text-lg font-semibold"><span>Total</span><span>{inr(cart!.total)}</span></div><div className="grid grid-cols-2 gap-2"><Link href="/cart" onClick={close} className="btn-line !px-3">View cart</Link><Link href="/checkout" onClick={close} className="btn-primary !px-3">Checkout</Link></div></div>}>
    {!cart ? <div className="skeleton h-40" /> : !some ? <div className="py-16 text-center"><p className="display text-2xl">Your cart is empty</p><Link href="/shop" onClick={close} className="btn-primary mt-5">Start shopping</Link></div> : <><FreeShipping q={cart} />{cart.hints.map((h) => <p key={h} className="mt-3 text-sm text-primary">{h}</p>)}<ul className="mt-2 divide-y divide-line">{cart.lines.map((l) => <BagLine key={l.variantId + l.gift} l={l} />)}</ul><Suggestions small /></>}</Sheet>;
}
