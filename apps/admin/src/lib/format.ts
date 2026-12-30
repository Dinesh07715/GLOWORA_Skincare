export { inr, day, dayTime, cx, plural, STATES } from './shared';
export const num = (n: number) => new Intl.NumberFormat('en-IN').format(n ?? 0);
export const compactInr = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 }).format(paise / 100);
export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'plain';
/** Plain words and a tone for every status the server can return. */
export const STATUS: Record<string, [string, Tone]> = {
  pending_payment: ['Waiting for payment', 'plain'], placed: ['New order', 'info'], confirmed: ['Confirmed', 'info'], processing: ['Processing', 'info'], packed: ['Packed', 'info'], shipped: ['Shipped', 'info'], out_for_delivery: ['Out for delivery', 'info'], delivery_failed: ['Delivery failed', 'bad'], delivered: ['Delivered', 'good'], rto_initiated: ['Coming back', 'warn'], rto_received: ['Returned to you', 'plain'], cancelled: ['Cancelled', 'plain'],
  pending: ['Pending', 'warn'], cod_due: ['Cash to collect', 'warn'], paid: ['Paid', 'good'], failed: ['Failed', 'bad'], partially_refunded: ['Partly refunded', 'plain'], refunded: ['Refunded', 'plain'], void: ['Not charged', 'plain'],
  created: ['Created', 'plain'], authorized: ['Authorised', 'warn'], captured: ['Received', 'good'], expired: ['Expired', 'plain'], awb_assigned: ['Courier booked', 'info'], in_transit: ['On the way', 'info'], rto: ['Coming back', 'warn'],
  pending_approval: ['Needs approval', 'warn'], completed: ['Completed', 'good'], rejected: ['Rejected', 'bad'], requested: ['New request', 'warn'], info_needed: ['Waiting for customer', 'plain'], approved: ['Approved', 'good'], received: ['Parcel received', 'info'], inspected: ['Checked', 'info'],
  draft: ['Draft', 'plain'], published: ['On website', 'good'], inactive: ['Switched off', 'plain'], archived: ['Archived', 'plain'], active: ['Active', 'good'], disabled: ['Switched off', 'bad'], unverified: ['Email not confirmed', 'plain'], deleted: ['Deleted', 'plain'], hidden: ['Hidden', 'plain'],
  open: ['Open', 'warn'], in_progress: ['In progress', 'info'], resolved: ['Resolved', 'good'], closed: ['Closed', 'plain'], queued: ['Waiting to send', 'plain'], sent: ['Sent', 'good'], not_configured: ['Not sent: channel not set up', 'warn'], suppressed: ['Not sent: customer opted out', 'plain'], scheduled: ['Scheduled', 'info'], sending: ['Sending', 'info'], subscribed: ['Subscribed', 'good'], unsubscribed: ['Unsubscribed', 'plain'], waiting: ['Waiting', 'warn'], notified: ['Told', 'good'], processed: ['Processed', 'good'], ignored: ['Ignored', 'plain'],
};
export const label = (s: string) => STATUS[s]?.[0] ?? (s ? s[0]!.toUpperCase() + s.slice(1).replace(/_/g, ' ') : '');
export const METHOD: Record<string, string> = { online: 'Online', cod: 'Cash on delivery', wallet: 'Wallet' };
export const RANGES: [string, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['last7', 'Last 7 days'], ['last30', 'Last 30 days'], ['last90', 'Last 90 days'], ['this_month', 'This month'], ['last_month', 'Last month'], ['custom', 'Choose dates']];
/** All times in the dashboard are Indian time, whatever the computer is set to. */
export const toLocal = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16) : '');
export const fromLocal = (s: string) => (s ? new Date(`${s}:00+05:30`).toISOString() : null);
export const at = (o: any, path: string) => path.split('.').reduce((v, k) => v?.[k], o);
export function setAt(o: any, path: string, value: unknown): any { const [k, ...rest] = path.split('.') as [string, ...string[]]; const c: any = Array.isArray(o) ? [...o] : { ...o }; c[k] = rest.length ? setAt(c[k] ?? (/^\d+$/.test(rest[0]!) ? [] : {}), rest.join('.'), value) : value; return c; }
