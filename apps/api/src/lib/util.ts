import sanitizeHtml from 'sanitize-html';
import mongoose from 'mongoose';
import { z } from 'zod';

export const slugify = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const rx = (s: string) => new RegExp(escapeRegex(s.trim().slice(0, 100)), 'i');
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const oid = (s: string) => new mongoose.Types.ObjectId(s);

export const cleanHtml = (html: string) => sanitizeHtml(html, {
  allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'a', 'blockquote', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'span', 'div', 'figure', 'figcaption'],
  allowedAttributes: { a: ['href', 'title', 'target', 'rel'], img: ['src', 'alt', 'width', 'height', 'loading'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
  allowedSchemes: ['https', 'http', 'mailto', 'tel'],
  transformTags: { a: (t, a) => ({ tagName: t, attribs: a.target === '_blank' ? { ...a, rel: 'noopener noreferrer' } : a }) },
});
export const plain = (s: string) => sanitizeHtml(s, { allowedTags: [], allowedAttributes: {}, disallowedTagsMode: 'discard' }).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

/* Shared validators */
export const zId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const zEmail = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const zPhone = z.string().trim().transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));
export const zPassword = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters').regex(/[a-zA-Z]/, 'Include a letter').regex(/\d/, 'Include a number');
export const zPaise = z.number().int().min(0).max(1_000_000_000);
export const zText = (max = 200) => z.string().trim().max(max).transform(plain);
export const zReq = (max = 200) => z.string().trim().min(1, 'This field is required').max(max).transform(plain).pipe(z.string().min(1, 'This field is required'));
export const zHtml = z.string().max(100_000).transform(cleanHtml);
/** Links: site-relative or http(s) only, so javascript: URLs cannot be stored. */
export const zLink = z.string().trim().max(500).refine((v) => v === '' || /^(\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(v), 'Use a link that starts with / or https://');
export const zUrlImage = z.string().trim().max(1000).refine((v) => v === '' || /^(\/media\/|https?:\/\/)/.test(v), 'Upload an image or use an https:// address');
export const zDate = z.coerce.date();
export const zDateOpt = z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional());
export const zPincode = z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');
export const zSlug = z.string().trim().max(120).transform(slugify).optional();
export const zSeo = z.object({ title: zText(120).optional(), description: zText(320).optional(), keywords: zText(300).optional(), ogImage: zUrlImage.optional(), noindex: z.boolean().optional() }).optional();
export const pageQuery = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), q: z.string().trim().max(100).optional() });
export const qBool = z.enum(['true', 'false']).transform((v) => v === 'true');

export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'] as const;
export const zAddress = z.object({
  name: zReq(80), phone: zPhone, line1: zReq(200), line2: zText(200).optional().default(''), landmark: zText(120).optional().default(''),
  city: zReq(80), state: z.enum(STATES), pincode: zPincode, type: z.enum(['home', 'work', 'other']).default('home'),
});
export type AddressInput = z.infer<typeof zAddress>;

/** Indian Standard Time day boundaries for reports and dashboards. */
const IST = 330 * 60_000;
export const istDayStart = (d = new Date()) => { const t = new Date(d.getTime() + IST); t.setUTCHours(0, 0, 0, 0); return new Date(t.getTime() - IST); };
export const istMonthStart = (d = new Date(), offset = 0) => { const t = new Date(d.getTime() + IST); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + offset, 1) - IST); };
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
export const RANGES = ['today', 'yesterday', 'last7', 'last30', 'last90', 'this_month', 'last_month', 'custom'] as const;
export const rangeQuery = z.object({ range: z.enum(RANGES).default('last30'), from: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), to: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional() });
export function resolveRange(q: { range: (typeof RANGES)[number]; from?: string; to?: string }): { from: Date; to: Date } {
  const today = istDayStart(), end = addDays(today, 1);
  switch (q.range) {
    case 'today': return { from: today, to: end };
    case 'yesterday': return { from: addDays(today, -1), to: today };
    case 'last7': return { from: addDays(today, -6), to: end };
    case 'last90': return { from: addDays(today, -89), to: end };
    case 'this_month': return { from: istMonthStart(), to: end };
    case 'last_month': return { from: istMonthStart(new Date(), -1), to: istMonthStart() };
    case 'custom': {
      const p = (s: string) => new Date(s + 'T00:00:00+05:30');
      const from = q.from ? p(q.from) : addDays(today, -29), to = q.to ? addDays(p(q.to), 1) : end;
      return from < to ? { from, to } : { from: to, to: addDays(from, 1) };
    }
    default: return { from: addDays(today, -29), to: end };
  }
}
