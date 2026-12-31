import { Router } from 'express';
import { z } from 'zod';
import { Address, Campaign, Cart, Newsletter, Order, Payment, Product, Refund, ReturnRequest, Review, Shipment, StockAlert, SupportTicket, Variant, WalletTransaction, Wishlist } from '../../models/index.js';
import { api, paginate } from '../../lib/http.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { hashToken, safeEqual } from '../../lib/crypto.js';
import { pageQuery, STATES, zAddress, zEmail, zId, zPhone, zReq, zText } from '../../lib/util.js';
import { limit, uploadImages } from '../../middleware/index.js';
import { getCart, setItem } from '../../services/cart.js';
import { publicQuote, quote } from '../../services/pricing.js';
import { available, cardsByIds, syncProduct } from '../../services/catalog.js';
import { cancelOrder, customerCanCancel, placeOrder } from '../../services/orders.js';
import { confirmFromBrowser, handleWebhook, startPayment } from '../../services/payments.js';
import { gateway, simulateTestPayment } from '../../providers/payment.js';
import { closeParcel, requestReturn, returnableItems } from '../../services/returns.js';
import { getSettings } from '../../services/settings.js';
import { saveImage } from '../../services/media.js';
import { invoicePdf } from '../../services/documents.js';
import { nextSeq } from '../../services/audit.js';
import { alertStaff } from '../../services/notifications.js';
import { unsubscribeToken } from '../../services/campaigns.js';
import { couponsFor } from '../../services/coupons.js';

export const shopRouter = Router();
const r = api(shopRouter, 'Cart, orders and account', '/api/store', { auth: 'none' });

