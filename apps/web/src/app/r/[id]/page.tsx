import { CampaignLink } from '@/components/campaign-link';
export const metadata = { robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <CampaignLink id={(await params).id} />; }
