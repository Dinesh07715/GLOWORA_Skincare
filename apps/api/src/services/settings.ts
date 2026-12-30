import { z } from 'zod';
import { Setting } from '../models/index.js';
import { STATES, zEmail, zLink, zPaise, zReq, zText, zUrlImage } from '../lib/util.js';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #7A2E3B');
const emailOrBlank = z.union([z.literal(''), zEmail]);
const linkItem = z.object({ label: zReq(60), link: zLink });
const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Every setting, its validation and its default. Secrets never live here: they come from environment variables. */
export const settingSchemas = {
  store: z.object({
    name: zReq(80).default('Glowora'), tagline: zText(160).default('Skin first. Colour second.'), logo: zUrlImage.default(''), favicon: zUrlImage.default(''),
    email: emailOrBlank.default(''), phone: zText(30).default(''), whatsapp: zText(20).default(''), supportHours: zText(120).default(''),
    legalName: zText(160).default(''), address: zText(300).default(''), city: zText(80).default(''), state: z.enum(STATES).default('Maharashtra'), pincode: zText(6).default(''),
    grievanceOfficer: zText(200).default(''), currency: z.literal('INR').default('INR'), timezone: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
  }),
  appearance: z.object({ primary: hex.default('#6B1D3A'), accent: hex.default('#D9482B'), background: hex.default('#FFFFFF') }),
  announcements: z.object({ enabled: z.boolean().default(true), items: z.array(z.object({ text: zReq(160), link: zLink.default(''), startsAt: z.string().default(''), endsAt: z.string().default('') })).max(10).default([]) }),
  navigation: z.object({ promoLinks: z.array(linkItem).max(8).default([{ label: 'Offers', link: '/offers' }]) }),
  footer: z.object({
    about: zText(400).default(''), copyright: zText(200).default(''),
    columns: z.array(z.object({ title: zReq(60), links: z.array(linkItem).max(12) })).max(5).default([
      { title: 'Shop', links: [{ label: 'New arrivals', link: '/collections/new-arrivals' }, { label: 'Best sellers', link: '/collections/best-sellers' }, { label: 'Offers', link: '/offers' }, { label: 'All products', link: '/shop' }] },
      { title: 'Help', links: [{ label: 'Track your order', link: '/track' }, { label: 'FAQ', link: '/faq' }, { label: 'Contact us', link: '/contact' }, { label: 'Store locator', link: '/stores' }] },
      { title: 'Company', links: [{ label: 'About us', link: '/pages/about-us' }, { label: 'Blog', link: '/blog' }, { label: 'Careers', link: '/careers' }, { label: 'Influencer collaboration', link: '/collaborate' }] },
      { title: 'Policies', links: [{ label: 'Privacy', link: '/pages/privacy-policy' }, { label: 'Terms', link: '/pages/terms-and-conditions' }, { label: 'Shipping', link: '/pages/shipping-policy' }, { label: 'Returns', link: '/pages/return-policy' }, { label: 'Refunds', link: '/pages/refund-policy' }, { label: 'Cancellations', link: '/pages/cancellation-policy' }, { label: 'Cashback', link: '/pages/cashback-policy' }] },
    ]),
  }),
  social: z.object({ instagram: zLink.default(''), facebook: zLink.default(''), youtube: zLink.default(''), pinterest: zLink.default(''), x: zLink.default('') }),
  seo: z.object({ title: zText(120).default(''), description: zText(320).default(''), ogImage: zUrlImage.default(''), gaMeasurementId: z.string().trim().regex(/^(G-[A-Z0-9]+)?$/, 'Looks like G-XXXXXXX').default('') }),
  tax: z.object({ pricesIncludeTax: z.boolean().default(true), gstin: zText(15).default(''), shippingGstRate: z.number().min(0).max(100).default(18) }),
  invoice: z.object({ prefix: z.string().trim().regex(/^[A-Z0-9/-]{1,8}$/i, 'Letters, numbers, - and / only').default('GLW'), footer: zText(400).default('This is a computer generated invoice.') }),
  payments: z.object({ online: z.boolean().default(true), cod: z.boolean().default(true), codFee: zPaise.default(0), codMinOrder: zPaise.default(0), codMaxOrder: zPaise.default(500000), paymentWindowMinutes: int(10, 1440).default(30) }),
  orders: z.object({ prefix: z.string().trim().regex(/^[A-Z0-9-]{1,6}$/i, 'Letters and numbers only').default('GW'), guestCheckout: z.boolean().default(true), autoConfirmPaid: z.boolean().default(true), minOrder: zPaise.default(0), customerCancelUntil: z.enum(['placed', 'confirmed', 'processing', 'packed']).default('processing') }),
  inventory: z.object({ lowStockThreshold: int(0, 10000).default(5), showLowStock: z.boolean().default(true) }),
  returns: z.object({ enabled: z.boolean().default(true), windowDays: int(0, 90).default(7), reasons: z.array(zReq(100)).min(1).max(15).default(['Damaged on arrival', 'Wrong item received', 'Item missing', 'Expired or near expiry', 'Quality not as expected']), cancelReasons: z.array(zReq(100)).min(1).max(15).default(['Ordered by mistake', 'Found a better price', 'Delivery is too slow', 'Want to change shade or address', 'Other']), refundShipping: z.boolean().default(false), autoRefundCancellations: z.boolean().default(true), wallet: z.boolean().default(true) }),
  shipping: z.object({ serviceableByDefault: z.boolean().default(true), defaultMinDays: int(0, 60).default(4), defaultMaxDays: int(0, 60).default(7), dispatchDays: int(0, 15).default(1), courier: z.enum(['manual', 'shiprocket']).default('manual'), packageLength: int(1, 200).default(15), packageWidth: int(1, 200).default(12), packageHeight: int(1, 200).default(8) }),
  wallet: z.object({ enabled: z.boolean().default(false), maxRedeemPercent: int(1, 100).default(50), maxRedeemPerOrder: zPaise.default(50000), minOrderToRedeem: zPaise.default(0), creditDelayDays: int(0, 60).default(7), referralEnabled: z.boolean().default(false), referrerReward: zPaise.default(10000), refereeReward: zPaise.default(5000), referralMinOrder: zPaise.default(49900), rewardExpiryDays: int(1, 730).default(90) }),
  reviews: z.object({ enabled: z.boolean().default(true), purchaseRequired: z.boolean().default(true), autoApprove: z.boolean().default(false), allowImages: z.boolean().default(true), helpfulVotes: z.boolean().default(true), editDays: int(0, 365).default(30) }),
  notifications: z.object({ adminEmails: z.array(zEmail).max(10).default([]), abandonedCart: z.boolean().default(false), abandonedAfterHours: int(1, 168).default(4) }),
  customers: z.object({ requireEmailVerification: z.boolean().default(false), phoneOtp: z.boolean().default(false), googleLogin: z.boolean().default(false) }),
} as const;
export type SettingKey = keyof typeof settingSchemas;
export type Settings = { [K in SettingKey]: z.infer<(typeof settingSchemas)[K]> };

let cache: { at: number; value: Settings } | null = null;
export const clearSettingsCache = () => { cache = null; };
export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  const rows = await Setting.find().lean();
  const stored = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));
  const value = Object.fromEntries(Object.entries(settingSchemas).map(([k, s]) => {
    const parsed = s.safeParse(stored[k] ?? {});
    return [k, parsed.success ? parsed.data : s.parse({})];
  })) as Settings;
  cache = { at: Date.now(), value };
  return value;
}
export async function saveSetting<K extends SettingKey>(key: K, value: Settings[K]) {
  await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
  clearSettingsCache();
}
