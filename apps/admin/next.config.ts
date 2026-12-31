import type { NextConfig } from 'next';
import path from 'node:path';
const api = process.env.API_URL ?? 'http://localhost:4000', dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline' ${dev ? "'unsafe-eval' " : ''}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "font-src 'self' data:", "media-src 'self' https:",
  "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const config: NextConfig = {
  devIndicators: false, poweredByHeader: false, turbopack: { root: path.join(import.meta.dirname, '../..') }, outputFileTracingRoot: path.join(import.meta.dirname, '../..'), output: process.env.STANDALONE ? 'standalone' : undefined,
  images: { unoptimized: true },
  // Browsers only ever talk to this site. API calls and uploads are passed on, so sign-in cookies stay first-party.
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }, { source: '/media/:path*', destination: `${api}/media/:path*` }],
  headers: async () => [{ source: '/((?!api|media).*)', headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }, ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }])] }],
};
export default config;
