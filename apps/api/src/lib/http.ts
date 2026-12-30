import type { Request, Response, Router } from 'express';
import { z, type ZodType } from 'zod';
import { AppError, forbidden, notFound, unauthorized } from './errors.js';
import type { Permission } from './permissions.js';
import type { AdminDoc, CustomerDoc } from '../models/index.js';

declare global {
  namespace Express { interface Request { customer?: CustomerDoc; admin?: AdminDoc; permissions?: Set<string>; sessionId?: string; cartToken?: string; rawBody?: Buffer } }
}

export interface Ctx<B, Q> { req: Request; res: Response; body: B; query: Q; params: Record<string, string>; customer: CustomerDoc; admin: AdminDoc }
interface Def<B extends ZodType, Q extends ZodType> {
  summary: string; perm?: Permission; auth?: 'customer' | 'admin' | 'none'; body?: B; query?: Q; status?: number; use?: any[];
}
export interface DocEntry { method: string; path: string; tag: string; summary: string; perm?: string; auth: string; body?: unknown; query?: unknown }
export const apiDocs: DocEntry[] = [];
const toSchema = (s?: ZodType) => { try { return s ? z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' }) : undefined; } catch { return undefined; } };

/** Plain words instead of "Invalid input: expected number, received null". Messages written on a field still win. */
z.config({ customError: (i) => { const v = i.input; if (i.code === 'invalid_type') return v === undefined || v === null || v === '' ? 'This field is required' : i.expected === 'number' || i.expected === 'int' ? 'Enter a number' : 'This value is not valid'; if (i.code === 'too_big' && i.origin === 'string') return `Use at most ${i.maximum} characters`; if (i.code === 'too_big' && i.origin === 'number') return `Use ${i.maximum} or less`; if (i.code === 'too_small' && i.origin === 'number') return `Use ${i.minimum} or more`; if (i.code === 'invalid_value') return 'Choose one from the list'; return undefined; } });

export function validate<T extends ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join('.') || '_', i.message]));
  const first = r.error.issues[0]!;
  throw new AppError(422, 'validation_error', first.path.length ? `${String(first.path.at(-1))}: ${first.message}` : first.message, fields);
}

/** Declares a route once: permission check, input validation, response envelope and API documentation together. */
export function api(router: Router, tag: string, base: string, defaults: { auth: 'customer' | 'admin' | 'none' }) {
  return <B extends ZodType = ZodType<undefined>, Q extends ZodType = ZodType<Record<string, string>>>(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, def: Def<B, Q>, handler: (c: Ctx<z.infer<B>, z.infer<Q>>) => unknown,
  ) => {
    const auth = def.auth ?? defaults.auth;
    apiDocs.push({ method: method.toUpperCase(), path: base + path, tag, summary: def.summary, perm: def.perm, auth, body: toSchema(def.body), query: toSchema(def.query) });
    router[method](path, async (req, _res, next) => {
      if (auth === 'customer' && !req.customer) throw unauthorized();
      if (auth === 'admin') {
        if (!req.admin) throw unauthorized();
        if (def.perm && !req.permissions?.has(def.perm)) throw forbidden();
      }
      next();
    }, ...(def.use ?? []), async (req: Request, res: Response) => {
      for (const [k, v] of Object.entries(req.params)) if (/^id$|Id$/.test(k) && !/^[a-f\d]{24}$/i.test(String(v))) throw notFound();
      const body = def.body ? validate(def.body, req.body ?? {}) : (undefined as any);
      const query = def.query ? validate(def.query, req.query) : (req.query as any);
      const out = await handler({ req, res, body, query, params: req.params as Record<string, string>, customer: req.customer!, admin: req.admin! });
      if (!res.headersSent) res.status(def.status ?? 200).json(out && typeof out === 'object' && 'items' in out && 'pages' in out ? out : { data: out ?? null });
    });
  };
}

export async function paginate<T = any>(model: any, filter: any, q: { page: number; limit: number }, o: { sort?: any; select?: any; populate?: any } = {}) {
  let query = model.find(filter).sort(o.sort ?? { createdAt: -1, _id: -1 }).skip((q.page - 1) * q.limit).limit(q.limit);
  if (o.select) query = query.select(o.select);
  if (o.populate) query = query.populate(o.populate);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items: items as T[], total, page: q.page, limit: q.limit, pages: Math.max(1, Math.ceil(total / q.limit)) };
}
