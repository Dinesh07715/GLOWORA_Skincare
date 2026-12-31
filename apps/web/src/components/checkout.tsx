'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { api, ApiError, errText, orderToken } from '@/lib/api';
import { track } from '@/lib/analytics';
import { cx, inr, shortDay } from '@/lib/format';
import type { Addr, Quote } from '@/lib/types';
import { AddressFields, AddrText, blankAddr, cleanAddr } from './address';
import { CouponBox, Totals } from './cart-drawer';
import { usePay } from './pay';
import { useStore } from './store';
import { Button, Check, Empty, Field, Loading, Pic, Problem } from './ui';

const Box = ({ t, children }: { t: string; children: React.ReactNode }) => <section className="rounded-2xl border border-line p-5 sm:p-7"><h2 className="mb-5 text-2xl">{t}</h2>{children}</section>;
const Choice = ({ on, set, name, disabled, children }: { on: boolean; set: () => void; name: string; disabled?: boolean; children: React.ReactNode }) => <label className={cx('flex items-start gap-3 rounded-xl border p-4', disabled ? 'opacity-55' : 'cursor-pointer', on ? 'border-primary ring-1 ring-primary' : 'border-ink/20')}><input type="radio" name={name} checked={on} disabled={disabled} onChange={set} className="mt-1 size-4 accent-primary" /><span className="flex-1">{children}</span></label>;
export function Checkout() {
  const { cart, me, config, refreshCart } = useStore(), router = useRouter(), f = config.features;
  const { data: saved } = useSWR<{ addresses: Addr[] }>(me ? '/addresses' : null), [pick, setPick] = useState(''), [addr, setAddr] = useState<Addr>(blankAddr), [email, setEmail] = useState(''), [keep, setKeep] = useState(true), [sameBill, setSame] = useState(true), [bill, setBill] = useState<Addr>(blankAddr), [gstin, setGstin] = useState(''), [note, setNote] = useState('');
  const [ship, setShip] = useState(''), [method, setMethod] = useState<'online' | 'cod'>(f.online ? 'online' : 'cod'), [wallet, setWallet] = useState(false), [q, setQ] = useState<Quote | null>(null), [quoting, setQuoting] = useState(true), [err, setErr] = useState(''), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [placed, setPlaced] = useState(false), key = useRef('');
  const list = saved?.addresses ?? [], chosen = pick !== 'new' ? (list.find((a) => a._id === pick) ?? list[0]) : undefined, to = chosen ?? addr;
  useEffect(() => { if (me) { setEmail(me.email); setAddr((a) => ({ ...a, name: a.name || me.name, phone: a.phone || me.phone })); } }, [me]);
  useEffect(() => { try { const p = localStorage.getItem('gw_pin'); if (p) setAddr((a) => (a.pincode ? a : { ...a, pincode: p })); } catch { /* blocked */ } }, []);
  const bag = useMemo(() => JSON.stringify([cart?.lines.map((l) => [l.variantId, l.qty]), cart?.coupon?.code]), [cart]), shipTo = `${to.pincode}|${to.state}`, seq = useRef(0);
  const [mail, setMail] = useState(''); useEffect(() => { const t = setTimeout(() => setMail(email), 500); return () => clearTimeout(t); }, [email]);
  const requote = useCallback(async () => { const n = ++seq.current; setQuoting(true); try { const r = await api<Quote>('/checkout/quote', { body: { pincode: to.pincode || undefined, state: to.state || undefined, email: mail || undefined, phone: to.phone || undefined, shippingMethodId: ship || undefined, paymentMethod: method, useWallet: wallet } }); if (n === seq.current) { setQ(r); setQuoting(false); } return r; } catch (e) { if (n === seq.current) { setErr(errText(e)); setQuoting(false); } return null; } }, [shipTo, mail, ship, method, wallet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cart?.lines.length) void requote(); }, [requote, bag]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (q && method === 'cod' && !q.codAvailable && f.online) setMethod('online'); }, [q, method, f.online]);
  useEffect(() => { if (cart?.lines.length) track('begin_checkout', { value: cart.total / 100 }); }, [!!cart]); // eslint-disable-line react-hooks/exhaustive-deps
  const { pay, sheet } = usePay(useCallback((n: string) => { refreshCart(); router.push(`/order/${n}?new=1`); }, [router, refreshCart]));
  if (placed) return <div className="wrap py-16" role="status"><Loading rows={2} />{sheet}</div>;
  if (!cart || me === undefined) return <div className="wrap py-10"><Loading /></div>;
  if (!cart.lines.length) return <div className="wrap py-10"><Empty page title="Your cart is empty" action="Start shopping" href="/shop" /></div>;
  if (!me && !f.guestCheckout) return <div className="wrap py-10"><Empty page title="Sign in to check out" text="Your cart will be waiting." action="Sign in" href="/login?next=/checkout" /></div>;
  const noShip = q?.shipping.service && !q.shipping.service.serviceable, noPay = !f.online && q && !q.codAvailable;
  const place = async (e: React.FormEvent) => {
    e.preventDefault(); if (!q || quoting) return; setErr(''); setErrs({}); setBusy(true);
    // One key per cart and price: pressing twice, or a retry after a lost reply, can never create a second order.
    const sig = JSON.stringify([bag, to, email, ship, method, wallet, q.amountDue]); if (!key.current.startsWith(sig)) key.current = `${sig}#${crypto.randomUUID()}`;
    try {
      let campaign: string | undefined; try { campaign = sessionStorage.getItem('gw_campaign') ?? undefined; } catch { /* blocked */ }
      const contact = { name: to.name, email, phone: to.phone }, r = await api('/checkout/order', { body: { contact, address: cleanAddr(to), ...(sameBill ? {} : { billingAddress: cleanAddr(bill) }), ...(gstin ? { gstin } : {}), saveAddress: !!me && !chosen && keep, shippingMethodId: q.shipping.selected ?? undefined, paymentMethod: method, useWallet: wallet, note: note || undefined, idempotencyKey: key.current.split('#').at(-1), expectedTotal: q.amountDue, campaign } });
      orderToken.set(r.number, r.token); track('add_payment_info', { payment_type: method, value: r.amountDue / 100 }); setPlaced(true);
      if (r.needsPayment) await pay(r.number, contact); else { refreshCart(); router.push(`/order/${r.number}?new=1`); }
    } catch (x) { setErr(errText(x)); if (x instanceof ApiError) { const d: Record<string, string> = {}; for (const [k, v] of Object.entries(x.details ?? {})) if (typeof v === 'string') d[k] = v; setErrs(d); if (['price_changed', 'insufficient_stock', 'out_of_stock', 'coupon_invalid', 'unavailable'].includes(x.code) || x.status === 409) { refreshCart(); void requote(); } } window.scrollTo({ top: 0, behavior: 'smooth' }); }
    setBusy(false);
  };
  return <form onSubmit={place} className="wrap grid gap-8 py-8 lg:grid-cols-[1fr_400px]"><div className="min-w-0 space-y-5"><h1 className="text-4xl sm:text-5xl">Checkout</h1>{err && <Problem text={err} />}
    <Box t="Contact">{me ? <p>{me.name}, <span className="text-mute">{me.email}</span></p> : <><Field label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errs['contact.email']} hint="Your order updates go here" /><p className="mt-3 text-[15px]">Have an account? <Link className="link" href="/login?next=/checkout">Sign in</Link></p></>}</Box>
    <Box t="Delivery address">{list.length > 0 && <div className="mb-4 grid gap-3 sm:grid-cols-2">{list.map((a) => <Choice key={a._id} name="addr" on={chosen?._id === a._id} set={() => setPick(a._id!)}><AddrText a={a} /></Choice>)}<Choice name="addr" on={!chosen} set={() => setPick('new')}>Use a new address</Choice></div>}
      {!chosen && <><AddressFields value={addr} onChange={setAddr} errors={errs} prefix="address." />{me && <Check className="mt-4" label="Save this address" checked={keep} onChange={(e) => setKeep(e.target.checked)} />}</>}{noShip && <p role="alert" className="mt-4 text-bad">We do not deliver to {to.pincode} yet. Please use another address.</p>}
      <Check className="mt-4" label="Billing address is the same" checked={sameBill} onChange={(e) => setSame(e.target.checked)} />{!sameBill && <div className="mt-4"><AddressFields value={bill} onChange={setBill} errors={errs} prefix="billingAddress." /></div>}</Box>
    <Box t="Delivery">{!q ? <Loading rows={1} /> : <div className="space-y-3">{q.shipping.options.map((o) => <Choice key={o.id} name="ship" on={q.shipping.selected === o.id} set={() => setShip(o.id)}><span className="flex justify-between gap-3"><strong className="font-semibold">{o.name}</strong><span>{o.fee ? inr(o.fee) : 'Free'}</span></span><span className="block text-[15px] text-mute">Arrives {shortDay(o.from)} to {shortDay(o.to)}{o.description && `. ${o.description}`}</span></Choice>)}</div>}</Box>
    <Box t="Payment"><div className="space-y-3">{f.online && <Choice name="pay" on={method === 'online'} set={() => setMethod('online')}><strong className="font-semibold">Pay online</strong><span className="block text-[15px] text-mute">{f.testPayments ? 'Test mode: no real money is taken' : 'UPI, cards, net banking and wallets'}</span></Choice>}
      {f.cod && <Choice name="pay" on={method === 'cod'} set={() => setMethod('cod')} disabled={!!q && !q.codAvailable}><strong className="font-semibold">Cash on delivery</strong><span className="block text-[15px] text-mute">{q && !q.codAvailable ? q.codMessage : f.codFee ? `${inr(f.codFee)} handling fee` : 'Pay when your order arrives'}</span></Choice>}{noPay && <Problem text="There is no way to pay for this order right now. Please contact us." />}</div>
      {q && q.wallet.balance > 0 && <Check className="mt-4" checked={wallet} disabled={!q.wallet.usable} onChange={(e) => setWallet(e.target.checked)} label={q.wallet.usable ? `Use ${inr(q.wallet.usable)} from my wallet (balance ${inr(q.wallet.balance)})` : `Wallet balance ${inr(q.wallet.balance)}. This order is too small to use it`} />}
      <details className="mt-5"><summary className="link">Add a GSTIN or a note</summary><div className="mt-4 grid gap-4"><Field label="GSTIN" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} error={errs.gstin} /><Field label="Note for us" as="textarea" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div></details></Box></div>
    <aside aria-label="Order summary" className="space-y-5 self-start rounded-2xl bg-blush p-5 lg:sticky lg:top-6"><ul className="max-h-72 space-y-3 overflow-y-auto">{(q ?? cart).lines.map((l) => <li key={l.variantId + l.gift} className="flex gap-3"><span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-white"><Pic src={l.image} sizes="56px" className="object-cover" /></span><span className="min-w-0 flex-1 text-[15px]"><span className="line-clamp-1 font-medium">{l.name}</span><span className="text-sm text-mute">{[l.title, `Qty ${l.qty}`].filter(Boolean).join(', ')}</span>{l.issue && <span className="block text-sm text-bad">{l.issue.message}</span>}</span><span className="text-[15px]">{l.gift ? 'Free' : inr(l.subtotal)}</span></li>)}</ul><CouponBox onChange={() => void requote()} />{q?.hints.map((h) => <p key={h} className="text-sm text-primary">{h}</p>)}
      <div className={cx('transition-opacity', quoting && 'opacity-50')} aria-busy={quoting}>{q ? <Totals q={q} final /> : <Loading rows={2} />}</div><Button type="submit" busy={busy} disabled={!q || quoting || !!noShip || !!noPay || q.issues.length > 0} className="w-full">{method === 'cod' || !q?.amountDue ? 'Place order' : `Pay ${inr(q.amountDue)}`}</Button><p className="text-[13px] text-mute">By placing this order you agree to our <Link className="underline" href="/pages/terms-and-conditions">terms</Link> and <Link className="underline" href="/pages/return-policy">return policy</Link>.</p></aside></form>;
}
