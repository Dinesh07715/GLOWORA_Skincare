import { env } from '../config/env.js';
import { hmacSha256, randomToken, safeEqual } from '../lib/crypto.js';
import { callJson } from './http.js';

export interface GatewayPayment { id: string; status: 'authorized' | 'captured' | 'failed' | 'pending'; amount: number; method?: string; error?: string; reference?: string }
export interface GatewayEvent { eventId: string; type: string; gatewayOrderId?: string; payment?: GatewayPayment; refund?: { id: string; receipt?: string; status: 'processed' | 'failed' | 'pending'; paymentId: string } }
export interface PaymentGateway {
  name: 'razorpay' | 'test'; publicConfig(): Record<string, unknown>;
  createOrder(i: { amount: number; receipt: string }): Promise<{ id: string }>;
  verifyCheckout(i: { gatewayOrderId: string; gatewayPaymentId: string; signature: string }): boolean;
  fetchPayment(id: string): Promise<GatewayPayment>;
  fetchOrderPayments(orderId: string): Promise<GatewayPayment[]>;
  capture(id: string, amount: number): Promise<GatewayPayment>;
  refund(i: { paymentId: string; amount: number; receipt: string }): Promise<{ id: string; status: 'processed' | 'failed' | 'pending' }>;
  fetchRefund(paymentId: string, refundId: string): Promise<{ id: string; status: 'processed' | 'failed' | 'pending' }>;
  parseWebhook(raw: Buffer, headers: Record<string, any>): GatewayEvent | null;
}

const rzpStatus = (s: string): GatewayPayment['status'] => (s === 'captured' || s === 'refunded' ? 'captured' : s === 'authorized' ? 'authorized' : s === 'failed' ? 'failed' : 'pending');
const mapPayment = (p: any): GatewayPayment => ({ id: p.id, status: rzpStatus(p.status), amount: p.amount, method: p.method, error: p.error_description ?? undefined, reference: p.acquirer_data?.rrn ?? p.acquirer_data?.bank_transaction_id ?? p.acquirer_data?.auth_code ?? undefined });
const refStatus = (s: string) => (s === 'processed' ? 'processed' : s === 'failed' ? 'failed' : 'pending') as 'processed' | 'failed' | 'pending';

const razorpay: PaymentGateway = (() => {
  const call = (path: string, json?: unknown) => callJson('https://api.razorpay.com/v1' + path, { method: json ? 'POST' : 'GET', json, headers: { authorization: 'Basic ' + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64') } });
  return {
    name: 'razorpay', publicConfig: () => ({ keyId: env.RAZORPAY_KEY_ID }),
    createOrder: async (i) => ({ id: (await call('/orders', { amount: i.amount, currency: 'INR', receipt: i.receipt, payment_capture: 1 })).id }),
    verifyCheckout: (i) => safeEqual(hmacSha256(env.RAZORPAY_KEY_SECRET!, `${i.gatewayOrderId}|${i.gatewayPaymentId}`), i.signature),
    fetchPayment: async (id) => mapPayment(await call(`/payments/${encodeURIComponent(id)}`)),
    fetchOrderPayments: async (id) => ((await call(`/orders/${encodeURIComponent(id)}/payments`)).items ?? []).map(mapPayment),
    capture: async (id, amount) => mapPayment(await call(`/payments/${encodeURIComponent(id)}/capture`, { amount, currency: 'INR' })),
    // Looks for a refund with our receipt first, so that a retry after a lost response cannot refund twice.
    refund: async (i) => {
      const prior = ((await call(`/payments/${encodeURIComponent(i.paymentId)}/refunds`)).items ?? []).find((r: any) => r.receipt === i.receipt && r.status !== 'failed');
      const r = prior ?? (await call(`/payments/${encodeURIComponent(i.paymentId)}/refund`, { amount: i.amount, receipt: i.receipt, speed: 'normal' }));
      return { id: r.id, status: refStatus(r.status) };
    },
    fetchRefund: async (p, id) => { const r = await call(`/payments/${encodeURIComponent(p)}/refunds/${encodeURIComponent(id)}`); return { id: r.id, status: refStatus(r.status) }; },
    parseWebhook: (raw, h) => {
      const sig = String(h['x-razorpay-signature'] ?? '');
      if (!env.RAZORPAY_WEBHOOK_SECRET || !safeEqual(hmacSha256(env.RAZORPAY_WEBHOOK_SECRET, raw), sig)) return null;
      const e = JSON.parse(raw.toString('utf8')), p = e.payload?.payment?.entity, r = e.payload?.refund?.entity;
      return { eventId: String(h['x-razorpay-event-id'] ?? `${e.event}:${r?.id ?? p?.id}:${e.created_at}`), type: e.event, gatewayOrderId: p?.order_id, payment: p && !String(e.event).startsWith('refund.') ? mapPayment(p) : undefined, refund: r ? { id: r.id, receipt: r.receipt ?? undefined, status: refStatus(r.status), paymentId: r.payment_id } : undefined };
    },
  };
})();

/** Simulated gateway for development and tests. env.ts refuses to start in production with it switched on. No money moves. */
export const TEST_SECRET = 'test-gateway:' + env.APP_SECRET;
const testPayments = new Map<string, GatewayPayment & { orderId: string }>();
const testGateway: PaymentGateway = {
  name: 'test', publicConfig: () => ({ test: true }),
  createOrder: async () => ({ id: 'test_order_' + randomToken(10) }),
  verifyCheckout: (i) => safeEqual(hmacSha256(TEST_SECRET, `${i.gatewayOrderId}|${i.gatewayPaymentId}`), i.signature),
  fetchPayment: async (id) => { const p = testPayments.get(id); if (!p) throw new Error('Unknown test payment'); return p; },
  fetchOrderPayments: async (o) => [...testPayments.values()].filter((p) => p.orderId === o),
  capture: async (id) => { const p = testPayments.get(id)!; p.status = 'captured'; return p; },
  refund: async (i) => ({ id: 'test_rfnd_' + i.receipt, status: 'processed' }),
  fetchRefund: async (_p, id) => ({ id, status: 'processed' }),
  parseWebhook: (raw, h) => (safeEqual(hmacSha256(TEST_SECRET, raw), String(h['x-test-signature'] ?? '')) ? JSON.parse(raw.toString('utf8')) : null),
};
export function simulateTestPayment(orderId: string, amount: number, outcome: 'success' | 'failure' | 'pending') {
  const id = 'test_pay_' + randomToken(10), p = { id, orderId, amount, method: 'test', status: outcome === 'success' ? 'captured' : outcome === 'failure' ? 'failed' : 'pending', error: outcome === 'failure' ? 'Declined by the test gateway' : undefined } as GatewayPayment & { orderId: string };
  testPayments.set(id, p);
  return { payment: p, signature: hmacSha256(TEST_SECRET, `${orderId}|${id}`) };
}

export const razorpayConfigured = () => !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
export const gateway = (): PaymentGateway | null => (razorpayConfigured() ? razorpay : env.PAYMENT_TEST_MODE ? testGateway : null);
export const gatewayByName = (n: string): PaymentGateway | null => (n === 'razorpay' && razorpayConfigured() ? razorpay : n === 'test' && env.PAYMENT_TEST_MODE ? testGateway : null);
