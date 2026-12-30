'use client';
import useSWR from 'swr';
import { qs } from '@/lib/api';
export interface Opt { id: string; name: string; image?: string; note?: string }
export type Source = 'products' | 'variants' | 'categories' | 'brands' | 'collections' | 'segments' | 'customers';
const plain = (x: any): Opt => ({ id: x._id, name: x.name });
/** "Lips / Lipstick" is easier to pick from than two rows called Lipstick. */
export const tree = (l: any[]): Opt[] => { const by = new Map(l.map((c) => [c._id, c])), path = (c: any): string => (c.parent && by.has(c.parent) ? `${path(by.get(c.parent))} / ` : '') + c.name; return l.map((c) => ({ id: c._id, name: path(c), image: c.image || undefined })).sort((a, b) => a.name.localeCompare(b.name)); };
const REMOTE = { products: { path: '/products/options', read: (d: any) => d.products.map((p: any): Opt => ({ id: p.id, name: p.name, image: p.image, note: p.status === 'published' ? undefined : 'not on the website' })) }, variants: { path: '/variants/options', read: (d: any) => d.variants.map((v: any): Opt => ({ id: v.id, name: v.name, note: v.sku })) }, customers: { path: '/customers', read: (d: any) => d.items.map((c: any): Opt => ({ id: c._id, name: c.name, note: c.email })) } } as const;
export function useOptions(source: Source, search: string, chosen: string[], open: boolean) {
  const remote = source in REMOTE ? REMOTE[source as keyof typeof REMOTE] : null;
  const all = useSWR(remote ? null : `/${source}?limit=200`), found = useSWR(remote && open ? `${remote.path}?${qs({ q: search, ...(source === 'customers' ? { limit: 20 } : {}) })}` : null, { keepPreviousData: true }), mine = useSWR(remote && source !== 'customers' && chosen.length ? `${remote.path}?ids=${chosen.join(',')}` : null, { keepPreviousData: true });
  const local: Opt[] = all.data ? (source === 'categories' ? tree(all.data.items) : all.data.items.map(plain)) : [], hits: Opt[] = remote ? (found.data ? remote.read(found.data) : []) : local.filter((o) => o.name.toLowerCase().includes(search.toLowerCase()));
  return { hits, known: remote ? [...(mine.data ? remote.read(mine.data) : []), ...hits] : local, loading: remote ? found.isLoading : all.isLoading, error: all.error ?? found.error };
}
