import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Addresses } from '@/components/account';
export const metadata: Metadata = { title: 'Addresses', robots: { index: false } };
export default function Page() { return <Suspense><Addresses /></Suspense>; }