/* ---------- Cart ---------- */
const view = async (req: any, cart: any, o: object = {}) => publicQuote(await quote({ items: (cart?.items ?? []).map((i: any) => ({ variant: String(i.variant), qty: i.qty })), customerId: req.customer ? String(req.customer._id) : undefined, email: req.customer?.email, phone: req.customer?.phone, couponCode: cart?.couponCode, ...o }));
r('get', '/cart', { summary: 'The current cart with live prices and stock' }, async ({ req }) => view(req, await getCart(req)));
r('post', '/cart/items', { summary: 'Add to cart', use: [limit(120, 1, 'cart')], body: z.object({ variantId: zId, qty: z.number().int().min(1).max(50).default(1) }) }, async ({ req, res, body }) => { const c = await getCart(req, res); await setItem(c, body.variantId, body.qty, 'add'); return view(req, c); });
r('post', '/cart/bundle', { summary: 'Add several items at once', body: z.object({ variantIds: z.array(zId).min(1).max(10) }) }, async ({ req, res, body }) => { const c = await getCart(req, res); for (const v of body.variantIds) await setItem(c, v, 1, 'add'); return view(req, c); });
r('put', '/cart/items/:variantId', { summary: 'Change quantity', body: z.object({ qty: z.number().int().min(0).max(50) }) }, async ({ req, res, params, body }) => { const c = await getCart(req, res); await setItem(c, params.variantId!, body.qty, 'set'); return view(req, c); });
r('post', '/cart/items/:variantId/swap', { summary: 'Change shade or size', body: z.object({ variantId: zId }) }, async ({ req, res, params, body }) => {
  const c = await getCart(req, res), cur = c.items.find((i: any) => String(i.variant) === params.variantId); if (!cur) throw notFound('Item'); if (body.variantId === params.variantId) return view(req, c);
  const [a, b]: any[] = await Promise.all([Variant.findById(params.variantId).lean(), Variant.findById(body.variantId).lean()]); if (!a || !b || String(a.product) !== String(b.product)) throw badRequest('Choose another option of the same product');
  const had = c.items.find((i: any) => String(i.variant) === body.variantId)?.qty ?? 0; await setItem(c, body.variantId, Math.max(1, Math.min(available(b), cur.qty + had)), 'set'); await setItem(c, params.variantId!, 0, 'set'); return view(req, c);
});
r('get', '/cart/items/:variantId/options', { summary: 'Other options of a product in the cart' }, async ({ params }) => { const v: any = await Variant.findById(params.variantId).lean(); if (!v) throw notFound('Item'); return { options: (await Variant.find({ product: v.product, active: true, archivedAt: null }).sort({ order: 1 }).lean() as any[]).map((x) => ({ id: x._id, title: x.title, shadeHex: x.shadeHex, inStock: available(x) > 0 })) }; });
r('delete', '/cart/items/:variantId', { summary: 'Remove from cart' }, async ({ req, params }) => { const c = await getCart(req); if (c) await setItem(c, params.variantId!, 0, 'set'); return view(req, c); });
r('post', '/cart/coupon', { summary: 'Apply a coupon', use: [limit(20, 5, 'coupon')], body: z.object({ code: z.string().trim().toUpperCase().min(1).max(40) }) }, async ({ req, res, body }) => { const c = await getCart(req, res); const q = await view(req, { items: c.items, couponCode: body.code }); if (!q.coupon?.ok) throw badRequest(q.coupon?.message ?? 'Your cart is empty', 'coupon_invalid'); c.couponCode = body.code; await c.save(); return q; });
r('delete', '/cart/coupon', { summary: 'Remove the coupon' }, async ({ req }) => { const c = await getCart(req); if (c) { c.couponCode = undefined; await c.save(); } return view(req, c); });
r('get', '/cart/suggestions', { summary: 'Products that go with the cart' }, async ({ req }) => {
  const c = await getCart(req); if (!c?.items.length) return { products: [] };
  const mine = await Variant.distinct('product', { _id: { $in: c.items.map((i: any) => i.variant) } }), ps: any[] = await Product.find({ _id: { $in: mine } }).select('boughtTogether related categories').lean(), has = new Set(mine.map(String));
  let ids = ps.flatMap((p) => [...(p.boughtTogether ?? []), ...(p.related ?? [])]).filter((x) => !has.has(String(x)));
  if (ids.length < 6) ids = [...ids, ...(await Product.find({ status: 'published', visibility: 'visible', deletedAt: null, inStock: true, _id: { $nin: mine }, categories: { $in: ps.flatMap((p) => p.categories) } }).sort({ soldCount: -1 }).limit(8).distinct('_id'))];
  return { products: (await cardsByIds([...new Map(ids.map((x) => [String(x), x])).values()], 8)).filter((p) => p.inStock) };
});

/* ---------- Checkout ---------- */
r('post', '/checkout/quote', { summary: 'Final price for an address, delivery and payment choice', body: z.object({ pincode: z.string().max(6).optional(), state: z.enum(STATES).optional(), email: z.string().max(254).optional(), phone: z.string().max(15).optional(), shippingMethodId: zId.optional(), paymentMethod: z.enum(['online', 'cod']).optional(), useWallet: z.boolean().default(false) }) }, async ({ req, body }) => view(req, await getCart(req), { ...body, pincode: /^[1-9]\d{5}$/.test(body.pincode ?? '') ? body.pincode : undefined, email: req.customer?.email ?? (zEmail.safeParse(body.email).data || undefined), phone: zPhone.safeParse(body.phone).data }));
r('post', '/checkout/order', { summary: 'Place an order', status: 201, use: [limit(20, 10, 'order')], body: z.object({ contact: z.object({ name: zReq(80), email: zEmail, phone: zPhone }), address: zAddress, billingAddress: zAddress.optional(), gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z])?$/, 'Enter a valid GSTIN').optional(), saveAddress: z.boolean().default(false), shippingMethodId: zId.optional(), paymentMethod: z.enum(['online', 'cod']), useWallet: z.boolean().default(false), note: zText(500).optional(), idempotencyKey: z.string().min(16).max(80), expectedTotal: z.number().int().min(0), campaign: zId.optional() }) }, async ({ req, body }) => {
  if (!req.customer && !(await getSettings()).orders.guestCheckout) throw new AppError(401, 'login_required', 'Please sign in to place an order');
  const key = `${req.customer?._id ?? 'guest'}:${body.idempotencyKey}`, prior = await Order.exists({ idempotencyKey: key }), cart = await getCart(req);
  if (!prior && !cart?.items.length) throw badRequest('Your cart is empty', 'empty_cart');
  const { order, token } = await placeOrder({ ...body, contact: { ...body.contact, email: req.customer?.email ?? body.contact.email }, customer: req.customer, couponCode: cart?.couponCode, items: (cart?.items ?? []).map((i: any) => ({ variant: String(i.variant), qty: i.qty })), idempotencyKey: key, cartId: cart?._id, recovered: !!cart?.abandonedNotifiedAt });
  if (req.customer && body.saveAddress && !prior) { const n = await Address.countDocuments({ customer: req.customer._id }); if (n < 20) await Address.create({ ...body.address, customer: req.customer._id, isDefault: n === 0 }); }
  return { number: order.number, token, status: order.status, amountDue: order.amountDue, needsPayment: order.status === 'pending_payment' };
});

