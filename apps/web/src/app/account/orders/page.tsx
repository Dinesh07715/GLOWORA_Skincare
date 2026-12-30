import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Orders } from '@/components/account';
export const metadata: Metadata = { title: 'My orders', robots: { index: false } };
export default function Page() { return <Suspense><Orders /></Suspense>; }
