import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Security } from '@/components/account';
export const metadata: Metadata = { title: 'Password and account', robots: { index: false } };
export default function Page() { return <Suspense><Security /></Suspense>; }