/** Orders open for their owner's session, or with the private link token given at checkout. */
async function ownOrder(req: any, number: string): Promise<any> {
  const o: any = await Order.findOne({ number }).select('+accessTokenHash'); if (!o) throw notFound('Order');
  const t = String(req.headers['x-order-token'] ?? req.query.token ?? '');
  if ((req.customer && String(o.customer) === String(req.customer._id)) || (t && o.accessTokenHash && safeEqual(hashToken(t), o.accessTokenHash))) return o;
  throw notFound('Order');
}
r('post', '/orders/:number/pay', { summary: 'Start or retry online payment', use: [limit(20, 10, 'pay')] }, async ({ req, params }) => startPayment(await ownOrder(req, params.number!)));
r('post', '/orders/:number/pay/confirm', { summary: 'Check a payment after the gateway window closes', body: z.object({ gatewayOrderId: z.string().max(100), gatewayPaymentId: z.string().max(100), signature: z.string().max(200) }) }, async ({ req, params, body }) => { const o = await ownOrder(req, params.number!); await confirmFromBrowser(o, body); const f: any = await Order.findById(o._id).lean(); return { status: f.status, paymentStatus: f.paymentStatus }; });
r('post', '/orders/:number/pay/simulate', { summary: 'Test mode only: pretend to pay, fail or leave pending', body: z.object({ outcome: z.enum(['success', 'failure', 'pending']) }) }, async ({ req, params, body }) => {
  const g = gateway(); if (g?.name !== 'test') throw notFound('Page');
  const o = await ownOrder(req, params.number!), p: any = await Payment.findOne({ order: o._id, provider: 'test' }).sort({ createdAt: -1 }); if (!p) throw badRequest('Start the payment first');
  const { payment, signature } = simulateTestPayment(p.gatewayOrderId, p.amount, body.outcome); await handleWebhook('test', { eventId: `sim:${payment.id}`, type: `payment.${payment.status}`, gatewayOrderId: p.gatewayOrderId, payment });
  return { gatewayOrderId: p.gatewayOrderId, gatewayPaymentId: payment.id, signature };
});

