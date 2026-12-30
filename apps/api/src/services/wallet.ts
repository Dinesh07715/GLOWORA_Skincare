import type { ClientSession } from 'mongoose';
import { CashbackCampaign, Category, Customer, Order, WalletTransaction } from '../models/index.js';
import { badRequest, conflict } from '../lib/errors.js';
import { tx } from '../db/connect.js';
import { addDays } from '../lib/util.js';
import { formatINR, pct } from '../lib/money.js';
import { enqueue, onJob } from './jobs.js';
import { getSettings } from './settings.js';
import { notify } from './notifications.js';
import { windowLive } from './catalog.js';

interface Entry { customer: any; amount: number; type: string; key: string; note?: string; by?: string; order?: unknown; refund?: unknown; campaign?: unknown; expiresAt?: Date }
/**
 * The ledger is the only way a balance changes: balance and transaction row commit together, and `key` makes each event apply once.
 * Credits keep `remaining`, so spending uses the money that expires soonest first.
 */
export async function postWallet(e: Entry, session: ClientSession) {
  if (!Number.isInteger(e.amount) || e.amount === 0) throw badRequest('Enter an amount');
  const seen = await WalletTransaction.findOne({ key: e.key }).session(session); if (seen) return seen;
  const c = await Customer.findOneAndUpdate({ _id: e.customer, walletBalance: { $gte: e.amount < 0 ? -e.amount : 0 } }, { $inc: { walletBalance: e.amount } }, { returnDocument: 'after', session });
  if (!c) throw conflict('The wallet balance is too low', 'insufficient_wallet');
  if (e.amount < 0) {
    let left = -e.amount;
    // Sorting nulls first would spend non-expiring money first, so expiring credits are read on their own.
    const lots: any[] = [...(await WalletTransaction.find({ customer: e.customer, remaining: { $gt: 0 }, expiresAt: { $ne: null } }).sort({ expiresAt: 1 }).session(session)), ...(await WalletTransaction.find({ customer: e.customer, remaining: { $gt: 0 }, expiresAt: null }).sort({ createdAt: 1 }).session(session))];
    for (const l of lots) { if (!left) break; const n = Math.min(left, l.remaining); l.remaining -= n; left -= n; await l.save({ session }); }
  }
  const [t] = await WalletTransaction.create([{ ...e, by: e.by ?? 'System', balanceAfter: c.walletBalance, remaining: Math.max(0, e.amount) }], { session });
  return t;
}

export async function expireWalletCredits() {
  const lots: any[] = await WalletTransaction.find({ remaining: { $gt: 0 }, expiresAt: { $ne: null, $lte: new Date() } }).select('_id').limit(1000).lean();
  for (const { _id } of lots) await tx(async (s) => {
    const l: any = await WalletTransaction.findById(_id).session(s); if (!l || l.remaining <= 0) return;
    const amount = l.remaining; l.remaining = 0; await l.save({ session: s });
    const c = await Customer.findOneAndUpdate({ _id: l.customer }, { $inc: { walletBalance: -amount } }, { returnDocument: 'after', session: s });
    await WalletTransaction.create([{ customer: l.customer, type: 'expiry', amount: -amount, balanceAfter: c!.walletBalance, note: `Expired credit from ${l.createdAt.toLocaleDateString('en-IN')}`, key: `expiry:${l._id}` }], { session: s });
  });
  return lots.length;
}

/** The best single campaign applies. Cashback is on what was paid for goods, never on the part paid from the wallet. */
export async function cashbackFor(order: any): Promise<{ amount: number; campaign?: any }> {
  const s = await getSettings();
  if (!s.wallet.enabled || !order.customer) return { amount: 0 };
  const at = order.placedAt ?? new Date(), campaigns: any[] = await CashbackCampaign.find({ active: true, ...windowLive(at) }).lean();
  let best: { amount: number; campaign?: any } = { amount: 0 };
  for (const c of campaigns) {
    if (c.prepaidOnly && order.paymentMethod === 'cod') continue;
    if (c.firstOrderOnly && (await Order.exists({ customer: order.customer, _id: { $ne: order._id }, status: { $nin: ['cancelled', 'pending_payment'] }, placedAt: { $lt: at } }))) continue;
    const cats = c.categories?.length ? (await Category.find({ $or: [{ _id: { $in: c.categories } }, { ancestors: { $in: c.categories } }] }).distinct('_id')).map(String) : null;
    const items = order.items.filter((x: any) => !cats || x.categories.some((k: any) => cats.includes(String(k))));
    const kept = items.reduce((a: number, x: any) => a + Math.round((x.total * (x.qty - (x.returnedQty ?? 0))) / x.qty), 0);
    if (kept < c.minOrder) continue;
    const paidShare = order.total ? (order.total - order.walletUsed) / order.total : 0;
    const amount = Math.min(pct(Math.round(kept * paidShare), c.percent), c.maxCashback ?? Infinity);
    if (amount > best.amount) best = { amount, campaign: c };
  }
  return best;
}
export async function scheduleRewards(order: any, session?: ClientSession) {
  const s = await getSettings();
  if (order.customer && (s.wallet.enabled || s.wallet.referralEnabled)) await enqueue('order_rewards', { order: order._id }, { key: `rewards:${order._id}`, runAt: addDays(new Date(), s.wallet.creditDelayDays), session });
}
onJob('order_rewards', async ({ order: id }) => {
  const s = await getSettings(), order: any = await Order.findById(id);
  if (!order || order.status !== 'delivered' || !order.customer || order.paymentStatus === 'refunded') return;
  const customer: any = await Customer.findById(order.customer); if (!customer) return;
  const { amount, campaign } = await cashbackFor(order);
  if (amount > 0) {
    await tx(async (ses) => { await postWallet({ customer: order.customer, amount, type: 'cashback', key: `cashback:${id}`, order: id, campaign: campaign._id, note: `Cashback on ${order.number}`, expiresAt: campaign.expiryDays ? addDays(new Date(), campaign.expiryDays) : undefined }, ses); await Order.updateOne({ _id: id }, { $set: { cashbackEarned: amount } }, { session: ses }); });
    await notify({ event: 'cashback_credited', to: customer, customer: customer._id, order: id, key: `cashback:${id}`, vars: { name: customer.name, amount: formatINR(amount), order: order.number } });
  }
  if (s.wallet.enabled && s.wallet.referralEnabled && customer.referredBy && !customer.referralRewardedAt && order.total >= s.wallet.referralMinOrder) {
    const expiresAt = addDays(new Date(), s.wallet.rewardExpiryDays);
    await tx(async (ses) => {
      const u = await Customer.updateOne({ _id: customer._id, referralRewardedAt: null }, { $set: { referralRewardedAt: new Date() } }, { session: ses }); if (!u.modifiedCount) return;
      if (s.wallet.refereeReward) await postWallet({ customer: customer._id, amount: s.wallet.refereeReward, type: 'referral', key: `referee:${customer._id}`, note: 'Welcome reward for joining through a friend', expiresAt }, ses);
      if (s.wallet.referrerReward) await postWallet({ customer: customer.referredBy, amount: s.wallet.referrerReward, type: 'referral', key: `referrer:${customer._id}`, note: 'Thank you for referring a friend', expiresAt }, ses);
    });
  }
});
