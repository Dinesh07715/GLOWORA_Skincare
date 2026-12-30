// Starts the API on a fresh demo database that belongs only to these tests.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { MongoClient } from 'mongodb';
const uri = process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/glowora_e2e?replicaSet=rs0', db = new URL(uri).pathname.slice(1);
if (!db.endsWith('_e2e')) { console.error('The test database name must end with _e2e, because it is emptied first'); process.exit(1); }
const env = { ...process.env, MONGODB_URI: uri, UPLOAD_DIR: './uploads-e2e', PAYMENT_TEST_MODE: 'true', NODE_ENV: 'development', LOG_LEVEL: 'warn' }, cwd = new URL('../apps/api', import.meta.url).pathname;
const c = await MongoClient.connect(uri); await c.db(db).dropDatabase(); await c.close();
for (const x of ['fetch-cache', 'images']) rmSync(new URL(`../apps/web/.next/cache/${x}`, import.meta.url), { recursive: true, force: true });
if (spawnSync('npm', ['run', '-s', 'seed'], { cwd, env, stdio: 'inherit' }).status) process.exit(1);
const p = spawn(process.execPath, ['--env-file-if-exists=.env', '--import', 'tsx', 'src/server.ts'], { cwd, env, stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill(s)); p.on('exit', (code) => process.exit(code ?? 0));
