import type { ClientSession } from 'mongoose';
import { Customer, Order, Payment, Refund, ReturnRequest } from '../models/index.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { formatINR } from '../lib/money.js';
import { tx } from '../db/connect.js';
import { gatewayByName } from '../providers/payment.js';
import { enqueue, onJob } from './jobs.js';
import { alertStaff, notify } from './notifications.js';
import { nextSeq } from './audit.js';
import { postWallet } from './wallet.js';

const LIVE = ['pending_approval', 'processing', 'completed'];
interface Input { amount: number; reason: string; by: string; approve?: boolean; to?: 'original' | 'wallet' | 'manual'; returnRequest?: unknown }

/** What is still refundable, by where the money came from. */
export async function refundable(order: any, session?: ClientSession) {
  const rows: any[] = await Refund.find({ order: order._id, status: { $in: LIVE }, reason: { $ne: 'Duplicate payment' } }).session(session ?? null).lean();
  const done = rows.reduce((a, r) => a + r.amount, 0);
  // Only money that really arrived counts: unpaid cash on delivery has no captured payment.
  const captured: any[] = await Payment.find({ order: order._id, status: 'captured' }).session(session ?? null).lean();
  const collected = captured.reduce((a, p) => a + p.amount, 0), payment = captured.find((p) => ['razorpay', 'test'].includes(p.provider)) ?? null;
  const viaGateway = rows.filter((r) => r.destination === 'gateway').reduce((a, r) => a + r.amount, 0);
  return { collected: collected + order.walletUsed, total: Math.max(0, collected + order.walletUsed - done), gateway: payment ? Math.max(0, payment.amount - viaGateway) : 0, payment };
}

