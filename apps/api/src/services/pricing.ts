import type { ClientSession } from 'mongoose';
import { Category, CouponUsage, Customer, Order, Product, Promotion, Variant } from '../models/index.js';
import { allocate, formatINR, pct } from '../lib/money.js';
import { available, dealLive, effectivePrice, windowLive } from './catalog.js';
import { getSettings, type Settings } from './settings.js';
import { checkPincode, shippingOptions, type Service } from './shipping.js';
import { segmentFilter } from './segments.js';

export interface PriceInput {
  items: { variant: string; qty: number }[]; customerId?: string; email?: string; phone?: string; couponCode?: string | null; pincode?: string; state?: string;
  shippingMethodId?: string; paymentMethod?: 'online' | 'cod'; useWallet?: boolean; session?: ClientSession;
}
export interface Line {
  variant: any; product: any; qty: number; mrp: number; unitPrice: number; subtotal: number; discount: number; taxable: number; tax: number; total: number; gift: boolean; available: number; issue?: { code: string; message: string };
}
export interface Quote {
  lines: Line[]; subtotal: number; mrpTotal: number; discountTotal: number; promotions: { promotion: any; code?: string; name: string; amount: number; freeShipping: boolean }[];
  coupon: { code: string; ok: boolean; message: string } | null; hints: string[]; shipping: { options: Awaited<ReturnType<typeof shippingOptions>>; selected: string | null; fee: number; service: Service | null; freeAbove: number | null; toFree: number };
  codFee: number; codAvailable: boolean; codMessage: string; taxTotal: number; taxSplit: { cgst: number; sgst: number; igst: number }; taxInclusive: boolean; total: number; wallet: { balance: number; usable: number; used: number }; amountDue: number; issues: { variant: string; code: string; message: string }[]; count: number;
}

const has = (list: any[] | undefined, id: unknown) => !!list?.some((x) => String(x) === String(id));

async function eligibleLines(p: any, lines: Line[]) {
  let cats: string[] = [];
  if (p.categories?.length) cats = (await Category.find({ $or: [{ _id: { $in: p.categories } }, { ancestors: { $in: p.categories } }] }).distinct('_id')).map(String);
  const open = !p.products?.length && !p.categories?.length;
  return lines.filter((l) => !l.gift && !has(p.excludeProducts, l.product._id) && (open || has(p.products, l.product._id) || l.product.categories.some((c: any) => cats.includes(String(c)))));
}

/** Why this customer cannot use the promotion, or null when they can. */
async function customerBlock(p: any, i: PriceInput): Promise<string | null> {
  const who = [...(i.customerId ? [{ customer: i.customerId }] : []), ...(i.email ? [{ email: i.email }] : [])];
  if (p.usageLimit != null && p.usedCount >= p.usageLimit) return 'This offer has been fully used';
  if (p.customers?.length && !(i.customerId && has(p.customers, i.customerId))) return 'This offer is for selected customers';
  if (p.segment) {
    if (!i.customerId) return 'Sign in to use this offer';
    if (!(await Customer.exists({ $and: [{ _id: i.customerId }, await segmentFilter(p.segment)] }).session(i.session ?? null))) return 'This offer is for selected customers';
  }
  if (p.firstOrderOnly) {
    if (!i.customerId && !i.email) return p.automatic ? 'Sign in to use this offer' : null;
    const or = [...(i.customerId ? [{ customer: i.customerId }] : []), ...(i.email ? [{ 'contact.email': i.email }] : []), ...(i.phone ? [{ 'contact.phone': i.phone }] : [])];
    if (await Order.exists({ $or: or, status: { $nin: ['cancelled'] } }).session(i.session ?? null)) return 'This offer is for your first order only';
  }
  if (p.perCustomerLimit != null) {
    if (!who.length) return p.automatic ? 'Sign in to use this offer' : null;
    if (await CouponUsage.countDocuments({ promotion: p._id, voided: false, $or: who }).session(i.session ?? null) >= p.perCustomerLimit) return 'You have already used this offer';
  }
  return null;
}

/** Splits an amount over lines, never taking a line below zero. */
function spread(amount: number, lines: Line[]) {
  const parts = allocate(amount, lines.map((l) => l.subtotal - l.discount));
  lines.forEach((l, k) => { l.discount += parts[k]!; });
  return parts.reduce((a, b) => a + b, 0);
}

