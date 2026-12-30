import { Category, Order, ReturnRequest, Shipment } from '../models/index.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { tx } from '../db/connect.js';
import { addDays } from '../lib/util.js';
import { formatINR } from '../lib/money.js';
import { nextSeq } from './audit.js';
import { getSettings } from './settings.js';
import { alertStaff, notify } from './notifications.js';
import { moveStock } from './inventory.js';
import { createRefunds, refundable } from './refunds.js';

const NEXT: Record<string, string[]> = { requested: ['info_needed', 'approved', 'rejected', 'cancelled'], info_needed: ['requested', 'approved', 'rejected', 'cancelled'], approved: ['received', 'rejected', 'cancelled'], received: ['inspected'], inspected: ['refunded', 'rejected'], rejected: [], refunded: [], cancelled: [] };
export const returnNext = NEXT;

/** Which items can still go back, with the reason when one cannot. */
export async function returnableItems(o: any) {
  const s = (await getSettings()).returns;
  const open: any[] = await ReturnRequest.find({ order: o._id, status: { $nin: ['rejected', 'cancelled'] } }).lean();
  const blocked = (await Category.find({ returnable: false }).distinct('_id')).map(String);
  const until = o.deliveredAt ? addDays(o.deliveredAt, s.windowDays) : null;
  const closed = !s.enabled ? 'Returns are not offered' : o.status !== 'delivered' ? 'Returns open after delivery' : until && until < new Date() ? `The ${s.windowDays}-day return window has closed` : null;
  return {
    until, items: o.items.map((i: any) => {
      const taken = open.flatMap((r) => r.items).filter((x: any) => String(x.item) === String(i._id)).reduce((a: number, x: any) => a + x.qty, 0), left = i.qty - taken;
      const why = closed ?? (i.gift ? 'Free gifts cannot be returned' : !i.returnable || i.categories.some((c: any) => blocked.includes(String(c))) ? 'This product cannot be returned' : left <= 0 ? 'A return is already open' : null);
      return { item: String(i._id), name: i.name, variantTitle: i.variantTitle, image: i.image, sku: i.sku, left: Math.max(0, left), unit: Math.floor(i.total / i.qty), total: i.total, qty: i.qty, taken, eligible: !why, why };
    }),
  };
}
/** Exact share of the line for these units: the last units returned take any odd paise. */
const share = (total: number, qty: number, taken: number, n: number) => Math.floor((total * (taken + n)) / qty) - Math.floor((total * taken) / qty);

export async function requestReturn(o: any, i: { items: { item: string; qty: number }[]; reason: string; details?: string; images?: string[]; refundTo: 'original' | 'wallet' }) {
  const s = await getSettings();
  if (!s.returns.reasons.includes(i.reason)) throw badRequest('Choose a reason from the list');
  if (i.refundTo === 'wallet' && (!s.returns.wallet || !s.wallet.enabled || !o.customer)) throw badRequest('Refund to wallet is not available');
  if (new Set(i.items.map((x) => x.item)).size !== i.items.length) throw badRequest('Choose each item once');
  return tx(async (session) => {
    await Order.updateOne({ _id: o._id }, { $currentDate: { updatedAt: true } }, { session });
    const can = (await returnableItems(o)).items;
    const items = i.items.map((x) => {
      const c = can.find((k: any) => k.item === x.item);
      if (!c) throw notFound('Order item'); if (!c.eligible) throw badRequest(c.why!); if (x.qty > c.left) throw badRequest(`Only ${c.left} of ${c.name} can be returned`);
      return { item: x.item, name: c.name, variantTitle: c.variantTitle, sku: c.sku, image: c.image, qty: x.qty, amount: share(c.total, c.qty, c.taken, x.qty) };
    });
    const number = `RT${String(await nextSeq('return', session)).padStart(6, '0')}`;
    const [r]: any = await ReturnRequest.create([{ number, order: o._id, orderNumber: o.number, customer: o.customer, items, reason: i.reason, details: i.details, images: i.images ?? [], refundTo: i.refundTo, amount: items.reduce((a, x) => a + x.amount, 0), history: [{ status: 'requested', by: o.contact.name, at: new Date() }] }], { session });
    await notify({ event: 'return_requested', to: o.contact, customer: o.customer, order: o._id, key: `ret:${r._id}:requested`, vars: { name: o.contact.name, order: o.number, number }, session });
    await alertStaff({ type: 'return', title: `Return request ${number}`, message: `${o.number}: ${i.reason}`, link: `/returns/${r._id}`, permission: 'refunds:read' }, session);
    return r;
  });
}

