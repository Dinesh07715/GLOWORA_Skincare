import { Router } from 'express';
import { z } from 'zod';
import { Banner, BlogPost, Brand, Category, Collection, Faq, HomeSection, Page, Product, Promotion, Review, StoreLocation, Vacancy, Variant } from '../../models/index.js';
import { api, validate } from '../../lib/http.js';
import { notFound } from '../../lib/errors.js';
import { env } from '../../config/env.js';
import { addDays, pageQuery, qBool, rx, zId, zPincode } from '../../lib/util.js';
import { activeCollections, available, CARD, cardsByIds, collectionCards, collectionFilter, dealLive, discountPct, effectivePrice, findCards, LISTED, LIVE, searchFilter, SORTS, toCards, windowLive } from '../../services/catalog.js';
import { getSettings } from '../../services/settings.js';
import { checkPincode, shippingOptions } from '../../services/shipping.js';
import { gateway } from '../../providers/payment.js';
import { limit } from '../../middleware/index.js';

export const catalogRouter = Router();
const r = api(catalogRouter, 'Storefront', '/api/store', { auth: 'none' });
const published = () => ({ status: 'published', $or: [{ publishAt: null }, { publishAt: { $lte: new Date() } }] });

r('get', '/config', { summary: 'Store details, menus and announcements for every page' }, async () => {
  const s = await getSettings(), now = new Date();
  const cats: any[] = await Category.find({ active: true, archivedAt: null }).sort({ order: 1, name: 1 }).lean();
  const ids = cats.filter((c) => !c.parent).flatMap((c) => c.featuredProducts ?? []), feat = ids.length ? await cardsByIds(ids, 60) : [];
  const tree = (p: string | null): any[] => cats.filter((c) => String(c.parent ?? '') === (p ?? '')).map((c) => ({ id: c._id, name: c.name, slug: c.slug, image: c.image, banner: c.banner, showInMenu: c.showInMenu, featured: c.featured, promoLinks: c.promoLinks, featuredProducts: feat.filter((f) => c.featuredProducts?.some((x: any) => String(x) === String(f.id))).slice(0, 2), children: tree(String(c._id)) }));
  const { grievanceOfficer, ...store } = s.store;
  return {
    store: { ...store, grievanceOfficer }, appearance: s.appearance, social: s.social, footer: s.footer, seo: s.seo, navigation: s.navigation, categories: tree(null),
    announcements: s.announcements.enabled ? s.announcements.items.filter((a) => (!a.startsAt || new Date(a.startsAt) <= now) && (!a.endsAt || new Date(a.endsAt) > now)).map(({ text, link }) => ({ text, link })) : [],
    features: { guestCheckout: s.orders.guestCheckout, wallet: s.wallet.enabled, referral: s.wallet.enabled && s.wallet.referralEnabled, reviews: s.reviews.enabled, reviewImages: s.reviews.allowImages, helpful: s.reviews.helpfulVotes, phoneOtp: s.customers.phoneOtp, google: !!(s.customers.googleLogin && env.GOOGLE_CLIENT_ID), online: s.payments.online && !!gateway(), testPayments: gateway()?.name === 'test', cod: s.payments.cod, codFee: s.payments.codFee, showLowStock: s.inventory.showLowStock, lowStock: s.inventory.lowStockThreshold, returnDays: s.returns.enabled ? s.returns.windowDays : 0 },
    returns: { reasons: s.returns.reasons, cancelReasons: s.returns.cancelReasons, wallet: s.returns.wallet && s.wallet.enabled }, taxInclusive: s.tax.pricesIncludeTax,
  };
});

