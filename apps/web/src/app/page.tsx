import type { Metadata } from 'next';
import { Section } from '@/components/home';
import { JsonLd } from '@/components/jsonld';
import { absolute, getConfig, load, SITE } from '@/lib/server';
export const metadata: Metadata = { alternates: { canonical: SITE } };
export default async function Home() {
  const [{ sections }, c] = await Promise.all([load('/home'), getConfig()]);
  const same = Object.values(c.social).filter(Boolean);
  return <><JsonLd data={[{ '@context': 'https://schema.org', '@type': 'Organization', name: c.store.name, url: SITE, ...(c.store.logo ? { logo: absolute(c.store.logo) } : {}), ...(same.length ? { sameAs: same } : {}) }, { '@context': 'https://schema.org', '@type': 'WebSite', name: c.store.name, url: SITE, potentialAction: { '@type': 'SearchAction', target: `${SITE}/shop?q={search_term_string}`, 'query-input': 'required name=search_term_string' } }]} />
    {sections[0]?.type !== 'hero' && <h1 className="sr-only">{c.store.name}</h1>}{sections.map((s: any) => <Section key={s.id} s={s} />)}</>;
}
