import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Wallet } from '@/components/account';
export const metadata: Metadata = { title: 'Wallet', robots: { index: false } };
export default function Page() { return <Suspense><Wallet /></Suspense>; }
