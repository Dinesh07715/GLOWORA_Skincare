import { model, Schema } from 'mongoose';
import { image, mk, paise, ref, seo } from './base.js';

const category = mk({
  name: { type: String, required: true }, slug: { type: String, required: true }, parent: ref('Category', { default: null }), ancestors: [ref('Category')],
  description: { type: String, default: '' }, image: String, banner: String, order: { type: Number, default: 0 }, active: { type: Boolean, default: true }, showInMenu: { type: Boolean, default: true }, featured: { type: Boolean, default: false },
  promoLinks: [{ label: String, link: String, image: String }], featuredProducts: [ref('Product')], returnable: { type: Boolean, default: true }, seo, archivedAt: Date,
});
category.index({ slug: 1 }, { unique: true });
category.index({ parent: 1, order: 1 });
category.index({ ancestors: 1 });
export const Category = model<any>('Category', category);

const brand = mk({ name: { type: String, required: true }, slug: { type: String, required: true }, logo: String, description: { type: String, default: '' }, active: { type: Boolean, default: true }, order: { type: Number, default: 0 }, seo });
brand.index({ slug: 1 }, { unique: true });
export const Brand = model<any>('Brand', brand);

const collection = mk({
  name: { type: String, required: true }, slug: { type: String, required: true }, description: { type: String, default: '' }, image: String, banner: String,
  kind: { type: String, enum: ['best_sellers', 'new_arrivals', 'trending', 'featured', 'seasonal', 'festival', 'campaign', 'custom'], default: 'custom' },
  mode: { type: String, enum: ['manual', 'rule'], default: 'manual' }, products: [ref('Product')],
  rules: { categories: [ref('Category')], brands: [ref('Brand')], tags: [String], minPrice: Number, maxPrice: Number, minDiscount: Number, minRating: Number, newWithinDays: Number, onDeal: Boolean, sort: { type: String, default: 'popular' }, limit: { type: Number, default: 60 } },
  active: { type: Boolean, default: true }, startsAt: Date, endsAt: Date, order: { type: Number, default: 0 }, seo,
});
collection.index({ slug: 1 }, { unique: true });
export const Collection = model<any>('Collection', collection);

const product = mk({
  name: { type: String, required: true }, slug: { type: String, required: true }, status: { type: String, enum: ['draft', 'published', 'inactive', 'archived'], default: 'draft' }, visibility: { type: String, enum: ['visible', 'search_only', 'hidden'], default: 'visible' }, publishAt: Date,
  brand: ref('Brand'), categories: [ref('Category')], collections: [ref('Collection')], tags: [String], badges: [String],
  shortDescription: { type: String, default: '' }, description: { type: String, default: '' }, highlights: [String], benefits: [String], specifications: [{ label: String, value: String, _id: false }], ingredients: { type: String, default: '' }, howToUse: { type: String, default: '' }, warnings: { type: String, default: '' }, faqs: [{ question: String, answer: String, _id: false }],
  images: [image], videos: [{ url: String, title: String, _id: false }],
  /** 'shade' | 'size' | 'pack' option names used by the variants. */
  optionTypes: [String], hsn: { type: String, default: '' }, gstRate: { type: Number, default: 18, min: 0, max: 100 }, countryOfOrigin: { type: String, default: 'India' }, manufacturer: { type: String, default: '' }, shelfLife: { type: String, default: '' },
  returnable: { type: Boolean, default: true }, codAllowed: { type: Boolean, default: true }, maxPerOrder: { type: Number, default: 10 },
  related: [ref('Product')], boughtTogether: [ref('Product')], seo,
  /* Denormalised from variants, reviews and orders by syncProduct(); never edited directly. */
  minPrice: paise(), maxPrice: paise(), minMrp: paise(), discount: { type: Number, default: 0 }, onDeal: { type: Boolean, default: false }, inStock: { type: Boolean, default: false }, shades: [{ variant: Schema.Types.ObjectId, name: String, hex: String, image: String, inStock: Boolean, _id: false }], skus: [String], searchText: String,
  ratingAvg: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 }, soldCount: { type: Number, default: 0 }, viewCount: { type: Number, default: 0 },
  publishedAt: Date, deletedAt: Date,
});
product.index({ slug: 1 }, { unique: true });
product.index({ status: 1, visibility: 1, categories: 1 });
product.index({ status: 1, soldCount: -1 });
product.index({ status: 1, publishedAt: -1 });
product.index({ status: 1, minPrice: 1 });
product.index({ brand: 1 });
product.index({ collections: 1 });
product.index({ tags: 1 });
product.index({ skus: 1 });
product.index({ name: 'text', searchText: 'text', tags: 'text', shortDescription: 'text' }, { weights: { name: 10, tags: 5, searchText: 4, shortDescription: 1 }, name: 'product_text' });
export const Product = model<any>('Product', product);

