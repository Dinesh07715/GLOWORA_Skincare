import { Brand, Category, Collection, Product, Review, Variant } from '../models/index.js';
import { onJob } from './jobs.js';
import { rx, addDays } from '../lib/util.js';

export const dealLive = (v: any, now = new Date()) => v.dealPrice != null && v.dealPrice < v.price && (!v.dealStart || v.dealStart <= now) && (!v.dealEnd || v.dealEnd > now);
export const effectivePrice = (v: any, now = new Date()): number => (dealLive(v, now) ? v.dealPrice : v.price);
export const available = (v: any) => Math.max(0, v.onHand - v.reserved);
export const discountPct = (mrp: number, price: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);
export const variantTitle = (v: any) => [v.shade, v.size, v.pack].filter(Boolean).join(' / ');

/** Recomputes the listing fields that product cards, filters and sorting read. If something else saves the product meanwhile, it reads it again and retries. */
export async function syncProduct(id: unknown) { for (let i = 0; ; i++) try { return await syncOnce(id); } catch (e) { if (i > 4 || (e as Error).name !== 'VersionError') throw e; } }
async function syncOnce(id: unknown) {
  const p = await Product.findById(id); if (!p) return;
  const vs: any[] = await Variant.find({ product: id, active: true, archivedAt: null }).sort({ order: 1, _id: 1 }).lean();
  const now = new Date();
  const priced = vs.map((v) => ({ v, price: effectivePrice(v, now) }));
  const [brand, cats, stats] = await Promise.all([p.brand ? Brand.findById(p.brand).lean() : null, Category.find({ _id: { $in: p.categories } }).lean(), Review.aggregate([{ $match: { product: p._id, status: 'approved' } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }])]);
  if (priced.length) {
    const lead = priced.reduce((a, b) => (b.price < a.price ? b : a));
    p.minPrice = lead.price; p.minMrp = lead.v.mrp; p.maxPrice = Math.max(...priced.map((x) => x.price));
    p.discount = Math.max(...priced.map((x) => discountPct(x.v.mrp, x.price)));
  } else { p.minPrice = p.maxPrice = p.minMrp = p.discount = 0; }
  p.onDeal = vs.some((v) => dealLive(v, now));
  p.inStock = vs.some((v) => available(v) > 0);
  p.shades = vs.filter((v) => v.shade).map((v) => ({ variant: v._id, name: v.shade, hex: v.shadeHex, image: v.images[0]?.url, inStock: available(v) > 0 }));
  p.skus = vs.map((v) => v.sku);
  p.searchText = [(brand as any)?.name, ...cats.map((c: any) => c.name), ...vs.flatMap((v) => [v.shade, v.size, v.sku])].filter(Boolean).join(' ').slice(0, 2000);
  p.ratingAvg = Math.round((stats[0]?.avg ?? 0) * 10) / 10; p.ratingCount = stats[0]?.n ?? 0;
  if (p.status === 'published' && !p.publishedAt) p.publishedAt = now;
  await p.save();
}
onJob('sync_product', async ({ id }) => syncProduct(id));

/** Products whose scheduled deal has just started or ended need new listing prices. */
export async function refreshDeals() {
  const now = new Date(), since = new Date(now.getTime() - 10 * 60_000);
  const ids = await Variant.distinct('product', { dealPrice: { $ne: null }, $or: [{ dealStart: { $gte: since, $lte: now } }, { dealEnd: { $gte: since, $lte: now } }] });
  for (const id of ids) await syncProduct(id);
  const due = await Product.find({ status: 'draft', publishAt: { $ne: null, $lte: now } }).select('_id');
  for (const d of due) { await Product.updateOne({ _id: d._id }, { $set: { status: 'published', publishedAt: now }, $unset: { publishAt: 1 } }); await syncProduct(d._id); }
}

export const CARD = 'name slug brand images shades minPrice maxPrice minMrp discount onDeal inStock ratingAvg ratingCount badges shortDescription highlights publishedAt';
export const LIVE = { status: 'published', deletedAt: null } as const;
export const LISTED = { ...LIVE, visibility: 'visible' } as const;
export const SORTS: Record<string, any> = { popular: { soldCount: -1, ratingCount: -1, _id: -1 }, newest: { publishedAt: -1, _id: -1 }, price_asc: { minPrice: 1, _id: 1 }, price_desc: { minPrice: -1, _id: 1 }, rating: { ratingAvg: -1, ratingCount: -1, _id: 1 }, discount: { discount: -1, _id: 1 } };

