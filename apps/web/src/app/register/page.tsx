import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterForm } from '@/components/auth-forms';
export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };
export default function Page() { return <Suspense><RegisterForm /></Suspense>; }