async function offers() { return (await Promotion.find({ active: true, archivedAt: null, showOnSite: true, segment: null, 'customers.0': { $exists: false }, ...windowLive() }).sort({ createdAt: -1 }).limit(20).lean() as any[]).filter((p) => p.usageLimit == null || p.usedCount < p.usageLimit); }
const publicOffer = (p: any) => ({ id: p._id, name: p.name, code: p.automatic ? null : p.code, description: p.description, type: p.type, minOrder: p.minOrder, prepaidOnly: p.prepaidOnly, firstOrderOnly: p.firstOrderOnly, endsAt: p.endsAt });
async function pairs(max: number) {
  const ps = (await offers()).filter((p) => p.type === 'bundle' && p.automatic).slice(0, max), out = [];
  for (const p of ps) { const items = await cardsByIds(p.bundle.products, 6); if (items.length === p.bundle.products.length && items.every((i) => i.inStock)) out.push({ id: p._id, name: p.name, description: p.description, price: p.bundle.price, worth: items.reduce((a, i) => a + i.minPrice, 0), items }); }
  return out;
}

r('get', '/home', { summary: 'Homepage sections with their content' }, async () => {
  const live = windowLive(), sections: any[] = await HomeSection.find({ active: true, ...live }).sort({ order: 1 }).lean();
  const banners: any[] = await Banner.find({ active: true, ...live }).sort({ order: 1 }).lean();
  const byKind = async (kind: string, sort: any, n: number, extra: any = {}) => { const [c] = await activeCollections({ kind }); const cards = c ? await collectionCards(c, n) : []; return { link: c ? `/collections/${(c as any).slug}` : '/shop', products: cards.length ? cards : await findCards({ ...LISTED, ...extra }, sort, n) }; };
  const out: any[] = [];
  for (const s of sections) {
    const base = { id: s._id, type: s.type, title: s.title, subtitle: s.subtitle, style: s.style ?? '', ctaLabel: s.ctaLabel, link: s.link, image: s.image }, n = s.limit;
    let d: any = {};
    switch (s.type) {
      case 'hero': d = { banners: banners.filter((b) => b.placement === 'hero') }; break;
      case 'banner_strip': d = { banners: banners.filter((b) => b.placement === 'strip').slice(0, n) }; break;
      case 'campaign': d = { banners: banners.filter((b) => b.placement === 'mid').slice(0, n) }; break;
      case 'categories': d = { categories: await Category.find({ active: true, archivedAt: null, ...(s.categories.length ? { _id: { $in: s.categories } } : { parent: null }) }).sort({ order: 1 }).limit(n).select('name slug image').lean() }; break;
      case 'best_sellers': d = await byKind('best_sellers', SORTS.popular, n); break;
      case 'trending': d = await byKind('trending', { viewCount: -1, soldCount: -1 }, n); break;
      case 'new_arrivals': d = await byKind('new_arrivals', SORTS.newest, n); break;
      case 'daily_deals': d = { link: '/shop?deal=true', products: await findCards({ ...LISTED, onDeal: true }, SORTS.discount, n) }; break;
      case 'collection': { const c: any = s.collection_ && (await Collection.findOne({ _id: s.collection_, active: true, ...live }).lean()); if (c) d = { link: s.link || `/collections/${c.slug}`, products: await collectionCards(c, n) }; break; }
      case 'featured_collections': d = { collections: (s.collections.length ? await activeCollections({ _id: { $in: s.collections } }) : await activeCollections({ kind: { $in: ['featured', 'seasonal', 'festival', 'campaign'] } })).slice(0, n).map((c: any) => ({ id: c._id, name: c.name, slug: c.slug, image: c.image ?? c.banner, description: c.description })) }; break;
      case 'products': d = { products: await cardsByIds(s.products, n) }; break;
      case 'recommended': d = { products: await findCards({ ...LISTED, inStock: true, ratingCount: { $gt: 0 } }, SORTS.rating, n) }; break;
      case 'pairs': d = { pairs: await pairs(n) }; break;
      case 'offers': d = { offers: (await offers()).filter((p) => p.type !== 'bundle').slice(0, n).map(publicOffer) }; break;
      case 'rich_text': d = { body: s.body }; break;
      case 'usp': d = { body: s.body }; break;
      case 'blog': d = { posts: await BlogPost.find(published()).sort({ publishAt: -1, createdAt: -1 }).limit(n).select('title slug excerpt image publishAt createdAt category').lean() }; break;
      case 'reviews': d = { reviews: (await Review.find({ status: 'approved', rating: { $gte: 4 }, body: { $ne: '' } }).sort({ helpful: -1, createdAt: -1 }).limit(n).populate('product', 'name slug status').lean() as any[]).filter((x) => x.product?.status === 'published').map((x) => ({ id: x._id, name: x.name, rating: x.rating, title: x.title, body: x.body, verified: x.verified, product: { name: x.product.name, slug: x.product.slug } })) }; break;
    }
    // A section with nothing to show would be an empty heading, so it is left out.
    const list = Object.values(d).find(Array.isArray) as any[] | undefined; if (list && !list.length) continue;
    out.push({ ...base, ...d, link: s.link || d.link || '' });
  }
  return { sections: out };
});
r('get', '/offers', { summary: 'Offers anyone can use' }, async () => ({ offers: (await offers()).filter((p) => p.type !== 'bundle').map(publicOffer), pairs: await pairs(20) }));

