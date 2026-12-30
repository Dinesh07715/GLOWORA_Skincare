import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import type { Config, Seo } from './types';
const API = process.env.API_URL ?? 'http://localhost:4000';
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
/** Reads from the API while rendering. revalidate 0 means always fresh. A 404 shows the not-found page. */
export const load = cache(async (path: string, revalidate = 30): Promise<any> => {
  const headers: Record<string, string> = process.env.INTERNAL_API_KEY ? { 'x-internal-key': process.env.INTERNAL_API_KEY } : {};
  const r = await fetch(`${API}/api/store${path}`, { headers, ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' as const }) });
  if (r.status === 404 || r.status === 400 || r.status === 422) notFound();
  if (!r.ok) throw new Error(`API ${r.status} on ${path}`);
  const j: any = await r.json(); return 'pages' in j ? j : j.data;
});
export const getConfig = (): Promise<Config> => load('/config');
const abs = (u: string) => (u.startsWith('/') ? SITE + u : u);
export function meta(o: { title: string; description?: string; path: string; image?: string; seo?: Seo; noindex?: boolean }): Metadata {
  const title = o.seo?.title || o.title, description = (o.seo?.description || o.description || '').slice(0, 300) || undefined, img = o.seo?.ogImage || o.image;
  return { title, description, keywords: o.seo?.keywords || undefined, alternates: { canonical: SITE + o.path }, robots: o.noindex || o.seo?.noindex ? { index: false, follow: true } : undefined, openGraph: { title, description, url: SITE + o.path, type: 'website', images: img ? [abs(img)] : undefined }, twitter: { card: 'summary_large_image', title, description, images: img ? [abs(img)] : undefined } };
}
export const absolute = abs;
