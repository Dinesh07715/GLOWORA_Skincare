import { Suspense } from 'react';
import { ProductView } from '@/components/product-view';
import { Reviews } from '@/components/reviews';
import { JsonLd } from '@/components/jsonld';
import { Rail } from '@/components/product-card';
import { RecentlyViewed } from '@/components/home';
import { Crumbs } from '@/components/ui';
import { absolute, load, meta, SITE } from '@/lib/server';
import type { Product as P } from '@/lib/types';
type Props = { params: Promise<{ slug: string }> };
const read = (slug: string) => load(`/products/${encodeURIComponent(slug)}`, 0);
export const generateMetadata = async ({ params }: Props) => { const { slug } = await params, p: P = (await read(slug)).product; return meta({ title: p.name, description: p.shortDescription, path: `/product/${p.slug}`, image: p.images[0]?.url, seo: p.seo }); };
export default async function ProductPage({ params }: Props) {
  const { slug } = await params, d = await read(slug), p: P = d.product, url = `${SITE}/product/${p.slug}`;
  const offer = (v: P['variants'][number]) => ({ '@type': 'Offer', sku: v.sku, price: (v.price / 100).toFixed(2), priceCurrency: 'INR', availability: `https://schema.org/${v.inStock ? 'InStock' : 'OutOfStock'}`, itemCondition: 'https://schema.org/NewCondition', url: `${url}?variant=${v.id}` });
  const crumbs = p.breadcrumbs.map((b) => ({ name: b.name, href: `/category/${b.slug}` }));
  return <><JsonLd data={[{ '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.shortDescription, sku: p.variants[0]?.sku, image: p.images.map((i) => absolute(i.url)), ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand.name } } : {}), ...(p.reviews ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews } } : {}), offers: p.variants.map(offer) }, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', href: '/' }, ...crumbs, { name: p.name, href: `/product/${p.slug}` }].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + c.href })) }]} />
    <div className="wrap"><Crumbs items={[...crumbs, { name: p.name }]} /><Suspense><ProductView p={p} offers={d.offers} together={d.boughtTogether} /></Suspense></div>
    <Reviews p={p} /><Rail title="You may also like" centred products={d.related} /><RecentlyViewed not={p.id} /></>;
}
