import type { MetadataRoute } from 'next';
import { load, SITE } from '@/lib/server';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { const { urls } = await load('/sitemap', 600); return [...['', '/shop', '/collections', '/brands', '/offers', '/blog', '/faq', '/contact', '/stores', '/careers', '/collaborate'].map((p) => ({ url: SITE + p })), ...urls.map((u: any) => ({ url: SITE + u.path, lastModified: u.updatedAt }))]; }
export const dynamic = 'force-dynamic';
