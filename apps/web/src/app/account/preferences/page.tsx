import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Preferences } from '@/components/account';
export const metadata: Metadata = { title: 'Message preferences', robots: { index: false } };
export default function Page() { return <Suspense><Preferences /></Suspense>; }
