import type { Request, Response } from 'express';
import { Cart, Product, Variant } from '../models/index.js';
import { hashToken, randomToken } from '../lib/crypto.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { available } from './catalog.js';
import { CART_COOKIE, cookieOpts } from './auth.js';

export async function getCart(req: Request, res?: Response): Promise<any> {
  if (req.customer) return (await Cart.findOne({ customer: req.customer._id })) ?? (res ? Cart.findOneAndUpdate({ customer: req.customer._id }, { $setOnInsert: { items: [] } }, { upsert: true, returnDocument: 'after' }) : null);
  const t = req.cookies?.[CART_COOKIE], c = t && typeof t === 'string' ? await Cart.findOne({ tokenHash: hashToken(t) }) : null;
  if (c || !res) return c;
  const token = randomToken(24); res.cookie(CART_COOKIE, token, cookieOpts(60 * 86400_000)); return Cart.create({ tokenHash: hashToken(token), items: [] });
}
export async function setItem(cart: any, variant: string, qty: number, mode: 'add' | 'set') {
  const at = cart.items.findIndex((i: any) => String(i.variant) === variant), cur = at >= 0 ? cart.items[at].qty : 0, next = mode === 'add' ? cur + qty : qty;
  if (next <= 0) { if (at >= 0) cart.items.splice(at, 1); }
  else {
    const v: any = await Variant.findOne({ _id: variant, active: true, archivedAt: null }).lean(), p: any = v && (await Product.findOne({ _id: v.product, status: 'published', deletedAt: null }).lean());
    if (!p) throw notFound('Product'); const av = available(v);
    if (av <= 0) throw conflict('This item is out of stock', 'out_of_stock');
    if (next > av && next > cur) throw conflict(`Only ${av} left in stock`, 'insufficient_stock', { available: av });
    if (next > p.maxPerOrder) throw badRequest(`You can order up to ${p.maxPerOrder} of this product`, 'limit');
    if (at >= 0) cart.items[at].qty = next; else { if (cart.items.length >= 50) throw badRequest('Your cart is full'); cart.items.push({ variant, qty: next, addedAt: new Date() }); }
  }
  cart.lastActivityAt = new Date(); await cart.save();
}
/** After sign-in the guest cart joins the saved one. The larger quantity wins, so signing in twice never doubles anything. */
export async function mergeGuestCart(req: Request, res: Response, customer: unknown) {
  const t = req.cookies?.[CART_COOKIE]; if (!t || typeof t !== 'string') return;
  const guest = await Cart.findOneAndDelete({ tokenHash: hashToken(t) }); res.clearCookie(CART_COOKIE, { path: '/' }); if (!guest?.items.length) return;
  const mine: any = await Cart.findOneAndUpdate({ customer }, { $setOnInsert: { items: [] } }, { upsert: true, returnDocument: 'after' });
  for (const g of guest.items) { const m = mine.items.find((i: any) => String(i.variant) === String(g.variant)); if (m) m.qty = Math.max(m.qty, g.qty); else mine.items.push({ variant: g.variant, qty: g.qty, addedAt: g.addedAt }); }
  mine.couponCode ??= guest.couponCode; mine.lastActivityAt = new Date(); await mine.save();
}
