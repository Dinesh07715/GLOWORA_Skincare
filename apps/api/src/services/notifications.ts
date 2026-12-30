import type { ClientSession } from 'mongoose';
import { AdminAlert, Customer, Notification, NotificationTemplate } from '../models/index.js';
import { env, isProd, isTest } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { escapeHtml } from '../lib/util.js';
import { enqueue, onJob } from './jobs.js';
import { getSettings } from './settings.js';
import { sendEmail, emailConfigured } from '../providers/email.js';
import { sendSms, smsConfigured } from '../providers/sms.js';
import { sendWhatsApp, whatsappConfigured } from '../providers/whatsapp.js';

export type Channel = 'email' | 'sms' | 'whatsapp';
export const channelConfigured = (c: string) => (c === 'email' ? emailConfigured() : c === 'sms' ? smsConfigured() : whatsappConfigured());

const fill = (t: string, vars: Record<string, unknown>, html: boolean) => t.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => { const v = vars[k] === undefined || vars[k] === null ? '' : String(vars[k]); return html ? escapeHtml(v) : v; });

export async function emailLayout(inner: string, footer = '') {
  const s = await getSettings();
  return `<!doctype html><html><body style="margin:0;background:#f5f1ee;font-family:Helvetica,Arial,sans-serif;color:#2b1b20"><table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff"><tr><td style="padding:22px 28px;border-bottom:3px solid ${s.appearance.primary};font-size:22px;font-weight:bold;color:${s.appearance.primary}">${escapeHtml(s.store.name)}</td></tr><tr><td style="padding:28px;font-size:15px;line-height:1.6">${inner}</td></tr><tr><td style="padding:18px 28px;font-size:12px;color:#7a686d;border-top:1px solid #eee4e0">${footer || `${escapeHtml(s.store.legalName || s.store.name)}${s.store.address ? ', ' + escapeHtml(s.store.address) : ''}${s.store.email ? '<br>' + escapeHtml(s.store.email) : ''}`}</td></tr></table></td></tr></table></body></html>`;
}
export const renderTemplate = (t: { subject?: string; body: string }, vars: Record<string, unknown>, channel: Channel) => ({ subject: t.subject ? fill(t.subject, vars, false) : undefined, body: fill(t.body, vars, channel === 'email') });

interface NotifyInput { event: string; to: { email?: string | null; phone?: string | null }; vars?: Record<string, unknown>; customer?: unknown; order?: unknown; key?: string; session?: ClientSession; channels?: Channel[] }
/** Transactional messages. Records one log entry for each enabled channel and queues the send. */
export async function notify(n: NotifyInput) {
  const s = await getSettings();
  const vars = { store: s.store.name, storeUrl: env.STORE_URL, ...n.vars };
  const templates = await NotificationTemplate.find({ event: n.event, enabled: true, audience: 'customer', ...(n.channels ? { channel: { $in: n.channels } } : {}) }).lean();
  let customer: any = null;
  for (const t of templates as any[]) {
    const to = t.channel === 'email' ? n.to.email : n.to.phone;
    if (!to) continue;
    // WhatsApp needs opt-in even for order updates; email and SMS order updates are service messages.
    if (t.channel === 'whatsapp') { customer ??= n.customer ? await Customer.findById(n.customer).lean() : null; if (!customer?.consent?.whatsapp) continue; }
    const r = renderTemplate(t, vars, t.channel);
    await queueMessage({ event: n.event, channel: t.channel, to, subject: r.subject, body: r.body, variables: vars, providerTemplateId: t.providerTemplateId, sensitive: t.sensitive, customer: n.customer, order: n.order, key: n.key ? `${n.key}:${t.channel}` : undefined }, n.session);
  }
}
export async function queueMessage(m: Record<string, any>, session?: ClientSession) {
  if (m.key) {
    const r = await Notification.updateOne({ key: m.key }, { $setOnInsert: { ...m, status: 'queued', attempts: 0 } }, { upsert: true, session });
    if (!r.upsertedId) return;
    await enqueue('send_notification', { id: r.upsertedId }, { session });
  } else {
    const [doc] = await Notification.create([m], { session });
    await enqueue('send_notification', { id: doc._id }, { session });
  }
}

/** Alerts for staff: always in the dashboard, and by email when addresses are set. */
export async function alertStaff(a: { type: string; title: string; message: string; link?: string; level?: 'info' | 'warning' | 'error'; permission?: string; key?: string }, session?: ClientSession) {
  const doc = { ...a, readBy: [] };
  if (a.key) { const r = await AdminAlert.updateOne({ key: a.key }, { $setOnInsert: doc }, { upsert: true, session }); if (!r.upsertedId) return; }
  else await AdminAlert.create([doc], { session });
  const s = await getSettings();
  const t: any = await NotificationTemplate.findOne({ event: `admin_${a.type}`, channel: 'email', enabled: true }).lean();
  if (!t) return;
  const r = renderTemplate(t, { ...a, store: s.store.name, link: a.link ? env.ADMIN_URL + a.link : env.ADMIN_URL }, 'email');
  for (const to of s.notifications.adminEmails) await queueMessage({ event: `admin_${a.type}`, channel: 'email', to, subject: r.subject, body: r.body }, session);
}

/** Messages captured in tests only. */
export const testOutbox: { channel: string; to: string; subject?: string; body: string; event: string }[] = [];

onJob('send_notification', async ({ id }, job) => {
  const n = await Notification.findById(id).select('+body +variables');
  if (!n || !['queued', 'failed'].includes(n.status)) return;
  const wipe = () => { if (n.sensitive) { n.body = undefined; n.variables = undefined; } };
  n.attempts += 1;
  if (n.kind === 'marketing' && n.customer) {
    const c = await Customer.findById(n.customer).lean();
    if (!c || c.status !== 'active' || !(c.consent as any)?.[n.channel]) { n.status = 'suppressed'; n.error = 'Customer has not opted in'; wipe(); await n.save(); return; }
  }
  if (isTest) testOutbox.push({ channel: n.channel, to: n.to, subject: n.subject, body: n.body, event: n.event });
  if (!channelConfigured(n.channel)) {
    if (!isProd && !isTest) logger.info({ to: n.to, subject: n.subject, body: n.body?.replace(/<[^>]+>/g, ' ') }, `[not sent] ${n.channel} is not configured`);
    n.status = 'not_configured'; n.error = `${n.channel} provider is not set up, so this message was not sent`; wipe(); await n.save(); return;
  }
  try {
    const r = n.channel === 'email' ? await sendEmail({ to: n.to, subject: n.subject ?? '', html: await emailLayout(n.body, n.variables?._footer) })
      : n.channel === 'sms' ? await sendSms({ to: n.to, templateId: n.providerTemplateId, variables: n.variables ?? {} })
      : await sendWhatsApp({ to: n.to, templateName: n.providerTemplateId, variables: n.variables ?? {}, body: n.body });
    n.status = 'sent'; n.sentAt = new Date(); n.provider = r.provider; n.providerId = r.id; n.error = undefined; wipe(); await n.save();
  } catch (e: any) {
    n.status = 'failed'; n.error = String(e.message).slice(0, 300);
    if (job.attempts >= job.maxAttempts) wipe();
    await n.save(); throw e;
  }
});
