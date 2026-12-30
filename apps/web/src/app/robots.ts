import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/server';
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/account', '/cart', '/checkout', '/order/', '/track', '/r/', '/login', '/register', '/reset-password', '/verify-email', '/unsubscribe'] }, sitemap: `${SITE}/sitemap.xml` }; }
