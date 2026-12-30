import { Campaign, Cart, Customer, Newsletter, Notification, Product, Variant } from '../models/index.js';
import { env } from '../config/env.js';
import { hashToken } from '../lib/crypto.js';
import { formatINR } from '../lib/money.js';
import { conflict } from '../lib/errors.js';
import { effectivePrice } from './catalog.js';
import { getSettings } from './settings.js';
import { notify, queueMessage, renderTemplate, type Channel } from './notifications.js';
import { segmentFilter } from './segments.js';
import { onJob, enqueue } from './jobs.js';

export const unsubscribeToken = (email: string) => hashToken('unsubscribe:' + email).slice(0, 32);
export const unsubscribeLink = (email: string) => `${env.STORE_URL}/unsubscribe?email=${encodeURIComponent(email)}&token=${unsubscribeToken(email)}`;
const abandonedFilter = async () => { const s = await getSettings(); return { 'items.0': { $exists: true }, lastActivityAt: { $lte: new Date(Date.now() - s.notifications.abandonedAfterHours * 3600_000), $gte: new Date(Date.now() - 14 * 86400_000) }, customer: { $ne: null } }; };

/** Marketing goes only to people who opted in on that channel. */
export async function audienceFilter(c: any): Promise<any> {
  const base: any = { status: 'active', [`consent.${c.channel}`]: true, ...(c.channel === 'email' ? {} : { phone: { $gt: '' } }) };
  if (c.audience === 'segment') return { $and: [base, await segmentFilter(c.segment)] };
  if (c.audience === 'abandoned_cart') return { ...base, _id: { $in: await Cart.distinct('customer', await abandonedFilter()) } };
  return base;
}
export async function audienceSize(c: any) { return c.audience === 'newsletter' ? (c.channel === 'email' ? Newsletter.countDocuments({ status: 'subscribed' }) : 0) : Customer.countDocuments(await audienceFilter(c)); }

export async function launchCampaign(id: unknown, from: string[] = ['draft', 'scheduled']) {
  const c = await Campaign.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: { status: 'sending', startedAt: new Date() } }, { returnDocument: 'after' });
  if (!c) throw conflict('This campaign was already sent or cancelled'); await enqueue('send_campaign', { campaign: c._id }, { key: `campaign:${c._id}` }); return c;
}
onJob('send_campaign', async ({ campaign }) => {
  const c: any = await Campaign.findById(campaign); if (!c || c.status !== 'sending') return;
  const s = await getSettings(); let n = 0;
  const send = async (r: { email?: string; phone?: string; name?: string; _id?: unknown }) => {
    const to = c.channel === 'email' ? r.email : r.phone; if (!to) return;
    const link = `${env.STORE_URL}/r/${c._id}`, vars = { name: r.name?.split(' ')[0] || 'there', store: s.store.name, link };
    const m = renderTemplate(c, vars, c.channel as Channel);
    const button = c.channel === 'email' && c.link ? `<p><a href="${link}" style="display:inline-block;background:${s.appearance.primary};color:#fff;padding:12px 22px;text-decoration:none">Shop now</a></p>` : '';
    await queueMessage({ event: 'campaign', kind: 'marketing', campaign: c._id, channel: c.channel, to, customer: r._id, subject: m.subject, body: m.body + button, variables: { ...vars, ...(c.channel === 'email' ? { _footer: `You receive this because you opted in to offers. <a href="${unsubscribeLink(r.email!)}">Unsubscribe</a>` } : {}) }, providerTemplateId: c.providerTemplateId, key: `campaign:${c._id}:${to}` }); n++;
  };
  if (c.audience === 'newsletter') { for await (const x of Newsletter.find({ status: 'subscribed' }).lean().cursor()) await send(x as any); }
  else for await (const x of Customer.find(await audienceFilter(c)).lean().cursor()) await send(x as any);
  await Campaign.updateOne({ _id: c._id }, { $set: { status: 'sent', finishedAt: new Date(), recipients: n } });
});
export async function launchScheduled() { for (const c of await Campaign.find({ status: 'scheduled', scheduledAt: { $lte: new Date() } }).select('_id')) await launchCampaign(c._id, ['scheduled']).catch(() => {}); }

/** One reminder for each abandoned bag, and only to customers who agreed to marketing email. */
export async function remindAbandonedCarts() {
  const s = await getSettings(); if (!s.notifications.abandonedCart) return 0; let n = 0;
  for (const cart of await Cart.find({ ...(await abandonedFilter()), abandonedNotifiedAt: null }).limit(200)) {
    const c: any = await Customer.findOne({ _id: cart.customer, status: 'active', 'consent.email': true }).lean();
    const got = await Cart.updateOne({ _id: cart._id, abandonedNotifiedAt: null }, { $set: { abandonedNotifiedAt: new Date() } }); if (!c || !got.modifiedCount) continue;
    const vs: any[] = await Variant.find({ _id: { $in: cart.items.map((i: any) => i.variant) } }).lean(), ps: any[] = await Product.find({ _id: { $in: vs.map((v) => v.product) } }).select('name').lean();
    await notify({ event: 'abandoned_cart', to: { email: c.email }, customer: c._id, channels: ['email'], vars: { name: c.name.split(' ')[0], items: vs.map((v) => `${ps.find((p) => String(p._id) === String(v.product))?.name} (${formatINR(effectivePrice(v))})`).join(', '), link: `${env.STORE_URL}/cart`, unsubscribe: unsubscribeLink(c.email) } }); n++;
  }
  return n;
}
export async function campaignStats(ids: unknown[]) {
  const rows = await Notification.aggregate([{ $match: { campaign: { $in: ids } } }, { $group: { _id: { c: '$campaign', s: '$status' }, n: { $sum: 1 } } }]);
  return (id: unknown) => Object.fromEntries(rows.filter((r) => String(r._id.c) === String(id)).map((r) => [r._id.s, r.n]));
}
