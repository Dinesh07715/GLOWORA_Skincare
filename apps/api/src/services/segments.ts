import { Address, Segment } from '../models/index.js';
import { addDays } from '../lib/util.js';
import { Order } from '../models/index.js';
export async function rulesFilter(r: any = {}) {
  const f: any = { status: 'active' }, now = new Date();
  if (r.minOrders != null || r.maxOrders != null) f.orderCount = { ...(r.minOrders != null ? { $gte: r.minOrders } : {}), ...(r.maxOrders != null ? { $lte: r.maxOrders } : {}) };
  if (r.minSpent != null || r.maxSpent != null) f.totalSpent = { ...(r.minSpent != null ? { $gte: r.minSpent } : {}), ...(r.maxSpent != null ? { $lte: r.maxSpent } : {}) };
  if (r.registeredWithinDays) f.createdAt = { $gte: addDays(now, -r.registeredWithinDays) };
  if (r.tags?.length) f.tags = { $in: r.tags };
  const and: any[] = [];
  if (r.inactiveDays) and.push({ _id: { $nin: await Order.distinct('customer', { placedAt: { $gte: addDays(now, -r.inactiveDays) }, customer: { $ne: null } }) } });
  if (r.states?.length) and.push({ _id: { $in: await Address.distinct('customer', { state: { $in: r.states } }) } });
  if (and.length) f.$and = and;
  return f;
}
export async function segmentFilter(id: unknown) { const s: any = await Segment.findById(id).lean(); return s ? rulesFilter(s.rules) : { _id: null }; }
