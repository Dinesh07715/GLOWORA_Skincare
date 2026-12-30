import { connect, disconnect } from './db/connect.js';
import { startWorker } from './services/jobs.js';
import './services/tasks.js';
await connect();
const stop = startWorker();
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, async () => { await stop(); await disconnect(); process.exit(0); });
