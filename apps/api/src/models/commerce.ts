import { model, Schema } from 'mongoose';
import { address, mk, paise, ref } from './base.js';

const cart = mk({
  customer: ref('Customer'), tokenHash: String, items: [{ variant: ref('Variant', { required: true }), qty: { type: Number, min: 1, required: true }, addedAt: Date }], couponCode: String, email: String, lastActivityAt: { type: Date, default: Date.now }, abandonedNotifiedAt: Date, recoveredAt: Date,
});
cart.index({ customer: 1 }, { unique: true, partialFilterExpression: { customer: { $type: 'objectId' } } });
cart.index({ tokenHash: 1 }, { unique: true, partialFilterExpression: { tokenHash: { $type: 'string' } } });
cart.index({ lastActivityAt: 1 });
export const Cart = model<any>('Cart', cart);

const wishlist = mk({ customer: ref('Customer', { required: true }), items: [{ product: ref('Product', { required: true }), variant: ref('Variant'), addedAt: { type: Date, default: Date.now }, _id: false }] });
wishlist.index({ customer: 1 }, { unique: true });
export const Wishlist = model<any>('Wishlist', wishlist);

export const ORDER_STATUSES = ['pending_payment', 'placed', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivery_failed', 'delivered', 'rto_initiated', 'rto_received', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
const orderItem = new Schema({
  product: ref('Product', { required: true }), variant: ref('Variant', { required: true }), name: String, slug: String, variantTitle: String, shadeHex: String, sku: String, image: String, hsn: String, gstRate: Number, categories: [Schema.Types.ObjectId], returnable: Boolean, gift: { type: Boolean, default: false },
  qty: { type: Number, min: 1, required: true }, mrp: paise(), unitPrice: paise(), subtotal: paise(), discount: paise(), taxable: paise(), tax: paise(), total: paise(), returnedQty: { type: Number, default: 0, min: 0 },
});
const order = mk({
  number: { type: String, required: true }, customer: ref('Customer'), contact: { name: String, email: String, phone: String }, accessTokenHash: { type: String, select: false }, address, billingAddress: address, gstin: String,
  status: { type: String, enum: ORDER_STATUSES, required: true }, paymentStatus: { type: String, enum: ['pending', 'cod_due', 'paid', 'failed', 'partially_refunded', 'refunded', 'void'], required: true }, paymentMethod: { type: String, enum: ['online', 'cod', 'wallet'], required: true },
  items: [orderItem], subtotal: paise(), discountTotal: paise(), couponCode: String, promotions: [{ promotion: ref('Promotion'), code: String, name: String, amount: Number, freeShipping: Boolean, _id: false }], shippingMethod: { id: Schema.Types.ObjectId, name: String }, shippingFee: paise(), codFee: paise(), taxTotal: paise(), taxSplit: { cgst: Number, sgst: Number, igst: Number }, taxInclusive: { type: Boolean, default: true }, total: paise(), walletUsed: paise(), amountDue: paise(), refundedTotal: paise(), currency: { type: String, default: 'INR' },
  estimatedDelivery: { from: Date, to: Date }, history: [{ status: String, note: String, by: String, at: Date, customerVisible: { type: Boolean, default: true }, _id: false }], notes: [{ text: String, by: String, at: Date }], customerNote: String,
  cancellation: { reason: String, by: String, at: Date }, cancelRequest: { reason: String, at: Date, status: String, note: String }, invoiceNumber: String, invoicedAt: Date, idempotencyKey: String, paymentExpiresAt: Date, isTest: { type: Boolean, default: false }, stockState: { type: String, enum: ['reserved', 'released', 'deducted'], default: 'reserved' }, placedAt: Date, deliveredAt: Date, recoveredCart: Boolean, campaign: ref('Campaign'), cashbackEarned: Number,
});
order.index({ number: 1 }, { unique: true });
order.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
order.index({ invoiceNumber: 1 }, { unique: true, partialFilterExpression: { invoiceNumber: { $type: 'string' } } });
order.index({ customer: 1, createdAt: -1 });
order.index({ status: 1, createdAt: -1 });
order.index({ createdAt: -1 });
order.index({ 'contact.email': 1 });
order.index({ 'contact.phone': 1 });
order.index({ status: 1, paymentExpiresAt: 1 });
export const Order = model<any>('Order', order);

const payment = mk({
  order: ref('Order', { required: true }), orderNumber: String, customer: ref('Customer'), provider: { type: String, enum: ['razorpay', 'test', 'cod', 'wallet'], required: true }, method: String, status: { type: String, enum: ['created', 'pending', 'authorized', 'captured', 'failed', 'expired'], default: 'created' }, amount: paise(), currency: { type: String, default: 'INR' }, gatewayOrderId: String, gatewayPaymentId: String, reference: String, error: String, attempts: [{ gatewayPaymentId: String, status: String, method: String, error: String, at: Date, _id: false }], capturedAt: Date, refunded: paise(), reconciledAt: Date, mismatch: String,
});
payment.index({ gatewayOrderId: 1 }, { unique: true, partialFilterExpression: { gatewayOrderId: { $type: 'string' } } });
payment.index({ gatewayPaymentId: 1 });
payment.index({ order: 1 });
payment.index({ status: 1, createdAt: -1 });
export const Payment = model<any>('Payment', payment);

const webhookEvent = mk({ provider: { type: String, required: true }, eventId: { type: String, required: true }, type: String, payload: Schema.Types.Mixed, status: { type: String, enum: ['received', 'processed', 'failed', 'ignored'], default: 'received' }, error: String, processedAt: Date });
webhookEvent.index({ provider: 1, eventId: 1 }, { unique: true });
webhookEvent.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 });
export const WebhookEvent = model<any>('WebhookEvent', webhookEvent);

