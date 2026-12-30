import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/figtree/wght.css';
import './globals.css';
import { Shell } from '@/components/shell';
export const metadata: Metadata = { title: 'Glowora dashboard', robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: '#6b1d3a' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en-IN"><body><Shell>{children}</Shell></body></html>; }
