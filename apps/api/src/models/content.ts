import { model, Schema } from 'mongoose';
import { mk, ref, seo } from './base.js';

const banner = mk({ placement: { type: String, enum: ['hero', 'strip', 'mid', 'category'], default: 'hero' }, title: { type: String, default: '' }, subtitle: { type: String, default: '' }, eyebrow: { type: String, default: '' }, ctaLabel: { type: String, default: '' }, link: { type: String, default: '' }, image: { type: String, required: true }, mobileImage: String, alt: { type: String, default: '' }, theme: { type: String, enum: ['light', 'dark'], default: 'light' }, order: { type: Number, default: 0 }, active: { type: Boolean, default: true }, startsAt: Date, endsAt: Date });
banner.index({ placement: 1, order: 1 });
export const Banner = model<any>('Banner', banner);

export const SECTION_TYPES = ['hero', 'categories', 'collection', 'best_sellers', 'new_arrivals', 'trending', 'daily_deals', 'pairs', 'featured_collections', 'products', 'recommended', 'recently_viewed', 'offers', 'banner_strip', 'campaign', 'rich_text', 'blog', 'reviews', 'newsletter', 'usp'] as const;
const section = mk({ type: { type: String, enum: SECTION_TYPES, required: true }, title: { type: String, default: '' }, subtitle: { type: String, default: '' }, style: { type: String, enum: ['', 'dark', 'tiles'], default: '' }, collection_: ref('Collection'), collections: [ref('Collection')], products: [ref('Product')], categories: [ref('Category')], body: String, image: String, ctaLabel: String, link: String, limit: { type: Number, default: 10 }, order: { type: Number, default: 0 }, active: { type: Boolean, default: true }, startsAt: Date, endsAt: Date });
section.index({ order: 1 });
export const HomeSection = model<any>('HomeSection', section);

const page = mk({ title: { type: String, required: true }, slug: { type: String, required: true }, body: { type: String, default: '' }, kind: { type: String, enum: ['page', 'policy'], default: 'page' }, status: { type: String, enum: ['draft', 'published'], default: 'draft' }, publishAt: Date, system: { type: Boolean, default: false }, needsReview: { type: Boolean, default: false }, seo });
page.index({ slug: 1 }, { unique: true });
export const Page = model<any>('Page', page);

const post = mk({ title: { type: String, required: true }, slug: { type: String, required: true }, excerpt: { type: String, default: '' }, body: { type: String, default: '' }, image: String, author: String, category: String, tags: [String], products: [ref('Product')], status: { type: String, enum: ['draft', 'published'], default: 'draft' }, publishAt: Date, seo });
post.index({ slug: 1 }, { unique: true });
post.index({ status: 1, publishAt: -1 });
export const BlogPost = model<any>('BlogPost', post);

export const Faq = model<any>('Faq', mk({ question: { type: String, required: true }, answer: { type: String, required: true }, group: { type: String, default: 'General' }, order: { type: Number, default: 0 }, active: { type: Boolean, default: true } }));
export const StoreLocation = model<any>('StoreLocation', mk({ name: { type: String, required: true }, address: String, city: String, state: String, pincode: String, phone: String, hours: String, mapUrl: String, active: { type: Boolean, default: true }, order: { type: Number, default: 0 } }));
export const Vacancy = model<any>('Vacancy', mk({ title: { type: String, required: true }, department: String, location: String, type: { type: String, default: 'Full time' }, description: { type: String, default: '' }, active: { type: Boolean, default: true }, order: { type: Number, default: 0 } }));

const news = mk({ email: { type: String, required: true }, status: { type: String, enum: ['subscribed', 'unsubscribed'], default: 'subscribed' }, source: String, consentAt: Date, unsubscribedAt: Date });
news.index({ email: 1 }, { unique: true });
export const Newsletter = model<any>('Newsletter', news);

const ticket = mk({ number: { type: String, required: true }, type: { type: String, enum: ['contact', 'order', 'career', 'influencer', 'other'], default: 'contact' }, customer: ref('Customer'), name: String, email: String, phone: String, subject: String, message: String, orderNumber: String, extra: Schema.Types.Mixed, status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' }, assignee: ref('AdminUser'), replies: [{ text: String, by: String, at: Date, internal: Boolean, _id: false }] });
ticket.index({ number: 1 }, { unique: true });
ticket.index({ status: 1, createdAt: -1 });
export const SupportTicket = model<any>('SupportTicket', ticket);
