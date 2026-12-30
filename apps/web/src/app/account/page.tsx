import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Overview } from '@/components/account';
export const metadata: Metadata = { title: 'My account', robots: { index: false } };
export default function Page() { return <Suspense><Overview /></Suspense>; }
