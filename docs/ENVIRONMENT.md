# Environment variables

Keep real values in your host's secret settings, never in the repository. Each app has an `.env.example`.

## API (`apps/api`)

| Variable | Needed | Meaning |
|---|---|---|
| `NODE_ENV` | Yes | `production` on the live server |
| `PORT` | No | Default 4000 |
| `MONGODB_URI` | Yes | Atlas connection string with the database name |
| `APP_SECRET` | Yes | 32 or more random characters. Do not change it later: it also encrypts two-step sign-in keys |
| `STORE_URL`, `ADMIN_URL` | Yes | Public addresses of the website and dashboard. Other origins are refused |
| `API_PUBLIC_URL` | Yes | Public address of the API, for webhooks |
| `TRUST_PROXY` | Yes | How many proxies stand in front, counting Next.js as one. See [Deployment](DEPLOYMENT.md) |
| `INTERNAL_API_KEY` | Recommended | Same value on the website. Page rendering then skips the per-visitor limit |
| `RUN_WORKER_IN_API` | No | `true` runs jobs inside the API. `false` if you run the worker separately |
| `LOG_LEVEL` | No | Default `info` |
| `UPLOAD_DIR` | No | Folder for files when Cloudinary is off |
| `PAYMENT_TEST_MODE` | No | `true` shows simulated payments. The API will not start with it in production |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | For online payment | All three are required together |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Strongly advised | Picture and video storage |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | For email | Password resets depend on it |
| `MSG91_AUTH_KEY`, `MSG91_SENDER_ID` | For SMS | |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | For WhatsApp | |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_WEBHOOK_TOKEN` | For courier booking | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For Google sign-in | |

## Website (`apps/web`) and dashboard (`apps/admin`)

These are read **while building**. Build again after changing one.

| Variable | App | Meaning |
|---|---|---|
| `API_URL` | Both | Address of the API as seen from this server |
| `NEXT_PUBLIC_SITE_URL` | Website | Its own public address |
| `INTERNAL_API_KEY` | Website | Same value as on the API |
| `NEXT_PUBLIC_STORE_URL` | Dashboard | Public address of the website |
| `STANDALONE` | Both | `true` makes a smaller self-contained build for containers |
