import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env, isTest } from '../config/env.js';

const ROUNDS = isTest ? 4 : 12;
export const hashPassword = (p: string) => bcrypt.hash(p, ROUNDS);
/** Always runs a comparison, so that a missing account takes as long as a wrong password. */
const DUMMY = bcrypt.hashSync('no-such-user', ROUNDS);
export const verifyPassword = async (p: string, hash?: string | null) => (await bcrypt.compare(p, hash || DUMMY)) && !!hash;

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const randomCode = (len = 8) => Array.from({ length: len }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
export const randomOtp = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
/** Keyed hash: a leaked database alone cannot be used to brute-force short codes. */
export const hashToken = (t: string) => createHmac('sha256', env.APP_SECRET).update(t).digest('hex');
export const hmacSha256 = (secret: string, body: string | Buffer) => createHmac('sha256', secret).update(body).digest('hex');
export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const key = createHash('sha256').update('enc:' + env.APP_SECRET).digest();
export function encrypt(text: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
export function decrypt(b64: string) {
  const b = Buffer.from(b64, 'base64'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
