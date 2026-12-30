import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WishlistPage } from '@/components/account';
export const metadata: Metadata = { title: 'Wishlist', robots: { index: false } };
export default function Page() { return <Suspense><WishlistPage /></Suspense>; }
