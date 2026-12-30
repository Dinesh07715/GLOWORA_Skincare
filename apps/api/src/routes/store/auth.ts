import { Router } from 'express';
import { z } from 'zod';
import { Customer, Session, SupportTicket } from '../../models/index.js';
import { api } from '../../lib/http.js';
import { AppError, badRequest } from '../../lib/errors.js';
import { env } from '../../config/env.js';
import { hashPassword, randomCode, randomOtp, randomToken, safeEqual, verifyPassword } from '../../lib/crypto.js';
import { zEmail, zPassword, zPhone, zReq } from '../../lib/util.js';
import { limit } from '../../middleware/index.js';
import { checkLogin, closeAll, closeSession, cookieOpts, issueToken, openSession, useOtp, useToken } from '../../services/auth.js';
import { mergeGuestCart } from '../../services/cart.js';
import { getSettings } from '../../services/settings.js';
import { notify } from '../../services/notifications.js';
import { nextSeq } from '../../services/audit.js';

export const authRouter = Router();
const r = api(authRouter, 'Customer sign-in', '/api/store/auth', { auth: 'none' });
export const me = (c: any) => c && { id: c._id, name: c.name, email: c.email, phone: c.phone ?? '', emailVerified: !!c.emailVerifiedAt, phoneVerified: !!c.phoneVerifiedAt, consent: c.consent, referralCode: c.referralCode, status: c.status, createdAt: c.createdAt };
const sendVerify = async (c: any) => { const t = await issueToken('verify_email', c._id, 24 * 60); await notify({ event: 'verify_email', to: { email: c.email }, customer: c._id, vars: { name: c.name, link: `${env.STORE_URL}/verify-email?token=${t}` } }); };
const tight = limit(10, 15, 'auth');

