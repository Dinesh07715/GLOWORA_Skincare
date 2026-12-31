import type { NextConfig } from 'next';
import path from 'node:path';
const api = process.env.API_URL ?? 'http://localhost:4000', dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline' ${dev ? "'unsafe-eval' " : ''}https://checkout.razorpay.com https://www.googletagmanager.com`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "font-src 'self' data:", "media-src 'self' https:",
  "connect-src 'self' https://*.razorpay.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com", 'frame-src https://*.razorpay.com https://www.youtube-nocookie.com https://player.vimeo.com', "object-src 'none'", "base-uri 'self'", "form-action 'self' https://*.razorpay.com", "frame-ancestors 'none'",
].join('; ');
const config: NextConfig = {
  devIndicators: false, poweredByHeader: false, turbopack: { root: path.join(import.meta.dirname, '../..') }, outputFileTracingRoot: path.join(import.meta.dirname, '../..'), output: process.env.STANDALONE ? 'standalone' : undefined,
  images: { remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }], qualities: [75, 85], minimumCacheTTL: 2678400, formats: ['image/avif', 'image/webp'] },
  // Browsers only ever talk to this site. API calls and uploads are passed on, so sign-in cookies stay first-party.
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }, { source: '/media/:path*', destination: `${api}/media/:path*` }],
  headers: async () => [{ source: '/((?!api|media).*)', headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }, ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }])] }],
};
export default config;
