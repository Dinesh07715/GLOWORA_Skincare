import { Router } from 'express';
import { z } from 'zod';
import otplib from 'otplib';
import QRCode from 'qrcode';
import { AdminUser, AuthToken, LoginEvent, Role, Session } from '../../models/index.js';
import { api, paginate } from '../../lib/http.js';
import { AppError, badRequest, forbidden, notFound, unauthorized } from '../../lib/errors.js';
import { decrypt, encrypt, hashPassword, hashToken, randomCode, randomToken, verifyPassword } from '../../lib/crypto.js';
import { ALL_PERMISSIONS, MODULES, SENSITIVE } from '../../lib/permissions.js';
import { env } from '../../config/env.js';
import { pageQuery, rx, zEmail, zId, zPassword, zReq, zText } from '../../lib/util.js';
import { limit } from '../../middleware/index.js';
import { checkLogin, closeAll, closeSession, COOKIE, issueToken, openSession, useToken } from '../../services/auth.js';
import { queueMessage } from '../../services/notifications.js';
import { audit } from '../../services/audit.js';

const { authenticator } = otplib;
authenticator.options = { window: 1 };
export const adminAuthRouter = Router();
const r = api(adminAuthRouter, 'Staff sign-in', '/api/admin/auth', { auth: 'none' });
const strong = zPassword.pipe(z.string().min(10, 'Use at least 10 characters'));
const tight = limit(10, 15, 'admin-auth');
const view = (a: any, perms?: Set<string>) => ({ id: a._id, name: a.name, email: a.email, role: { name: a.role.name, key: a.role.key }, totpEnabled: a.totpEnabled, mustChangePassword: a.mustChangePassword, permissions: [...(perms ?? new Set<string>(a.role.permissions))] });
const mail = (to: string, subject: string, body: string) => queueMessage({ event: 'staff_account', channel: 'email', to, subject, body, sensitive: true });