const list = (max = 30) => z.string().max(1000).transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, max));
const listQuery = pageQuery.extend({ limit: z.coerce.number().int().min(1).max(48).default(24), category: z.string().max(120).optional(), collection: z.string().max(120).optional(), brand: list().optional(), shade: list().optional(), size: list().optional(), minPrice: z.coerce.number().min(0).optional(), maxPrice: z.coerce.number().min(0).optional(), rating: z.coerce.number().min(1).max(5).optional(), discount: z.coerce.number().min(1).max(100).optional(), inStock: qBool.optional(), deal: qBool.optional(), sort: z.enum(['popular', 'newest', 'price_asc', 'price_desc', 'rating', 'discount']).optional() });
r('get', '/products', { summary: 'Browse, filter, sort and search products', query: listQuery }, async ({ query: q }) => {
  let base: any = { ...LISTED }, sort: any = SORTS.popular, meta: any = null, cap: number | undefined;
  if (q.q) base = await searchFilter(q.q);
  if (q.collection) { const [c]: any = await activeCollections({ slug: q.collection }); if (!c) throw notFound('Collection'); const f = await collectionFilter(c); base = f.filter; sort = f.sort; cap = f.cap; meta = { type: 'collection', name: c.name, slug: c.slug, description: c.description, banner: c.banner, seo: c.seo }; }
  if (q.category) {
    const c: any = await Category.findOne({ slug: q.category, active: true, archivedAt: null }).populate('ancestors', 'name slug').lean(); if (!c) throw notFound('Category');
    const ids = await Category.find({ $or: [{ _id: c._id }, { ancestors: c._id }], active: true, archivedAt: null }).distinct('_id'); base = { $and: [base, { categories: { $in: ids } }] };
    meta ??= { type: 'category', name: c.name, slug: c.slug, description: c.description, banner: c.banner, seo: c.seo, ancestors: c.ancestors.map((a: any) => ({ name: a.name, slug: a.slug })), children: await Category.find({ parent: c._id, active: true, archivedAt: null }).sort({ order: 1 }).select('name slug image').lean() };
  }
  const and: any[] = [base];
  if (q.brand?.length) and.push({ brand: { $in: await Brand.find({ slug: { $in: q.brand }, active: true }).distinct('_id') } });
  if (q.shade?.length) and.push({ 'shades.name': { $in: q.shade } });
  if (q.size?.length) and.push({ _id: { $in: await Variant.distinct('product', { size: { $in: q.size }, active: true, archivedAt: null }) } });
  if (q.minPrice != null) and.push({ maxPrice: { $gte: q.minPrice } }); if (q.maxPrice != null) and.push({ minPrice: { $lte: q.maxPrice } });
  if (q.rating) and.push({ ratingAvg: { $gte: q.rating } }); if (q.discount) and.push({ discount: { $gte: q.discount } }); if (q.inStock) and.push({ inStock: true }); if (q.deal) and.push({ onDeal: true });
  const filter = { $and: and }; if (q.sort) sort = SORTS[q.sort];
  // Sold-out products stay visible but follow everything that can be bought.
  const s = { inStock: -1, ...sort }, skip = (q.page - 1) * q.limit, take = cap ? Math.max(0, Math.min(q.limit, cap - skip)) : q.limit;
  const [items, count, facetRows] = await Promise.all([
    take ? Product.find(filter).select(CARD).populate('brand', 'name slug').sort(s).skip(skip).limit(take).lean() : [], Product.countDocuments(filter),
    q.page === 1 ? Product.aggregate([{ $match: (Product.find(base) as any).cast(Product, base) }, { $facet: { brands: [{ $group: { _id: '$brand', n: { $sum: 1 } } }], price: [{ $group: { _id: null, min: { $min: '$minPrice' }, max: { $max: '$maxPrice' } } }], shades: [{ $unwind: '$shades' }, { $group: { _id: '$shades.name', hex: { $first: '$shades.hex' }, n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 24 }], ids: [{ $project: { _id: 1 } }, { $limit: 2000 }] } }]) : null,
  ]);
  const total = cap ? Math.min(cap, count) : count; let facets: any = null;
  if (facetRows) { const f = facetRows[0], bs: any[] = await Brand.find({ _id: { $in: f.brands.map((b: any) => b._id) }, active: true }).select('name slug').lean(); facets = { brands: bs.map((b) => ({ name: b.name, slug: b.slug, count: f.brands.find((x: any) => String(x._id) === String(b._id)).n })).sort((a, b) => b.count - a.count), price: { min: f.price[0]?.min ?? 0, max: f.price[0]?.max ?? 0 }, shades: f.shades.map((x: any) => ({ name: x._id, hex: x.hex, count: x.n })), sizes: (await Variant.distinct('size', { product: { $in: f.ids.map((x: any) => x._id) }, active: true, archivedAt: null })).filter(Boolean).slice(0, 30) }; }
  return { items: await toCards(items), total, page: q.page, limit: q.limit, pages: Math.max(1, Math.ceil(total / q.limit)), facets, meta };
});
r('get', '/search/suggest', { summary: 'Search suggestions', use: [limit(120, 1, 'suggest')], query: z.object({ q: z.string().trim().min(1).max(60) }) }, async ({ query: { q } }) => {
  const [products, categories, brands] = await Promise.all([searchFilter(q).then((f) => findCards(f, SORTS.popular, 6)), Category.find({ active: true, archivedAt: null, name: rx(q) }).limit(4).select('name slug').lean(), Brand.find({ active: true, name: rx(q) }).limit(3).select('name slug').lean()]);
  return { products: products.map((p) => ({ id: p.id, name: p.name, slug: p.slug, image: p.images[0]?.url, minPrice: p.minPrice })), categories, brands };
});
r('get', '/products/by-ids', { summary: 'Product cards for a list of ids', query: z.object({ ids: list(24).pipe(z.array(zId)) }) }, async ({ query }) => ({ products: await cardsByIds(query.ids) }));

/** Same category first, then the wider family (all of Lips for a lipstick). */
async function similar(self: any, own: any[], family: string[]) {
  const sort = { inStock: -1, soldCount: -1, _id: 1 }, a = await findCards({ ...LISTED, _id: { $ne: self }, categories: { $in: own } }, sort, 10); if (a.length >= 5) return a;
  const cats = await Category.find({ $or: [{ _id: { $in: family } }, { ancestors: { $in: family } }], active: true }).distinct('_id');
  return [...a, ...(await findCards({ ...LISTED, _id: { $nin: [self, ...a.map((x) => x.id)] }, categories: { $in: cats } }, sort, 10 - a.length))];
}
r('get', '/products/:slug', { summary: 'Everything on a product page' }, async ({ params }) => {
  const p: any = await Product.findOne({ slug: params.slug, ...LIVE, visibility: { $ne: 'hidden' } }).populate('brand', 'name slug logo active').populate({ path: 'categories', select: 'name slug ancestors active returnable', populate: { path: 'ancestors', select: 'name slug' } }).lean();
  if (!p) throw notFound('Product');
  void Product.updateOne({ _id: p._id }, { $inc: { viewCount: 1 } }).exec().catch(() => {});
  const vs: any[] = await Variant.find({ product: p._id, active: true, archivedAt: null }).sort({ order: 1, _id: 1 }).lean(), s = await getSettings(), now = new Date();
  const catIds = p.categories.map((c: any) => c._id);
  const near = [...new Set(p.categories.flatMap((c: any) => [c._id, ...(c.ancestors ?? []).map((a: any) => a._id)].map(String)))] as string[];
  const [related, together, dist, ofs] = await Promise.all([
    p.related?.length ? cardsByIds(p.related, 10) : similar(p._id, catIds, near), cardsByIds(p.boughtTogether ?? [], 3),
    Review.aggregate([{ $match: { product: p._id, status: 'approved' } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]), offers(),
  ]);
  const chain = p.categories.map((c: any) => [...(c.ancestors ?? []), c]).sort((a: any, b: any) => b.length - a.length)[0] ?? [];
  return {
    product: {
      id: p._id, name: p.name, slug: p.slug, brand: p.brand?.active ? { name: p.brand.name, slug: p.brand.slug } : null, shortDescription: p.shortDescription, description: p.description, highlights: p.highlights, benefits: p.benefits, specifications: p.specifications, ingredients: p.ingredients, howToUse: p.howToUse, warnings: p.warnings, faqs: p.faqs, images: p.images.map((i: any) => ({ url: i.url, alt: i.alt })), videos: p.videos, badges: p.badges, tags: p.tags, optionTypes: p.optionTypes,
      rating: p.ratingAvg, reviews: p.ratingCount, ratingBreakdown: Object.fromEntries([5, 4, 3, 2, 1].map((k) => [k, dist.find((d) => d._id === k)?.n ?? 0])), seo: p.seo, breadcrumbs: chain.map((c: any) => ({ name: c.name, slug: c.slug })), returnable: p.returnable && p.categories.every((c: any) => c.returnable !== false), codAllowed: p.codAllowed, maxPerOrder: p.maxPerOrder, countryOfOrigin: p.countryOfOrigin, manufacturer: p.manufacturer, shelfLife: p.shelfLife, inStock: p.inStock, minPrice: p.minPrice, maxPrice: p.maxPrice,
      variants: vs.map((v) => { const price = effectivePrice(v, now), av = available(v); return { id: v._id, sku: v.sku, title: v.title, shade: v.shade, shadeHex: v.shadeHex, size: v.size, pack: v.pack, images: v.images.map((i: any) => ({ url: i.url, alt: i.alt })), mrp: v.mrp, price, discount: discountPct(v.mrp, price), onDeal: dealLive(v, now), dealEnd: dealLive(v, now) ? v.dealEnd : null, inStock: av > 0, max: Math.min(av, p.maxPerOrder), lowStock: s.inventory.showLowStock && av > 0 && av <= (v.lowStockThreshold ?? s.inventory.lowStockThreshold) ? av : null }; }),
    },
    related, boughtTogether: together, offers: ofs.filter((o) => !o.automatic && !['bundle', 'free_gift'].includes(o.type) && (!o.products.length || o.products.some((x: any) => String(x) === String(p._id))) && (!o.categories.length || o.categories.some((x: any) => catIds.some((k: any) => String(k) === String(x))))).slice(0, 4).map(publicOffer),
  };
});
r('get', '/products/:slug/reviews', { summary: 'Approved reviews of a product', query: pageQuery.extend({ limit: z.coerce.number().int().min(1).max(20).default(5), rating: z.coerce.number().int().min(1).max(5).optional(), sort: z.enum(['helpful', 'newest', 'highest', 'lowest']).default('helpful'), images: qBool.optional() }) }, async ({ params, query: q }) => {
  const p = await Product.findOne({ slug: params.slug, ...LIVE }).select('_id'); if (!p) throw notFound('Product');
  const f: any = { product: p._id, status: 'approved', ...(q.rating ? { rating: q.rating } : {}), ...(q.images ? { 'images.0': { $exists: true } } : {}) }, sort: any = { helpful: { helpful: -1, createdAt: -1 }, newest: { createdAt: -1 }, highest: { rating: -1, createdAt: -1 }, lowest: { rating: 1, createdAt: -1 } }[q.sort];
  const [items, total] = await Promise.all([Review.find(f).sort(sort).skip((q.page - 1) * q.limit).limit(q.limit).lean(), Review.countDocuments(f)]);
  return { items: (items as any[]).map((x) => ({ id: x._id, name: x.name, rating: x.rating, title: x.title, body: x.body, images: x.images, verified: x.verified, variant: x.variantTitle, helpful: x.helpful, reply: x.reply?.text ? { text: x.reply.text, at: x.reply.at } : null, createdAt: x.createdAt })), total, page: q.page, limit: q.limit, pages: Math.max(1, Math.ceil(total / q.limit)) };
});

r('get', '/collections', { summary: 'All live collections' }, async () => ({ collections: (await activeCollections() as any[]).map((c) => ({ id: c._id, name: c.name, slug: c.slug, description: c.description, image: c.image ?? c.banner })) }));
r('get', '/brands', { summary: 'All brands' }, async () => ({ brands: await Brand.find({ active: true }).sort({ order: 1, name: 1 }).select('name slug logo description').lean() }));
r('get', '/pincode/:pincode', { summary: 'Delivery check for a PIN code', use: [limit(60, 1, 'pincode')] }, async ({ params }) => { const pin = validate(zPincode, params.pincode), s = await checkPincode(pin), o = s.serviceable ? await shippingOptions(0, s) : []; return { pincode: pin, serviceable: s.serviceable, cod: s.cod && (await getSettings()).payments.cod, city: s.city, state: s.state, from: o[0]?.from, to: o[0]?.to }; });
r('get', '/pages/:slug', { summary: 'A content page' }, async ({ params }) => { const p: any = await Page.findOne({ slug: params.slug, ...published() }).select('title slug body seo updatedAt kind').lean(); if (!p) throw notFound('Page'); return p; });
r('get', '/blog', { summary: 'Blog posts', query: pageQuery.extend({ limit: z.coerce.number().int().min(1).max(24).default(9) }) }, async ({ query: q }) => { const f = published(), [items, total] = await Promise.all([BlogPost.find(f).sort({ publishAt: -1, createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).select('title slug excerpt image category author publishAt createdAt').lean(), BlogPost.countDocuments(f)]); return { items, total, page: q.page, limit: q.limit, pages: Math.max(1, Math.ceil(total / q.limit)) }; });
r('get', '/blog/:slug', { summary: 'One blog post' }, async ({ params }) => { const p: any = await BlogPost.findOne({ slug: params.slug, ...published() }).lean(); if (!p) throw notFound('Post'); return { post: { ...p, products: undefined }, products: await cardsByIds(p.products ?? [], 8) }; });
r('get', '/faqs', { summary: 'Frequently asked questions' }, async () => ({ faqs: await Faq.find({ active: true }).sort({ group: 1, order: 1 }).select('question answer group').lean() }));
r('get', '/stores', { summary: 'Store locations' }, async () => ({ stores: await StoreLocation.find({ active: true }).sort({ order: 1, city: 1 }).lean() }));
r('get', '/careers', { summary: 'Open jobs' }, async () => ({ vacancies: await Vacancy.find({ active: true }).sort({ order: 1 }).lean() }));
r('get', '/sitemap', { summary: 'Addresses for the XML sitemap' }, async () => {
  const no = { 'seo.noindex': { $ne: true } };
  const [products, categories, collections, pages, posts] = await Promise.all([Product.find({ ...LISTED, ...no }).select('slug updatedAt').limit(45000).lean(), Category.find({ active: true, archivedAt: null, ...no }).select('slug updatedAt').lean(), activeCollections(no), Page.find({ ...published(), ...no }).select('slug updatedAt').lean(), BlogPost.find({ ...published(), ...no }).select('slug updatedAt').lean()]);
  const mk = (p: string, xs: any[]) => xs.map((x) => ({ path: p + x.slug, updatedAt: x.updatedAt })); return { urls: [...mk('/category/', categories), ...mk('/collections/', collections), ...mk('/product/', products), ...mk('/pages/', pages), ...mk('/blog/', posts)] };
});
export { addDays };
