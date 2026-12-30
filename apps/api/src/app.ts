import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import mongoose from 'mongoose';
import { env, isProd } from './config/env.js';
import { logger } from './lib/logger.js';
import { notFound } from './lib/errors.js';
import { safeEqual } from './lib/crypto.js';
import { allowedOrigins, csrf, errorHandler, limit, loadSession } from './middleware/index.js';
import { gatewayByName } from './providers/payment.js';
import { handleWebhook } from './services/payments.js';
import { courierWebhook } from './services/shipments.js';
import { uploadDir } from './services/media.js';
import { authRouter } from './routes/store/auth.js';
import { catalogRouter } from './routes/store/catalog.js';
import { shopRouter } from './routes/store/shop.js';
import { adminAuthRouter, staffRouter } from './routes/admin/auth.js';
import { catalogAdmin } from './routes/admin/catalog.js';
import { commerceAdmin } from './routes/admin/commerce.js';
import { systemAdmin } from './routes/admin/system.js';
import './services/tasks.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY); app.set('etag', 'weak'); app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, hsts: isProd }));
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (r) => r.url === '/health' || !!r.url?.startsWith('/media/') }, serializers: { req: (r: any) => ({ method: r.method, url: r.url?.split('?')[0] }), res: (r: any) => ({ status: r.statusCode }) } }));

  app.get('/health', (_q, r) => { const ok = mongoose.connection.readyState === 1; r.status(ok ? 200 : 503).json({ ok }); });
  app.use('/media', express.static(uploadDir, { immutable: true, maxAge: '365d', index: false, dotfiles: 'deny', setHeaders: (r) => r.setHeader('X-Content-Type-Options', 'nosniff') }));

  // Webhooks come before JSON parsing because signatures cover the exact bytes received.
  // Shiprocket does not accept its own name inside a webhook address, so it is also reachable as /courier/tracking.
  app.post('/api/webhooks/courier/:provider', limit(600, 1, 'webhook'), express.json({ limit: '200kb' }), async (req, res) => {
    const t = String(req.headers['x-api-key'] ?? ''); if (!env.SHIPROCKET_WEBHOOK_TOKEN || !safeEqual(t, env.SHIPROCKET_WEBHOOK_TOKEN)) { res.status(401).json({ ok: false }); return; }
    const b = req.body ?? {}; if (typeof b.awb !== 'string' && typeof b.awb !== 'number') { res.json({ ok: true }); return; }
    await courierWebhook(req.params.provider === 'tracking' ? 'shiprocket' : String(req.params.provider), { awb: String(b.awb), status: String(b.current_status ?? b.shipment_status ?? ''), at: String(b.current_timestamp ?? ''), location: b.scans?.at?.(-1)?.location ? String(b.scans.at(-1).location) : undefined }); res.json({ ok: true });
  });
  app.post('/api/webhooks/:provider', limit(600, 1, 'webhook'), express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
    const g = gatewayByName(String(req.params.provider)); if (!g) throw notFound('Page');
    const e = Buffer.isBuffer(req.body) ? g.parseWebhook(req.body, req.headers) : null; if (!e) { res.status(400).json({ ok: false }); return; }
    await handleWebhook(g.name, e); res.json({ ok: true });
  });

  app.use(cookieParser(), express.json({ limit: '1mb' }));
  app.use('/api', (_q, r, n) => { r.setHeader('Cache-Control', 'no-store'); r.setHeader('X-Robots-Tag', 'noindex'); n(); });
  app.use('/api/store', limit(600, 1, 'store'), csrf, loadSession('customer'));
  app.use('/api/store/auth', authRouter); app.use('/api/store', catalogRouter, shopRouter);
  app.use('/api/admin', limit(900, 1, 'admin'), csrf, loadSession('admin'));
  app.use('/api/admin/auth', adminAuthRouter); app.use('/api/admin', staffRouter, catalogAdmin, commerceAdmin, systemAdmin);
  app.use((_q, _r, n) => n(notFound('Page')));
  app.use(errorHandler);
  return app;
}
