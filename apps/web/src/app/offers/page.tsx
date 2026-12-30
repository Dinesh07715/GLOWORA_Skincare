import { OfferCards, PairCards } from '@/components/home';
import { Rail } from '@/components/product-card';
import { Empty } from '@/components/ui';
import { load, meta } from '@/lib/server';
export const metadata = meta({ title: 'Offers', description: 'Coupons, sets and today’s deals', path: '/offers' });
export default async function Offers() { const [d, deals] = await Promise.all([load('/offers'), load('/products?deal=true&limit=12')]); const none = !d.offers.length && !d.pairs.length && !deals.items.length; return <><div className="wrap py-10"><h1 className="text-4xl sm:text-5xl">Offers</h1>{none && <div className="mt-6"><Empty title="No offers right now" action="See all products" href="/shop" /></div>}{d.offers.length > 0 && <div className="mt-7"><OfferCards offers={d.offers} /></div>}</div><Rail title="Daily deals" link="/shop?deal=true" products={deals.items} />{d.pairs.length > 0 && <section className="wrap py-9"><h2 className="mb-5 text-4xl">Perfect pairs</h2><PairCards pairs={d.pairs} /></section>}</>; }
