import { expect, type Browser, type Page } from '@playwright/test';
export const ADMIN = 'http://localhost:3001';
/** Collects problems the visitor would not see: script errors, failed requests and console errors. */
export function watch(page: Page) { const bad: string[] = []; page.on('pageerror', (e) => bad.push(`error: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); }); page.on('response', (r) => { if (r.status() >= 500) bad.push(`${r.status()} ${r.url()}`); }); return bad; }
export const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${page.url()} scrolls sideways`).toBeLessThanOrEqual(1);
export async function addToBag(page: Page, slug: string) { await page.goto(`/product/${slug}`, { waitUntil: 'networkidle' }); await page.getByRole('button', { name: 'Add to cart', exact: true }).first().click(); await expect(page.getByRole('button', { name: /^Cart, [1-9]/ }).or(page.getByRole('link', { name: /^Cart, [1-9]/ })).first()).toBeAttached(); }
export async function address(page: Page) {
  const f = (l: string) => page.getByLabel(l, { exact: false }).first();
  await f('Full name').fill('Asha Rao'); await f('Mobile number').fill('9876543210'); await f('PIN code').fill('500001'); await f('City').fill('Hyderabad'); await f('House number, building, street').fill('12 Rose Street'); await f('State').selectOption('Telangana');
}
export async function guestCheckout(page: Page, email: string, method: 'cod' | 'online') { await page.goto('/checkout', { waitUntil: 'networkidle' }); await page.getByLabel('Email').first().fill(email); await address(page); await page.getByRole('radio', { name: method === 'cod' ? /Cash on delivery/ : /Pay online/ }).check(); const go = page.getByRole('button', { name: method === 'cod' ? 'Place order' : /^Pay ₹/ }); await expect(go).toBeEnabled(); await page.waitForTimeout(900); await expect(go).toBeEnabled(); await go.click(); }
export const orderNumber = async (page: Page) => { await expect(page).toHaveURL(/\/order\/GW\d+/); return page.url().match(/GW\d+/)![0]; };
export async function asStaff(browser: Browser) { const c = await browser.newContext({ storageState: 'e2e/.auth/admin.json', reducedMotion: 'reduce' }); return c.newPage(); }
/** Presses a button on the page, then the button with the same meaning in the window that opens. */
export async function act(page: Page, open: string, confirm = open, fill: Record<string, string> = {}) { await page.getByRole('main').getByRole('button', { name: open, exact: true }).first().click(); const d = page.getByRole('dialog'); for (const [l, v] of Object.entries(fill)) await d.getByLabel(l).fill(v); await d.getByRole('button', { name: confirm, exact: true }).click(); await expect(d).toBeHidden(); }
export async function openOrder(page: Page, number: string) { await page.goto(`${ADMIN}/orders?q=${number}`); await page.getByRole('link', { name: number }).click(); await expect(page.getByRole('heading', { name: number })).toBeVisible(); }
/** Takes an order from new to the wanted step, the way a person packing parcels does. */
export async function advance(page: Page, number: string, to: 'packed' | 'shipped' | 'delivered') {
  await openOrder(page, number); const main = page.getByRole('main');
  if (await main.getByRole('button', { name: 'Confirm order' }).isVisible()) await act(page, 'Confirm order');
  await act(page, 'Start processing'); await act(page, 'Mark packed'); if (to === 'packed') return;
  await act(page, 'Prepare parcel', 'Save parcel', { Courier: 'Delhivery', 'Tracking number': `AWB${number}` }); await act(page, 'Mark shipped'); if (to === 'shipped') return;
  await act(page, 'Mark delivered'); await expect(main.getByText('Delivered', { exact: true }).first()).toBeVisible();
}
