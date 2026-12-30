import type { ErrorRequestHandler, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import { env, isTest } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { hashToken, safeEqual } from '../lib/crypto.js';
import { logger } from '../lib/logger.js';
import { AdminUser, Customer, Session } from '../models/index.js';
import { COOKIE, type Kind } from '../services/auth.js';

export const loadSession = (kind: Kind): RequestHandler => async (req, _res, next) => {
  const token = req.cookies?.[COOKIE[kind]]; if (!token || typeof token !== 'string') return next();
  const s: any = await Session.findOne({ tokenHash: hashToken(token), kind, expiresAt: { $gt: new Date() } }).lean(); if (!s) return next();
  if (kind === 'customer') { const c = await Customer.findById(s.user); if (c && !['disabled', 'deleted'].includes(c.status)) { req.customer = c; req.sessionId = String(s._id); } }
  else if (!s.mfaPending) { const a = await AdminUser.findById(s.user).populate('role'); if (a && a.status === 'active' && a.role) { req.admin = a; req.permissions = new Set(a.role.permissions); req.sessionId = String(s._id); } }
  if (Date.now() - +s.lastSeenAt > 5 * 60_000) await Session.updateOne({ _id: s._id }, { $set: { lastSeenAt: new Date() } });
  next();
};

const origins = new Set([env.STORE_URL, env.ADMIN_URL].map((u) => new URL(u).origin));
/** Cookies are SameSite=Lax; on top of that, writes must carry a header that other sites cannot add without a CORS preflight we refuse. */
export const csrf: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const o = req.headers.origin; if (o && !origins.has(o)) return next(new AppError(403, 'bad_origin', 'This request came from an unknown site'));
  if (req.headers['x-requested-with'] !== 'glowora') return next(new AppError(403, 'csrf', 'Missing request header'));
  next();
};
export const allowedOrigins = [...origins];

export const limit = (max: number, minutes: number, name: string): RequestHandler => rateLimit({ windowMs: minutes * 60_000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, skip: (q) => (isTest && !process.env.TEST_RATE_LIMIT) || (q.method === 'GET' && !!env.INTERNAL_API_KEY && safeEqual(String(q.headers['x-internal-key'] ?? ''), env.INTERNAL_API_KEY)), handler: (_q, _s, next) => next(new AppError(429, 'rate_limited', 'Too many requests. Please wait a moment and try again')), message: name });

const files = (mb: number) => multer({ storage: multer.memoryStorage(), limits: { fileSize: mb * 1024 * 1024, files: 10, fields: 10 } });
export const uploadImages = files(8).array('files', 10);
export const uploadVideo = files(60).single('file');
export const uploadCsv = files(5).single('file');

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) { res.end(); return; }
  let e: AppError;
  if (err instanceof AppError) e = err;
  else if (err instanceof multer.MulterError) e = new AppError(400, 'upload_error', err.code === 'LIMIT_FILE_SIZE' ? 'The file is too large' : 'The upload was not accepted');
  else if (err?.type === 'entity.parse.failed') e = new AppError(400, 'bad_json', 'The request is not valid JSON');
  else if (err?.type === 'entity.too.large') e = new AppError(413, 'too_large', 'The request is too large');
  else if (err?.code === 11000) { const f = Object.keys(err.keyPattern ?? {})[0] ?? 'value'; e = new AppError(409, 'duplicate', `That ${f} is already in use`, { [f]: 'Already in use' }); }
  else if (err instanceof mongoose.Error.ValidationError) { const [k, v] = Object.entries(err.errors)[0]!; e = new AppError(422, 'validation_error', v.message, { [k]: v.message }); }
  else if (err instanceof mongoose.Error.CastError) e = new AppError(400, 'bad_value', `Invalid ${err.path}`);
  else { logger.error({ err, method: req.method, path: req.path }, 'Unhandled error'); e = new AppError(500, 'server_error', 'Something went wrong on our side. Please try again'); }
  res.status(e.status).json({ error: { code: e.code, message: e.message, details: e.details } });
};
