# Testing report

Last full run: 30 December 2026, on a development machine with Node.js 22, MongoDB and Chromium.

| Check | Result |
|---|---|
| Type checks, all three apps | No errors |
| Production builds, all three apps | Succeed. The API and worker were started in production mode |
| API tests (`npm test`) | 80 of 80 pass |
| Browser tests (`npm run e2e`) | 45 of 45 pass |
| Known security problems in packages (`npm audit`) | 0 |

## What the browser tests do

**Customer:** browse, search, sort, choose a shade, check a PIN code, use a right and a wrong coupon, check out as a guest with cash, track and cancel an order, fail an online payment and pay again, leave a payment unfinished, register, save an address, keep a wishlist through sign-up, review, return an item and see the refund.

**Staff:** sign in, open every screen, run and download every report, create, publish and delete a product, see it on the website, change stock, move homepage sections, make a coupon that then shows in the shop, save settings, import a file, and pack, ship, deliver and refund an order. Every "Add" form saves, survives a reload and deletes. Two-step sign-in is switched on and then asked for. A stock manager is kept out of orders, settings and customer exports.

**Screens:** 20 public pages and 51 dashboard addresses open without script errors, server errors or sideways scrolling at desktop size. 9 public pages and 14 dashboard pages were also checked at phone size.

## What the API tests add

- The last unit is sold once when many people buy it at the same moment.
- Repeated clicks make one order. Repeated and simultaneous payment messages count once.
- Unsigned messages and wrong amounts never mark an order paid.
- Two refunds together can never pass the payment.
- Usage limits on coupons hold under load.
- Every dashboard route refuses visitors who are not signed in, and every role is checked on the server.
- Accounts lock after wrong passwords. Customers cannot open each other's orders.
- Reports match real orders to the paisa.

## Problems found by the browser tests, all fixed

- The order page crashed after **every** successful order, because a delivery date range was read as one date.
- A received return parcel kept saying "Created".
- Refund progress did not refresh on the dashboard.
- Net revenue took the tax on refunded items off twice.
- Empty delivery areas said "Nothing matches" instead of inviting you to add one.
- Pressing Apply on a coupon at checkout also submitted the order form.
- New sections and banners appeared near the top instead of last.

## Not tested

- Any outside service with a real account. See [Integrations](INTEGRATIONS.md).
- Safari, Firefox and real phones.
- High traffic, and security testing by an outside company.
- A deployment on a live host.
