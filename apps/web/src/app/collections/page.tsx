import Link from 'next/link';
import { Crumbs, Empty, Pic } from '@/components/ui';
import { load, meta } from '@/lib/server';
export const metadata = meta({ title: 'Collections', description: 'Edits and collections, picked by need, season and occasion', path: '/collections' });
export default async function Collections() {
  const { collections } = await load('/collections');
  return <div className="wrap pb-14"><Crumbs items={[{ name: 'Collections' }]} /><h1 className="mb-7 text-4xl sm:text-5xl">Collections</h1>{collections.length ? <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{collections.map((c: any) => <li key={c.slug}><Link href={`/collections/${c.slug}`} className="group block"><span className="relative block aspect-[3/2] overflow-hidden rounded-2xl bg-petal">{c.image ? <Pic src={c.image} alt="" sizes="(min-width:1024px) 33vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" /> : <span className="display absolute inset-0 grid place-items-center p-6 text-center text-4xl text-primary">{c.name}</span>}</span><span className="mt-3 block text-lg font-semibold group-hover:text-primary">{c.name}</span>{c.description && <span className="block text-mute">{c.description}</span>}</Link></li>)}</ul> : <Empty title="No collections yet" action="See all products" href="/shop" />}</div>;
}
