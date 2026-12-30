import type { ClientSession } from 'mongoose';
import { conflict, badRequest, notFound } from '../lib/errors.js';
import { Product, StockAlert, StockMovement, Variant } from '../models/index.js';
import { tx } from '../db/connect.js';
import { enqueue, onJob } from './jobs.js';
import { getSettings } from './settings.js';
import { alertStaff, notify } from './notifications.js';
import { env } from '../config/env.js';
import { syncProduct } from './catalog.js';

type Type = 'restock' | 'reduce' | 'adjust' | 'reserve' | 'release' | 'sale' | 'return' | 'rto' | 'import';
interface Move { variant: unknown; type: Type; onHand?: number; reserved?: number; reason?: string; order?: unknown; by?: string }

/**
 * The only place stock changes. The update's own filter refuses anything that would oversell or go negative,
 * and the movement row is written in the same transaction, so stock always equals the sum of its history.
 */
export async function moveStock(m: Move, session: ClientSession) {
  const dh = m.onHand ?? 0, dr = m.reserved ?? 0;
  const v = await Variant.findOneAndUpdate({
    _id: m.variant,
    $expr: { $and: [{ $gte: [{ $add: ['$onHand', dh] }, 0] }, { $gte: [{ $add: ['$reserved', dr] }, 0] }, { $gte: [{ $subtract: [{ $add: ['$onHand', dh] }, { $add: ['$reserved', dr] }] }, 0] }] },
  }, { $inc: { onHand: dh, reserved: dr } }, { returnDocument: 'after', session });
  if (!v) {
    const cur: any = await Variant.findById(m.variant).session(session).lean();
    if (!cur) throw notFound('Product variant');
    throw conflict(`Only ${Math.max(0, cur.onHand - cur.reserved)} available for ${cur.sku}`, 'insufficient_stock', { variant: String(cur._id), available: Math.max(0, cur.onHand - cur.reserved) });
  }
  await StockMovement.create([{ variant: v._id, product: v.product, sku: v.sku, type: m.type, onHandChange: dh, reservedChange: dr, onHandAfter: v.onHand, reservedAfter: v.reserved, reason: m.reason, order: m.order, by: m.by ?? 'System' }], { session });
  const after = v.onHand - v.reserved, before = after - dh + dr;
  await enqueue('stock_changed', { variant: v._id, product: v.product, before, after }, { session });
  return v;
}

/** Admin stock edit: add, reduce, or set to a counted number. */
export async function adjustStock(i: { variant: string; mode: 'add' | 'reduce' | 'set'; qty: number; reason: string; by: string; type?: Type }) {
  return tx(async (session) => {
    const v: any = await Variant.findById(i.variant).session(session).lean();
    if (!v) throw notFound('Product variant');
    const d = i.mode === 'add' ? i.qty : i.mode === 'reduce' ? -i.qty : i.qty - v.onHand;
    if (d === 0) return v;
    if (v.onHand + d < v.reserved) throw badRequest(`${v.reserved} units of ${v.sku} are reserved for open orders, so stock cannot go below ${v.reserved}`, 'reserved_stock');
    return moveStock({ variant: v._id, type: i.type ?? (i.mode === 'add' ? 'restock' : i.mode === 'reduce' ? 'reduce' : 'adjust'), onHand: d, reason: i.reason, by: i.by }, session);
  });
}

onJob('stock_changed', async ({ variant, product, before, after }) => {
  await syncProduct(product);
  const v: any = await Variant.findById(variant).lean();
  if (!v) return;
  const s = await getSettings(), limit = v.lowStockThreshold ?? s.inventory.lowStockThreshold;
  const p: any = await Product.findById(product).select('name').lean();
  const name = `${p?.name ?? v.sku}${v.title ? ` (${v.title})` : ''}`;
  const today = new Date().toISOString().slice(0, 10);
  if (after <= 0 && before > 0) await alertStaff({ type: 'low_stock', title: `${name} is out of stock`, message: `SKU ${v.sku} has no units left to sell.`, link: '/inventory?stock=out', level: 'error', permission: 'inventory:read', key: `oos:${variant}:${today}` });
  else if (after <= limit && before > limit) await alertStaff({ type: 'low_stock', title: `${name} is running low`, message: `SKU ${v.sku} has ${after} left.`, link: '/inventory?stock=low', level: 'warning', permission: 'inventory:read', key: `low:${variant}:${today}` });
  if (before <= 0 && after > 0) await sendBackInStock(variant);
});

/** Each waiting request is claimed once before its message is queued, so a restock can never notify somebody twice. */
export async function sendBackInStock(variantId: unknown) {
  const v: any = await Variant.findById(variantId).lean();
  if (!v || !v.active || v.onHand - v.reserved <= 0) return 0;
  const p: any = await Product.findById(v.product).lean();
  if (!p || p.status !== 'published') return 0;
  let n = 0;
  for (;;) {
    const a = await StockAlert.findOneAndUpdate({ variant: variantId, status: 'waiting' }, { $set: { status: 'notified', notifiedAt: new Date() } });
    if (!a) return n;
    await notify({ event: 'back_in_stock', to: { email: a.email, phone: a.phone }, customer: a.customer, key: `bis:${a._id}`, vars: { product: p.name, variant: v.title, link: `${env.STORE_URL}/product/${p.slug}?variant=${v._id}` } });
    n++;
  }
}