r('post', '/login', { summary: 'Staff sign-in, first step', use: [tight], body: z.object({ email: zEmail, password: z.string().min(1).max(200) }) }, async ({ req, res, body }) => {
  const a = await checkLogin(req, 'admin', body.email, body.password); await openSession(req, res, 'admin', a._id, a.totpEnabled);
  if (a.totpEnabled) return { mfa: true }; await a.populate('role'); req.admin = a; await audit(req, { action: 'login', resource: 'staff', id: a._id, summary: 'Signed in' }); return { admin: view(a) };
});
/** Accepts an authenticator code once, or uses up a recovery code. */
async function checkCode(a: any, code: string) {
  const step = Math.floor(Date.now() / 30_000);
  if (/^\d{6}$/.test(code)) {
    const delta = a.totpSecret ? authenticator.checkDelta(code, decrypt(a.totpSecret)) : null; if (delta === null || delta === undefined) return false;
    return !!(await AdminUser.updateOne({ _id: a._id, $or: [{ totpLastStep: null }, { totpLastStep: { $lt: step + delta } }] }, { $set: { totpLastStep: step + delta } })).modifiedCount;
  }
  // The hash must be in the filter: updatedAt changes on every update, so modifiedCount alone would accept any code.
  const h = hashToken('recovery:' + code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
  return !!(await AdminUser.updateOne({ _id: a._id, recoveryHashes: h }, { $pull: { recoveryHashes: h } })).modifiedCount;
}
r('post', '/login/verify', { summary: 'Staff sign-in, second step', use: [tight], body: z.object({ code: z.string().trim().min(6).max(20) }) }, async ({ req, res, body }) => {
  const t = req.cookies?.[COOKIE.admin], s: any = t && (await Session.findOne({ tokenHash: hashToken(String(t)), kind: 'admin', mfaPending: true, expiresAt: { $gt: new Date() } })); if (!s) throw unauthorized('Please sign in again');
  const a: any = await AdminUser.findById(s.user).select('+totpSecret +recoveryHashes').populate('role'); if (!a || a.status !== 'active') throw unauthorized();
  const n = await AuthToken.findOneAndUpdate({ purpose: 'mfa_tries', user: a._id, tokenHash: 'n/a' }, { $inc: { attempts: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 15 * 60_000) } }, { upsert: true, returnDocument: 'after' });
  if (n.attempts > 6) { await s.deleteOne(); throw new AppError(429, 'account_locked', 'Too many wrong codes. Try again in 15 minutes'); }
  if (!(await checkCode(a, body.code))) { await LoginEvent.create({ kind: 'admin', user: a._id, email: a.email, success: false, reason: 'wrong_code', ip: req.ip }); throw badRequest('That code is not correct', 'invalid_code'); }
  await AuthToken.deleteMany({ purpose: 'mfa_tries', user: a._id }); await s.deleteOne(); await openSession(req, res, 'admin', a._id); req.admin = a; await audit(req, { action: 'login', resource: 'staff', id: a._id, summary: 'Signed in with two-step verification' }); return { admin: view(a) };
});
r('post', '/logout', { summary: 'Sign out' }, async ({ req, res }) => { await closeSession(req, res, 'admin'); });
r('get', '/me', { summary: 'The signed-in staff member' }, ({ req }) => ({ admin: req.admin ? view(req.admin, req.permissions) : null }));
r('post', '/forgot-password', { summary: 'Email a password reset link', use: [limit(5, 15, 'admin-forgot')], body: z.object({ email: zEmail }) }, async ({ body }) => { const a = await AdminUser.findOne({ email: body.email, status: 'active' }); if (a) { const t = await issueToken('admin_reset', a._id, 30); await mail(a.email, 'Reset your dashboard password', `<p>Someone asked to reset your dashboard password. The link works for 30 minutes.</p><p><a href="${env.ADMIN_URL}/reset-password?token=${t}">Choose a new password</a></p><p>If this was not you, ignore this email.</p>`); } return { message: 'If a staff account uses this email, a reset link is on its way' }; });
r('post', '/reset-password', { summary: 'Set a new password with a link', use: [tight], body: z.object({ token: z.string().min(10).max(200), password: strong }) }, async ({ body }) => { const t = await useToken('admin_reset', body.token); await AdminUser.updateOne({ _id: t.user }, { $set: { passwordHash: await hashPassword(body.password), failedLogins: 0, mustChangePassword: false }, $unset: { lockedUntil: 1 } }); await closeAll('admin', t.user); });
r('post', '/change-password', { summary: 'Change my password', auth: 'admin', use: [tight], body: z.object({ current: z.string().min(1).max(200), password: strong }) }, async ({ req, admin, body }) => { const a: any = await AdminUser.findById(admin._id).select('+passwordHash'); if (!(await verifyPassword(body.current, a.passwordHash))) throw badRequest('Your current password is not correct', 'wrong_password', { current: 'Not correct' }); a.passwordHash = await hashPassword(body.password); a.mustChangePassword = false; await a.save(); await closeAll('admin', a._id, req.sessionId); await audit(req, { action: 'password_change', resource: 'staff', id: a._id, summary: 'Changed own password' }); });
r('post', '/2fa/setup', { summary: 'Start two-step verification', auth: 'admin' }, async ({ admin }) => { if (admin.totpEnabled) throw badRequest('Two-step verification is already on'); const secret = authenticator.generateSecret(); await AdminUser.updateOne({ _id: admin._id }, { $set: { totpPending: encrypt(secret) } }); return { secret, qr: await QRCode.toDataURL(authenticator.keyuri(admin.email, 'Glowora Admin', secret)) }; });
r('post', '/2fa/enable', { summary: 'Confirm two-step verification', auth: 'admin', use: [tight], body: z.object({ code: z.string().regex(/^\d{6}$/) }) }, async ({ req, admin, body }) => { const a: any = await AdminUser.findById(admin._id).select('+totpPending'); if (!a.totpPending || !authenticator.check(body.code, decrypt(a.totpPending))) throw badRequest('That code is not correct', 'invalid_code'); const codes = Array.from({ length: 8 }, () => randomCode(10)); await AdminUser.updateOne({ _id: a._id }, { $set: { totpSecret: a.totpPending, totpEnabled: true, recoveryHashes: codes.map((c) => hashToken('recovery:' + c)) }, $unset: { totpPending: 1 } }); await audit(req, { action: '2fa_on', resource: 'staff', id: a._id, summary: 'Turned on two-step verification' }); return { recoveryCodes: codes }; });
r('post', '/2fa/disable', { summary: 'Turn off two-step verification', auth: 'admin', use: [tight], body: z.object({ password: z.string().min(1).max(200) }) }, async ({ req, admin, body }) => { const a: any = await AdminUser.findById(admin._id).select('+passwordHash'); if (!(await verifyPassword(body.password, a.passwordHash))) throw badRequest('Your password is not correct', 'wrong_password'); await AdminUser.updateOne({ _id: a._id }, { $set: { totpEnabled: false, recoveryHashes: [] }, $unset: { totpSecret: 1, totpLastStep: 1 } }); await audit(req, { action: '2fa_off', resource: 'staff', id: a._id, summary: 'Turned off two-step verification' }); });
r('get', '/security', { summary: 'My recent sign-ins and open sessions', auth: 'admin' }, async ({ req, admin }) => ({ logins: await LoginEvent.find({ kind: 'admin', user: admin._id }).sort({ createdAt: -1 }).limit(20).lean(), sessions: (await Session.find({ kind: 'admin', user: admin._id, expiresAt: { $gt: new Date() } }).sort({ lastSeenAt: -1 }).lean() as any[]).map((s) => ({ id: s._id, ip: s.ip, userAgent: s.userAgent, lastSeenAt: s.lastSeenAt, current: String(s._id) === req.sessionId })) }));
r('delete', '/sessions/:id', { summary: 'End one of my sessions', auth: 'admin' }, async ({ admin, params }) => { await Session.deleteOne({ _id: params.id, kind: 'admin', user: admin._id }); });

