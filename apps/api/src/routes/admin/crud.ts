import type { Router } from 'express';
import type { ZodType } from 'zod';
import { z } from 'zod';
import { api, paginate } from '../../lib/http.js';
import { notFound } from '../../lib/errors.js';
import { pageQuery, rx, slugify, zId } from '../../lib/util.js';
import type { Module } from '../../lib/permissions.js';
import { audit } from '../../services/audit.js';

interface Crud {
  path: string; name: string; model: any; module: Module; body: ZodType; search?: string[]; sort?: any; filters?: Record<string, (v: string) => any>; populate?: any; slug?: string; reorder?: boolean;
  before?: (data: any, id?: string) => Promise<any> | any; after?: (doc: any, req: any) => Promise<any> | any; remove?: (doc: any) => Promise<any> | any; view?: (items: any[]) => Promise<any[]>;
}
/** Finds a free slug: "matte-lipstick", then "matte-lipstick-2". */
export async function freeSlug(model: any, wanted: string, id?: string) { const base = slugify(wanted) || 'item'; for (let n = 1; ; n++) { const s = n === 1 ? base : `${base}-${n}`; if (!(await model.exists({ slug: s, ...(id ? { _id: { $ne: id } } : {}) }))) return s; } }

/** List, read, create, edit, reorder and delete for simple records, each with permission checks and an activity log entry. */
export function crud(router: Router, tag: string, c: Crud) {
  const r = api(router, tag, '/api/admin', { auth: 'admin' }), read = `${c.module}:read` as const, write = `${c.module}:write` as const, low = c.name.toLowerCase(), label = (d: any) => d.name ?? d.title ?? d.question ?? d.code ?? d.pincode ?? '';
  r('get', c.path, { summary: `List: ${low}`, perm: read, query: pageQuery.extend({ limit: z.coerce.number().int().min(1).max(200).default(20) }).loose() }, async ({ query: q }: any) => {
    const f: any = {}; if (q.q && c.search) f.$or = c.search.map((k) => ({ [k]: rx(q.q) }));
    for (const [k, fn] of Object.entries(c.filters ?? {})) if (typeof q[k] === 'string' && q[k] !== '') Object.assign(f, fn(q[k]));
    const p = await paginate(c.model, f, q, { sort: c.sort, populate: c.populate }); if (c.view) p.items = await c.view(p.items); return p;
  });
  if (c.reorder) r('put', `${c.path}/reorder`, { summary: `Reorder: ${low}`, perm: write, body: z.object({ ids: z.array(zId).max(500) }) }, async ({ req, body }) => { await c.model.bulkWrite(body.ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } }))); await audit(req, { action: 'reorder', resource: c.name, summary: `Changed the order of ${low} records` }); });
  r('get', `${c.path}/:id`, { summary: `Read one: ${low}`, perm: read }, async ({ params }) => { const d = await c.model.findById(params.id).populate(c.populate ?? []).lean(); if (!d) throw notFound(c.name); return d; });
  r('post', c.path, { summary: `Create: ${low}`, perm: write, status: 201, body: c.body }, async ({ req, body }: any) => { let data = { ...body }; if (c.slug) data.slug = await freeSlug(c.model, data.slug || data[c.slug]); if (c.before) data = (await c.before(data)) ?? data; if (c.reorder) data.order = ((await c.model.findOne().sort({ order: -1 }).select('order').lean())?.order ?? -1) + 1; const d = await c.model.create(data); await c.after?.(d, req); await audit(req, { action: 'create', resource: c.name, id: d._id, summary: `Created ${low} ${label(d)}`.trim(), after: d.toObject() }); return d; });
  r('put', `${c.path}/:id`, { summary: `Edit: ${low}`, perm: write, body: c.body }, async ({ req, body, params }: any) => { const d = await c.model.findById(params.id); if (!d) throw notFound(c.name); const before = d.toObject(); let data = { ...body }; if (c.slug) data.slug = data.slug ? await freeSlug(c.model, data.slug, params.id) : d.slug; if (c.before) data = (await c.before(data, params.id)) ?? data; d.set(data); await d.save(); await c.after?.(d, req); await audit(req, { action: 'update', resource: c.name, id: d._id, summary: `Edited ${low} ${label(d)}`.trim(), before, after: d.toObject() }); return d; });
  r('delete', `${c.path}/:id`, { summary: `Delete: ${low}`, perm: write }, async ({ req, params }) => { const d = await c.model.findById(params.id); if (!d) throw notFound(c.name); const handled = await c.remove?.(d); if (handled !== 'kept') await d.deleteOne(); await audit(req, { action: handled === 'kept' ? 'archive' : 'delete', resource: c.name, id: d._id, summary: `${handled === 'kept' ? 'Archived' : 'Deleted'} ${low} ${label(d)}`.trim(), before: d.toObject() }); return { archived: handled === 'kept' }; });
}
