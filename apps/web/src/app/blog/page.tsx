import Link from 'next/link';
import { PostCard } from '@/components/home';
import { Empty } from '@/components/ui';
import { load, meta } from '@/lib/server';
type P = { searchParams: Promise<{ page?: string }> };
const num = (v?: string) => Math.max(1, Number(v) || 1);
export const generateMetadata = async ({ searchParams }: P) => { const n = num((await searchParams).page); return meta({ title: 'Blog', description: 'How-tos, shade guides and skincare basics', path: `/blog${n > 1 ? `?page=${n}` : ''}` }); };
export default async function Blog({ searchParams }: P) { const n = num((await searchParams).page), d = await load(`/blog?page=${n}`); return <div className="wrap py-10"><h1 className="mb-7 text-4xl sm:text-5xl">Blog</h1>{d.items.length ? <ul className="grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">{d.items.map((p: any) => <li key={p.slug}><PostCard p={p} /></li>)}</ul> : <Empty title="Nothing published yet" action="See all products" href="/shop" />}{d.pages > 1 && <nav aria-label="Pages" className="mt-10 flex gap-3">{n > 1 && <Link className="btn-line" href={`/blog?page=${n - 1}`}>Newer</Link>}{n < d.pages && <Link className="btn-line" href={`/blog?page=${n + 1}`}>Older</Link>}</nav>}</div>; }
