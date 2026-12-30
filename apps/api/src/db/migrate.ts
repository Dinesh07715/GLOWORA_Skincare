import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { connect, disconnect, syncIndexes } from './connect.js';
import '../models/index.js';
import { seedEssentials } from './defaults.js';
import { logger } from '../lib/logger.js';

/** Data changes, oldest first. Add new ones at the end and never edit one that has shipped. */
export const migrations: { id: string; up: () => Promise<void> }[] = [
  { id: '0001-essentials', up: seedEssentials },
];
export async function migrate() {
  await syncIndexes();
  const done = mongoose.connection.db!.collection<{ _id: string; at: Date }>('migrations');
  for (const m of migrations) { if (await done.findOne({ _id: m.id })) continue; await m.up(); await done.insertOne({ _id: m.id, at: new Date() }); logger.info(`Applied migration ${m.id}`); }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { await connect(); await migrate(); console.log('Database is up to date'); await disconnect(); }
