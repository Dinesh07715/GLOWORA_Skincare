import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MyReviews } from '@/components/account';
export const metadata: Metadata = { title: 'My reviews', robots: { index: false } };
export default function Page() { return <Suspense><MyReviews /></Suspense>; }