const publicOrder = async (o: any, brief = false) => {
  const x: any = { number: o.number, status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod, total: o.total, amountDue: o.amountDue, placedAt: o.placedAt ?? o.createdAt, items: o.items.map((i: any) => ({ id: i._id, productId: i.product, name: i.name, slug: i.slug, variantTitle: i.variantTitle, image: i.image, qty: i.qty, unitPrice: i.unitPrice, total: i.total, discount: i.discount, gift: i.gift, returnedQty: i.returnedQty })), estimatedDelivery: o.estimatedDelivery, isTest: o.isTest };
  if (brief) return x;
  const [ships, refunds, returns, payments, canCancel, ret] = await Promise.all([Shipment.find({ order: o._id, direction: 'forward', status: { $ne: 'cancelled' } }).lean(), Refund.find({ order: o._id }).lean(), ReturnRequest.find({ order: o._id }).sort({ createdAt: -1 }).lean(), Payment.find({ order: o._id }).lean(), customerCanCancel(o), returnableItems(o)]);
  return { ...x, contact: o.contact, address: o.address, subtotal: o.subtotal, discountTotal: o.discountTotal, promotions: o.promotions.map((p: any) => ({ name: p.name, code: p.code, amount: p.amount })), shippingFee: o.shippingFee, codFee: o.codFee, taxTotal: o.taxTotal, taxInclusive: o.taxInclusive, walletUsed: o.walletUsed, refundedTotal: o.refundedTotal, shippingMethod: o.shippingMethod?.name, invoice: !!o.invoiceNumber, paymentExpiresAt: o.paymentExpiresAt, cancellation: o.cancellation?.at ? { reason: o.cancellation.reason, at: o.cancellation.at } : null, cancelRequest: o.cancelRequest?.at ? o.cancelRequest : null, canCancel, canRequestCancel: !canCancel && ['confirmed', 'processing', 'packed'].includes(o.status) && o.cancelRequest?.status !== 'open',
    history: o.history.filter((h: any) => h.customerVisible !== false).map((h: any) => ({ status: h.status, at: h.at })), shipments: (ships as any[]).map((s) => ({ courier: s.courier, awb: s.awb, trackingUrl: s.trackingUrl, status: s.status, events: [...s.events].sort((a: any, b: any) => +b.at - +a.at) })), payments: (payments as any[]).map((p) => ({ method: p.method, status: p.status, amount: p.amount, reference: p.gatewayPaymentId, at: p.capturedAt ?? p.createdAt })), refunds: (refunds as any[]).filter((f) => f.status !== 'rejected').map((f) => ({ number: f.number, amount: f.amount, status: f.status === 'pending_approval' ? 'processing' : f.status === 'failed' ? 'processing' : f.status, destination: f.destination, createdAt: f.createdAt, completedAt: f.completedAt })),
    returns: (returns as any[]).map((t) => ({ id: t._id, number: t.number, status: t.status, items: t.items.map((i: any) => ({ name: i.name, variantTitle: i.variantTitle, qty: i.qty })), reason: t.reason, amount: t.amount, messages: t.messages, createdAt: t.createdAt })), returnable: ret };
};
r('get', '/orders', { summary: 'My orders', auth: 'customer', query: pageQuery.extend({ limit: z.coerce.number().int().min(1).max(30).default(10) }) }, async ({ customer, query }) => { const p = await paginate(Order, { customer: customer._id }, query); return { ...p, items: await Promise.all(p.items.map((o) => publicOrder(o, true))) }; });
r('post', '/orders/track', { summary: 'Track an order with its number and email or phone', use: [limit(10, 10, 'track')], body: z.object({ number: z.string().trim().toUpperCase().max(30), contact: z.string().trim().toLowerCase().max(254) }) }, async ({ body }) => {
  const phone = zPhone.safeParse(body.contact).data, o: any = await Order.findOne({ number: body.number, $or: [{ 'contact.email': body.contact }, ...(phone ? [{ 'contact.phone': phone }] : [])] }).lean(); if (!o) throw notFound('Order with these details');
  // Knowing a number and an email shows progress only, never the address or invoice.
  const f: any = await publicOrder(o); return { number: f.number, status: f.status, placedAt: f.placedAt, estimatedDelivery: f.estimatedDelivery, history: f.history, shipments: f.shipments, items: f.items.map((i: any) => ({ name: i.name, variantTitle: i.variantTitle, qty: i.qty, image: i.image })) };
});
r('get', '/orders/:number', { summary: 'One order' }, async ({ req, params }) => publicOrder(await ownOrder(req, params.number!)));
r('get', '/orders/:number/invoice', { summary: 'Invoice PDF' }, async ({ req, res, params }) => { const o = await ownOrder(req, params.number!); if (!o.invoiceNumber) throw conflict('The invoice is ready once your order ships'); await invoicePdf(res, o); });
r('post', '/orders/:number/cancel', { summary: 'Cancel, or ask the store to cancel', body: z.object({ reason: zReq(200) }) }, async ({ req, params, body }) => {
  const o = await ownOrder(req, params.number!);
  if (await customerCanCancel(o)) { await cancelOrder(o._id, { reason: body.reason, by: 'Customer' }); return { cancelled: true }; }
  if (!['confirmed', 'processing', 'packed'].includes(o.status)) throw conflict('This order can no longer be cancelled'); if (o.cancelRequest?.status === 'open') throw conflict('You have already asked for this order to be cancelled');
  o.cancelRequest = { reason: body.reason, at: new Date(), status: 'open' }; await o.save(); await alertStaff({ type: 'return', title: `Cancellation request on ${o.number}`, message: body.reason, link: `/orders/${o._id}`, permission: 'orders:read' }); return { requested: true };
});
r('post', '/orders/:number/return', { summary: 'Request a return', status: 201, body: z.object({ items: z.array(z.object({ item: zId, qty: z.number().int().min(1).max(50) })).min(1).max(50), reason: zReq(100), details: zText(1000).optional(), images: z.array(z.string().max(500)).max(5).default([]), refundTo: z.enum(['original', 'wallet']).default('original') }) }, async ({ req, params, body }) => { const t = await requestReturn(await ownOrder(req, params.number!), body); return { number: t.number }; });
r('post', '/orders/:number/returns/:returnId/reply', { summary: 'Answer a question about a return', body: z.object({ text: zReq(1000) }) }, async ({ req, params, body }) => { const o = await ownOrder(req, params.number!), t: any = await ReturnRequest.findOne({ _id: params.returnId, order: o._id }); if (!t) throw notFound('Return'); if (t.status !== 'info_needed') throw conflict('This return is not waiting for an answer'); t.messages.push({ from: 'customer', text: body.text, at: new Date() }); t.status = 'requested'; t.history.push({ status: 'requested', by: o.contact.name, note: 'Customer replied', at: new Date() }); await t.save(); });
r('post', '/orders/:number/returns/:returnId/cancel', { summary: 'Withdraw a return' }, async ({ req, params }) => { const o = await ownOrder(req, params.number!), t: any = await ReturnRequest.findOneAndUpdate({ _id: params.returnId, order: o._id, status: { $in: ['requested', 'info_needed', 'approved'] } }, { $set: { status: 'cancelled' }, $push: { history: { status: 'cancelled', by: o.contact.name, at: new Date() } } }); if (!t) throw conflict('This return can no longer be withdrawn'); await closeParcel(t._id, 'cancelled', 'Return withdrawn', undefined); });
r('post', '/uploads', { summary: 'Upload photos for a review or return', auth: 'customer', use: [limit(30, 60, 'upload'), uploadImages] }, async ({ req, customer }) => { const files = (req.files as any[]) ?? []; if (!files.length) throw badRequest('Choose a photo'); if (files.length > 5) throw badRequest('Upload up to 5 photos'); const out = []; for (const f of files) out.push((await saveImage(f.buffer, f.originalname, `Customer ${customer.email}`)).url); return { urls: out }; });