r('post', '/register', { summary: 'Create a customer account', status: 201, use: [tight], body: z.object({ name: zReq(80), email: zEmail, phone: zPhone.optional().or(z.literal('').transform(() => undefined)), password: zPassword, referralCode: z.string().trim().toUpperCase().max(12).optional(), marketing: z.boolean().default(false) }) }, async ({ req, res, body }) => {
  if (await Customer.exists({ email: body.email })) throw new AppError(409, 'email_in_use', 'An account with this email already exists. Sign in or reset your password', { email: 'Already registered' });
  const s = await getSettings();
  const ref = body.referralCode && s.wallet.referralEnabled ? await Customer.findOne({ referralCode: body.referralCode, status: 'active' }) : null;
  const c = await Customer.create({ name: body.name, email: body.email, phone: body.phone, passwordHash: await hashPassword(body.password), referralCode: randomCode(), referredBy: ref?._id, consent: { email: body.marketing, sms: body.marketing, whatsapp: false, analytics: false, updatedAt: new Date() } });
  await sendVerify(c); await notify({ event: 'welcome', to: c, customer: c._id, key: `welcome:${c._id}`, vars: { name: c.name } });
  if (s.customers.requireEmailVerification) return { customer: null, verifyEmail: true };
  await openSession(req, res, 'customer', c._id); await mergeGuestCart(req, res, c._id); return { customer: me(c) };
});
r('post', '/login', { summary: 'Sign in', use: [tight], body: z.object({ email: zEmail, password: z.string().min(1).max(200) }) }, async ({ req, res, body }) => {
  const c = await checkLogin(req, 'customer', body.email, body.password);
  if ((await getSettings()).customers.requireEmailVerification && !c.emailVerifiedAt) { await sendVerify(c); throw new AppError(403, 'email_not_verified', 'Please confirm your email first. We have sent you a new link'); }
  if (c.status === 'deletion_requested') await Customer.updateOne({ _id: c._id }, { $set: { status: 'active' }, $unset: { deletionRequestedAt: 1 } });
  await openSession(req, res, 'customer', c._id); await mergeGuestCart(req, res, c._id); return { customer: me(c) };
});
r('post', '/logout', { summary: 'Sign out' }, async ({ req, res }) => { await closeSession(req, res, 'customer'); });
r('get', '/me', { summary: 'The signed-in customer, or null' }, ({ req }) => ({ customer: me(req.customer) ?? null }));
r('post', '/forgot-password', { summary: 'Email a password reset link', use: [limit(5, 15, 'forgot')], body: z.object({ email: zEmail }) }, async ({ body }) => {
  const c = await Customer.findOne({ email: body.email, status: { $in: ['active', 'deletion_requested'] } });
  if (c) { const t = await issueToken('reset_password', c._id, 60); await notify({ event: 'reset_password', to: { email: c.email }, customer: c._id, vars: { name: c.name, link: `${env.STORE_URL}/reset-password?token=${t}` } }); }
  return { message: 'If an account uses this email, a reset link is on its way' };
});
r('post', '/reset-password', { summary: 'Set a new password with a reset link', use: [tight], body: z.object({ token: z.string().min(10).max(200), password: zPassword }) }, async ({ body }) => {
  const t = await useToken('reset_password', body.token);
  await Customer.updateOne({ _id: t.user }, { $set: { passwordHash: await hashPassword(body.password), emailVerifiedAt: new Date(), failedLogins: 0 }, $unset: { lockedUntil: 1 } }); await closeAll('customer', t.user);
});
r('post', '/verify-email', { summary: 'Confirm an email address', use: [tight], body: z.object({ token: z.string().min(10).max(200) }) }, async ({ body }) => { const t = await useToken('verify_email', body.token); await Customer.updateOne({ _id: t.user }, { $set: { emailVerifiedAt: new Date() } }); });
r('post', '/resend-verification', { summary: 'Send the email confirmation link again', auth: 'customer', use: [limit(3, 15, 'resend')] }, async ({ customer }) => { if (customer.emailVerifiedAt) throw badRequest('Your email is already confirmed'); await sendVerify(customer); });
r('post', '/phone/send-otp', { summary: 'Text a one-time code to a phone number', auth: 'customer', use: [limit(3, 15, 'otp')], body: z.object({ phone: zPhone }) }, async ({ customer, body }) => {
  if (!(await getSettings()).customers.phoneOtp) throw badRequest('Phone verification is not switched on');
  const code = await issueToken('phone_otp', customer._id, 10, randomOtp(), body.phone); await notify({ event: 'phone_otp', to: { phone: body.phone }, customer: customer._id, channels: ['sms'], vars: { otp: code } });
});
r('post', '/phone/verify', { summary: 'Confirm the one-time code', auth: 'customer', use: [tight], body: z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') }) }, async ({ customer, body }) => { const t = await useOtp('phone_otp', customer._id, body.code); customer.phone = t.target!; customer.phoneVerifiedAt = new Date(); await customer.save(); return { customer: me(customer) }; });

r('put', '/profile', { summary: 'Update profile', auth: 'customer', body: z.object({ name: zReq(80), phone: zPhone.or(z.literal('')) }) }, async ({ customer, body }) => { if (body.phone !== (customer.phone ?? '')) customer.phoneVerifiedAt = undefined; customer.name = body.name; customer.phone = body.phone || undefined; await customer.save(); return { customer: me(customer) }; });
r('put', '/consent', { summary: 'Update communication preferences', auth: 'customer', body: z.object({ email: z.boolean(), sms: z.boolean(), whatsapp: z.boolean(), analytics: z.boolean() }) }, async ({ customer, body }) => { customer.consent = { ...body, updatedAt: new Date() }; await customer.save(); return { customer: me(customer) }; });
r('post', '/change-password', { summary: 'Change password', auth: 'customer', use: [tight], body: z.object({ current: z.string().max(200).default(''), password: zPassword }) }, async ({ req, customer, body }) => {
  const c = await Customer.findById(customer._id).select('+passwordHash');
  if (c!.passwordHash && !(await verifyPassword(body.current, c!.passwordHash))) throw badRequest('Your current password is not correct', 'wrong_password', { current: 'Not correct' });
  c!.passwordHash = await hashPassword(body.password); await c!.save(); await closeAll('customer', c!._id, req.sessionId);
});
r('post', '/request-deletion', { summary: 'Ask for the account to be deleted', auth: 'customer', body: z.object({ reason: z.string().max(500).default('') }) }, async ({ req, res, customer, body }) => {
  customer.status = 'deletion_requested'; customer.deletionRequestedAt = new Date(); await customer.save();
  await SupportTicket.create({ number: `ST${String(await nextSeq('ticket')).padStart(6, '0')}`, type: 'other', customer: customer._id, name: customer.name, email: customer.email, phone: customer.phone, subject: 'Account deletion request', message: body.reason || 'No reason given' });
  await Session.deleteMany({ kind: 'customer', user: customer._id }); await closeSession(req, res, 'customer');
});

const googleOn = async () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && (await getSettings()).customers.googleLogin);
const redirectUri = () => `${env.STORE_URL}/api/store/auth/google/callback`;
r('get', '/google', { summary: 'Start Google sign-in' }, async ({ res }) => {
  if (!(await googleOn())) return void res.redirect(`${env.STORE_URL}/login?error=google`);
  const state = randomToken(16); res.cookie('gw_oauth', state, cookieOpts(10 * 60_000));
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: 'code', scope: 'openid email profile', state }));
});
r('get', '/google/callback', { summary: 'Finish Google sign-in', use: [tight] }, async ({ req, res }) => {
  const fail = () => res.redirect(`${env.STORE_URL}/login?error=google`), state = String(req.query.state ?? ''), saved = String(req.cookies?.gw_oauth ?? '');
  res.clearCookie('gw_oauth', { path: '/' }); if (!(await googleOn()) || !saved || !safeEqual(state, saved) || !req.query.code) return void fail();
  const t: any = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: String(req.query.code), client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(), grant_type: 'authorization_code' }), signal: AbortSignal.timeout(15_000) }).then((x) => x.json()).catch(() => null);
  if (!t?.id_token) return void fail();
  // The token came straight from Google over TLS in exchange for our secret, so its claims can be read without a signature check.
  const p = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString()); if (p.aud !== env.GOOGLE_CLIENT_ID || !p.email || !p.email_verified) return void fail();
  const email = p.email.toLowerCase(); let c = await Customer.findOne({ $or: [{ googleId: p.sub }, { email }] }).select('+googleId +passwordHash');
  if (c && ['disabled', 'deleted'].includes(c.status)) return void fail();
  if (!c) c = await Customer.create({ name: p.name ?? email.split('@')[0], email, googleId: p.sub, emailVerifiedAt: new Date(), referralCode: randomCode() });
  else if (!c.googleId) {
    // Someone may have registered this address without owning it. Google proves ownership now, so any earlier password and sessions end.
    if (!c.emailVerifiedAt) { c.passwordHash = undefined; await closeAll('customer', c._id); }
    c.googleId = p.sub; c.emailVerifiedAt ??= new Date(); await c.save();
  }
  await openSession(req, res, 'customer', c._id); await mergeGuestCart(req, res, c._id); res.redirect(`${env.STORE_URL}/account`);
});
