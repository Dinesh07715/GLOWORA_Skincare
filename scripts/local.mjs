// Runs the whole store on one computer: "npm run local". Needs only Node.js. Press Ctrl+C to stop.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), app = (n) => path.join(root, 'apps', n), say = (t) => console.log(`\n  ${t}`);
const stop = (t) => { console.error(`\n  ${t}\n`); process.exit(1); };
if (Number(process.versions.node.split('.')[0]) < 22) stop(`This needs Node.js 22 or newer. You have ${process.versions.node}. Get it from https://nodejs.org`);
if (!existsSync(path.join(root, 'node_modules', 'next'))) stop('Run "npm install" first, then try again.');
const busy = (port) => new Promise((ok) => { const s = net.connect(port, 'localhost'); s.on('connect', () => { s.destroy(); ok(true); }).on('error', () => ok(false)); });
for (const p of [3000, 3001, 4000]) if (await busy(p)) stop(`Something is already using port ${p}. Close it (perhaps an earlier copy of this store), then try again.`);

for (const n of ['api', 'web', 'admin']) { const f = path.join(app(n), '.env'); if (!existsSync(f)) copyFileSync(`${f}.example`, f); }
const envFile = path.join(app('api'), '.env'); let text = readFileSync(envFile, 'utf8');
if (/^APP_SECRET=\s*$/m.test(text)) { text = text.replace(/^APP_SECRET=\s*$/m, `APP_SECRET=${randomBytes(48).toString('base64url')}`); writeFileSync(envFile, text); }

// A MONGODB_URI you have set yourself is used as it is, and gets no demo data. Otherwise the store brings its own database, kept in .local/db.
const own = /^MONGODB_URI=(.+)$/m.exec(text)?.[1]?.trim(), mine = !own || own.startsWith('mongodb://127.0.0.1:27017/'), env = { ...process.env, NODE_ENV: 'development' };
let db, closing = false; const children = [];
const close = async (code = 0) => { if (closing) return; closing = true; say('Stopping...'); for (const c of children) c.kill(); await db?.stop({ doCleanup: false }).catch(() => {}); process.exit(code); };
process.on('SIGINT', () => void close()); process.on('SIGTERM', () => void close());
if (mine) {
  say('Starting the database. The first time, it is downloaded, which can take several minutes.');
  const { MongoMemoryReplSet } = await import('mongodb-memory-server-core'), dbPath = path.join(root, '.local', 'db'); mkdirSync(dbPath, { recursive: true });
  try { db = await MongoMemoryReplSet.create({ binary: { version: '7.0.14', downloadDir: path.join(root, '.local', 'mongodb') }, instanceOpts: [{ port: 27018, dbPath, storageEngine: 'wiredTiger', launchTimeout: 60_000 }], replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' } }); } catch (e) { stop(`The database could not start: ${e.message}`); }
  env.MONGODB_URI = 'mongodb://127.0.0.1:27018/glowora?replicaSet=rs0';
  say('Loading the demo store.');
  // Not spawnSync: that would stop us reading the database's output, and the database would then wait for us.
  const code = await new Promise((ok) => { const c = spawn(process.execPath, ['--env-file=.env', '--import', 'tsx', 'src/db/seed.ts', '--auto'], { cwd: app('api'), env, stdio: ['ignore', 'inherit', 'inherit'] }); children.push(c); c.on('exit', (x) => { children.splice(children.indexOf(c), 1); ok(x); }); });
  if (code && !closing) { say('The demo store could not be loaded.'); await close(1); }
}
const run = (name, args) => { const c = spawn(process.execPath, args, { cwd: app(name), env, stdio: ['ignore', 'inherit', 'inherit'] }); children.push(c); c.on('exit', (code) => { if (!closing) { say(`The ${name} part stopped unexpectedly.`); void close(code || 1); } }); };
const up = async (port) => { for (let i = 0; i < 120 && !closing; i++) { if (await busy(port)) return; await new Promise((r) => setTimeout(r, 500)); } if (!closing) { say(`Port ${port} did not open in time.`); await close(1); } };
const next = createRequire(path.join(root, 'package.json')).resolve('next/dist/bin/next');
run('api', ['--env-file=.env', '--import', 'tsx', 'src/server.ts']); await up(4000);
run('web', [next, 'dev', '-p', '3000']); run('admin', [next, 'dev', '-p', '3001']); await Promise.all([up(3000), up(3001)]);
if (!closing) console.log(`
  ------------------------------------------------------------
  Your store is running.

  Website    http://localhost:3000
  Dashboard  http://localhost:3001${mine ? '\n             admin@glowora.local  /  GlowAdmin#2026' : '\n\n  You are using your own database. If the website looks empty, open a second\n  window in this folder and run: npm run seed'}

  The first visit to each page is slow. Payments are simulated.
  Keep this window open. Press Ctrl+C to stop.
  ------------------------------------------------------------
`);
