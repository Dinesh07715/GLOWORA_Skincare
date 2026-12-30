# Glowora

An online beauty store: a customer website, a staff dashboard and the API behind them.

| Part | Folder | Built with | Local address |
|---|---|---|---|
| Website | `apps/web` | Next.js, TypeScript | http://localhost:3000 |
| Dashboard | `apps/admin` | Next.js, TypeScript | http://localhost:3001 |
| API and background jobs | `apps/api` | Node.js, Express, Mongoose, TypeScript | http://localhost:4000 |

## Run it on your computer

You need Node.js 22 or newer, and MongoDB as a replica set (payments and stock use transactions). MongoDB Atlas always is one. With Docker:

```bash
docker run -d --name glowora-mongo -p 127.0.0.1:27017:27017 mongo:8 --replSet rs0
```

```bash
docker exec glowora-mongo mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

```bash
npm install
```

```bash
cp apps/api/.env.example apps/api/.env && cp apps/web/.env.example apps/web/.env && cp apps/admin/.env.example apps/admin/.env
```

Set `APP_SECRET` in `apps/api/.env` to 32 or more random characters. Then load the demo store:

```bash
npm run seed
```

Start each part in its own terminal:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

```bash
npm run dev:admin
```

The demo dashboard sign-in is `admin@glowora.local` with `GlowAdmin#2026`. It exists only in the demo data, and the demo data refuses to load in production.

## Commands

| Command | What it does |
|---|---|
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