/** Splits a refund: online money goes back through the gateway, the rest to the wallet or to a manual payout. */
export async function createRefunds(order: any, i: Input, session: ClientSession) {
  // Touching the order makes two refunds started at once conflict, so together they cannot exceed what was paid.
  await Order.updateOne({ _id: order._id }, { $currentDate: { updatedAt: true } }, { session });
  const avail = await refundable(order, session);
  if (i.amount <= 0) throw badRequest('Enter a refund amount');
  if (i.amount > avail.total) throw badRequest(`Only ${formatINR(avail.total)} can still be refunded on this order`, 'refund_too_large');
  const parts: { amount: number; destination: string; payment?: unknown; gatewayPaymentId?: string }[] = [];
  let left = i.amount;
  if (i.to === 'wallet') { if (!order.customer) throw badRequest('Guest orders have no wallet'); parts.push({ amount: left, destination: 'wallet' }); left = 0; }
  else if (i.to === 'manual') { parts.push({ amount: left, destination: 'manual' }); left = 0; }
  else {
    const g = Math.min(left, avail.gateway); if (g) { parts.push({ amount: g, destination: 'gateway', payment: avail.payment._id, gatewayPaymentId: avail.payment.gatewayPaymentId }); left -= g; }
    if (left && order.walletUsed && order.customer) {
      const back = (await Refund.find({ order: order._id, destination: 'wallet', status: { $in: LIVE } }).session(session).lean()).reduce((a: number, r: any) => a + r.amount, 0);
      const w = Math.min(left, Math.max(0, order.walletUsed - back)); if (w) { parts.push({ amount: w, destination: 'wallet' }); left -= w; }
    }
    if (left) parts.push({ amount: left, destination: 'manual' });
  }
  const out: any[] = [];
  for (const p of parts) {
    const [r]: any = await Refund.create([{ ...p, number: `RF${String(await nextSeq('refund', session)).padStart(6, '0')}`, order: order._id, orderNumber: order.number, customer: order.customer, returnRequest: i.returnRequest, reason: i.reason, by: i.by, status: i.approve ? 'processing' : 'pending_approval', approvedBy: i.approve ? i.by : undefined }], { session });
    // A manual payout stays open until staff record how it was paid.
    if (i.approve && r.destination !== 'manual') await enqueue('process_refund', { refund: r._id }, { session, key: `refund:${r._id}` });
    out.push(r);
  }
  await alertStaff({ type: 'refund', title: `Refund of ${formatINR(i.amount)} on ${order.number}`, message: i.reason, link: '/refunds', permission: 'refunds:read' }, session);
  return out;
}
export async function approveRefund(id: string, by: string) {
  return tx(async (session) => {
    const r: any = await Refund.findOneAndUpdate({ _id: id, status: { $in: ['pending_approval', 'failed'] } }, { $set: { status: 'processing', approvedBy: by }, $unset: { error: 1 } }, { returnDocument: 'after', session });
    if (!r) throw conflict('This refund is not waiting for approval');
    if (r.destination !== 'manual') await enqueue('process_refund', { refund: r._id }, { session });
    return r;
  });
}
export async function rejectRefund(id: string, by: string, note: string) {
  const r = await Refund.findOneAndUpdate({ _id: id, status: 'pending_approval' }, { $set: { status: 'rejected', approvedBy: by, error: note } }, { returnDocument: 'after' });
  if (!r) throw conflict('This refund is not waiting for approval'); return r;
}
export async function completeRefund(id: unknown, o: { gatewayRefundId?: string; reference?: string } = {}) {
  return tx(async (session) => {
    const r: any = await Refund.findOneAndUpdate({ _id: id, status: { $in: ['processing', 'failed'] } }, { $set: { status: 'completed', completedAt: new Date(), ...o }, $unset: { error: 1 } }, { returnDocument: 'after', session });
    if (!r) return;
    if (r.destination === 'wallet') await postWallet({ customer: r.customer, amount: r.amount, type: 'refund', key: `refund:${r._id}`, order: r.order, refund: r._id, note: `Refund for ${r.orderNumber}` }, session);
    if (r.payment) await Payment.updateOne({ _id: r.payment }, { $inc: { refunded: r.amount } }, { session });
    const order: any = await Order.findById(r.order).session(session);
    if (r.reason !== 'Duplicate payment') {
      order.refundedTotal += r.amount;
      order.paymentStatus = order.refundedTotal >= (await refundable(order, session)).collected ? 'refunded' : 'partially_refunded';
      await order.save({ session });
      if (order.customer && order.deliveredAt) await Customer.updateOne({ _id: order.customer }, { $inc: { totalSpent: -r.amount } }, { session });
    }
    if (r.returnRequest) {
      const open = await Refund.countDocuments({ returnRequest: r.returnRequest, status: { $in: ['pending_approval', 'processing', 'failed'] } }).session(session);
      if (!open) await ReturnRequest.updateOne({ _id: r.returnRequest, status: { $ne: 'refunded' } }, { $set: { status: 'refunded' }, $push: { history: { status: 'refunded', by: 'System', at: new Date() } } }, { session });
    }
    await notify({ event: 'refund_update', to: order.contact, customer: order.customer, order: order._id, key: `refund:${r._id}`, vars: { name: order.contact.name, order: order.number, amount: formatINR(r.amount), where: r.destination === 'wallet' ? 'your wallet' : r.destination === 'gateway' ? 'your original payment method' : 'the account you gave us' }, session });
  });
}
export async function failRefund(id: unknown, error: string) {
  const r: any = await Refund.findOneAndUpdate({ _id: id, status: 'processing' }, { $set: { status: 'failed', error: error.slice(0, 300) } }, { returnDocument: 'after' });
  if (r) await alertStaff({ type: 'refund', title: `Refund failed on ${r.orderNumber}`, message: error, link: '/refunds?status=failed', level: 'error', permission: 'refunds:read' });
}
export async function recordManualRefund(id: string, reference: string) {
  const r: any = await Refund.findById(id); if (!r) throw notFound('Refund');
  if (r.destination !== 'manual' || r.status !== 'processing') throw conflict('Only an approved manual refund can be recorded');
  await completeRefund(id, { reference });
}

onJob('process_refund', async ({ refund }, job) => {
  const r: any = await Refund.findById(refund); if (!r || r.status !== 'processing') return;
  if (r.destination === 'wallet') return completeRefund(r._id);
  const p: any = await Payment.findById(r.payment), g = p && gatewayByName(p.provider);
  try {
    if (!g) throw new Error('The payment gateway is not configured');
    const res = r.gatewayRefundId ? await g.fetchRefund(r.gatewayPaymentId, r.gatewayRefundId) : await g.refund({ paymentId: r.gatewayPaymentId, amount: r.amount, receipt: r.number });
    if (res.status === 'processed') return completeRefund(r._id, { gatewayRefundId: res.id });
    if (res.status === 'failed') return failRefund(r._id, 'The gateway declined the refund');
    await Refund.updateOne({ _id: r._id }, { $set: { gatewayRefundId: res.id } });
    // Still pending at the bank: the webhook normally finishes it; this check is the fallback.
    await enqueue('process_refund', { refund: r._id }, { runAt: new Date(Date.now() + 6 * 3600_000) });
  } catch (e: any) { if (job.attempts >= job.maxAttempts) return failRefund(r._id, e.message); throw e; }
});
