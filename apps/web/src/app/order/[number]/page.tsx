import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrderView } from '@/components/order-view';
export const metadata: Metadata = { title: 'Your order', robots: { index: false }, referrer: 'no-referrer' };
export default async function Order({ params }: { params: Promise<{ number: string }> }) { return <div className="wrap max-w-5xl py-8"><Suspense><OrderView number={(await params).number} /></Suspense></div>; }