/* ---------- Addresses ---------- */
r('get', '/addresses', { summary: 'My addresses', auth: 'customer' }, async ({ customer }) => ({ addresses: await Address.find({ customer: customer._id }).sort({ isDefault: -1, createdAt: -1 }).lean() }));
const addrBody = zAddress.extend({ isDefault: z.boolean().default(false) });
r('post', '/addresses', { summary: 'Add an address', auth: 'customer', status: 201, body: addrBody }, async ({ customer, body }) => { const n = await Address.countDocuments({ customer: customer._id }); if (n >= 20) throw badRequest('You can save up to 20 addresses'); if (body.isDefault) await Address.updateMany({ customer: customer._id }, { $set: { isDefault: false } }); return Address.create({ ...body, isDefault: body.isDefault || n === 0, customer: customer._id }); });
r('put', '/addresses/:id', { summary: 'Edit an address', auth: 'customer', body: addrBody }, async ({ customer, params, body }) => { const a: any = await Address.findOne({ _id: params.id, customer: customer._id }); if (!a) throw notFound('Address'); if (body.isDefault) await Address.updateMany({ customer: customer._id }, { $set: { isDefault: false } }); a.set({ ...body, isDefault: body.isDefault || a.isDefault }); return a.save(); });
r('delete', '/addresses/:id', { summary: 'Delete an address', auth: 'customer' }, async ({ customer, params }) => { const a: any = await Address.findOneAndDelete({ _id: params.id, customer: customer._id }); if (!a) throw notFound('Address'); if (a.isDefault) await Address.findOneAndUpdate({ customer: customer._id }, { $set: { isDefault: true } }, { sort: { createdAt: -1 } }); });

