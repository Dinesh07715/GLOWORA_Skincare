'use client';
import { useCallback, useState } from 'react';
import { api, errText, orderToken } from '@/lib/api';
import { inr } from '@/lib/format';
import { useStore } from './store';
import { Button, Problem, Sheet } from './ui';

const script = () => new Promise<void>((ok, no) => { if ((window as any).Razorpay) return ok(); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = () => ok(); s.onerror = () => no(new Error('blocked')); document.head.append(s); });
const auth = (n: string) => ({ 'x-order-token': orderToken.get(n) });
/** Opens the payment window. The server alone decides whether an order is paid; this only passes on what the gateway said and asks. */
export function usePay(done: (number: string) => void) {
  const { config, me, toast } = useStore(), [test, setTest] = useState<any>(null), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const confirm = useCallback(async (number: string, r: { gatewayOrderId: string; gatewayPaymentId: string; signature: string }) => { try { await api(`/orders/${number}/pay/confirm`, { body: r, headers: auth(number) }); } catch { /* the order page keeps checking, and the gateway also tells the server directly */ } done(number); }, [done]);
  const pay = useCallback(async (number: string, contact?: { name: string; email: string; phone: string }) => {
    let p: any; try { p = await api(`/orders/${number}/pay`, { method: 'POST', headers: auth(number) }); } catch (e) { toast(errText(e), 'bad'); return done(number); }
    if (p.provider === 'test') return setTest(p);
    try { await script(); } catch { toast('The payment window could not open. Check your connection and try again', 'bad'); return done(number); }
    new (window as any).Razorpay({ key: p.keyId, order_id: p.gatewayOrderId, amount: p.amount, currency: p.currency, name: config.store.name, description: `Order ${number}`, prefill: { name: contact?.name ?? me?.name, email: contact?.email ?? me?.email, contact: contact?.phone ?? me?.phone }, theme: { color: config.appearance.primary }, handler: (r: any) => void confirm(number, { gatewayOrderId: r.razorpay_order_id, gatewayPaymentId: r.razorpay_payment_id, signature: r.razorpay_signature }), modal: { ondismiss: () => done(number) } }).open();
  }, [config, me, toast, done, confirm]);
  const sim = async (outcome: 'success' | 'failure' | 'pending') => { const n = test.orderNumber; setBusy(outcome); setErr(''); try { const r = await api(`/orders/${n}/pay/simulate`, { body: { outcome }, headers: auth(n) }); if (outcome === 'success') await confirm(n, r); else done(n); setTest(null); } catch (e) { setErr(errText(e)); } setBusy(''); };
  const sheet = <Sheet open={!!test} onClose={() => { const n = test?.orderNumber; setTest(null); if (n) done(n); }} side="center" title="Test payment">{test && <div className="space-y-4"><p className="rounded-xl bg-[#fff3cd] p-4 text-[15px] text-ink"><strong>This is not a real payment.</strong> The store is in test mode. No money moves, and the order is marked as a test.</p><p className="text-3xl font-semibold">{inr(test.amount)}</p>{err && <Problem text={err} />}<div className="grid gap-2"><Button busy={busy === 'success'} disabled={!!busy} onClick={() => void sim('success')}>Simulate a successful payment</Button><Button tone="line" busy={busy === 'failure'} disabled={!!busy} onClick={() => void sim('failure')}>Simulate a failed payment</Button><Button tone="line" busy={busy === 'pending'} disabled={!!busy} onClick={() => void sim('pending')}>Simulate a payment that is still pending</Button></div></div>}</Sheet>;
  return { pay, sheet };
}
