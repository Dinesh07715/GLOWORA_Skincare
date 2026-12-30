import { CouponUsage, Customer, Order, Promotion } from '../models/index.js';
import { windowLive } from './catalog.js';
import { segmentFilter } from './segments.js';
/** Coupons that this customer could still use, including private ones made for them. */
export async function couponsFor(c: any) {
  const ps: any[] = await Promotion.find({ automatic: false, active: true, archivedAt: null, code: { $gt: '' }, ...windowLive() }).lean(), out = [];
  const ordered = await Order.exists({ customer: c._id, status: { $ne: 'cancelled' } });
  for (const p of ps) {
    const personal = p.customers?.some((x: any) => String(x) === String(c._id));
    if (p.customers?.length ? !personal : !p.showOnSite && !p.segment) continue;
    if (p.usageLimit != null && p.usedCount >= p.usageLimit) continue; if (p.firstOrderOnly && ordered) continue;
    if (p.segment && !(await Customer.exists({ $and: [{ _id: c._id }, await segmentFilter(p.segment)] }))) continue;
    if (p.perCustomerLimit != null && (await CouponUsage.countDocuments({ promotion: p._id, voided: false, customer: c._id })) >= p.perCustomerLimit) continue;
    out.push({ code: p.code, name: p.name, description: p.description, minOrder: p.minOrder, endsAt: p.endsAt, prepaidOnly: p.prepaidOnly });
  }
  return out;
}
