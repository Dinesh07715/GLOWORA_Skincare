import { createApp } from './app.js';
import { env } from './config/env.js';
import { connect, disconnect } from './db/connect.js';
import { logger } from './lib/logger.js';
import { startWorker } from './services/jobs.js';

await connect();
const server = createApp().listen(env.PORT, () => logger.info(`API listening on port ${env.PORT}`));
const stopWorker = env.RUN_WORKER_IN_API ? startWorker() : null;
if (env.PAYMENT_TEST_MODE) logger.warn('PAYMENT_TEST_MODE is on: checkout uses a simulated gateway and collects no money');
let closing = false;
const stop = async () => { if (closing) return; closing = true; setTimeout(() => process.exit(1), 20_000).unref(); server.close(); await stopWorker?.(); await disconnect(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
