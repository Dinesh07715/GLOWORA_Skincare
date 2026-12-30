import request from 'supertest';
import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { connect } from '../src/db/connect.js';
import { migrate } from '../src/db/migrate.js';
import { AdminUser, Category, Order, Payment, Role, Variant } from '../src/models/index.js';
import { hashPassword, hmacSha256 } from '../src/lib/crypto.js';
import { drainJobs } from '../src/services/jobs.js';
import { testOutbox } from '../src/services/notifications.js';
import { TEST_SECRET } from '../src/providers/payment.js';
import { clearSettingsCache, getSettings, saveSetting, type SettingKey } from '../src/services/settings.js';

export const app = createApp();
/** Every test file gets its own database, so files can run at the same time. */
export function useDb(name: string) {
  beforeAll(async () => { const base = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/?replicaSet=rs0', u = new URL(base); u.pathname = `/glowora_test_${name}`; await connect(u.toString()); await mongoose.connection.dropDatabase(); await migrate(); clearSettingsCache(); });
  afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
}
export const H = { 'X-Requested-With': 'glowora' };
export const client = () => { const a = request.agent(app); a.set(H); return a; };
export type Client = ReturnType<typeof client>;
export const PASS = 'Passw0rd-long';
export async function staff(role = 'super_admin', email = `${role}@test.dev`) { const r = await Role.findOne({ key: role }); if (!(await AdminUser.exists({ email }))) await AdminUser.create({ name: role, email, role: r!._id, passwordHash: await hashPassword(PASS) }); const c = client(); await c.post('/api/admin/auth/login').send({ email, password: PASS }).expect(200); return c; }
let seq = 0;
export async function shopper(email = `c${++seq}@test.dev`) { const c = client(); const r = await c.post('/api/store/auth/register').send({ name: 'Asha Rao', email, password: PASS, marketing: true }).expect(201); return Object.assign(c, { email, id: r.body.data.customer.id as string }); }
export const set = async (key: SettingKey, patch: object) => { const s: any = await getSettings(); await saveSetting(key, { ...s[key], ...patch } as any); };
export const png = () => sharp({ create: { width: 40, height: 40, channels: 3, background: '#a33' } }).png().toBuffer();
export async function product(a: Client, o: any = {}) {
  const n = ++seq; let cat: any = await Category.findOne({ slug: 'lips' }); cat ??= await Category.create({ name: 'Lips', slug: 'lips' });
  const { variants, ...rest } = o;
  const r = await a.post('/api/admin/products').send({ name: `Product ${n}`, status: 'published', categories: [String(cat._id)], images: [{ url: '/media/x.webp' }], gstRate: 18, variants: variants ?? [{ sku: `SKU-${n}`, mrp: 60000, price: 50000, stock: 10 }], ...rest });
  if (r.status !== 201) throw new Error(JSON.stringify(r.body)); await drainJobs(); return r.body.data;
}
export const ADDRESS = { name: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' };
export async function add(c: Client, variantId: string, qty = 1) { return c.post('/api/store/cart/items').send({ variantId, qty }); }
export async function checkout(c: Client, o: any = {}) {
  const pay = o.paymentMethod ?? 'cod', q = await c.post('/api/store/checkout/quote').send({ pincode: '411001', state: 'Maharashtra', paymentMethod: pay, useWallet: o.useWallet ?? false, email: o.email ?? 'guest@test.dev' }).expect(200);
  return c.post('/api/store/checkout/order').send({ contact: { name: 'Asha Rao', email: o.email ?? 'guest@test.dev', phone: '9876543210' }, address: ADDRESS, paymentMethod: pay, useWallet: o.useWallet ?? false, idempotencyKey: o.key ?? `key-${Date.now()}-${++seq}-aaaaaaaa`, expectedTotal: o.expectedTotal ?? q.body.data.amountDue });
}
export async function webhook(orderNumber: string, status: 'captured' | 'failed' | 'pending', o: { id?: string; amount?: number; eventId?: string; badSignature?: boolean } = {}) {
  const p: any = await Payment.findOne({ orderNumber, provider: 'test' }).sort({ createdAt: -1 }), id = o.id ?? `pay_${++seq}`;
  const body = JSON.stringify({ eventId: o.eventId ?? `evt_${id}_${status}`, type: `payment.${status}`, gatewayOrderId: p.gatewayOrderId, payment: { id, status, amount: o.amount ?? p.amount, method: 'upi', error: status === 'failed' ? 'Declined' : undefined } });
  return request(app).post('/api/webhooks/test').set('content-type', 'application/json').set('x-test-signature', o.badSignature ? 'nope' : hmacSha256(TEST_SECRET, body)).send(body);
}
export async function onlineOrder(c: Client, o: any = {}) { const r = await checkout(c, { ...o, paymentMethod: 'online' }); if (r.status !== 201) throw new Error(JSON.stringify(r.body)); const n = r.body.data.number; await c.post(`/api/store/orders/${n}/pay`).set('x-order-token', r.body.data.token).expect(200); return { number: n as string, token: r.body.data.token as string }; }
export const order = async (number: string): Promise<any> => Order.findOne({ number }).lean();
export const stock = async (id: string): Promise<any> => { const v: any = await Variant.findById(id).lean(); return { onHand: v.onHand, reserved: v.reserved }; };
/** Walks an order from placed to delivered through the real admin routes. */
export async function deliver(a: Client, number: string) { const o = await order(number), id = String(o._id), go = (status: string) => a.post(`/api/admin/orders/${id}/status`).send({ status }).expect(200); const steps = ['confirmed', 'processing', 'packed']; for (const s of steps.slice(o.status === 'placed' ? 0 : o.status === 'confirmed' ? 1 : 2)) await go(s); await a.post(`/api/admin/orders/${id}/shipments`).send({ courier: 'Blue Dart', awb: `AWB${id.slice(-6)}` }).expect(201); await go('shipped'); await go('delivered'); return id; }
export const mailTo = (to: string, event: string) => testOutbox.filter((m) => m.to === to && m.event === event);
export { drainJobs, testOutbox };
