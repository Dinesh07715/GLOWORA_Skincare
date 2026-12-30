import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrderView } from '@/components/order-view';
export const metadata: Metadata = { title: 'Your order', robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ number: string }> }) { return <Suspense><OrderView number={(await params).number} inAccount /></Suspense>; }
