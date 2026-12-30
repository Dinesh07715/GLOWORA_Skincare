import Link from 'next/link';
import { Crumbs } from '@/components/ui';
import { load, meta } from '@/lib/server';
export const metadata = meta({ title: 'Brands', description: 'Every brand we carry', path: '/brands' });
export default async function Brands() { const { brands } = await load('/brands'); return <div className="wrap pb-14"><Crumbs items={[{ name: 'Brands' }]} /><h1 className="mb-7 text-4xl sm:text-5xl">Brands</h1><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{brands.map((b: any) => <li key={b.slug}><Link href={`/shop?brand=${b.slug}`} className="block h-full rounded-2xl bg-blush p-7 hover:bg-petal">{b.logo && <img src={b.logo} alt="" className="mb-4 h-12 w-auto" />}<span className="display text-3xl">{b.name}</span>{b.description && <span className="mt-1 block text-mute">{b.description}</span>}</Link></li>)}</ul></div>; }
