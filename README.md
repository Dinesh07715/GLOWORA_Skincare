# Glowora

An online beauty store: a customer website, a staff dashboard and the API behind them.

| Part | Folder | Built with | Local address |
|---|---|---|---|
| Website | `apps/web` | Next.js, TypeScript | http://localhost:3000 |
| Dashboard | `apps/admin` | Next.js, TypeScript | http://localhost:3001 |
| API and background jobs | `apps/api` | Node.js, Express, Mongoose, TypeScript | http://localhost:4000 |

## Run it on your computer

Install [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). Then:

```bash
git clone https://github.com/Dinesh07715/GLOWORA_Skincare.git
```

```bash
cd GLOWORA_Skincare
```

```bash
npm install
```

```bash
npm run local
```

The last command starts the database, the API, the website and the dashboard, and loads a demo store. The first start downloads MongoDB, so it takes longer. On Windows, use Command Prompt if PowerShell refuses to run `npm`.

| | |
|---|---|
| Website | http://localhost:3000 |
| Dashboard | http://localhost:3001 |
| Dashboard sign-in | `admin@glowora.local` / `GlowAdmin#2026` (demo data only) |

Press `Ctrl+C` to stop. Your changes are kept in `.local/db`. To start fresh, stop the store and delete the `.local/db` folder.

**Using your own MongoDB:** set `MONGODB_URI` in `apps/api/.env`. It must be a replica set, which MongoDB Atlas always is. `npm run local` then uses it and does not load the demo store. Run `npm run seed` if you want it: 68 products with photos, offers, banners and blog posts. Running it again only adds what is missing and leaves your own changes alone.

**Starting the parts one by one:** `npm run dev:api`, `npm run dev:web` and `npm run dev:admin`, with a `.env` in each app copied from its `.env.example`.

## Commands

| Command | What it does |
|---|---|
| `npm run local` | Runs the whole store on your computer |
| `npm run typecheck` | Checks types in all three apps |
| `npm test` | API tests on a temporary database |
| `npm run build` | Production builds |
| `npm run e2e` | Browser tests. Build first and stop the local servers. Uses its own database, `glowora_e2e` |
| `npm run migrate` | Creates indexes and applies data changes |
| `npm run docs:api` | Rewrites `docs/API.md` from the code |

## Documents

- [Feature completion matrix](docs/FEATURES.md): what is done, tested, or waiting for an account
- [Admin guide](docs/ADMIN_GUIDE.md): running the store, for non-technical staff
- [Deployment](docs/DEPLOYMENT.md) and [launch checklist](docs/LAUNCH_CHECKLIST.md)
- [Integrations](docs/INTEGRATIONS.md) and [environment variables](docs/ENVIRONMENT.md)
- [Architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API reference](docs/API.md)
- [Testing report](docs/TESTING.md) and [known limits and assumptions](docs/LIMITS.md)
