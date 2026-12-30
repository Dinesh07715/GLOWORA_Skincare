import { ListingPage, listingMeta, type Search } from '@/components/listing-page';
type P = { searchParams: Promise<Search> };
const title = (s: Search) => typeof s.q === 'string' && s.q ? `Results for “${s.q}”` : s.deal ? 'Daily deals' : 'All products';
export const generateMetadata = async ({ searchParams }: P) => { const s = await searchParams; return listingMeta('/shop', s, {}, title(s)); };
export default async function Shop({ searchParams }: P) { const s = await searchParams; return <ListingPage s={s} title={title(s)} path="/shop" />; }
