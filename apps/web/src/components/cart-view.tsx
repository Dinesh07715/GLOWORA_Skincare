'use client';
import Link from 'next/link';
import { useStore } from './store';
import { BagLine, CouponBox, FreeShipping, Suggestions, Totals } from './cart-drawer';
import { Empty, Loading } from './ui';
import { RecentlyViewed } from './home';
export function CartView() {
  const { cart: q } = useStore();
  if (!q) return <div className="wrap py-10"><Loading /></div>;
  if (!q.lines.length) return <><div className="wrap py-10"><Empty page title="Your cart is empty" text="Things you add will wait for you here." action="Start shopping" href="/shop" /></div><RecentlyViewed /></>;
  const blocked = q.issues.length > 0;
  return <div className="wrap py-8"><h1 className="mb-6 text-4xl sm:text-5xl">Your cart</h1><div className="grid gap-10 lg:grid-cols-[1fr_400px]"><div className="min-w-0"><FreeShipping q={q} />{q.hints.map((h) => <p key={h} className="mt-3 text-primary">{h}</p>)}<ul className="mt-2 divide-y divide-line">{q.lines.map((l) => <BagLine key={l.variantId + l.gift} l={l} />)}</ul><Suggestions /></div>
    <aside aria-label="Summary" className="space-y-5 self-start rounded-2xl border border-line p-5 lg:sticky lg:top-40"><CouponBox /><Totals q={q} />{blocked && <p role="alert" className="text-bad">Fix the items marked in red before you check out.</p>}{blocked ? <button type="button" disabled className="btn-primary w-full">Checkout</button> : <Link href="/checkout" className="btn-primary w-full">Checkout</Link>}<Link href="/shop" className="btn-line w-full">Keep shopping</Link></aside></div></div>;
}
