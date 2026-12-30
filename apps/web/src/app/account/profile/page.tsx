import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Profile } from '@/components/account';
export const metadata: Metadata = { title: 'Profile', robots: { index: false } };
export default function Page() { return <Suspense><Profile /></Suspense>; }
