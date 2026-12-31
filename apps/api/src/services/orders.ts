import type { ClientSession } from 'mongoose';
import { Cart, CouponUsage, Customer, Order, Payment, Product, Promotion, Shipment, type OrderStatus } from '../models/index.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { hashToken, randomToken } from '../lib/crypto.js';
import { formatINR } from '../lib/money.js';
import { env } from '../config/env.js';
import { tx } from '../db/connect.js';
import type { AddressInput } from '../lib/util.js';
import { nextSeq } from './audit.js';
import { enqueue } from './jobs.js';
import { moveStock } from './inventory.js';
import { alertStaff, notify } from './notifications.js';
import { quote } from './pricing.js';
import { gateway } from '../providers/payment.js';
import { getSettings } from './settings.js';
import { postWallet, scheduleRewards } from './wallet.js';
import { createRefunds, refundable } from './refunds.js';

/** Every allowed move. Anything not listed is refused on the server. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['placed', 'cancelled'], placed: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'], processing: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'delivery_failed', 'rto_initiated'], out_for_delivery: ['delivered', 'delivery_failed'], delivery_failed: ['out_for_delivery', 'delivered', 'rto_initiated'], delivered: [], rto_initiated: ['rto_received'], rto_received: [], cancelled: [],
};
const EVENTS: Partial<Record<OrderStatus, string>> = { placed: 'order_placed', confirmed: 'order_confirmed', processing: 'order_processing', shipped: 'order_shipped', out_for_delivery: 'order_out_for_delivery', delivery_failed: 'order_delivery_failed', delivered: 'order_delivered', cancelled: 'order_cancelled' };
export const orderVars = (o: any) => ({ name: o.contact.name, order: o.number, total: formatINR(o.total), items: o.items.map((i: any) => `${i.name}${i.variantTitle ? ` (${i.variantTitle})` : ''} x ${i.qty}`).join(', '), link: `${env.STORE_URL}/track?order=${o.number}` });

export async function placeOrder(i: {
  items: { variant: string; qty: number }[]; customer?: any; contact: { name: string; email: string; phone: string }; address: AddressInput; billingAddress?: AddressInput; gstin?: string; couponCode?: string | null; shippingMethodId?: string; paymentMethod: 'online' | 'cod'; useWallet?: boolean;
  note?: string; idempotencyKey: string; expectedTotal: number; cartId?: unknown; campaign?: string; recovered?: boolean;
}) {
  const s = await getSettings();
  const token = randomToken(24);
  const order = await tx(async (session) => {
    const prior: any = await Order.findOne({ idempotencyKey: i.idempotencyKey }).session(session);
    if (prior) return { prior };
    const q = await quote({ items: i.items, customerId: i.customer ? String(i.customer._id) : undefined, email: i.contact.email, phone: i.contact.phone, couponCode: i.couponCode, pincode: i.address.pincode, state: i.address.state, shippingMethodId: i.shippingMethodId, paymentMethod: i.paymentMethod, useWallet: i.useWallet, session });
    const lines = q.lines;
    if (!lines.length) throw badRequest('Your cart is empty', 'empty_cart');
    if (q.issues.length) throw conflict(q.issues[0]!.message, 'cart_issues', q.issues);
    if (q.coupon && !q.coupon.ok) throw conflict(q.coupon.message, 'coupon_invalid');
    if (q.shipping.service && !q.shipping.service.serviceable) throw badRequest('We do not deliver to this PIN code yet', 'not_serviceable');
    if (!q.shipping.selected) throw badRequest('No delivery method is available', 'no_shipping');
    if (q.subtotal - q.discountTotal < s.orders.minOrder) throw badRequest(`The minimum order is ${formatINR(s.orders.minOrder)}`, 'min_order');
    if (i.paymentMethod === 'cod' && !q.codAvailable) throw badRequest(q.codMessage, 'cod_unavailable');
    if (q.amountDue > 0 && i.paymentMethod === 'online' && (!s.payments.online || !gateway())) throw new AppError(503, 'payments_not_configured', 'Online payment is not available right now');
    // The customer agreed to the total on their screen. If anything changed since, show them the new one first.
    if (q.total - q.wallet.used !== i.expectedTotal) throw conflict('The price of your order has changed. Please review it again', 'total_changed', { amountDue: q.amountDue });

    const n = await nextSeq('order', session), number = `${s.orders.prefix.toUpperCase()}${String(100000 + n)}`;
    const free = q.amountDue === 0, method = free ? 'wallet' : i.paymentMethod, waits = method === 'online', now = new Date();
    const ship = q.shipping.options.find((o) => o.id === q.shipping.selected)!;
    const doc: any = new Order({
      number, customer: i.customer?._id, contact: i.contact, accessTokenHash: hashToken(token), address: i.address, billingAddress: i.billingAddress ?? i.address, gstin: i.gstin, status: waits ? 'pending_payment' : 'placed', paymentStatus: free ? 'paid' : waits ? 'pending' : 'cod_due', paymentMethod: method,
      items: lines.map((l) => ({ product: l.product._id, variant: l.variant._id, name: l.product.name, slug: l.product.slug, variantTitle: l.variant.title, shadeHex: l.variant.shadeHex, sku: l.variant.sku, image: l.variant.images?.[0]?.url ?? l.product.images?.[0]?.url, hsn: l.product.hsn, gstRate: l.product.gstRate, categories: l.product.categories, returnable: l.product.returnable && !l.gift, gift: l.gift, qty: l.qty, mrp: l.mrp, unitPrice: l.unitPrice, subtotal: l.subtotal, discount: l.discount, taxable: l.taxable, tax: l.tax, total: l.total })),
      subtotal: q.subtotal, discountTotal: q.discountTotal, couponCode: q.coupon?.code, promotions: q.promotions, shippingMethod: { id: ship.id, name: ship.name }, shippingFee: q.shipping.fee, codFee: q.codFee, taxTotal: q.taxTotal, taxSplit: q.taxSplit, taxInclusive: q.taxInclusive, total: q.total, walletUsed: q.wallet.used, amountDue: q.amountDue,
      estimatedDelivery: { from: ship.from, to: ship.to }, customerNote: i.note, idempotencyKey: i.idempotencyKey, isTest: waits && gateway()?.name === 'test', campaign: i.campaign, recoveredCart: i.recovered,
      paymentExpiresAt: waits ? new Date(now.getTime() + s.payments.paymentWindowMinutes * 60_000) : undefined, placedAt: waits ? undefined : now, history: [{ status: waits ? 'pending_payment' : 'placed', by: i.contact.name, at: now }],
    });
    await doc.save({ session });
    for (const l of lines) await moveStock({ variant: l.variant._id, type: 'reserve', reserved: l.qty, order: doc._id, reason: number }, session);
    for (const p of q.promotions) {
      const r = await Promotion.updateOne({ _id: p.promotion, $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] }, { $inc: { usedCount: 1 } }, { session });
      if (!r.modifiedCount) throw conflict('This offer has just been fully used', 'coupon_invalid');
      await CouponUsage.create([{ promotion: p.promotion, order: doc._id, customer: i.customer?._id, email: i.contact.email, amount: p.amount }], { session });
    }
    if (q.wallet.used) await postWallet({ customer: i.customer._id, amount: -q.wallet.used, type: 'redeem', key: `redeem:${doc._id}`, order: doc._id, note: `Used on ${number}` }, session);
    if (method === 'cod') await Payment.create([{ order: doc._id, orderNumber: number, customer: i.customer?._id, provider: 'cod', method: 'cod', status: 'pending', amount: q.amountDue }], { session });
    if (free) await Payment.create([{ order: doc._id, orderNumber: number, customer: i.customer?._id, provider: 'wallet', method: 'wallet', status: 'captured', amount: 0, capturedAt: now }], { session });
    if (i.cartId) await Cart.updateOne({ _id: i.cartId }, { $set: { items: [], recoveredAt: i.recovered ? now : undefined }, $unset: { couponCode: 1, abandonedNotifiedAt: 1 } }, { session });
    if (!waits) await onPlaced(doc, session);
    if (free && s.orders.autoConfirmPaid) await setStatus(doc, 'confirmed', { by: 'System', session });
    return { doc };
  }).catch(async (e: any) => {
    // Two identical submits racing: the loser returns the winner's order.
    if (e.code === 11000 && /idempotencyKey/.test(e.message)) return { prior: await Order.findOne({ idempotencyKey: i.idempotencyKey }) };
    throw e;
  });
  if ('prior' in order && order.prior) {
    // The token is stored only as a hash, so a repeated submit gets a fresh one.
    await Order.updateOne({ _id: order.prior._id }, { $set: { accessTokenHash: hashToken(token) } });
    return { order: order.prior, token };
  }
  return { order: (order as any).doc, token };
}

async function onPlaced(o: any, session: ClientSession) {
  await notify({ event: 'order_placed', to: o.contact, customer: o.customer, order: o._id, key: `order_placed:${o._id}`, vars: orderVars(o), session });
  await alertStaff({ type: 'new_order', title: `New order ${o.number}`, message: `${formatINR(o.total)} from ${o.contact.name}`, link: `/orders/${o._id}`, permission: 'orders:read', key: `new_order:${o._id}` }, session);
}

interface StatusOpts { by: string; note?: string; session: ClientSession; vars?: object }
/** Moves an order one step, with everything that step means for stock, money and messages. */
export async function setStatus(o: any, to: OrderStatus, x: StatusOpts) {
  const from = o.status as OrderStatus;
  if (!TRANSITIONS[from].includes(to)) throw conflict(`An order that is ${from.replace(/_/g, ' ')} cannot be moved to ${to.replace(/_/g, ' ')}`, 'invalid_transition');
  const s = x.session, now = new Date();
  o.status = to; o.history.push({ status: to, by: x.by, note: x.note, at: now });
  if (to === 'placed') { o.placedAt = now; await onPlaced(o, s); }
  if (to === 'shipped') {
    if (o.stockState === 'reserved') { for (const l of o.items) await moveStock({ variant: l.variant, type: 'sale', onHand: -l.qty, reserved: -l.qty, order: o._id, reason: o.number, by: x.by }, s); o.stockState = 'deducted'; }
    await ensureInvoice(o, s);
  }
  if (to === 'delivered') {
    o.deliveredAt = now;
    if (o.paymentStatus === 'cod_due') { o.paymentStatus = 'paid'; await Payment.updateOne({ order: o._id, provider: 'cod' }, { $set: { status: 'captured', capturedAt: now } }, { session: s }); }
    if (o.customer) await Customer.updateOne({ _id: o.customer }, { $inc: { orderCount: 1, totalSpent: o.total } }, { session: s });
    for (const l of o.items) if (!l.gift) await Product.updateOne({ _id: l.product }, { $inc: { soldCount: l.qty } }, { session: s });
    await scheduleRewards(o, s);
  }
  if (to === 'rto_received') {
    if (o.stockState === 'deducted') { for (const l of o.items) await moveStock({ variant: l.variant, type: 'rto', onHand: l.qty, order: o._id, reason: `${o.number} came back undelivered`, by: x.by }, s); o.stockState = 'released'; }
    if (o.paymentStatus === 'cod_due') { o.paymentStatus = 'void'; await Payment.updateOne({ order: o._id, provider: 'cod' }, { $set: { status: 'failed', error: 'Not collected: order returned to origin' } }, { session: s }); }
    await voidPromotions(o, s);
  }
  if (to === 'cancelled') {
    if (o.stockState === 'reserved') { for (const l of o.items) await moveStock({ variant: l.variant, type: 'release', reserved: -l.qty, order: o._id, reason: `${o.number} cancelled`, by: x.by }, s); o.stockState = 'released'; }
    await voidPromotions(o, s);
  }
  await o.save({ session: s });
  const ev = EVENTS[to];
  if (ev && to !== 'placed') await notify({ event: ev, to: o.contact, customer: o.customer, order: o._id, key: `${ev}:${o._id}:${o.history.length}`, vars: { ...orderVars(o), reason: x.note, ...x.vars }, session: s });
}
async function voidPromotions(o: any, session: ClientSession) {
  const r = await CouponUsage.find({ order: o._id, voided: false }).session(session);
  for (const u of r) { u.voided = true; await u.save({ session }); await Promotion.updateOne({ _id: u.promotion, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session }); }
}
export async function changeStatus(id: unknown, to: OrderStatus, x: { by: string; note?: string; vars?: object }) {
  if (to === 'cancelled') return cancelOrder(id, { reason: x.note ?? 'Cancelled by the store', by: x.by });
  return tx(async (session) => {
    const o: any = await Order.findById(id).session(session); if (!o) throw notFound('Order');
    if (o.status === 'pending_payment') throw conflict('This order is still waiting for payment', 'awaiting_payment');
    await setStatus(o, to, { ...x, session });
    if (to === 'rto_received') { const r = await refundable(o, session); const goods = Math.min(r.total, o.total - ((await getSettings()).returns.refundShipping ? 0 : o.shippingFee)); if (goods > 0) await createRefunds(o, { amount: goods, reason: 'Order came back undelivered', by: x.by }, session); }
    return o;
  });
}

