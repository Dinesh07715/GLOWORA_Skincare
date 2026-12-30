# Architecture

```
Browser ── website (Next.js) ───┐
                                ├── /api and /media ── API (Express) ── MongoDB Atlas
Browser ── dashboard (Next.js) ─┘                          │                │
                                                    webhooks from      job queue
                                                Razorpay, Shiprocket       │
                                                                        worker ── email, SMS, WhatsApp,
                                                                                  refunds, tracking
```

Browsers talk only to the website or the dashboard. Both pass `/api` and `/media` on to the API, so sign-in cookies stay first-party.

## Main decisions

- **Money is whole paise.** No decimals are stored, so totals never drift.
- **The server decides every price.** The browser sends items and choices. Prices, offers, delivery, tax and stock are worked out again when the order is placed. If the total has changed since the customer saw it, the order stops and shows the new one.
- **An order is paid only after a signed gateway message or a direct check with the gateway.** Returning to the website proves nothing. Repeated messages are handled once, and a wrong amount is refused.
- **Stock is reserved in the same transaction as the order.** The last unit cannot be sold twice. Unpaid orders give their stock back after 30 minutes (a setting).
- **Work with outside companies goes through a queue** kept in MongoDB. It retries, survives restarts, and shows failures under Settings > Messages > Failed tasks.
- **A service without keys is never faked.** Messages are recorded as "not configured", and the dashboard says what is missing.
- **Test payments** need `PAYMENT_TEST_MODE=true`, are refused in production, and mark each order as a test.

## API folders (`apps/api/src`)

| Folder | Holds |
|---|---|
| `routes/store`, `routes/admin` | Addresses, input rules and permissions |
| `services` | Business rules: pricing, orders, payments, refunds, stock, reports |
| `providers` | Razorpay, Shiprocket, SMTP, MSG91, WhatsApp |
| `models` | MongoDB collections |
| `lib`, `middleware` | Sessions, limits, errors, permissions, encryption |
| `db` | Migrations, starter content, demo data |

A route is declared once with its input rules, permission and summary. That one definition checks requests and produces `docs/API.md`.

## Security

- Passwords are hashed with bcrypt. Sessions are random tokens stored only as hashes, in httpOnly cookies, and can be ended from the dashboard.
- Accounts lock after repeated wrong passwords. Staff can add two-step sign-in with recovery codes.
- Every dashboard route checks its permission on the server. Staff cannot give others more access than they have.
- Requests that change something need a matching origin and a custom header.
- Input is checked by strict rules, HTML is cleaned, uploads are read as real images and re-encoded, and spreadsheet cells cannot start formulas.
- Requests are limited per visitor, more tightly for sign-in, checkout and coupons.
- Card details never reach this system. Razorpay's own window collects them.
- Staff changes are kept in an activity log.

## Speed

Storefront pages are rendered on the server and cached for about 30 seconds, so an edit can take that long to show. Prices and stock in the bag and at checkout are always fresh. Pictures are resized to WebP on upload.
