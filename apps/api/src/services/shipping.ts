import { Pincode, ShippingMethod, ShippingZone } from '../models/index.js';
import { addDays } from '../lib/util.js';
import { getSettings } from './settings.js';

export interface Service { serviceable: boolean; cod: boolean; minDays: number; maxDays: number; surcharge: number; city?: string; state?: string; zone?: string }
/** An exact PIN code entry wins, then the best matching zone, then the store default. */
export async function checkPincode(pin: string, state?: string): Promise<Service> {
  const s = (await getSettings()).shipping;
  const exact: any = await Pincode.findOne({ pincode: pin }).lean();
  const zones: any[] = await ShippingZone.find({ active: true }).sort({ priority: -1 }).lean();
  const st = exact?.state ?? state;
  const zone = zones.find((z) => z.pincodePrefixes.some((p: string) => p && pin.startsWith(p))) ?? zones.find((z) => st && z.states.includes(st));
  const base = { minDays: zone?.minDays ?? s.defaultMinDays, maxDays: zone?.maxDays ?? s.defaultMaxDays, surcharge: zone?.surcharge ?? 0, zone: zone?.name };
  if (exact) return { ...base, serviceable: exact.serviceable, cod: exact.serviceable && exact.cod && (zone?.codAllowed ?? true), minDays: exact.minDays ?? base.minDays, maxDays: exact.maxDays ?? base.maxDays, city: exact.city, state: exact.state };
  if (zone) return { ...base, serviceable: true, cod: zone.codAllowed };
  return { ...base, serviceable: s.serviceableByDefault, cod: s.serviceableByDefault };
}
export async function shippingOptions(merchandise: number, svc?: Service) {
  const s = (await getSettings()).shipping;
  const methods: any[] = await ShippingMethod.find({ active: true }).sort({ order: 1, _id: 1 }).lean();
  const now = new Date();
  return methods.map((m) => {
    const free = m.freeAbove != null && merchandise >= m.freeAbove;
    const min = s.dispatchDays + (svc?.minDays ?? s.defaultMinDays) + m.extraDays, max = s.dispatchDays + (svc?.maxDays ?? s.defaultMaxDays) + m.extraDays;
    return { id: String(m._id), name: m.name as string, description: m.description as string, fee: free ? 0 : m.fee + (svc?.surcharge ?? 0), freeAbove: m.freeAbove as number | null, from: addDays(now, Math.max(0, min)), to: addDays(now, Math.max(1, min, max)) };
  });
}
