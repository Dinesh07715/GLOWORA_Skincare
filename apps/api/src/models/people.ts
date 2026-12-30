import { model, type HydratedDocument, type Types } from 'mongoose';
import { address, mk, opts, ref } from './base.js';
import { Schema } from 'mongoose';

export interface Consent { email: boolean; sms: boolean; whatsapp: boolean; analytics: boolean; updatedAt?: Date }
export interface ICustomer {
  _id: Types.ObjectId; name: string; email: string; phone?: string; passwordHash?: string; googleId?: string; emailVerifiedAt?: Date; phoneVerifiedAt?: Date;
  status: 'active' | 'disabled' | 'deletion_requested' | 'deleted'; consent: Consent; referralCode: string; referredBy?: Types.ObjectId; referralRewardedAt?: Date;
  notes: { text: string; by: string; at: Date }[]; tags: string[]; deletionRequestedAt?: Date; lastLoginAt?: Date; failedLogins: number; lockedUntil?: Date;
  orderCount: number; totalSpent: number; walletBalance: number; createdAt: Date; updatedAt: Date;
}
export type CustomerDoc = HydratedDocument<ICustomer>;
const customer = new Schema<ICustomer>({
  name: { type: String, required: true }, email: { type: String, required: true, lowercase: true }, phone: String, passwordHash: { type: String, select: false }, googleId: { type: String, select: false },
  emailVerifiedAt: Date, phoneVerifiedAt: Date,
  status: { type: String, enum: ['active', 'disabled', 'deletion_requested', 'deleted'], default: 'active' },
  consent: { email: { type: Boolean, default: false }, sms: { type: Boolean, default: false }, whatsapp: { type: Boolean, default: false }, analytics: { type: Boolean, default: false }, updatedAt: Date },
  referralCode: { type: String, required: true }, referredBy: ref('Customer'), referralRewardedAt: Date,
  notes: [{ text: String, by: String, at: Date }], tags: [String], deletionRequestedAt: Date, lastLoginAt: Date, failedLogins: { type: Number, default: 0 }, lockedUntil: Date,
  orderCount: { type: Number, default: 0 }, totalSpent: { type: Number, default: 0 }, walletBalance: { type: Number, default: 0, min: 0 },
}, opts);
customer.index({ email: 1 }, { unique: true });
customer.index({ phone: 1 });
customer.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } });
customer.index({ referralCode: 1 }, { unique: true });
customer.index({ createdAt: -1 });
export const Customer = model<ICustomer>('Customer', customer);

const addr = mk({ customer: ref('Customer', { required: true }), ...address, isDefault: { type: Boolean, default: false } });
addr.index({ customer: 1 });
export const Address = model<any>('Address', addr);

export interface IRole { _id: Types.ObjectId; key: string; name: string; description: string; permissions: string[]; system: boolean }
const role = new Schema<IRole>({ key: { type: String, required: true }, name: { type: String, required: true }, description: String, permissions: [String], system: { type: Boolean, default: false } }, opts);
role.index({ key: 1 }, { unique: true });
export const Role = model<IRole>('Role', role);

export interface IAdmin {
  _id: Types.ObjectId; name: string; email: string; passwordHash: string; role: any; status: 'active' | 'disabled'; totpSecret?: string; totpPending?: string; totpEnabled: boolean; totpLastStep?: number;
  recoveryHashes: string[]; failedLogins: number; lockedUntil?: Date; lastLoginAt?: Date; mustChangePassword: boolean; createdAt: Date;
}
export type AdminDoc = HydratedDocument<IAdmin>;
const admin = new Schema<IAdmin>({
  name: { type: String, required: true }, email: { type: String, required: true, lowercase: true }, passwordHash: { type: String, required: true, select: false }, role: ref('Role', { required: true }),
  status: { type: String, enum: ['active', 'disabled'], default: 'active' }, totpSecret: { type: String, select: false }, totpPending: { type: String, select: false }, totpLastStep: { type: Number, select: false }, totpEnabled: { type: Boolean, default: false },
  recoveryHashes: { type: [String], select: false }, failedLogins: { type: Number, default: 0 }, lockedUntil: Date, lastLoginAt: Date, mustChangePassword: { type: Boolean, default: false },
}, opts);
admin.index({ email: 1 }, { unique: true });
export const AdminUser = model<IAdmin>('AdminUser', admin);

const session = mk({ kind: { type: String, enum: ['customer', 'admin'], required: true }, user: { type: Schema.Types.ObjectId, required: true }, tokenHash: { type: String, required: true }, mfaPending: { type: Boolean, default: false }, ip: String, userAgent: String, lastSeenAt: Date, expiresAt: { type: Date, required: true } });
session.index({ tokenHash: 1 }, { unique: true });
session.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
session.index({ kind: 1, user: 1 });
export const Session = model<any>('Session', session);

const loginEvent = mk({ kind: String, user: Schema.Types.ObjectId, email: String, success: Boolean, reason: String, ip: String, userAgent: String });
loginEvent.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 });
loginEvent.index({ kind: 1, user: 1, createdAt: -1 });
export const LoginEvent = model<any>('LoginEvent', loginEvent);

const authToken = mk({ purpose: { type: String, required: true }, user: { type: Schema.Types.ObjectId, required: true }, target: String, tokenHash: { type: String, required: true }, attempts: { type: Number, default: 0 }, expiresAt: { type: Date, required: true } });
authToken.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authToken.index({ purpose: 1, user: 1 });
authToken.index({ tokenHash: 1 });
export const AuthToken = model<any>('AuthToken', authToken);
