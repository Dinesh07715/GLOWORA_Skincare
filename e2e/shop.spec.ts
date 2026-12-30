import { expect, test } from '@playwright/test';
import { address, addToBag, guestCheckout, noOverflow, orderNumber, watch } from './helpers';
test.describe.configure({ mode: 'parallel' });
test('browse, search, filter and sort', async ({ page }) => {
  const bad = watch(page); await page.goto('/', { waitUntil: 'networkidle' }); await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  const box = page.getByRole('combobox', { name: 'Search products' }).or(page.getByLabel('Search products')).first(); await box.fill('serum'); await expect(page.getByText('Morning C Serum 10%').first()).toBeVisible(); await box.press('Enter'); await expect(page).toHaveURL(/q=serum/); await expect(page.getByRole('main').getByText('Morning C Serum 10%').first()).toBeVisible();
  await page.goto('/shop', { waitUntil: 'networkidle' }); await page.getByLabel('Sort by').first().selectOption('price_asc'); await expect(page).toHaveURL(/sort=/);
  await page.goto('/shop?q=zzzznothing'); await expect(page.getByText(/no products|nothing/i).first()).toBeVisible(); expect(bad).toEqual([]);
});
test('choosing a shade changes the price details and picture', async ({ page }) => {
  await page.goto('/product/velvet-hour-matte-lipstick', { waitUntil: 'networkidle' }); const sku = () => page.getByText(/SKU GW-/).first().textContent(), before = await sku(); await page.getByRole('radio', { name: /Mulberry/ }).or(page.getByRole('button', { name: /Mulberry/ })).first().click(); await expect.poll(sku).not.toBe(before);
  await page.getByLabel('Delivery PIN code').fill('500001'); await page.getByRole('button', { name: 'Check', exact: true }).click(); await expect(page.getByText(/arrives|by /i).first()).toBeVisible();
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(); expect(ld).toContain('"Product"'); expect(ld).toContain('BreadcrumbList');
});
test('guest pays cash on delivery, then tracks and cancels', async ({ page }) => {
  await addToBag(page, 'velvet-hour-matte-lipstick'); await guestCheckout(page, 'cod@example.com', 'cod'); const n = await orderNumber(page); await expect(page.getByRole('heading', { name: 'Thank you, Asha' })).toBeVisible();
  await page.goto('/track'); await page.getByLabel('Order number').fill(n); await page.getByLabel('Email or mobile number').fill('cod@example.com'); await page.getByRole('button', { name: 'Track order' }).click(); await expect(page.getByRole('heading', { name: `Order ${n}` })).toBeVisible();
  await page.goto(`/order/${n}`); await page.getByRole('button', { name: 'Cancel order' }).click(); const d = page.getByRole('dialog'); await d.getByLabel('Reason').selectOption({ index: 1 }); await d.getByRole('button', { name: 'Cancel order' }).click(); await expect(page.getByText('Cancelled').first()).toBeVisible();
});
test('online payment: failure is not an order, a retry succeeds', async ({ page }) => {
  await addToBag(page, 'morning-c-serum-10'); await guestCheckout(page, 'online@example.com', 'online'); await page.getByRole('button', { name: 'Simulate a failed payment' }).click(); await orderNumber(page); await expect(page.getByRole('heading', { name: 'We have not received your payment' })).toBeVisible(); await expect(page.getByText(/Thank you/)).toHaveCount(0);
  await page.getByRole('main').getByRole('button', { name: /^Pay ₹/ }).click(); await page.getByRole('button', { name: 'Simulate a successful payment' }).click(); await expect(page.getByText('Paid online')).toBeVisible(); await expect(page.getByText('Test order.')).toBeVisible();
});
test('returning from an unfinished payment never marks it paid', async ({ page }) => { await addToBag(page, 'cushion-lip-balm'); await guestCheckout(page, 'pending@example.com', 'online'); await page.getByRole('button', { name: /still pending/ }).click(); await orderNumber(page); await expect(page.getByRole('heading', { name: 'We have not received your payment' })).toBeVisible(); await page.reload(); await expect(page.getByRole('heading', { name: 'We have not received your payment' })).toBeVisible(); });
test('coupon is applied and a wrong one is refused', async ({ page }) => {
  await addToBag(page, 'second-skin-foundation'); await page.goto('/cart', { waitUntil: 'networkidle' }); const code = page.getByRole('main').getByLabel('Coupon code'), go = page.getByRole('main').getByRole('button', { name: 'Apply', exact: true }); await code.fill('NOPE99'); await go.click(); await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible(); await code.fill('HELLO10'); await go.click(); await expect(page.getByRole('main').getByText('HELLO10').first()).toBeVisible(); await expect(page.getByRole('main').getByText(/−\s?₹/).first()).toBeVisible();
});
test('every public page opens without errors', async ({ page }) => {
  const bad = watch(page); for (const p of ['/', '/shop', '/category/lips', '/collections', '/offers', '/brands', '/blog', '/faq', '/stores', '/careers', '/collaborate', '/contact', '/track', '/wishlist', '/cart', '/login', '/register', '/forgot-password', '/pages/privacy-policy', '/pages/about-us']) { const r = await page.goto(p, { waitUntil: 'networkidle' }); expect(r!.status(), p).toBe(200); await expect(page.locator('h1').first(), p).toBeVisible(); await noOverflow(page); }
  expect(bad).toEqual([]); expect((await page.request.get('/product/not-here')).status()).toBe(404); const map = await (await page.request.get('/sitemap.xml')).text(); expect(map).toContain('/product/velvet-hour-matte-lipstick'); expect(map).not.toContain('/account'); expect(await (await page.request.get('/robots.txt')).text()).toMatch(/Disallow: \/account/);
});
test('applying a coupon at checkout does not place the order', async ({ page }) => {
  let orders = 0; page.on('request', (r) => { if (r.url().endsWith('/checkout/order')) orders++; });
  await addToBag(page, 'second-skin-foundation'); await page.goto('/checkout', { waitUntil: 'networkidle' }); await page.getByLabel('Email').first().fill('coupon@example.com'); await address(page); await page.getByRole('radio', { name: /Cash on delivery/ }).check(); await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled(); await page.waitForTimeout(900);
  const code = page.getByRole('main').getByLabel('Coupon code'), used = page.getByText('Coupon applied'); await code.fill('HELLO10'); await page.getByRole('main').getByRole('button', { name: 'Apply', exact: true }).click(); await expect(used).toBeVisible(); await page.getByRole('main').getByRole('button', { name: 'Remove', exact: true }).click(); await code.fill('HELLO10'); await code.press('Enter'); await expect(used).toBeVisible(); await page.waitForTimeout(500); expect(orders).toBe(0); await expect(page).toHaveURL(/\/checkout$/);
});
