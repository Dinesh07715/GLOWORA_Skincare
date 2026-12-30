import { Order, Shipment, Variant, WebhookEvent, type OrderStatus } from '../models/index.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { couriers } from '../providers/courier.js';
import { getSettings } from './settings.js';
import { changeStatus, TRANSITIONS } from './orders.js';
import { alertStaff } from './notifications.js';
import { onJob } from './jobs.js';

const outside = async <T>(fn: () => Promise<T>): Promise<T> => { try { return await fn(); } catch (e: any) { throw new AppError(502, 'courier_error', e.message); } };

export async function createShipment(orderId: string, i: { provider: string; courier?: string; awb?: string; trackingUrl?: string; by: string }) {
  const o: any = await Order.findById(orderId); if (!o) throw notFound('Order');
  if (!['confirmed', 'processing', 'packed'].includes(o.status)) throw conflict('A shipment can be created only for a confirmed, processing or packed order');
  if (await Shipment.exists({ order: o._id, direction: 'forward', status: { $nin: ['cancelled', 'failed'] } })) throw conflict('This order already has an active shipment');
  const vs: any[] = await Variant.find({ _id: { $in: o.items.map((x: any) => x.variant) } }).lean();
  const weightGrams = o.items.reduce((a: number, x: any) => a + (vs.find((v) => String(v._id) === String(x.variant))?.weightGrams ?? 100) * x.qty, 0);
  if (i.provider === 'manual') {
    if (!i.courier || !i.awb) throw badRequest('Enter the courier name and tracking number');
    return Shipment.create({ order: o._id, orderNumber: o.number, provider: 'manual', courier: i.courier, awb: i.awb, trackingUrl: i.trackingUrl, status: 'awb_assigned', weightGrams, by: i.by });
  }
  const c = couriers[i.provider]; if (!c?.configured()) throw new AppError(503, 'courier_not_configured', 'This courier service is not set up yet. Use "Enter tracking number" instead');
  const s = (await getSettings()).shipping, made = await outside(() => c.create({ order: o, weightGrams, size: { l: s.packageLength, w: s.packageWidth, h: s.packageHeight } }));
  return Shipment.create({ order: o._id, orderNumber: o.number, provider: i.provider, ...made, status: 'created', weightGrams, by: i.by });
}
const load = async (id: string) => { const s: any = await Shipment.findById(id); if (!s) throw notFound('Shipment'); const c = couriers[s.provider]; if (!c?.configured()) throw badRequest('This shipment was entered by hand, so its courier cannot be contacted from here'); return { s, c }; };
export async function assignAwb(id: string) { const { s, c } = await load(id); if (s.awb) throw conflict('A tracking number is already assigned'); Object.assign(s, await outside(() => c.assignAwb(s.providerShipmentId)), { status: 'awb_assigned' }); await s.save(); return s; }
export async function makeLabel(id: string) { const { s, c } = await load(id); s.labelUrl = await outside(() => c.label(s.providerShipmentId)); await s.save(); return s; }

const TO_ORDER: Record<string, OrderStatus> = { shipped: 'shipped', in_transit: 'shipped', out_for_delivery: 'out_for_delivery', delivered: 'delivered', failed: 'delivery_failed', rto: 'rto_initiated' };
/** Records a courier update and moves the order along if that step is allowed. Late or repeated updates change nothing. */
export async function applyTracking(s: any, status: string, by: string, ev?: { description?: string; location?: string; at?: Date }) {
  const at = ev?.at ?? new Date(), description = ev?.description ?? status.replace(/_/g, ' ');
  if (!s.events.some((e: any) => +e.at === +at && e.description === description)) s.events.push({ status, description, location: ev?.location, at });
  s.status = status; await s.save();
  const to = TO_ORDER[status]; if (!to || s.direction !== 'forward') return;
  const vars = { courier: s.courier, awb: s.awb, tracking: s.trackingUrl };
  let o: any = await Order.findById(s.order).lean();
  if (o.status === to) return;
  if (to !== 'shipped' && o.status === 'packed') o = await changeStatus(o._id, 'shipped', { by, vars });
  if (TRANSITIONS[o.status as OrderStatus].includes(to)) await changeStatus(o._id, to, { by, note: ev?.description, vars });
  if (to === 'delivery_failed' || to === 'rto_initiated') await alertStaff({ type: 'shipping_problem', title: `${o.number}: ${to === 'rto_initiated' ? 'coming back to you' : 'delivery failed'}`, message: description, link: `/orders/${o._id}`, level: 'warning', permission: 'shipping:read' });
}
export async function trackShipment(id: string, by = 'Courier') { const { s, c } = await load(id); if (!s.awb) throw badRequest('There is no tracking number yet'); const t = await outside(() => c.track(s.awb)); for (const e of t.events) if (!s.events.some((x: any) => +x.at === +e.at && x.description === e.description)) s.events.push(e); await applyTracking(s, t.status, by, t.events[0]); return s; }
export async function refreshTracking() {
  const open: any[] = await Shipment.find({ provider: { $ne: 'manual' }, awb: { $ne: null }, status: { $in: ['awb_assigned', 'shipped', 'in_transit', 'out_for_delivery', 'failed'] } }).sort({ updatedAt: 1 }).limit(50);
  for (const s of open) if (couriers[s.provider]?.configured()) await trackShipment(String(s._id)).catch((err) => logger.warn({ err, awb: s.awb }, 'Tracking refresh failed'));
}
export async function courierWebhook(provider: string, i: { awb: string; status: string; at?: string; location?: string }) {
  const { mapCourierStatus } = await import('../providers/courier.js'), status = mapCourierStatus(i.status), eventId = `${i.awb}:${status}:${i.at ?? ''}`;
  try { await WebhookEvent.create({ provider, eventId, type: i.status, payload: i }); } catch (e: any) { if (e.code === 11000) return 'duplicate'; throw e; }
  const s: any = await Shipment.findOne({ awb: i.awb, provider }); if (!s) return 'unknown';
  await applyTracking(s, status, 'Courier', { description: i.status, location: i.location }); return 'ok';
}
onJob('cancel_shipments', async ({ order }) => { for (const s of await Shipment.find({ order, provider: { $ne: 'manual' }, status: 'cancelled', providerOrderId: { $ne: null } })) if (couriers[s.provider]?.configured()) await couriers[s.provider]!.cancel(s); });
