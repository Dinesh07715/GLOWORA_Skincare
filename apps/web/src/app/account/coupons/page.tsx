import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Coupons } from '@/components/account';
export const metadata: Metadata = { title: 'My coupons', robots: { index: false } };
export default function Page() { return <Suspense><Coupons /></Suspense>; }
