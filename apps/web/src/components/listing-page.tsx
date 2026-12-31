import Link from 'next/link';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { load, meta, SITE } from '@/lib/server';
import { Listing } from './listing';
import { JsonLd } from './jsonld';
import { Crumbs, Pic } from './ui';
export type Search = Record<string, string | string[] | undefined>;
const KEEP = ['q', 'brand', 'shade', 'size', 'minPrice', 'maxPrice', 'rating', 'discount', 'inStock', 'deal', 'sort', 'page'];
const qs = (s: Search, extra: Record<string, string> = {}) => { const q = new URLSearchParams(extra); for (const k of KEEP) { const v = s[k]; if (typeof v === 'string' && v) q.set(k, v); } return q; };
const fetchList = async (s: Search, extra: Record<string, string>) => {
  const q = qs(s, extra), page = Number(q.get('page') ?? 1), r = await load(`/products?${q}`);
  if (page > 1) { q.delete('page'); q.set('limit', '1'); r.facets = (await load(`/products?${q}`)).facets; } return r;
};
export async function listingMeta(path: string, s: Search, extra: Record<string, string>, title: string): Promise<Metadata> {
  const r = await fetchList(s, extra), m = r.meta, filtered = [...qs(s).keys()].some((k) => k !== 'page'), p = Number(s.page) > 1 ? `?page=${Number(s.page)}` : '';
  const out = meta({ title: m?.name ?? title, description: m?.description || `Shop ${(m?.name ?? title).toLowerCase()} online`, path: path + (filtered ? '' : p), image: m?.banner, seo: m?.seo, noindex: !!s.q }); if (filtered) out.robots = { index: false, follow: true }; return out;
}
export async function ListingPage({ s, extra = {}, title, path }: { s: Search; extra?: Record<string, string>; title: string; path: string }) {
  const r = await fetchList(s, extra), m = r.meta, name = m?.name ?? title;
  const crumbs = [...(m?.ancestors ?? []).map((a: any) => ({ name: a.name, href: `/category/${a.slug}` })), ...(m?.type === 'collection' ? [{ name: 'Collections', href: '/collections' }] : []), { name }];
  return <><JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', href: '/' }, ...crumbs].map((c: any, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + (c.href ?? path) })) }} />
    {m?.banner ? <div className="relative overflow-hidden bg-petal"><Pic src={m.banner} alt="" sizes="100vw" priority className="object-cover object-right" /><div className="wrap relative flex min-h-[190px] flex-col justify-center py-8 sm:min-h-[26vw] xl:min-h-[380px]"><h1 className="max-w-[60%] text-3xl font-bold uppercase sm:text-6xl">{name}</h1>{m.description && <p className="mt-3 max-w-[55%] sm:max-w-md">{m.description}</p>}</div></div> : null}
    <div className="wrap"><Crumbs items={crumbs} />{!m?.banner && <div className="mb-6"><h1 className="text-3xl font-medium uppercase sm:text-4xl">{name}</h1>{m?.description && <p className="mt-2 max-w-2xl text-mute">{m.description}</p>}</div>}
      {m?.children?.length > 0 && <ul className="mb-7 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:[scrollbar-width:none] sm:flex-wrap">{m.children.map((c: any) => <li key={c.slug}><Link href={`/category/${c.slug}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-blush px-5 text-[15px] font-medium hover:bg-petal">{c.name}</Link></li>)}</ul>}
      <Suspense><Listing items={r.items} total={r.total} page={r.page} pages={r.pages} facets={r.facets} /></Suspense></div></>;
}
