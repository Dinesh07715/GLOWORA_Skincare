import type { Request, Response } from 'express';
import { AdminUser, AuthToken, Customer, LoginEvent, Session } from '../models/index.js';
import { hashToken, randomToken, verifyPassword } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { isProd } from '../config/env.js';

export type Kind = 'customer' | 'admin';
export const COOKIE: Record<Kind, string> = { customer: 'gw_session', admin: 'gw_admin_session' };
export const CART_COOKIE = 'gw_cart';
const LIFE: Record<Kind, number> = { customer: 30 * 86400_000, admin: 12 * 3600_000 };
export const cookieOpts = (maxAge: number) => ({ httpOnly: true, secure: isProd, sameSite: 'lax' as const, path: '/', maxAge });

export async function openSession(req: Request, res: Response, kind: Kind, user: unknown, mfaPending = false) {
  const token = randomToken();
  await Session.create({ kind, user, tokenHash: hashToken(token), mfaPending, ip: req.ip, userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300), lastSeenAt: new Date(), expiresAt: new Date(Date.now() + (mfaPending ? 10 * 60_000 : LIFE[kind])) });
  res.cookie(COOKIE[kind], token, cookieOpts(LIFE[kind]));
}
export async function closeSession(req: Request, res: Response, kind: Kind) {
  const t = req.cookies?.[COOKIE[kind]]; if (t) await Session.deleteOne({ tokenHash: hashToken(t), kind });
  res.clearCookie(COOKIE[kind], { path: '/' });
}
export const closeAll = (kind: Kind, user: unknown, except?: string) => Session.deleteMany({ kind, user, ...(except ? { _id: { $ne: except } } : {}) });

const MAX_FAILS = 5, LOCK_MS = 15 * 60_000;
/** Checks a password with lock-out. The message is the same whether or not the account exists. */
export async function checkLogin(req: Request, kind: Kind, email: string, password: string): Promise<any> {
  const M: any = kind === 'admin' ? AdminUser : Customer;
  const u = await M.findOne({ email }).select('+passwordHash');
  const log = (success: boolean, reason?: string) => LoginEvent.create({ kind, user: u?._id, email, success, reason, ip: req.ip, userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) });
  const wrong = new AppError(401, 'invalid_credentials', 'The email or password is not correct');
  if (u?.lockedUntil && u.lockedUntil > new Date()) { await verifyPassword(password, null); await log(false, 'locked'); throw new AppError(429, 'account_locked', 'Too many failed attempts. Try again in 15 minutes or reset your password'); }
  if (!(await verifyPassword(password, u?.passwordHash))) {
    if (u) { const n = await M.findOneAndUpdate({ _id: u._id }, { $inc: { failedLogins: 1 } }, { returnDocument: 'after' }); if (n.failedLogins >= MAX_FAILS) await M.updateOne({ _id: u._id }, { $set: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } }); }
    await log(false, 'wrong_password'); throw wrong;
  }
  if (kind === 'admin' ? u.status !== 'active' : ['disabled', 'deleted'].includes(u.status)) { await log(false, 'disabled'); throw new AppError(403, 'account_disabled', 'This account is not active. Please contact support'); }
  await M.updateOne({ _id: u._id }, { $set: { failedLogins: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } }); await log(true);
  return u;
}

/** One live token per purpose and user. Only its keyed hash is stored. */
export async function issueToken(purpose: string, user: unknown, minutes: number, token = randomToken(), target?: string) {
  await AuthToken.deleteMany({ purpose, user });
  await AuthToken.create({ purpose, user, target, tokenHash: hashToken(`${purpose}:${token}`), expiresAt: new Date(Date.now() + minutes * 60_000) });
  return token;
}
export async function useToken(purpose: string, token: string) {
  const t = await AuthToken.findOneAndDelete({ purpose, tokenHash: hashToken(`${purpose}:${token}`), expiresAt: { $gt: new Date() } });
  if (!t) throw new AppError(400, 'invalid_token', 'This link is not valid or has expired. Please request a new one');
  return t;
}
export async function useOtp(purpose: string, user: any, code: string) {
  // The attempt is counted before the code is compared, so parallel guesses cannot get around the limit.
  const t = await AuthToken.findOneAndUpdate({ purpose, user, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
  if (!t || t.tokenHash !== hashToken(`${purpose}:${code}`)) throw new AppError(400, 'invalid_code', 'That code is not correct or has expired');
  await AuthToken.deleteOne({ _id: t._id }); return t;
}