async function applyPromotion(p: any, all: Line[], i: PriceInput): Promise<{ amount: number; freeShipping: boolean; message?: string }> {
  const lines = await eligibleLines(p, all), none = (message: string) => ({ amount: 0, freeShipping: false, message });
  if (!lines.length) return none('No items in your cart qualify for this offer');
  const value = lines.reduce((a, l) => a + l.subtotal - l.discount, 0), qty = lines.reduce((a, l) => a + l.qty, 0);
  if (p.minOrder && value < p.minOrder) return none(`Add ${formatINR(p.minOrder - value)} more of eligible items to use this offer`);
  if (p.minQty && qty < p.minQty) return none(`Add ${p.minQty - qty} more eligible item${p.minQty - qty > 1 ? 's' : ''} to use this offer`);
  switch (p.type) {
    case 'percent': { const raw = pct(value, p.value); return { amount: spread(p.maxDiscount != null ? Math.min(raw, p.maxDiscount) : raw, lines), freeShipping: false }; }
    case 'fixed': return { amount: spread(Math.min(p.value, value), lines), freeShipping: false };
    case 'free_shipping': return { amount: 0, freeShipping: true };
    case 'bxgy': {
      const { buyQty = 1, getQty = 1, percentOff = 100, getProducts = [] } = p.bxgy ?? {};
      const units = (ls: Line[]) => ls.flatMap((l) => Array.from({ length: l.qty }, () => ({ l, price: Math.floor((l.subtotal - l.discount) / l.qty) }))).sort((a, b) => a.price - b.price);
      let free: { l: Line; price: number }[];
      if (getProducts.length) {
        const gets = units(all.filter((l) => !l.gift && has(getProducts, l.product._id)));
        const buys = lines.filter((l) => !has(getProducts, l.product._id)).reduce((a, l) => a + l.qty, 0);
        free = gets.slice(0, Math.floor(buys / buyQty) * getQty);
        if (!free.length) return none(`Add ${buyQty} qualifying item${buyQty > 1 ? 's' : ''} and the offer product to your cart`);
      } else {
        const us = units(lines); free = us.slice(0, Math.floor(us.length / (buyQty + getQty)) * getQty);
        if (!free.length) return none(`Add ${buyQty + getQty - us.length} more eligible item${buyQty + getQty - us.length > 1 ? 's' : ''} to use this offer`);
      }
      let amount = 0; for (const u of free) { const d = Math.min(pct(u.price, percentOff), u.l.subtotal - u.l.discount); u.l.discount += d; amount += d; }
      return { amount, freeShipping: false };
    }
    case 'bundle': {
      const ids: any[] = p.bundle?.products ?? [], groups = ids.map((id) => all.filter((l) => !l.gift && String(l.product._id) === String(id)));
      const sets = Math.min(...groups.map((g) => g.reduce((a, l) => a + l.qty, 0)));
      if (!ids.length || !sets || !Number.isFinite(sets)) return none(!groups.some((g) => g.length) ? 'No items in your cart are part of this set' : 'Add every product in the set to get the set price');
      const picked = groups.map((g) => { let left = sets, sum = 0; const from: Line[] = []; for (const l of [...g].sort((a, b) => b.unitPrice - a.unitPrice)) { const n = Math.min(left, l.qty); if (n) { sum += Math.floor(((l.subtotal - l.discount) * n) / l.qty); from.push(l); left -= n; } } return { sum, from }; });
      const save = picked.reduce((a, g) => a + g.sum, 0) - (p.bundle.price ?? 0) * sets;
      return save > 0 ? { amount: spread(save, picked.flatMap((g) => g.from)), freeShipping: false } : none('The items already cost less than the set price');
    }
    case 'free_gift': {
      const v: any = p.giftVariant && (await Variant.findOne({ _id: p.giftVariant, active: true, archivedAt: null }).session(i.session ?? null).lean());
      const inBag = all.filter((l) => String(l.variant._id) === String(v?._id)).reduce((a, l) => a + l.qty, 0);
      if (!v || available(v) - inBag < 1) return none('The free gift is out of stock');
      const prod: any = await Product.findById(v.product).session(i.session ?? null).lean();
      all.push({ variant: v, product: prod, qty: 1, mrp: v.mrp, unitPrice: 0, subtotal: 0, discount: 0, taxable: 0, tax: 0, total: 0, gift: true, available: available(v) });
      return { amount: 0, freeShipping: false };
    }
  }
  return none('This offer cannot be used');
}