const refund = mk({
  number: String, order: ref('Order', { required: true }), orderNumber: String, customer: ref('Customer'), payment: ref('Payment'), returnRequest: ref('ReturnRequest'), amount: paise({ required: true }), destination: { type: String, enum: ['gateway', 'wallet', 'manual'], required: true }, status: { type: String, enum: ['pending_approval', 'processing', 'completed', 'failed', 'rejected'], default: 'pending_approval' }, reason: String, gatewayPaymentId: String, gatewayRefundId: String, reference: String, error: String, by: String, approvedBy: String, completedAt: Date,
});
refund.index({ order: 1 });
refund.index({ status: 1, createdAt: -1 });
refund.index({ gatewayRefundId: 1 });
export const Refund = model<any>('Refund', refund);

const returnRequest = mk({
  number: { type: String, required: true }, order: ref('Order', { required: true }), orderNumber: String, customer: ref('Customer'), items: [{ item: Schema.Types.ObjectId, name: String, variantTitle: String, sku: String, image: String, qty: Number, amount: Number, receivedQty: Number, condition: { type: String, enum: ['sellable', 'damaged', 'missing', null], default: null }, _id: false }], reason: String, details: String, images: [String], refundTo: { type: String, enum: ['original', 'wallet'], default: 'original' }, amount: paise(),
  status: { type: String, enum: ['requested', 'info_needed', 'approved', 'rejected', 'received', 'inspected', 'refunded', 'cancelled'], default: 'requested' }, messages: [{ from: String, text: String, at: Date, _id: false }], history: [{ status: String, note: String, by: String, at: Date, _id: false }], inspectionNote: String,
});
returnRequest.index({ number: 1 }, { unique: true });
returnRequest.index({ order: 1 });
returnRequest.index({ customer: 1, createdAt: -1 });
returnRequest.index({ status: 1, createdAt: -1 });
export const ReturnRequest = model<any>('ReturnRequest', returnRequest);

const promotion = mk({
  name: { type: String, required: true }, code: { type: String, uppercase: true, trim: true }, automatic: { type: Boolean, default: false }, description: { type: String, default: '' }, type: { type: String, enum: ['percent', 'fixed', 'free_shipping', 'bxgy', 'bundle', 'free_gift'], required: true }, value: { type: Number, default: 0 }, maxDiscount: { type: Number, default: null }, minOrder: paise(), minQty: { type: Number, default: 0 },
  products: [ref('Product')], categories: [ref('Category')], excludeProducts: [ref('Product')],
  bxgy: { buyQty: Number, getQty: Number, percentOff: { type: Number, default: 100 }, getProducts: [ref('Product')] }, bundle: { products: [ref('Product')], price: Number }, giftVariant: ref('Variant'),
  firstOrderOnly: { type: Boolean, default: false }, prepaidOnly: { type: Boolean, default: false }, segment: ref('Segment'), customers: [ref('Customer')], usageLimit: { type: Number, default: null }, perCustomerLimit: { type: Number, default: null }, usedCount: { type: Number, default: 0 },
  startsAt: Date, endsAt: Date, active: { type: Boolean, default: true }, showOnSite: { type: Boolean, default: true }, archivedAt: Date,
});
promotion.index({ code: 1 }, { unique: true, partialFilterExpression: { code: { $gt: '' } } });
promotion.index({ active: 1, automatic: 1 });
export const Promotion = model<any>('Promotion', promotion);

