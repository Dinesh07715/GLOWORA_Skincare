import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Unsubscribe } from '@/components/auth-forms';
export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false } };
export default function Page() { return <Suspense><Unsubscribe /></Suspense>; }