/** Keeps the return parcel in step with its request. A parcel that has already arrived is left alone. */
export const closeParcel = (id: any, status: 'delivered' | 'cancelled', description: string, session: any) => Shipment.updateMany({ returnRequest: id, status: { $nin: ['delivered', 'cancelled'] } }, { $set: { status }, $push: { events: { status, description, at: new Date() } } }, { session });

export async function updateReturn(id: string, to: string, i: { by: string; note?: string; items?: { item: string; receivedQty: number; condition: 'sellable' | 'damaged' | 'missing' }[]; amount?: number; canApproveRefund?: boolean }) {
  const s = await getSettings();
  return tx(async (session) => {
    const r: any = await ReturnRequest.findById(id).session(session); if (!r) throw notFound('Return request');
    if (!NEXT[r.status]!.includes(to)) throw conflict(`A return that is ${r.status.replace('_', ' ')} cannot be moved to ${to.replace('_', ' ')}`, 'invalid_transition');
    const o: any = await Order.findById(r.order).session(session);
    if (['rejected', 'info_needed'].includes(to) && !i.note) throw badRequest('Write a message to the customer');
    if (to === 'inspected') {
      for (const l of r.items) {
        const x = i.items?.find((k) => k.item === String(l.item)); if (!x) throw badRequest('Record the condition of every item');
        if (x.receivedQty > l.qty) throw badRequest('More received than was requested');
        const line = o.items.id(l.item); l.receivedQty = x.receivedQty; l.condition = x.condition;
        line.returnedQty += x.receivedQty;
        if (x.condition === 'sellable' && x.receivedQty) await moveStock({ variant: line.variant, type: 'return', onHand: x.receivedQty, order: o._id, reason: r.number, by: i.by }, session);
      }
      r.inspectionNote = i.note; await o.save({ session });
    }
    if (to === 'refunded') {
      const cap = Math.min(r.items.reduce((a: number, l: any) => a + Math.floor((l.amount * (l.receivedQty ?? l.qty)) / l.qty), 0) + (s.returns.refundShipping ? o.shippingFee : 0), (await refundable(o, session)).total);
      const amount = i.amount ?? cap;
      if (amount > cap) throw badRequest(`The most that can be refunded for this return is ${formatINR(cap)}`, 'refund_too_large');
      await createRefunds(o, { amount, reason: `Return ${r.number}`, by: i.by, approve: i.canApproveRefund, to: r.refundTo === 'wallet' ? 'wallet' : 'original', returnRequest: r._id }, session);
      r.amount = amount; r.history.push({ status: 'refund_started', by: i.by, note: formatINR(amount), at: new Date() });
      await r.save({ session }); return r;
    }
    r.status = to; r.history.push({ status: to, by: i.by, note: i.note, at: new Date() });
    if (i.note && ['info_needed', 'rejected'].includes(to)) r.messages.push({ from: 'store', text: i.note, at: new Date() });
    await r.save({ session });
    if (['approved', 'rejected', 'info_needed', 'received'].includes(to)) await notify({ event: `return_${to}`, to: o.contact, customer: o.customer, order: o._id, key: `ret:${r._id}:${to}:${r.history.length}`, vars: { name: o.contact.name, order: o.number, number: r.number, note: i.note }, session });
    if (to === 'approved') await Shipment.create([{ order: o._id, orderNumber: o.number, direction: 'return', returnRequest: r._id, provider: 'manual', status: 'created', by: i.by }], { session });
    if (to === 'received') await closeParcel(r._id, 'delivered', 'Parcel received', session);
    if (to === 'rejected') await closeParcel(r._id, 'cancelled', 'Return not accepted', session);
    return r;
  });
}
