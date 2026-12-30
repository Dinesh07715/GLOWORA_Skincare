import mongoose, { type ClientSession } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export async function connect(uri = env.MONGODB_URI) {
  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 20 });
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') throw new Error('MongoDB must run as a replica set (MongoDB Atlas always does): stock and payment updates need transactions');
}
export const disconnect = () => mongoose.disconnect();

/** Runs `fn` in a transaction, retried by the driver on write conflicts. Do no external calls inside. */
export async function tx<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  return mongoose.connection.transaction(fn as any, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }) as Promise<T>;
}
export async function syncIndexes() { for (const m of Object.values(mongoose.models)) { await m.createCollection().catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; }); await m.syncIndexes(); } }
