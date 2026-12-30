import type { ClientSession } from 'mongoose';
import { Job } from '../models/index.js';
import { logger } from '../lib/logger.js';

type Handler = (payload: any, job: any) => Promise<void>;
const handlers = new Map<string, Handler>();
const recurring: { name: string; everyMs: number; run: () => Promise<unknown> }[] = [];
export const onJob = (type: string, h: Handler) => { handlers.set(type, h); };
export const every = (name: string, everyMs: number, run: () => Promise<unknown>) => { recurring.push({ name, everyMs, run }); };

/** Pass the session of the surrounding transaction, so that the job exists only if the change it follows was committed. */
export async function enqueue(type: string, payload: object, o: { session?: ClientSession; runAt?: Date; key?: string; maxAttempts?: number } = {}) {
  const doc = { type, payload, runAt: o.runAt ?? new Date(), maxAttempts: o.maxAttempts ?? 5, key: o.key };
  if (o.key) { await Job.updateOne({ key: o.key }, { $setOnInsert: { ...doc, status: 'queued', attempts: 0 } }, { upsert: true, session: o.session }); return; }
  await Job.create([doc], { session: o.session });
}

const LOCK_MS = 5 * 60_000;
export async function runOneJob(): Promise<boolean> {
  const now = new Date();
  const job = await Job.findOneAndUpdate(
    { $or: [{ status: 'queued', runAt: { $lte: now } }, { status: 'running', lockedUntil: { $lt: now } }] },
    { $set: { status: 'running', lockedUntil: new Date(now.getTime() + LOCK_MS) }, $inc: { attempts: 1 } }, { sort: { runAt: 1 }, returnDocument: 'after' });
  if (!job) return false;
  try {
    const h = handlers.get(job.type);
    if (!h) throw new Error(`No handler for job type ${job.type}`);
    await h(job.payload, job);
    await Job.updateOne({ _id: job._id }, { $set: { status: 'done', finishedAt: new Date() }, $unset: { lockedUntil: 1, error: 1 } });
  } catch (err: any) {
    const dead = job.attempts >= job.maxAttempts;
    logger[dead ? 'error' : 'warn']({ err, job: job._id, type: job.type }, 'Job failed');
    await Job.updateOne({ _id: job._id }, { $set: { status: dead ? 'failed' : 'queued', error: String(err?.message ?? err).slice(0, 500), runAt: new Date(Date.now() + Math.min(3600_000, 15_000 * 4 ** (job.attempts - 1))), ...(dead ? { finishedAt: new Date() } : {}) }, $unset: { lockedUntil: 1 } });
  }
  return true;
}
/** Runs everything that is due now. Used by tests and by the worker loop. */
export async function drainJobs(max = 500) { let n = 0; while (n < max && (await runOneJob())) n++; return n; }

/** Only one process runs each recurring task per interval, however many API or worker processes are up. */
async function runRecurring() {
  for (const r of recurring) {
    const now = new Date(), key = `recurring:${r.name}`;
    try {
      const got = await Job.findOneAndUpdate({ key, runAt: { $lte: now } }, { $set: { runAt: new Date(now.getTime() + r.everyMs) } });
      if (!got) { await Job.updateOne({ key }, { $setOnInsert: { type: 'recurring', status: 'done', runAt: now } }, { upsert: true }).catch(() => {}); continue; }
      await r.run();
    } catch (err) { logger.error({ err, task: r.name }, 'Recurring task failed'); }
  }
}
export async function runRecurringNow(name: string) { const r = recurring.find((x) => x.name === name); if (!r) throw new Error('Unknown task ' + name); return r.run(); }

export function startWorker() {
  let stopped = false; let lastRecurring = 0;
  const loop = (async () => {
    while (!stopped) {
      try {
        if (Date.now() - lastRecurring > 15_000) { lastRecurring = Date.now(); await runRecurring(); }
        if (await runOneJob()) continue;
      } catch (err) { logger.error({ err }, 'Worker loop error'); }
      await new Promise((r) => setTimeout(r, 1500));
    }
  })();
  logger.info('Background worker started');
  return async () => { stopped = true; await loop; };
}
