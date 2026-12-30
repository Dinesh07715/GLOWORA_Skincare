import { ListingPage, listingMeta, type Search } from '@/components/listing-page';
type P = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };
export const generateMetadata = async ({ params, searchParams }: P) => { const { slug } = await params; return listingMeta(`/collections/${slug}`, await searchParams, { collection: slug }, slug); };
export default async function OneCollection({ params, searchParams }: P) { const { slug } = await params; return <ListingPage s={await searchParams} extra={{ collection: slug }} title={slug} path={`/collections/${slug}`} />; }
