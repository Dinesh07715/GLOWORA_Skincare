import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TrackForm } from '@/components/order-view';
export const metadata: Metadata = { title: 'Track your order', robots: { index: false } };
export default function Track() { return <div className="wrap max-w-5xl py-10"><h1 className="mb-6 text-4xl sm:text-5xl">Track your order</h1><Suspense><TrackForm /></Suspense></div>; }
