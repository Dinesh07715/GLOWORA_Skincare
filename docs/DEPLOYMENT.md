# Deployment

Nothing has been deployed yet. The production builds were made and started locally. You need four things: a MongoDB Atlas database, one server for the API, and one each for the website and dashboard. Any host that runs Node.js 22 works.

Suggested addresses: `www.yourdomain.in`, `admin.yourdomain.in`, `api.yourdomain.in`. All three need HTTPS.

## 1. Database

1. Create an Atlas cluster in Mumbai. Use a paid tier (M10 or more) for the live store, because it has automatic backups.
2. Create a user with read and write access to one database only.
3. Allow only your API server's addresses.
4. Turn on continuous backup, and **practise a restore once before launch**.

## 2. API

Set the variables from [Environment](ENVIRONMENT.md), then:

```bash
npm ci
```

```bash
npm run build -w @glowora/api
```

```bash
npm run migrate
```

```bash
ADMIN_PASSWORD="choose a long one" npm run create-admin -w @glowora/api -- owner@yourdomain.in "Owner name"
```

```bash
npm start -w @glowora/api
```

- `migrate` and `create-admin` use developer packages, so install without `--omit=dev`.
- Run `migrate` before starting each new version.
- Health check: `GET /health`.
- For more traffic, run several copies of the API with `RUN_WORKER_IN_API=false` and the jobs separately with `npm run worker -w @glowora/api`. Request limits are counted per copy.
- `npm run seed` is blocked when `NODE_ENV=production`. To hand the client a filled store to edit, connect Cloudinary first, then run it once with `ALLOW_DEMO_STORE=yes`. It makes no demo sign-in there.
- **Demo products can be ordered.** Their names, claims, ingredients and photos are invented or stock. Replace them or switch them off before real customers arrive.

## 3. Website and dashboard

The API must be running while the website builds. Set each app's variables first, then:

```bash
npm ci
```

```bash
npm run build -w @glowora/web && npm start -w @glowora/web
```

```bash
npm run build -w @glowora/admin && npm start -w @glowora/admin
```

They listen on ports 3000 and 3001.

## 4. Set TRUST_PROXY correctly

This number decides whose address is used for request limits. Too low, and all visitors share one limit. Too high, and visitors can fake their address.

Count the steps between the visitor and the API that add an address: usually the host's load balancer, then Next.js, then the API's own load balancer if the website reaches it over the internet. Start with that count, sign in to the dashboard, and look under My account > Recent sign-ins. It must show your own public address.

## 5. Updating and going back

Deploy in this order: `migrate`, API, website, dashboard. To go back, deploy the previous commit. Data changes are additive, so the previous version keeps working.

## 6. Watch it

- Alert on `/health` and on log lines with `"level":50`.
- Look daily at Settings > Messages > Failed tasks and Orders > Refunds.
- Compare Orders > Payments with Razorpay's settlement report each week.