/* ---------- Staff and roles ---------- */
export const staffRouter = Router();
const s = api(staffRouter, 'Staff and roles', '/api/admin', { auth: 'admin' });
/** Nobody can hand out access that they do not have, or change an account that outranks them. */
const within = (perms: string[], mine: Set<string>) => perms.every((p) => mine.has(p));
async function lastSuper(id: any) { const role = await Role.findOne({ key: 'super_admin' }); return !(await AdminUser.exists({ role: role?._id, status: 'active', _id: { $ne: id } })); }
s('get', '/staff', { summary: 'List staff', perm: 'staff:read', query: pageQuery }, async ({ query }) => paginate(AdminUser, query.q ? { $or: [{ name: rx(query.q) }, { email: rx(query.q) }] } : {}, query, { populate: { path: 'role', select: 'name key' }, select: 'name email role status totpEnabled lastLoginAt lockedUntil createdAt' }));
s('post', '/staff', { summary: 'Create a staff account and email an invitation', perm: 'staff:write', status: 201, body: z.object({ name: zReq(80), email: zEmail, role: zId, password: strong.optional().or(z.literal('').transform(() => undefined)) }) }, async ({ req, body }) => {
  const role = await Role.findById(body.role); if (!role) throw notFound('Role'); if (!within(role.permissions, req.permissions!)) throw forbidden('You cannot give a role more access than you have');
  const a = await AdminUser.create({ name: body.name, email: body.email, role: role._id, passwordHash: await hashPassword(body.password ?? randomToken()), mustChangePassword: !!body.password });
  if (!body.password) { const t = await issueToken('admin_reset', a._id, 3 * 24 * 60); await mail(a.email, 'You have been added to the store dashboard', `<p>${body.name}, an account was created for you with the role ${role.name}.</p><p><a href="${env.ADMIN_URL}/reset-password?token=${t}">Set your password</a> (the link works for 3 days)</p>`); }
  await audit(req, { action: 'create', resource: 'staff', id: a._id, summary: `Added ${body.name} as ${role.name}`, after: { name: body.name, email: body.email, role: role.name } }); return { id: a._id };
});
s('put', '/staff/:id', { summary: 'Edit a staff account', perm: 'staff:write', body: z.object({ name: zReq(80), role: zId, status: z.enum(['active', 'disabled']) }) }, async ({ req, admin, params, body }) => {
  const a: any = await AdminUser.findById(params.id).populate('role'), role = await Role.findById(body.role); if (!a || !role) throw notFound('Staff account');
  if (!within(a.role?.permissions ?? [], req.permissions!) || !within(role.permissions, req.permissions!)) throw forbidden('You cannot manage an account with more access than you have');
  if (String(a._id) === String(admin._id) && (body.status !== 'active' || String(a.role._id) !== body.role)) throw badRequest('You cannot change your own role or switch off your own account');
  if (a.role?.key === 'super_admin' && (body.status !== 'active' || role.key !== 'super_admin') && (await lastSuper(a._id))) throw badRequest('The store needs at least one active Super Admin');
  const before = { name: a.name, role: a.role?.name, status: a.status }; a.set({ name: body.name, role: role._id, status: body.status }); await a.save();
  if (body.status !== 'active' || before.role !== role.name) await closeAll('admin', a._id); await audit(req, { action: 'update', resource: 'staff', id: a._id, summary: `Changed ${a.name}`, before, after: { name: body.name, role: role.name, status: body.status } });
});
s('post', '/staff/:id/revoke-sessions', { summary: 'Sign a staff member out everywhere', perm: 'staff:write' }, async ({ req, params }) => { const a: any = await AdminUser.findById(params.id).populate('role'); if (!a) throw notFound('Staff account'); if (!within(a.role?.permissions ?? [], req.permissions!)) throw forbidden(); await closeAll('admin', a._id); await audit(req, { action: 'revoke_sessions', resource: 'staff', id: a._id, summary: `Signed ${a.name} out everywhere` }); });
s('get', '/staff/:id/activity', { summary: 'Sign-ins of a staff member', perm: 'staff:read' }, async ({ params }) => ({ logins: await LoginEvent.find({ kind: 'admin', user: params.id }).sort({ createdAt: -1 }).limit(50).lean() }));
s('get', '/roles', { summary: 'Roles and every permission', perm: 'staff:read' }, async () => { const roles: any[] = await Role.find().sort({ createdAt: 1, _id: 1 }).lean(); const n = await AdminUser.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]); return { roles: roles.map((x) => ({ ...x, staff: n.find((k) => String(k._id) === String(x._id))?.n ?? 0 })), modules: MODULES, sensitive: SENSITIVE }; });
const roleBody = z.object({ name: zReq(60), description: zText(200).default(''), permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])) });
/** "Can change" without "can see" would lock people out of their own screens, so write always brings read. */
const tidy = (p: string[]) => [...new Set(p.flatMap((x) => (x.endsWith(':write') ? [x, x.replace(':write', ':read')] : [x])))];
s('post', '/roles', { summary: 'Create a role', perm: 'staff:write', status: 201, body: roleBody }, async ({ req, body }) => { const permissions = tidy(body.permissions); if (!within(permissions, req.permissions!)) throw forbidden('You cannot give a role more access than you have'); const x = await Role.create({ ...body, permissions, key: `custom_${randomCode(8).toLowerCase()}` }); await audit(req, { action: 'create', resource: 'role', id: x._id, summary: `Created role ${x.name}`, after: x.toObject() }); return x; });
s('put', '/roles/:id', { summary: 'Edit a role', perm: 'staff:write', body: roleBody }, async ({ req, admin, params, body }) => { const x: any = await Role.findById(params.id); if (!x) throw notFound('Role'); if (x.key === 'super_admin') throw badRequest('Super Admin always has full access'); if (String(admin.role._id) === String(x._id)) throw badRequest('You cannot change the role you are using'); const permissions = tidy(body.permissions); if (!within([...x.permissions, ...permissions], req.permissions!)) throw forbidden('You cannot give a role more access than you have'); const before = x.toObject(); x.set({ ...body, permissions }); await x.save(); await audit(req, { action: 'permissions', resource: 'role', id: x._id, summary: `Changed role ${x.name}`, before, after: x.toObject() }); return x; });
s('delete', '/roles/:id', { summary: 'Delete a custom role', perm: 'staff:write' }, async ({ req, params }) => { const x: any = await Role.findById(params.id); if (!x) throw notFound('Role'); if (x.system) throw badRequest('Built-in roles cannot be deleted'); if (await AdminUser.exists({ role: x._id })) throw badRequest('Move the staff who use this role first'); await x.deleteOne(); await audit(req, { action: 'delete', resource: 'role', id: x._id, summary: `Deleted role ${x.name}` }); });