/** Card shape sent to browsers: only public fields, plus the variant that quick add uses. */
export async function toCards(products: any[]) {
  const vs: any[] = await Variant.find({ product: { $in: products.map((p) => p._id) }, active: true, archivedAt: null }).sort({ order: 1, _id: 1 }).lean();
  const now = new Date();
  return products.map((p) => {
    const mine = vs.filter((v) => String(v.product) === String(p._id)), first = mine.find((v) => available(v) > 0) ?? mine[0];
    return {
      id: p._id, name: p.name, slug: p.slug, brand: p.brand?.name ? { name: p.brand.name, slug: p.brand.slug } : undefined, images: (p.images ?? []).slice(0, 4).map((i: any) => ({ url: i.url, alt: i.alt })),
      shades: p.shades ?? [], badges: p.badges ?? [], minPrice: p.minPrice, maxPrice: p.maxPrice, mrp: p.minMrp, discount: discountPct(p.minMrp, p.minPrice), onDeal: p.onDeal, dealEnd: mine.find((v) => dealLive(v, now))?.dealEnd, inStock: p.inStock,
      rating: p.ratingAvg, reviews: p.ratingCount, shortDescription: p.shortDescription, highlights: (p.highlights ?? []).slice(0, 1), variantCount: mine.length, quickVariant: first ? String(first._id) : null,
    };
  });
}
export const findCards = async (filter: any, sort: any, limit: number, skip = 0) => toCards(await Product.find(filter).select(CARD).populate('brand', 'name slug').sort(sort).skip(skip).limit(limit).lean());
export async function cardsByIds(ids: any[], limit = 24, listedOnly = true) {
  const found = await toCards(await Product.find({ _id: { $in: ids.slice(0, 200) }, ...(listedOnly ? LIVE : {}) }).select(CARD).populate('brand', 'name slug').lean());
  const by = new Map(found.map((c) => [String(c.id), c]));
  return ids.map((i) => by.get(String(i))).filter(Boolean).slice(0, limit) as Awaited<ReturnType<typeof toCards>>;
}

export async function collectionFilter(c: any): Promise<{ filter: any; sort: any; cap?: number }> {
  if (c.mode === 'manual') return { filter: { ...LISTED, $or: [{ _id: { $in: c.products } }, { collections: c._id }] }, sort: SORTS.popular };
  const r = c.rules ?? {}, f: any = { ...LISTED };
  if (r.categories?.length) { const all = await Category.find({ $or: [{ _id: { $in: r.categories } }, { ancestors: { $in: r.categories } }] }).distinct('_id'); f.categories = { $in: all }; }
  if (r.brands?.length) f.brand = { $in: r.brands };
  if (r.tags?.length) f.tags = { $in: r.tags };
  if (r.minPrice || r.maxPrice) f.minPrice = { ...(r.minPrice ? { $gte: r.minPrice } : {}), ...(r.maxPrice ? { $lte: r.maxPrice } : {}) };
  if (r.minDiscount) f.discount = { $gte: r.minDiscount };
  if (r.minRating) f.ratingAvg = { $gte: r.minRating };
  if (r.newWithinDays) f.publishedAt = { $gte: addDays(new Date(), -r.newWithinDays) };
  if (r.onDeal) f.onDeal = true;
  return { filter: f, sort: SORTS[r.sort] ?? SORTS.popular, cap: r.limit || undefined };
}
export const windowLive = (now = new Date()) => ({ $and: [{ $or: [{ startsAt: null }, { startsAt: { $lte: now } }] }, { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }] });
export async function collectionCards(c: any, limit: number) { const { filter, sort, cap } = await collectionFilter(c); return c.mode === 'manual' && c.products?.length ? (await cardsByIds(c.products, limit)) : findCards(filter, sort, Math.min(limit, cap ?? limit)); }

/** Text search first; falls back to partial matches so that "lipst" still finds lipsticks. */
export async function searchFilter(q: string): Promise<any> {
  const base = { ...LIVE, visibility: { $ne: 'hidden' } };
  const words = q.trim().split(/\s+/).slice(0, 6);
  const partial = { ...base, $and: words.map((w) => ({ $or: [{ name: rx(w) }, { searchText: rx(w) }, { tags: rx(w) }] })) };
  if (await Product.exists(partial)) return partial;
  const ids = await Product.find({ ...base, $text: { $search: q } }).select('_id').limit(500).distinct('_id');
  return { ...base, _id: { $in: ids } };
}
export async function activeCollections(filter: any = {}) { return Collection.find({ active: true, ...windowLive(), ...filter }).sort({ order: 1, _id: 1 }).lean(); }
