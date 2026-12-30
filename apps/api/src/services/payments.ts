import type { ClientSession } from 'mongoose';
import { Order, Payment, Refund, WebhookEvent } from '../models/index.js';
import { badRequest, conflict, AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { formatINR } from '../lib/money.js';
import { tx } from '../db/connect.js';
import { gateway, gatewayByName, type GatewayEvent, type GatewayPayment } from '../providers/payment.js';
import { alertStaff, notify } from './notifications.js';
import { enqueue, onJob } from './jobs.js';
import { completeRefund, createRefunds, failRefund } from './refunds.js';
import { cancelOrder, orderVars, setStatus } from './orders.js';
import { getSettings } from './settings.js';

/** Starts, or restarts, payment for an order that is waiting for it. One gateway order per order keeps retries together. */
export async function startPayment(order: any) {
  if (order.status !== 'pending_payment') throw conflict(order.paymentStatus === 'paid' ? 'This order is already paid' : 'This order is no longer waiting for payment', 'not_payable');
  if (order.paymentExpiresAt && order.paymentExpiresAt < new Date()) throw conflict('The time to pay for this order has passed. Please place the order again', 'payment_expired');
  const g = gateway();
  if (!g) throw new AppError(503, 'payments_not_configured', 'Online payment is not available right now');
  let p: any = await Payment.findOne({ order: order._id, provider: g.name, status: { $nin: ['captured', 'expired'] } });
  if (!p?.gatewayOrderId) {
    let created: { id: string };
    try { created = await g.createOrder({ amount: order.amountDue, receipt: order.number }); }
    catch (err) { logger.error({ err, order: order.number }, 'Gateway order creation failed'); throw new AppError(502, 'gateway_error', 'The payment service did not respond. Please try again'); }
    p = await Payment.create({ order: order._id, orderNumber: order.number, customer: order.customer, provider: g.name, method: 'online', status: 'created', amount: order.amountDue, gatewayOrderId: created.id });
  }
  return { provider: g.name, gatewayOrderId: p.gatewayOrderId, amount: p.amount, currency: 'INR', orderNumber: order.number, expiresAt: order.paymentExpiresAt, ...g.publicConfig() };
}

/**
 * Applies a payment state that came from the gateway itself (signed webhook or a server-side fetch).
 * Safe to call any number of times with the same payment: only the first change has an effect.
 */
export async function applyGatewayPayment(paymentId: unknown, gp: GatewayPayment) {
  return tx(async (session) => {
    const p: any = await Payment.findById(paymentId).session(session); if (!p) return 'unknown';
    const seen = p.attempts.find((a: any) => a.gatewayPaymentId === gp.id && a.status === gp.status);
    if (!seen) p.attempts.push({ gatewayPaymentId: gp.id, status: gp.status, method: gp.method, error: gp.error, at: new Date() });
    const order: any = await Order.findById(p.order).session(session);

    if (gp.status === 'captured') {
      if (p.status === 'captured' && p.gatewayPaymentId === gp.id) return 'duplicate';
      if (p.status === 'captured') {
        // A second successful payment for one order: send the extra money back.
        if (!seen) {
          await Refund.create([{ order: order._id, orderNumber: order.number, number: `RF-${order.number}-${gp.id.slice(-6)}`, customer: order.customer, payment: p._id, gatewayPaymentId: gp.id, amount: gp.amount, destination: 'gateway', status: 'processing', reason: 'Duplicate payment', by: 'System', approvedBy: 'System' }], { session }).then(([r]: any) => enqueue('process_refund', { refund: r._id }, { session, key: `refund:${r._id}` }));
          await alertStaff({ type: 'payment_problem', title: `Duplicate payment on ${order.number}`, message: `${formatINR(gp.amount)} was paid twice and is being refunded.`, link: `/orders/${order._id}`, level: 'warning', permission: 'payments:read' }, session);
        }
        await p.save({ session }); return 'duplicate_payment';
      }
      if (gp.amount !== p.amount) {
        p.mismatch = `Expected ${p.amount} paise, gateway reports ${gp.amount}`; await p.save({ session });
        await alertStaff({ type: 'payment_problem', title: `Payment amount does not match on ${order.number}`, message: p.mismatch, link: `/payments`, level: 'error', permission: 'payments:read', key: `mismatch:${p._id}` }, session);
        return 'mismatch';
      }
      Object.assign(p, { status: 'captured', gatewayPaymentId: gp.id, method: gp.method, reference: gp.reference, capturedAt: new Date(), error: undefined }); await p.save({ session });
      if (order.status === 'pending_payment') {
        order.paymentStatus = 'paid';
        await setStatus(order, 'placed', { by: 'System', note: 'Payment received', session });
        await notify({ event: 'payment_success', to: order.contact, customer: order.customer, order: order._id, key: `paid:${order._id}`, vars: orderVars(order), session });
        if ((await getSettings()).orders.autoConfirmPaid) await setStatus(order, 'confirmed', { by: 'System', session });
      } else {
        // Paid after the order was cancelled or expired: never keep the money.
        order.paymentStatus = 'paid'; await order.save({ session });
        await createRefunds(order, { amount: gp.amount, reason: 'Payment arrived after the order was cancelled', by: 'System', approve: true }, session);
        await alertStaff({ type: 'payment_problem', title: `Late payment on ${order.number}`, message: 'The order was already cancelled, so the payment is being refunded.', link: `/orders/${order._id}`, level: 'warning', permission: 'payments:read' }, session);
      }
      return 'captured';
    }
    if (p.status === 'captured') return 'ignored';
    if (gp.status === 'failed') {
      p.status = 'failed'; p.error = gp.error; await p.save({ session });
      if (!seen && order.status === 'pending_payment') {
        order.paymentStatus = 'failed'; await order.save({ session });
        await notify({ event: 'payment_failed', to: order.contact, customer: order.customer, order: order._id, key: `payfail:${gp.id}`, vars: orderVars(order), session });
      }
      return 'failed';
    }
    p.status = gp.status === 'authorized' ? 'authorized' : 'pending'; await p.save({ session });
    if (order.paymentStatus === 'failed') { order.paymentStatus = 'pending'; await order.save({ session }); }
    return p.status;
  });
}

/** The browser's word is never enough: the signature is checked, then the payment is read from the gateway. */
export async function confirmFromBrowser(order: any, i: { gatewayOrderId: string; gatewayPaymentId: string; signature: string }) {
  const p: any = await Payment.findOne({ order: order._id, gatewayOrderId: i.gatewayOrderId }), g = p && gatewayByName(p.provider);
  if (!g || !g.verifyCheckout(i)) throw badRequest('The payment could not be verified', 'bad_signature');
  let gp = await g.fetchPayment(i.gatewayPaymentId);
  if (gp.status === 'authorized') gp = await g.capture(gp.id, p.amount).catch(() => gp);
  await applyGatewayPayment(p._id, gp);
}
export async function syncPayment(p: any) {
  const g = gatewayByName(p.provider);
  if (!g || !p.gatewayOrderId) throw badRequest('This payment cannot be checked: its gateway is not configured');
  const all = await g.fetchOrderPayments(p.gatewayOrderId);
  for (const gp of all) {
    const cur = gp.status === 'authorized' ? await g.capture(gp.id, p.amount).catch(() => gp) : gp;
    await applyGatewayPayment(p._id, cur);
  }
  await Payment.updateOne({ _id: p._id }, { $set: { reconciledAt: new Date() } });
  return all;
}

export async function handleWebhook(provider: string, e: GatewayEvent) {
  try { await WebhookEvent.create({ provider, eventId: e.eventId, type: e.type, payload: e }); }
  catch (err: any) {
    if (err.code !== 11000) throw err;
    const prev: any = await WebhookEvent.findOne({ provider, eventId: e.eventId }).lean();
    if (prev?.status === 'processed' || prev?.status === 'ignored') return 'duplicate';
  }
  const done = (status: string, error?: string) => WebhookEvent.updateOne({ provider, eventId: e.eventId }, { $set: { status, error, processedAt: new Date() } });
  try {
    let result = 'ignored';
    if (e.refund) {
      const r: any = await Refund.findOne({ $or: [{ gatewayRefundId: e.refund.id }, ...(e.refund.receipt ? [{ number: e.refund.receipt }] : [])] });
      if (r) { if (e.refund.status === 'processed') await completeRefund(r._id, { gatewayRefundId: e.refund.id }); else if (e.refund.status === 'failed') await failRefund(r._id, 'The gateway could not complete the refund'); result = 'refund'; }
    } else if (e.payment && e.gatewayOrderId) {
      const p: any = await Payment.findOne({ provider, gatewayOrderId: e.gatewayOrderId });
      if (p) result = await applyGatewayPayment(p._id, e.payment);
    }
    await done(result === 'ignored' ? 'ignored' : 'processed'); return result;
  } catch (err: any) { await done('failed', String(err.message)); throw err; }
}

/** Orders whose time to pay has passed. The gateway is asked first, so a slow success is not thrown away. */
export async function expirePendingPayments() {
  const due: any[] = await Order.find({ status: 'pending_payment', paymentExpiresAt: { $lte: new Date() } }).limit(100);
  for (const o of due) {
    const p: any = await Payment.findOne({ order: o._id, gatewayOrderId: { $ne: null } });
    if (p) {
      try { if (gatewayByName(p.provider)) await syncPayment(p); } catch (err) { logger.warn({ err, order: o.number }, 'Could not check payment before expiry; will retry'); continue; }
      await Payment.updateOne({ _id: p._id, status: { $ne: 'captured' } }, { $set: { status: 'expired' } });
    }
    const fresh: any = await Order.findById(o._id);
    if (fresh.status === 'pending_payment') await cancelOrder(fresh._id, { reason: 'Payment was not completed in time', by: 'System' });
  }
  return due.length;
}
export async function reconcileOpenPayments() {
  const open: any[] = await Payment.find({ status: { $in: ['created', 'pending', 'authorized'] }, gatewayOrderId: { $ne: null }, createdAt: { $gte: new Date(Date.now() - 2 * 86400_000), $lte: new Date(Date.now() - 5 * 60_000) } }).limit(50);
  for (const p of open) if (gatewayByName(p.provider)) await syncPayment(p).catch((err) => logger.warn({ err, payment: p._id }, 'Reconcile failed'));
}
onJob('sync_payment', async ({ payment }) => { const p = await Payment.findById(payment); if (p) await syncPayment(p); });
export type { ClientSession };
