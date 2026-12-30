import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/bodoni-moda/wght.css';
import '@fontsource-variable/figtree/wght.css';
import './globals.css';
import { StoreProvider } from '@/components/store';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { CartDrawer } from '@/components/cart-drawer';
import { Consent } from '@/components/consent';
import { absolute, getConfig, SITE } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const c = await getConfig(), title = c.seo.title || `${c.store.name}: ${c.store.tagline}`;
  return { metadataBase: new URL(SITE), title: { default: title, template: `%s | ${c.store.name}` }, description: c.seo.description || c.store.tagline, icons: c.store.favicon ? { icon: absolute(c.store.favicon) } : undefined, openGraph: { siteName: c.store.name, title, description: c.seo.description || c.store.tagline, images: c.seo.ogImage ? [absolute(c.seo.ogImage)] : undefined, locale: 'en_IN' } };
}
export const viewport: Viewport = { themeColor: '#6b1d3a' };
export const dynamic = 'force-dynamic';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const c = await getConfig(), a = c.appearance;
  return <html lang="en-IN"><body style={{ '--gw-primary': a.primary, '--gw-accent': a.accent, '--gw-page': a.background } as React.CSSProperties}>
    <StoreProvider config={c}><a href="#main" className="btn-primary fixed left-3 top-3 z-[90] -translate-y-24 focus:translate-y-0">Skip to content</a><Header /><main id="main" className="min-h-[60vh]">{children}</main><Footer /><CartDrawer /><Consent /></StoreProvider>
  </body></html>;
}
