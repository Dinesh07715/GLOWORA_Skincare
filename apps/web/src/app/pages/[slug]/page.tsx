import { Crumbs } from '@/components/ui';
import { day } from '@/lib/format';
import { load, meta } from '@/lib/server';
type P = { params: Promise<{ slug: string }> };
const read = async (p: P['params']) => load(`/pages/${encodeURIComponent((await p).slug)}`);
export const generateMetadata = async ({ params }: P) => { const p = await read(params); return meta({ title: p.title, path: `/pages/${p.slug}`, seo: p.seo }); };
export default async function ContentPage({ params }: P) { const p = await read(params); return <div className="wrap max-w-3xl pb-14"><Crumbs items={[{ name: p.title }]} /><h1 className="text-4xl sm:text-5xl">{p.title}</h1>{p.kind === 'policy' && <p className="mt-2 text-sm text-mute">Last updated {day(p.updatedAt)}</p>}<div className="rich mt-7 text-[17px]" dangerouslySetInnerHTML={{ __html: p.body }} /></div>; }
