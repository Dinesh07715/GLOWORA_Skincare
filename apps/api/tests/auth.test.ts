import { describe, expect, it } from 'vitest';
import request from 'supertest';
import otplib from 'otplib';
import { AdminUser, AuthToken, AuditLog, Customer, Notification, Role } from '../src/models/index.js';
import { add, app, client, drainJobs, H, mailTo, PASS, product, set, shopper, staff, useDb } from './helpers.js';
useDb('auth');
const tokenIn = (html: string) => decodeURIComponent(html.match(/token=([\w-]+)/)![1]!);

describe('customer accounts', () => {
  it('registers, confirms email, signs out and in', async () => {
    const c = await shopper('asha@test.dev'); await drainJobs(); const m = mailTo('asha@test.dev', 'verify_email'); expect(m).toHaveLength(1);
    await c.post('/api/store/auth/verify-email').send({ token: tokenIn(m[0]!.body) }).expect(200); expect((await c.get('/api/store/auth/me')).body.data.customer.emailVerified).toBe(true);
    await c.post('/api/store/auth/verify-email').send({ token: tokenIn(m[0]!.body) }).expect(400);
    await c.post('/api/store/auth/logout').expect(200); expect((await c.get('/api/store/auth/me')).body.data.customer).toBeNull(); await c.get('/api/store/orders').expect(401);
    await c.post('/api/store/auth/login').send({ email: 'ASHA@test.dev', password: PASS }).expect(200); await c.get('/api/store/orders').expect(200);
    const log: any = await Notification.findOne({ event: 'verify_email' }).select('+body').lean(); expect(log.body).toBeUndefined();
  });
  it('rejects weak passwords and used emails', async () => { const c = client(); await c.post('/api/store/auth/register').send({ name: 'X', email: 'x@test.dev', password: 'short' }).expect(422); await c.post('/api/store/auth/register').send({ name: 'X', email: 'asha@test.dev', password: PASS }).expect(409); });
  it('resets a password once and ends old sessions', async () => {
    const c = await shopper('reset@test.dev'); await client().post('/api/store/auth/forgot-password').send({ email: 'reset@test.dev' }).expect(200); await drainJobs();
    const token = tokenIn(mailTo('reset@test.dev', 'reset_password')[0]!.body); expect((await AuthToken.find().lean()).some((t: any) => t.tokenHash === token)).toBe(false);
    await client().post('/api/store/auth/reset-password').send({ token, password: 'NewPassw0rd' }).expect(200); await client().post('/api/store/auth/reset-password').send({ token, password: 'NewPassw0rd2' }).expect(400);
    await c.get('/api/store/orders').expect(401); await client().post('/api/store/auth/login').send({ email: 'reset@test.dev', password: PASS }).expect(401); await client().post('/api/store/auth/login').send({ email: 'reset@test.dev', password: 'NewPassw0rd' }).expect(200);
  });
  it('gives the same answer for unknown emails', async () => { const a = await client().post('/api/store/auth/forgot-password').send({ email: 'nobody@test.dev' }), b = await client().post('/api/store/auth/forgot-password').send({ email: 'asha@test.dev' }); expect(a.body).toEqual(b.body); });
  it('locks after five wrong passwords', async () => { await shopper('lock@test.dev'); for (let i = 0; i < 5; i++) await client().post('/api/store/auth/login').send({ email: 'lock@test.dev', password: 'wrong' }).expect(401); await client().post('/api/store/auth/login').send({ email: 'lock@test.dev', password: PASS }).expect(429); });
  it('verifies a phone with a one-time code and limits guesses', async () => { await set('customers', { phoneOtp: true }); const c = await shopper('otp@test.dev'); await c.post('/api/store/auth/phone/send-otp').send({ phone: '9811111111' }).expect(200); await drainJobs(); const code = mailTo('9811111111', 'phone_otp')[0]!.body.match(/\d{6}/)![0]!, bad = code === '000000' ? '000001' : '000000'; await c.post('/api/store/auth/phone/verify').send({ code: bad }).expect(400); const r = await c.post('/api/store/auth/phone/verify').send({ code }).expect(200); expect(r.body.data.customer.phoneVerified).toBe(true); await c.post('/api/store/auth/phone/send-otp').send({ phone: '9811111112' }); await drainJobs(); const code2 = mailTo('9811111112', 'phone_otp')[0]!.body.match(/\d{6}/)![0]!; for (let i = 0; i < 5; i++) await c.post('/api/store/auth/phone/verify').send({ code: code2 === '000000' ? '000001' : '000000' }); await c.post('/api/store/auth/phone/verify').send({ code: code2 }).expect(400); });
  it('keeps customers away from each other and from admin', async () => { const a = await shopper(), b = await shopper(); const r = await a.post('/api/store/addresses').send({ name: 'A', phone: '9876543210', line1: 'x', city: 'Pune', state: 'Maharashtra', pincode: '411001' }).expect(201); await b.put(`/api/store/addresses/${r.body.data._id}`).send({ name: 'B', phone: '9876543210', line1: 'x', city: 'Pune', state: 'Maharashtra', pincode: '411001' }).expect(404); await b.delete(`/api/store/addresses/${r.body.data._id}`).expect(404); await a.get('/api/admin/orders').expect(401); await a.get('/api/admin/dashboard').expect(401); });
  it('merges the guest bag at sign-in without doubling it', async () => { const adm = await staff(), p = await product(adm), v = p.variants[0]._id; const u = await shopper('merge@test.dev'); await add(u, v, 2); const g = client(); await add(g, v, 3); await g.post('/api/store/auth/login').send({ email: 'merge@test.dev', password: PASS }).expect(200); expect((await g.get('/api/store/cart')).body.data.count).toBe(3); });
  it('handles a deletion request', async () => { const c = await shopper('bye@test.dev'); await c.post('/api/store/auth/request-deletion').send({}).expect(200); await c.get('/api/store/addresses').expect(401); expect((await Customer.findOne({ email: 'bye@test.dev' }))!.status).toBe('deletion_requested'); });
});
describe('request protection', () => {
  it('refuses writes from other sites', async () => { await request(app).post('/api/store/newsletter').send({ email: 'a@b.co' }).expect(403); await request(app).post('/api/store/newsletter').set(H).set('Origin', 'https://evil.test').send({ email: 'a@b.co' }).expect(403); });
  it('treats operators in JSON as bad input', async () => { await client().post('/api/store/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } }).expect(422); await client().get('/api/store/products?category[$ne]=x').expect(200); });
  it('hides internals', async () => { const r = await client().get('/api/nope').expect(404); expect(r.body.error.message).toBe('Page not found'); expect(r.headers['x-powered-by']).toBeUndefined(); });
});
describe('staff', () => {
  it('enforces permissions on the server for every role', async () => {
    const inv = await staff('inventory_manager'), sup = await staff('support'), fin = await staff('finance_manager'), pm = await staff('product_manager');
    await inv.get('/api/admin/inventory').expect(200); await inv.get('/api/admin/orders').expect(403); await inv.get('/api/admin/customers').expect(403); await inv.post('/api/admin/products').send({}).expect(403);
    await sup.get('/api/admin/orders').expect(200); await sup.get('/api/admin/customers/export').expect(403); await sup.post('/api/admin/wallet/adjust').send({}).expect(403); await sup.get('/api/admin/staff').expect(403);
    await fin.get('/api/admin/payments').expect(200); await fin.post('/api/admin/promotions').send({}).expect(403); await pm.put('/api/admin/settings/store').send({}).expect(403); expect(Object.keys((await pm.get('/api/admin/settings')).body.data)).toEqual([]);
  });
  it('covers every admin route with a sign-in check', async () => { const { apiDocs } = await import('../src/lib/http.js'); const routes = apiDocs.filter((d) => d.path.startsWith('/api/admin') && !d.path.startsWith('/api/admin/auth/')); expect(routes.length).toBeGreaterThan(150); for (const d of routes) { expect(d.auth, d.path).toBe('admin'); const r: any = await (request(app) as any)[d.method.toLowerCase()](d.path.replace(/:\w+/g, '0'.repeat(24))).set(H); expect(r.status, `${d.method} ${d.path}`).toBe(401); } });
  it('cannot hand out more access than it has', async () => {
    const owner = await staff(), role = await owner.post('/api/admin/roles').send({ name: 'People lead', permissions: ['staff:write'] }).expect(201); expect(role.body.data.permissions).toContain('staff:read');
    const lead = await staff(role.body.data.key, 'lead@test.dev'), sup: any = await Role.findOne({ key: 'super_admin' }); await lead.post('/api/admin/staff').send({ name: 'Evil', email: 'evil@test.dev', role: String(sup._id) }).expect(403); await lead.post('/api/admin/roles').send({ name: 'x', permissions: ['settings:write'] }).expect(403);
    const boss: any = await AdminUser.findOne({ email: 'super_admin@test.dev' }); await lead.put(`/api/admin/staff/${boss._id}`).send({ name: 'x', role: role.body.data._id, status: 'disabled' }).expect(403); await owner.put(`/api/admin/staff/${boss._id}`).send({ name: 'x', role: role.body.data._id, status: 'active' }).expect(400);
  });
  it('invites staff, switches them off and ends their sessions', async () => { const owner = await staff(), role: any = await Role.findOne({ key: 'support' }); const r = await owner.post('/api/admin/staff').send({ name: 'Nia', email: 'nia@test.dev', role: String(role._id) }).expect(201); await drainJobs(); const token = tokenIn(mailTo('nia@test.dev', 'staff_account')[0]!.body); await client().post('/api/admin/auth/reset-password').send({ token, password: PASS }).expect(200); const nia = client(); await nia.post('/api/admin/auth/login').send({ email: 'nia@test.dev', password: PASS }).expect(200); await nia.get('/api/admin/orders').expect(200); await owner.put(`/api/admin/staff/${r.body.data.id}`).send({ name: 'Nia', role: String(role._id), status: 'disabled' }).expect(200); await nia.get('/api/admin/orders').expect(401); await nia.post('/api/admin/auth/login').send({ email: 'nia@test.dev', password: PASS }).expect(403); expect(await AuditLog.countDocuments({ resource: 'staff', action: 'update' })).toBeGreaterThan(0); });
  it('asks for a second step when it is on', async () => {
    const c = await staff('store_manager', 'mfa@test.dev'), s = (await c.post('/api/admin/auth/2fa/setup').expect(200)).body.data.secret, codes = (await c.post('/api/admin/auth/2fa/enable').send({ code: otplib.authenticator.generate(s) }).expect(200)).body.data.recoveryCodes;
    const d = client(); expect((await d.post('/api/admin/auth/login').send({ email: 'mfa@test.dev', password: PASS })).body.data).toEqual({ mfa: true }); await d.get('/api/admin/orders').expect(401); await d.post('/api/admin/auth/login/verify').send({ code: '000000' }).expect(400);
    const code = otplib.authenticator.generate(s); await d.post('/api/admin/auth/login/verify').send({ code }).expect(200); await d.get('/api/admin/orders').expect(200);
    const e = client(); await e.post('/api/admin/auth/login').send({ email: 'mfa@test.dev', password: PASS }); await e.post('/api/admin/auth/login/verify').send({ code }).expect(400); await e.post('/api/admin/auth/login/verify').send({ code: codes[0] }).expect(200); const f = client(); await f.post('/api/admin/auth/login').send({ email: 'mfa@test.dev', password: PASS }); await f.post('/api/admin/auth/login/verify').send({ code: codes[0] }).expect(400);
  });
});
