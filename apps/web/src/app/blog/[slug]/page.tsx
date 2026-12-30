import { JsonLd } from '@/components/jsonld';
import { Rail } from '@/components/product-card';
import { Crumbs, Pic } from '@/components/ui';
import { day } from '@/lib/format';
import { absolute, load, meta } from '@/lib/server';
type P = { params: Promise<{ slug: string }> };
const read = async (p: P['params']) => load(`/blog/${encodeURIComponent((await p).slug)}`);
export const generateMetadata = async ({ params }: P) => { const { post: p } = await read(params); return meta({ title: p.title, description: p.excerpt, path: `/blog/${p.slug}`, image: p.image, seo: p.seo }); };
export default async function Post({ params }: P) { const { post: p, products } = await read(params), at = p.publishAt ?? p.createdAt; return <><JsonLd data={{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.excerpt, image: p.image ? absolute(p.image) : undefined, datePublished: at, dateModified: p.updatedAt, author: p.author ? { '@type': 'Organization', name: p.author } : undefined }} /><article className="wrap max-w-3xl pb-8"><Crumbs items={[{ name: 'Blog', href: '/blog' }, { name: p.title }]} /><p className="text-mute">{[p.category, day(at), p.author].filter(Boolean).join(', ')}</p><h1 className="mt-2 text-4xl sm:text-6xl">{p.title}</h1>{p.image && <div className="relative mt-7 aspect-[3/2] overflow-hidden rounded-2xl"><Pic src={p.image} alt="" priority sizes="(min-width:768px) 768px, 100vw" className="object-cover" /></div>}<div className="rich mt-8 text-lg" dangerouslySetInnerHTML={{ __html: p.body }} /></article><Rail title="In this post" products={products} /></>; }