/* ---------- Wishlist ---------- */
const wish = async (c: any) => { const w: any = await Wishlist.findOne({ customer: c._id }).lean(); return { ids: (w?.items ?? []).map((i: any) => String(i.product)), products: await cardsByIds((w?.items ?? []).map((i: any) => i.product).reverse(), 200) }; };
r('get', '/wishlist', { summary: 'My wishlist', auth: 'customer' }, async ({ customer }) => wish(customer));
r('post', '/wishlist', { summary: 'Add products to the wishlist', auth: 'customer', body: z.object({ productIds: z.array(zId).min(1).max(100) }) }, async ({ customer, body }) => { const ok = await Product.find({ _id: { $in: body.productIds }, status: 'published', deletedAt: null }).distinct('_id'); await Wishlist.updateOne({ customer: customer._id }, { $setOnInsert: { items: [] } }, { upsert: true }); for (const p of ok) await Wishlist.updateOne({ customer: customer._id, 'items.product': { $ne: p }, 'items.199': { $exists: false } }, { $push: { items: { product: p, addedAt: new Date() } } }); return wish(customer); });
r('delete', '/wishlist/:productId', { summary: 'Remove from the wishlist', auth: 'customer' }, async ({ customer, params }) => { await Wishlist.updateOne({ customer: customer._id }, { $pull: { items: { product: params.productId } } }); return wish(customer); });

/* ---------- Wallet and coupons ---------- */
r('get', '/wallet', { summary: 'Wallet balance and history', auth: 'customer', query: pageQuery }, async ({ customer, query }) => { const s = await getSettings(); if (!s.wallet.enabled) throw notFound('Wallet'); const p = await paginate(WalletTransaction, { customer: customer._id }, query, { select: 'type amount balanceAfter note expiresAt remaining createdAt' }); return { ...p, balance: customer.walletBalance, expiring: (await WalletTransaction.find({ customer: customer._id, remaining: { $gt: 0 }, expiresAt: { $ne: null } }).sort({ expiresAt: 1 }).limit(5).select('remaining expiresAt').lean()), referralCode: s.wallet.referralEnabled ? customer.referralCode : null, referrerReward: s.wallet.referrerReward, refereeReward: s.wallet.refereeReward }; });
r('get', '/my-coupons', { summary: 'Coupons this customer can use', auth: 'customer' }, async ({ customer }) => ({ coupons: await couponsFor(customer) }));