const taxOf = (amount: number, rate: number, inclusive: boolean) => (inclusive ? amount - Math.round((amount * 100) / (100 + rate)) : pct(amount, rate));

/** The single source of truth for what a cart costs. Browsers only ever display its result. */
export async function quote(i: PriceInput): Promise<Quote> {
  const s: Settings = await getSettings(), now = new Date(), ses = i.session ?? null;
  const vs: any[] = await Variant.find({ _id: { $in: i.items.map((x) => x.variant) } }).session(ses).lean();
  const ps: any[] = await Product.find({ _id: { $in: vs.map((v) => v.product) } }).populate('brand', 'name').session(ses).lean();
  const lines: Line[] = [], issues: Quote['issues'] = [];
  for (const it of i.items) {
    const v = vs.find((x) => String(x._id) === String(it.variant)), p = v && ps.find((x) => String(x._id) === String(v.product));
    if (!v || !p) { issues.push({ variant: String(it.variant), code: 'unavailable', message: 'An item in your cart is no longer sold' }); continue; }
    const unit = effectivePrice(v, now), av = available(v);
    const l: Line = { variant: v, product: p, qty: it.qty, mrp: v.mrp, unitPrice: unit, subtotal: unit * it.qty, discount: 0, taxable: 0, tax: 0, total: 0, gift: false, available: av };
    const name = `${p.name}${v.title ? ` (${v.title})` : ''}`;
    if (!v.active || v.archivedAt || p.status !== 'published' || p.deletedAt || p.visibility === 'hidden') l.issue = { code: 'unavailable', message: `${name} is no longer available` };
    else if (av <= 0) l.issue = { code: 'out_of_stock', message: `${name} is out of stock` };
    else if (it.qty > av) l.issue = { code: 'insufficient_stock', message: `Only ${av} left of ${name}` };
    else if (it.qty > p.maxPerOrder) l.issue = { code: 'limit', message: `You can order up to ${p.maxPerOrder} of ${name}` };
    if (l.issue) issues.push({ variant: String(v._id), ...l.issue });
    lines.push(l);
  }
  // Items that cannot be bought are shown in the cart but never priced into the total.
  const buyable = lines.filter((l) => !l.issue || ['insufficient_stock', 'limit'].includes(l.issue.code));
  const subtotal = buyable.reduce((a, l) => a + l.subtotal, 0), mrpTotal = buyable.reduce((a, l) => a + Math.max(l.mrp, l.unitPrice) * l.qty, 0);

  const promotions: Quote['promotions'] = [], hints: string[] = []; let prepaidOff = 0;
  let coupon: Quote['coupon'] = null;
  if (buyable.length) {
    const rank: Record<string, number> = { bundle: 0, bxgy: 1, percent: 2, fixed: 3, free_shipping: 4, free_gift: 5 };
    const autos: any[] = (await Promotion.find({ automatic: true, active: true, archivedAt: null, ...windowLive(now) }).session(ses).lean()).sort((a: any, b: any) => rank[a.type]! - rank[b.type]!);
    const apply = async (p: any) => {
      const block = await customerBlock(p, i); if (block) return block;
      const r = await applyPromotion(p, buyable, i); if (r.message) return r.message;
      promotions.push({ promotion: p._id, code: p.code || undefined, name: p.name, amount: r.amount, freeShipping: r.freeShipping }); return null;
    };
    for (const p of autos) {
      if (p.prepaidOnly && i.paymentMethod !== 'online') { hints.push(`${p.name}: applied when you pay online`); continue; }
      const had = promotions.length, why = await apply(p); if (p.prepaidOnly && promotions.length > had) prepaidOff += promotions.at(-1)!.amount;
      if (why?.startsWith('Add ')) hints.push(`${p.name}: ${why}`);
    }
    if (i.couponCode) {
      const code = i.couponCode.trim().toUpperCase();
      const p: any = await Promotion.findOne({ code, automatic: false, archivedAt: null }).session(ses).lean();
      let why: string | null;
      if (!p || !p.active) why = 'This code is not valid';
      else if (p.startsAt && p.startsAt > now) why = 'This code is not active yet';
      else if (p.endsAt && p.endsAt <= now) why = 'This code has expired';
      else if (p.prepaidOnly && i.paymentMethod === 'cod') why = 'This code works only with online payment';
      else why = await apply(p);
      coupon = { code, ok: !why, message: why ?? (p.prepaidOnly ? 'Applied. Valid with online payment' : 'Applied') };
    }
  }
  for (const g of buyable) if (g.gift) lines.push(g);
  const discountTotal = buyable.reduce((a, l) => a + l.discount, 0), merchandise = subtotal - discountTotal;

  const service = i.pincode ? await checkPincode(i.pincode, i.state) : null;
  // Paying online must never cost more: its discount does not count against the free delivery limit.
  const reach = merchandise + prepaidOff;
  const options = buyable.length ? await shippingOptions(reach, service ?? undefined) : [];
  const freeShip = promotions.some((p) => p.freeShipping);
  const sel = options.find((o) => o.id === i.shippingMethodId) ?? options[0];
  if (freeShip && options[0]) options[0].fee = 0;
  const fee = sel?.fee ?? 0, freeAbove = options[0]?.freeAbove ?? null;

  const inclusive = s.tax.pricesIncludeTax; let itemTax = 0;
  for (const l of buyable) { const net = l.subtotal - l.discount; l.tax = taxOf(net, l.product.gstRate, inclusive); l.taxable = inclusive ? net - l.tax : net; l.total = l.taxable + l.tax; itemTax += l.tax; }

  const beforeCod = buyable.reduce((a, l) => a + l.total, 0) + fee;
  let codMessage = '';
  if (!s.payments.cod) codMessage = 'Cash on delivery is not offered';
  else if (service && !service.cod) codMessage = 'Cash on delivery is not available at this PIN code';
  else if (buyable.some((l) => !l.product.codAllowed)) codMessage = 'An item in your cart cannot be bought with cash on delivery';
  else if (beforeCod < s.payments.codMinOrder) codMessage = `Cash on delivery needs an order of at least ${formatINR(s.payments.codMinOrder)}`;
  else if (beforeCod > s.payments.codMaxOrder) codMessage = `Cash on delivery is available up to ${formatINR(s.payments.codMaxOrder)}`;
  const codFee = i.paymentMethod === 'cod' && !codMessage ? s.payments.codFee : 0;
  const services = fee + codFee, serviceTax = taxOf(services, s.tax.shippingGstRate, inclusive);
  const taxTotal = itemTax + serviceTax, total = buyable.reduce((a, l) => a + l.total, 0) + services + (inclusive ? 0 : serviceTax);
  const intra = !i.state || i.state === s.store.state, half = Math.floor(taxTotal / 2);
  const taxSplit = intra ? { cgst: half, sgst: taxTotal - half, igst: 0 } : { cgst: 0, sgst: 0, igst: taxTotal };

  let balance = 0, usable = 0;
  if (s.wallet.enabled && i.customerId) {
    balance = (await Customer.findById(i.customerId).session(ses).lean())?.walletBalance ?? 0;
    if (merchandise >= s.wallet.minOrderToRedeem) usable = Math.min(balance, pct(total, s.wallet.maxRedeemPercent), s.wallet.maxRedeemPerOrder, total);
  }
  const used = i.useWallet ? usable : 0;
  return {
    lines, subtotal, mrpTotal, discountTotal, promotions, coupon, hints, shipping: { options, selected: sel?.id ?? null, fee, service, freeAbove, toFree: freeShip || freeAbove == null || fee === 0 ? 0 : Math.max(0, freeAbove - reach) },
    codFee, codAvailable: !codMessage, codMessage, taxTotal, taxSplit, taxInclusive: inclusive, total, wallet: { balance, usable, used }, amountDue: total - used, issues, count: lines.filter((l) => !l.gift).reduce((a, l) => a + l.qty, 0),
  };
}

export const publicLine = (l: Line) => ({
  variantId: String(l.variant._id), productId: String(l.product._id), name: l.product.name, slug: l.product.slug, brand: l.product.brand?.name, title: l.variant.title, shade: l.variant.shade, shadeHex: l.variant.shadeHex, sku: l.variant.sku,
  image: l.variant.images?.[0]?.url ?? l.product.images?.[0]?.url ?? null, qty: l.qty, mrp: l.mrp, unitPrice: l.unitPrice, subtotal: l.subtotal, discount: l.discount, gift: l.gift, onDeal: dealLive(l.variant), max: Math.min(l.available, l.product.maxPerOrder), issue: l.issue ?? null,
});
export const publicQuote = (q: Quote) => ({ ...q, lines: q.lines.map(publicLine) });
