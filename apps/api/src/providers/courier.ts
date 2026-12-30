import { env } from '../config/env.js';
import { callJson } from './http.js';

export interface TrackEvent { status: string; description: string; location?: string; at: Date }
export interface CourierAdapter {
  name: string; configured(): boolean;
  create(i: { order: any; weightGrams: number; size: { l: number; w: number; h: number } }): Promise<{ providerOrderId: string; providerShipmentId: string }>;
  assignAwb(shipmentId: string): Promise<{ awb: string; courier: string; trackingUrl: string }>;
  label(shipmentId: string): Promise<string>;
  track(awb: string): Promise<{ status: string; events: TrackEvent[] }>;
  cancel(i: { providerOrderId?: string }): Promise<void>;
}
/** Courier wording to our shipment statuses. */
export function mapCourierStatus(s: string): string {
  const t = s.toLowerCase().replace(/[_-]/g, ' ');
  if (/rto|return to origin/.test(t)) return 'rto';
  if (/undelivered|failed|exception|ndr/.test(t)) return 'failed';
  if (/out for delivery/.test(t)) return 'out_for_delivery';
  if (/delivered/.test(t)) return 'delivered';
  if (/cancel/.test(t)) return 'cancelled';
  if (/in transit|reached|hub/.test(t)) return 'in_transit';
  if (/shipped|picked up/.test(t)) return 'shipped';
  return 'awb_assigned';
}

let token: { value: string; until: number } | null = null;
const base = 'https://apiv2.shiprocket.in/v1/external';
async function auth() {
  if (token && token.until > Date.now()) return { authorization: `Bearer ${token.value}` };
  const r = await callJson(base + '/auth/login', { method: 'POST', json: { email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD } });
  token = { value: r.token, until: Date.now() + 8 * 86400_000 };
  return { authorization: `Bearer ${token.value}` };
}
const post = async (p: string, json: unknown) => callJson(base + p, { method: 'POST', json, headers: await auth() });

const shiprocket: CourierAdapter = {
  name: 'shiprocket', configured: () => !!(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD && env.SHIPROCKET_PICKUP_LOCATION),
  async create({ order, weightGrams, size }) {
    const a = order.address, [first, ...rest] = a.name.split(' ');
    const r = await post('/orders/create/adhoc', {
      order_id: order.number, order_date: order.createdAt.toISOString().slice(0, 16).replace('T', ' '), pickup_location: env.SHIPROCKET_PICKUP_LOCATION, billing_customer_name: first, billing_last_name: rest.join(' '),
      billing_address: a.line1, billing_address_2: [a.line2, a.landmark].filter(Boolean).join(', '), billing_city: a.city, billing_pincode: a.pincode, billing_state: a.state, billing_country: 'India', billing_email: order.contact.email, billing_phone: a.phone, shipping_is_billing: true,
      order_items: order.items.map((i: any) => ({ name: i.name + (i.variantTitle ? ` - ${i.variantTitle}` : ''), sku: i.sku, units: i.qty, selling_price: (i.total / i.qty / 100).toFixed(2), hsn: i.hsn })),
      payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid', sub_total: (order.paymentMethod === 'cod' ? order.amountDue : order.total) / 100, length: size.l, breadth: size.w, height: size.h, weight: Math.max(0.05, weightGrams / 1000),
    });
    if (!r.shipment_id) throw new Error('Shiprocket: ' + (r.message ?? 'order was not created'));
    return { providerOrderId: String(r.order_id), providerShipmentId: String(r.shipment_id) };
  },
  async assignAwb(id) {
    const r = await post('/courier/assign/awb', { shipment_id: id }), d = r.response?.data;
    if (!d?.awb_code) throw new Error('Shiprocket: ' + (d?.awb_assign_error ?? r.message ?? 'no tracking number was assigned'));
    return { awb: d.awb_code, courier: d.courier_name, trackingUrl: `https://shiprocket.co/tracking/${d.awb_code}` };
  },
  async label(id) { const r = await post('/courier/generate/label', { shipment_id: [id] }); if (!r.label_url) throw new Error('Shiprocket: the label was not created'); return r.label_url; },
  async track(awb) {
    const r = (await callJson(`${base}/courier/track/awb/${encodeURIComponent(awb)}`, { headers: await auth() })).tracking_data;
    const acts = r?.shipment_track_activities ?? [];
    return { status: mapCourierStatus(r?.shipment_track?.[0]?.current_status ?? ''), events: acts.map((a: any) => ({ status: mapCourierStatus(a['sr-status-label'] ?? a.activity ?? ''), description: a.activity, location: a.location, at: new Date(a.date.replace(' ', 'T') + '+05:30') })) };
  },
  async cancel({ providerOrderId }) { if (providerOrderId) await post('/orders/cancel', { ids: [Number(providerOrderId)] }); },
};
export const couriers: Record<string, CourierAdapter> = { shiprocket };