const usage = mk({ promotion: ref('Promotion', { required: true }), order: ref('Order', { required: true }), customer: ref('Customer'), email: String, amount: paise(), voided: { type: Boolean, default: false } });
usage.index({ promotion: 1, order: 1 }, { unique: true });
usage.index({ promotion: 1, email: 1 });
export const CouponUsage = model<any>('CouponUsage', usage);

const shipment = mk({
  order: ref('Order', { required: true }), orderNumber: String, provider: { type: String, default: 'manual' }, direction: { type: String, enum: ['forward', 'return'], default: 'forward' }, returnRequest: ref('ReturnRequest'), courier: String, awb: String, trackingUrl: String, labelUrl: String, providerOrderId: String, providerShipmentId: String, status: { type: String, enum: ['created', 'awb_assigned', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'rto', 'cancelled'], default: 'created' }, weightGrams: Number, events: [{ status: String, description: String, location: String, at: Date, _id: false }], error: String, by: String,
});
shipment.index({ order: 1 });
shipment.index({ awb: 1 });
shipment.index({ status: 1, createdAt: -1 });
export const Shipment = model<any>('Shipment', shipment);

const zone = mk({ name: { type: String, required: true }, states: [String], pincodePrefixes: [String], surcharge: paise(), codAllowed: { type: Boolean, default: true }, minDays: { type: Number, default: 3 }, maxDays: { type: Number, default: 6 }, active: { type: Boolean, default: true }, priority: { type: Number, default: 0 } });
export const ShippingZone = model<any>('ShippingZone', zone);
const pincode = mk({ pincode: { type: String, required: true }, city: String, state: String, serviceable: { type: Boolean, default: true }, cod: { type: Boolean, default: true }, minDays: Number, maxDays: Number });
pincode.index({ pincode: 1 }, { unique: true });
export const Pincode = model<any>('Pincode', pincode);
const shippingMethod = mk({ name: { type: String, required: true }, description: { type: String, default: '' }, fee: paise(), freeAbove: { type: Number, default: null }, extraDays: { type: Number, default: 0 }, active: { type: Boolean, default: true }, order: { type: Number, default: 0 } });
export const ShippingMethod = model<any>('ShippingMethod', shippingMethod);

const walletTx = mk({
  customer: ref('Customer', { required: true }), type: { type: String, enum: ['cashback', 'promo', 'referral', 'refund', 'adjustment', 'redeem', 'redeem_reversal', 'expiry', 'reversal'], required: true }, amount: { type: Number, required: true, validate: Number.isInteger }, balanceAfter: { type: Number, required: true }, remaining: { type: Number, default: 0 }, expiresAt: Date, order: ref('Order'), refund: ref('Refund'), campaign: ref('CashbackCampaign'), note: String, by: { type: String, default: 'System' }, key: { type: String, required: true },
});
walletTx.index({ key: 1 }, { unique: true });
walletTx.index({ customer: 1, createdAt: -1 });
walletTx.index({ expiresAt: 1, remaining: 1 });
export const WalletTransaction = model<any>('WalletTransaction', walletTx);
const cashback = mk({ name: { type: String, required: true }, percent: { type: Number, min: 0, max: 100, required: true }, maxCashback: { type: Number, default: null }, minOrder: paise(), categories: [ref('Category')], prepaidOnly: { type: Boolean, default: false }, firstOrderOnly: { type: Boolean, default: false }, expiryDays: { type: Number, default: 90 }, startsAt: Date, endsAt: Date, active: { type: Boolean, default: true } });
export const CashbackCampaign = model<any>('CashbackCampaign', cashback);