/* ---------- Reviews ---------- */
const purchased = (c: any, product: string) => Order.findOne({ customer: c._id, status: 'delivered', 'items.product': product }).sort({ createdAt: -1 }).lean() as Promise<any>;
const reviewBody = z.object({ rating: z.number().int().min(1).max(5), title: zText(120).default(''), body: zText(3000).default(''), images: z.array(z.string().regex(/^(\/media\/|https:\/\/res\.cloudinary\.com\/)/, 'Upload photos here')).max(5).default([]) });
r('get', '/reviews/mine', { summary: 'My reviews and products I can review', auth: 'customer' }, async ({ customer }) => {
  const mine: any[] = await Review.find({ customer: customer._id }).sort({ createdAt: -1 }).populate('product', 'name slug images').lean(), done = new Set(mine.map((x) => String(x.product?._id))), os: any[] = await Order.find({ customer: customer._id, status: 'delivered' }).sort({ createdAt: -1 }).limit(50).lean(), todo = new Map<string, any>();
  for (const o of os) for (const i of o.items) if (!i.gift && !done.has(String(i.product)) && !todo.has(String(i.product))) todo.set(String(i.product), { productId: i.product, name: i.name, slug: i.slug, image: i.image, deliveredAt: o.deliveredAt });
  return { reviews: mine.filter((x) => x.product).map((x) => ({ id: x._id, rating: x.rating, title: x.title, body: x.body, images: x.images, status: x.status, createdAt: x.createdAt, product: { name: x.product.name, slug: x.product.slug, image: x.product.images?.[0]?.url } })), pending: [...todo.values()] };
});
r('post', '/reviews', { summary: 'Write a review', auth: 'customer', status: 201, use: [limit(10, 60, 'review')], body: reviewBody.extend({ productId: zId }) }, async ({ customer, body }) => {
  const s = (await getSettings()).reviews; if (!s.enabled) throw forbidden('Reviews are closed'); const p = await Product.exists({ _id: body.productId, status: 'published' }); if (!p) throw notFound('Product');
  const o = await purchased(customer, body.productId); if (s.purchaseRequired && !o) throw forbidden('You can review a product after your order is delivered');
  if (await Review.exists({ product: body.productId, customer: customer._id })) throw conflict('You have already reviewed this product. You can edit your review in your account', 'already_reviewed');
  const line = o?.items.find((i: any) => String(i.product) === body.productId), v = await Review.create({ ...body, images: s.allowImages ? body.images : [], product: body.productId, customer: customer._id, name: customer.name, verified: !!o, order: o?._id, variantTitle: line?.variantTitle, status: s.autoApprove ? 'approved' : 'pending' });
  if (s.autoApprove) await syncProduct(body.productId); else await alertStaff({ type: 'review', title: 'New review to check', message: `${body.rating} stars from ${customer.name}`, link: '/reviews?status=pending', permission: 'reviews:read' }); return { id: v._id, status: v.status };
});
r('put', '/reviews/:id', { summary: 'Edit my review', auth: 'customer', body: reviewBody }, async ({ customer, params, body }) => { const s = (await getSettings()).reviews, v: any = await Review.findOne({ _id: params.id, customer: customer._id }); if (!v) throw notFound('Review'); if (Date.now() - +v.createdAt > s.editDays * 86400_000) throw forbidden(`Reviews can be edited for ${s.editDays} days`); v.set({ ...body, images: s.allowImages ? body.images : v.images, status: s.autoApprove ? 'approved' : 'pending', editedAt: new Date() }); await v.save(); await syncProduct(v.product); return { status: v.status }; });
r('post', '/reviews/:id/helpful', { summary: 'Mark a review as helpful', auth: 'customer' }, async ({ customer, params }) => { if (!(await getSettings()).reviews.helpfulVotes) throw forbidden(); const u: any = await Review.findOneAndUpdate({ _id: params.id, status: 'approved', helpfulBy: { $ne: customer._id }, customer: { $ne: customer._id } }, { $addToSet: { helpfulBy: customer._id }, $inc: { helpful: 1 } }, { returnDocument: 'after' }); if (!u) throw conflict('You have already voted on this review'); return { helpful: u.helpful }; });
r('post', '/reviews/:id/report', { summary: 'Report a review', auth: 'customer', body: z.object({ reason: zReq(300) }) }, async ({ customer, params, body }) => { const u = await Review.updateOne({ _id: params.id, 'reports.customer': { $ne: customer._id } }, { $push: { reports: { customer: customer._id, reason: body.reason, at: new Date() } }, $inc: { reportCount: 1 } }); if (!u.modifiedCount) throw conflict('You have already reported this review'); });

