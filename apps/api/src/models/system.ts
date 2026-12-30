import { model, Schema } from 'mongoose';
import { mk, ref } from './base.js';

const setting = mk({ key: { type: String, required: true }, value: Schema.Types.Mixed });
setting.index({ key: 1 }, { unique: true });
export const Setting = model<any>('Setting', setting);
const seq = new Schema({ _id: String, value: { type: Number, default: 0 } }, { autoIndex: false });
export const Sequence = model<any>('Sequence', seq);

const audit = mk({ actor: Schema.Types.ObjectId, actorName: String, action: { type: String, required: true }, resource: String, resourceId: String, summary: String, before: Schema.Types.Mixed, after: Schema.Types.Mixed, ip: String });
audit.index({ createdAt: -1 });
audit.index({ resource: 1, resourceId: 1 });
audit.index({ actor: 1, createdAt: -1 });
export const AuditLog = model<any>('AuditLog', audit);

const job = mk({ type: { type: String, required: true }, payload: Schema.Types.Mixed, status: { type: String, enum: ['queued', 'running', 'done', 'failed'], default: 'queued' }, runAt: { type: Date, default: Date.now }, attempts: { type: Number, default: 0 }, maxAttempts: { type: Number, default: 5 }, lockedUntil: Date, key: String, error: String, finishedAt: Date });
job.index({ status: 1, runAt: 1 });
job.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
job.index({ finishedAt: 1 }, { expireAfterSeconds: 14 * 86400 });
export const Job = model<any>('Job', job);

const template = mk({ event: { type: String, required: true }, channel: { type: String, enum: ['email', 'sms', 'whatsapp'], required: true }, name: String, subject: String, body: { type: String, default: '' }, providerTemplateId: String, enabled: { type: Boolean, default: true }, sensitive: { type: Boolean, default: false }, audience: { type: String, enum: ['customer', 'admin'], default: 'customer' } });
template.index({ event: 1, channel: 1 }, { unique: true });
export const NotificationTemplate = model<any>('NotificationTemplate', template);

const notification = mk({ event: String, channel: String, kind: { type: String, enum: ['transactional', 'marketing'], default: 'transactional' }, to: String, customer: ref('Customer'), order: ref('Order'), campaign: ref('Campaign'), subject: String, body: { type: String, select: false }, variables: { type: Schema.Types.Mixed, select: false }, providerTemplateId: String, sensitive: Boolean, status: { type: String, enum: ['queued', 'sent', 'delivered', 'failed', 'not_configured', 'suppressed'], default: 'queued' }, attempts: { type: Number, default: 0 }, provider: String, providerId: String, error: String, sentAt: Date, key: String });
notification.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
notification.index({ status: 1, createdAt: -1 });
notification.index({ createdAt: -1 });
notification.index({ campaign: 1, status: 1 });
export const Notification = model<any>('Notification', notification);

const inbox = mk({ type: String, title: String, message: String, link: String, level: { type: String, default: 'info' }, permission: String, readBy: [Schema.Types.ObjectId], key: String });
inbox.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 });
inbox.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
export const AdminAlert = model<any>('AdminAlert', inbox);

const segment = mk({ name: { type: String, required: true }, description: { type: String, default: '' }, rules: { minOrders: Number, maxOrders: Number, minSpent: Number, maxSpent: Number, registeredWithinDays: Number, inactiveDays: Number, states: [String], tags: [String] } });
export const Segment = model<any>('Segment', segment);

const campaign = mk({ name: { type: String, required: true }, channel: { type: String, enum: ['email', 'sms', 'whatsapp'], required: true }, audience: { type: String, enum: ['all_customers', 'segment', 'newsletter', 'abandoned_cart'], default: 'all_customers' }, segment: ref('Segment'), subject: String, body: { type: String, default: '' }, providerTemplateId: String, link: String, status: { type: String, enum: ['draft', 'scheduled', 'sending', 'sent', 'cancelled'], default: 'draft' }, scheduledAt: Date, startedAt: Date, finishedAt: Date, recipients: { type: Number, default: 0 }, clicks: { type: Number, default: 0 }, by: String });
campaign.index({ status: 1, scheduledAt: 1 });
export const Campaign = model<any>('Campaign', campaign);