export async function cancelOrder(id: unknown, i: { reason: string; by: string }) {
  const s = await getSettings();
  return tx(async (session) => {
    const o: any = await Order.findById(id).session(session); if (!o) throw notFound('Order');
    const waiting = o.status === 'pending_payment';
    o.cancellation = { reason: i.reason, by: i.by, at: new Date() };
    if (o.cancelRequest?.status === 'open') o.cancelRequest.status = 'approved';
    await setStatus(o, 'cancelled', { by: i.by, note: i.reason, session });
    if (waiting) {
      o.paymentStatus = 'void'; await o.save({ session });
      if (o.walletUsed) await postWallet({ customer: o.customer, amount: o.walletUsed, type: 'redeem_reversal', key: `unredeem:${o._id}`, order: o._id, note: `Returned from unpaid ${o.number}` }, session);
    } else {
      if (o.paymentStatus === 'cod_due') { o.paymentStatus = 'void'; await o.save({ session }); await Payment.updateOne({ order: o._id, provider: 'cod' }, { $set: { status: 'failed', error: 'Order cancelled before delivery' } }, { session }); }
      const r = await refundable(o, session);
      if (r.total > 0) await createRefunds(o, { amount: r.total, reason: `Order cancelled: ${i.reason}`, by: i.by, approve: s.returns.autoRefundCancellations }, session);
    }
    await Shipment.updateMany({ order: o._id, direction: 'forward', status: { $in: ['created', 'awb_assigned'] } }, { $set: { status: 'cancelled' } }, { session });
    await enqueue('cancel_shipments', { order: o._id }, { session });
    return o;
  });
}

const RANK: OrderStatus[] = ['pending_payment', 'placed', 'confirmed', 'processing', 'packed'];
export async function customerCanCancel(o: any) { const u = (await getSettings()).orders.customerCancelUntil; return RANK.includes(o.status) && RANK.indexOf(o.status) <= RANK.indexOf(u); }

/** Invoice numbers run without gaps inside each Indian financial year. */
export async function ensureInvoice(o: any, session: ClientSession) {
  if (o.invoiceNumber) return;
  const s = await getSettings(), d = new Date(Date.now() + 330 * 60_000), y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1, fy = `${String(y).slice(2)}${String(y + 1).slice(2)}`;
  o.invoiceNumber = `${s.invoice.prefix}/${fy}/${String(await nextSeq(`invoice:${fy}`, session)).padStart(5, '0')}`; o.invoicedAt = new Date();
}