const variant = mk({
  product: ref('Product', { required: true }), sku: { type: String, required: true, uppercase: true, trim: true }, barcode: String,
  shade: String, shadeHex: String, size: String, pack: String, title: { type: String, default: '' }, images: [image], order: { type: Number, default: 0 }, active: { type: Boolean, default: true },
  mrp: paise({ required: true }), price: paise({ required: true }), dealPrice: { type: Number, min: 0, default: null }, dealStart: Date, dealEnd: Date, weightGrams: { type: Number, default: 100 },
  onHand: { type: Number, default: 0, min: 0, validate: Number.isInteger }, reserved: { type: Number, default: 0, min: 0, validate: Number.isInteger }, lowStockThreshold: { type: Number, default: null }, archivedAt: Date,
});
variant.index({ sku: 1 }, { unique: true });
variant.index({ barcode: 1 }, { unique: true, partialFilterExpression: { barcode: { $gt: '' } } });
variant.index({ product: 1, order: 1 });
variant.index({ dealEnd: 1 });
export const Variant = model<any>('Variant', variant);

const movement = mk({ variant: ref('Variant', { required: true }), product: ref('Product'), sku: String, type: { type: String, enum: ['restock', 'reduce', 'adjust', 'reserve', 'release', 'sale', 'return', 'rto', 'import'], required: true }, onHandChange: { type: Number, default: 0 }, reservedChange: { type: Number, default: 0 }, onHandAfter: Number, reservedAfter: Number, reason: String, order: ref('Order'), by: { type: String, default: 'System' } });
movement.index({ variant: 1, createdAt: -1 });
movement.index({ createdAt: -1 });
export const StockMovement = model<any>('StockMovement', movement);

const alert = mk({ product: ref('Product', { required: true }), variant: ref('Variant', { required: true }), customer: ref('Customer'), email: { type: String, required: true }, phone: String, status: { type: String, enum: ['waiting', 'notified', 'cancelled'], default: 'waiting' }, notifiedAt: Date });
alert.index({ variant: 1, email: 1 }, { unique: true, partialFilterExpression: { status: 'waiting' } });
alert.index({ variant: 1, status: 1 });
export const StockAlert = model<any>('StockAlert', alert);

const review = mk({
  product: ref('Product', { required: true }), customer: ref('Customer', { required: true }), order: ref('Order'), variantTitle: String, name: String, rating: { type: Number, min: 1, max: 5, required: true }, title: { type: String, default: '' }, body: { type: String, default: '' }, images: [String],
  verified: { type: Boolean, default: false }, status: { type: String, enum: ['pending', 'approved', 'rejected', 'hidden'], default: 'pending' }, reply: { text: String, at: Date, by: String }, helpful: { type: Number, default: 0 }, helpfulBy: { type: [Schema.Types.ObjectId], select: false }, reports: { type: [{ customer: Schema.Types.ObjectId, reason: String, at: Date }], default: [] }, reportCount: { type: Number, default: 0 }, editedAt: Date,
});
review.index({ product: 1, customer: 1 }, { unique: true });
review.index({ product: 1, status: 1, createdAt: -1 });
review.index({ status: 1, createdAt: -1 });
export const Review = model<any>('Review', review);

const media = mk({ url: { type: String, required: true }, kind: { type: String, enum: ['image', 'video'] }, provider: String, publicId: String, width: Number, height: Number, bytes: Number, name: String, by: String });
media.index({ createdAt: -1 });
export const Media = model<any>('Media', media);
