# Feature completion matrix

- **Tested**: finished, with passing automated tests. "Browser" means used through the real screens. "API" means tested at the server, with its screen opened but not every button pressed.
- **Awaiting account**: written and wired in, but needs your account keys and has never run against the real service.

## Customer website

| Feature | Status | Tests | Waiting for |
|---|---|---|---|
| Homepage built from the dashboard | Tested | Browser, API | Your content |
| Categories, filters, sorting, search | Tested | Browser, API | |
| Product page: shades, pictures, PIN code check, related products | Tested | Browser | Your photos |
| Register, sign in, account, addresses | Tested | Browser, API | |
| Password reset and email confirmation | Awaiting account | API | Email |
| Phone codes | Awaiting account | API | MSG91 |
| Google sign-in | Awaiting account | None | Google |
| Cart, wishlist, coupons, offers | Tested | Browser, API | |
| Guest and account checkout | Tested | Browser, API | |
| Cash on delivery | Tested | Browser, API | |
| Online payment | Awaiting account | Browser and API with the simulated gateway | Razorpay |
| Order history, tracking, cancellation, invoice PDF | Tested | Browser, API | |
| Returns and refund status | Tested | Browser, API | |
| Reviews with photos | Tested | Browser, API | |
| Wallet, cashback, referral | Tested | API | |
| Back in stock alerts | Awaiting account | API | Email |
| Blog, policies, FAQ, stores, careers, contact | Tested | Browser, API | Your text, legal review |
| WhatsApp chat button | Awaiting account | None | Your number |
| SEO: titles, sitemap, structured data | Tested | Browser | Domain |
| Analytics with consent | Awaiting account | None | Google Analytics |
| Hair care | Not started | | Left out at your request |

## Dashboard

| Module | Status | Tests | Waiting for |
|---|---|---|---|
| Sign-in, two-step sign-in, sessions | Tested | Browser, API | |
| Staff password reset by email | Awaiting account | API | Email |
| Home figures and charts | Tested | Browser, API | |
| Products, shades, CSV import and export | Tested | Browser, API | |
| Categories, brands, collections | Tested | Browser, API | |
| Media library | Tested | Browser, API | Cloudinary for live hosting |
| Orders: confirm, pack, ship, deliver, cancel, notes | Tested | Browser, API | |
| Stock, history, low stock, import | Tested | Browser, API | |
| Customers, notes, tags, erasing data | Tested | API | |
| Payments and reconciliation | Awaiting account | API with the simulated gateway | Razorpay |
| Returns and refunds with approval | Tested | Browser, API | Razorpay for real refunds |
| Coupons, automatic offers, sets, gifts | Tested | Browser, API | |
| Homepage, banners, menus, pages, blog, FAQ, stores, jobs | Tested | Browser, API | |
| Reviews | Tested | Browser, API | |
| Support requests | Tested | Browser, API | |
| Delivery options, areas, PIN codes | Tested | Browser, API | |
| Courier booking and labels | Awaiting account | Webhook check only | Shiprocket |
| Wallet and cashback | Tested | Browser, API | |
| Customer groups and campaigns | Awaiting account | Browser, API | Email, MSG91 or WhatsApp |
| Message texts, history, retries | Awaiting account | API | Email, MSG91 or WhatsApp |
| 16 reports with CSV, Excel and print | Tested | Browser, API | |
| Store settings | Tested | Browser, API | |
| Staff, roles, permissions | Tested | Browser, API | |
| Activity log | Tested | Browser, API | |

## Platform

| Item | Status |
|---|---|
| Security controls | Tested. An outside security test is still advised |
| Documents | Complete |
| Live deployment, domain, backups | Not started. Needs your hosting and Atlas accounts |