/* ---------- Requests ---------- */
r('post', '/stock-alerts', { summary: 'Ask to be told when an item is back', use: [limit(20, 60, 'alert')], body: z.object({ variantId: zId, email: zEmail, phone: zPhone.optional().or(z.literal('').transform(() => undefined)) }) }, async ({ req, body }) => {
  const v: any = await Variant.findOne({ _id: body.variantId, active: true, archivedAt: null }).lean(); if (!v) throw notFound('Product'); if (available(v) > 0) throw conflict('Good news: this item is in stock now', 'in_stock');
  await StockAlert.updateOne({ variant: v._id, email: body.email, status: 'waiting' }, { $setOnInsert: { product: v.product, customer: req.customer?._id }, $set: { ...(body.phone ? { phone: body.phone } : {}) } }, { upsert: true });
});
r('post', '/newsletter', { summary: 'Join the newsletter', use: [limit(10, 60, 'news')], body: z.object({ email: zEmail, source: zText(40).default('footer') }) }, async ({ body }) => { await Newsletter.updateOne({ email: body.email }, { $set: { status: 'subscribed', consentAt: new Date(), source: body.source }, $unset: { unsubscribedAt: 1 } }, { upsert: true }); });
r('post', '/unsubscribe', { summary: 'Stop marketing email', body: z.object({ email: zEmail, token: z.string().max(100) }) }, async ({ body }) => { if (!safeEqual(body.token, unsubscribeToken(body.email))) throw badRequest('This link is not valid'); const { Customer } = await import('../../models/index.js'); await Promise.all([Newsletter.updateOne({ email: body.email }, { $set: { status: 'unsubscribed', unsubscribedAt: new Date() } }), Customer.updateOne({ email: body.email }, { $set: { 'consent.email': false, 'consent.updatedAt': new Date() } })]); });
r('post', '/enquiries', { summary: 'Contact, career or collaboration form', status: 201, use: [limit(6, 60, 'enquiry')], body: z.object({ type: z.enum(['contact', 'order', 'career', 'influencer', 'other']).default('contact'), name: zReq(80), email: zEmail, phone: zPhone.optional().or(z.literal('').transform(() => undefined)), subject: zText(150).default(''), message: zReq(4000), orderNumber: zText(30).optional(), extra: z.record(z.string().max(40), zText(500)).optional(), website: z.string().max(200).optional() }) }, async ({ req, body }) => {
  if (body.website) return { number: 'OK' }; // Hidden field that only bots fill in.
  const { website: _w, ...b } = body, t = await SupportTicket.create({ ...b, customer: req.customer?._id, number: `ST${String(await nextSeq('ticket')).padStart(6, '0')}` });
  await alertStaff({ type: 'support', title: `New ${b.type} request ${t.number}`, message: `${b.name}: ${b.subject || b.message.slice(0, 80)}`, link: `/support?open=${t._id}`, permission: 'support:read' }); return { number: t.number };
});
r('post', '/campaigns/:id/click', { summary: 'Count a campaign click and return where it leads', use: [limit(30, 1, 'click')] }, async ({ params }) => { const c: any = await Campaign.findOneAndUpdate({ _id: params.id, status: { $in: ['sending', 'sent'] } }, { $inc: { clicks: 1 } }); return { link: c?.link || '/' }; });

