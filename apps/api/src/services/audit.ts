import type { Request } from 'express';
import type { ClientSession } from 'mongoose';
import { AuditLog, Sequence } from '../models/index.js';

const HIDDEN = new Set(['passwordHash', 'totpSecret', 'totpPending', 'recoveryHashes', 'updatedAt', 'createdAt', '__v', 'searchText']);
const norm = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));
/** Keeps only the fields that changed. */
export function diff(before: any, after: any) {
  const a = norm(before) ?? {}, b = norm(after) ?? {}, x: any = {}, y: any = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!HIDDEN.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])) { x[k] = a[k]; y[k] = b[k]; }
  return { before: x, after: y };
}
export interface AuditInput { action: string; resource: string; id?: unknown; summary: string; before?: any; after?: any; session?: ClientSession }
export async function audit(req: Request, i: AuditInput) {
  const d = i.before && i.after ? diff(i.before, i.after) : { before: i.before && norm(i.before), after: i.after && norm(i.after) };
  await AuditLog.create([{ actor: req.admin?._id, actorName: req.admin?.name ?? 'System', action: i.action, resource: i.resource, resourceId: i.id ? String(i.id) : undefined, summary: i.summary, ...d, ip: req.ip }], { session: i.session });
}
export async function nextSeq(name: string, session?: ClientSession): Promise<number> {
  const r = await Sequence.findOneAndUpdate({ _id: name }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after', session });
  return r.value;
}
