import { ListingPage, listingMeta, type Search } from '@/components/listing-page';
type P = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };
export const generateMetadata = async ({ params, searchParams }: P) => { const { slug } = await params; return listingMeta(`/category/${slug}`, await searchParams, { category: slug }, slug); };
export default async function Category({ params, searchParams }: P) { const { slug } = await params; return <ListingPage s={await searchParams} extra={{ category: slug }} title={slug} path={`/category/${slug}`} />; }
