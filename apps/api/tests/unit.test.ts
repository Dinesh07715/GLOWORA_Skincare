import { describe, expect, it } from 'vitest';
import { allocate, formatINR, pct } from '../src/lib/money.js';
import { cleanHtml, resolveRange, slugify, zLink, zPhone } from '../src/lib/util.js';
import { toCsv } from '../src/services/documents.js';
import { TRANSITIONS } from '../src/services/orders.js';
import { mapCourierStatus } from '../src/providers/courier.js';
import { decrypt, encrypt, verifyPassword } from '../src/lib/crypto.js';

describe('money', () => {
  it('splits an amount without losing or inventing a paisa', () => { for (let i = 0; i < 300; i++) { const w = Array.from({ length: 1 + (i % 7) }, () => Math.floor(Math.random() * 99999)), sum = w.reduce((a, b) => a + b, 0), t = Math.floor(Math.random() * sum * 1.2), out = allocate(t, w); expect(out.reduce((a, b) => a + b, 0)).toBe(Math.min(t, sum)); out.forEach((x, k) => expect(x).toBeLessThanOrEqual(w[k]!)); } });
  it('rounds percentages and formats rupees', () => { expect(pct(333, 10)).toBe(33); expect(formatINR(12345600)).toBe('₹1,23,456'); expect(formatINR(4950)).toBe('₹49.50'); });
});
describe('input safety', () => {
  it('removes scripts from page content', () => expect(cleanHtml('<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:alert(1)">a</a></p>')).toBe('<p>Hi<a>a</a></p>'));
  it('accepts only safe links', () => { for (const bad of ['javascript:alert(1)', '//evil.test', 'data:text/html,x']) expect(zLink.safeParse(bad).success).toBe(false); for (const ok of ['/shop', 'https://a.in', '']) expect(zLink.safeParse(ok).success).toBe(true); });
  it('normalises Indian phone numbers', () => { expect(zPhone.parse('+91 98765 43210')).toBe('9876543210'); expect(zPhone.parse('09876543210')).toBe('9876543210'); expect(zPhone.parse('9198765432')).toBe('9198765432'); expect(zPhone.safeParse('12345').success).toBe(false); });
  it('stops formulas in exported sheets', () => expect(toCsv({ title: 't', columns: [{ key: 'a', label: 'A' }], rows: [{ a: '=HYPERLINK("x")' }] })).toContain(`"'=HYPERLINK(""x"")"`));
  it('encrypts and rejects tampering', async () => { const e = encrypt('secret'); expect(decrypt(e)).toBe('secret'); expect(() => decrypt(e.slice(0, -4) + 'AAAA')).toThrow(); expect(await verifyPassword('x', null)).toBe(false); });
  it('makes slugs', () => expect(slugify('  Crème & Glow 10% ')).toBe('creme-and-glow-10'));
});
describe('order steps', () => {
  it('never leaves a final state', () => { for (const s of ['delivered', 'cancelled', 'rto_received'] as const) expect(TRANSITIONS[s]).toEqual([]); expect(TRANSITIONS.shipped).not.toContain('cancelled'); });
  it('reads courier wording', () => { expect(mapCourierStatus('RTO Delivered')).toBe('rto'); expect(mapCourierStatus('Undelivered')).toBe('failed'); expect(mapCourierStatus('OUT FOR DELIVERY')).toBe('out_for_delivery'); expect(mapCourierStatus('Delivered')).toBe('delivered'); });
  it('uses Indian day boundaries', () => { const r = resolveRange({ range: 'custom', from: '2026-04-01', to: '2026-04-01' }); expect(r.from.toISOString()).toBe('2026-03-31T18:30:00.000Z'); expect(+r.to - +r.from).toBe(86400000); });
});
