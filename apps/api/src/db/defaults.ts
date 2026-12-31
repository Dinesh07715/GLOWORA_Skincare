import { Collection, Faq, HomeSection, NotificationTemplate, Page, Role, ShippingMethod } from '../models/index.js';
import { DEFAULT_ROLES } from '../lib/permissions.js';

const p = (s: string) => s.split('\n').map((x) => (x.startsWith('<') ? x : `<p>${x}</p>`)).join('');
const btn = (label: string) => `<p><a href="{{link}}">${label}</a></p>`;
type T = [event: string, name: string, subject: string, email: string, sms?: string, sensitive?: boolean];
const customer: T[] = [
  ['welcome', 'Customer registration', 'Welcome to {{store}}', p('Hi {{name}},\nYour account is ready. You can track orders, save addresses and keep a wishlist in one place.')],
  ['verify_email', 'Confirm email address', 'Confirm your email', p('Hi {{name}},\nPlease confirm this is your email address. The link works for 24 hours.') + btn('Confirm email'), undefined, true],
  ['reset_password', 'Password reset', 'Reset your password', p('Hi {{name}},\nUse this link to choose a new password. It works for one hour.') + btn('Choose a new password') + p('If you did not ask for this, ignore this email.'), undefined, true],
  ['phone_otp', 'Phone verification code', '', '', '{{otp}} is your {{store}} verification code. It expires in 10 minutes.', true],
  ['order_placed', 'New order', 'We have your order {{order}}', p('Hi {{name}},\nThank you. Your order {{order}} for {{total}} has been placed.\n{{items}}') + btn('Track your order'), 'Your {{store}} order {{order}} for {{total}} is placed. Track: {{link}}'],
  ['payment_success', 'Payment received', 'Payment received for {{order}}', p('Hi {{name}},\nWe have received your payment for order {{order}}.')],
  ['payment_failed', 'Payment failed', 'Your payment for {{order}} did not go through', p('Hi {{name}},\nThe payment for order {{order}} failed. If money left your account, your bank will return it. You can try again from the order page while your items are held.')],
  ['order_confirmed', 'Order confirmed', 'Order {{order}} is confirmed', p('Hi {{name}},\nYour order {{order}} is confirmed. We will write again when it ships.')],
  ['order_processing', 'Order being prepared', 'We are preparing {{order}}', p('Hi {{name}},\nWe are packing your order {{order}}.')],
  ['order_shipped', 'Order shipped', 'Order {{order}} is on its way', p('Hi {{name}},\nYour order {{order}} has shipped with {{courier}}. Tracking number: {{awb}}.') + btn('Track your order'), 'Your {{store}} order {{order}} has shipped with {{courier}}, tracking {{awb}}. {{link}}'],
  ['order_out_for_delivery', 'Out for delivery', 'Order {{order}} arrives today', p('Hi {{name}},\nYour order {{order}} is out for delivery.'), 'Your {{store}} order {{order}} is out for delivery today.'],
  ['order_delivery_failed', 'Delivery attempt failed', 'We could not deliver {{order}}', p('Hi {{name}},\nThe courier could not deliver order {{order}}. They will normally try again. Please keep your phone reachable.')],
  ['order_delivered', 'Order delivered', 'Order {{order}} is delivered', p('Hi {{name}},\nYour order {{order}} has been delivered. We would love to hear what you think of it.') + `<p><a href="{{storeUrl}}/account/reviews">Write a review</a></p>`, 'Your {{store}} order {{order}} is delivered.'],
  ['order_cancelled', 'Order cancelled', 'Order {{order}} is cancelled', p('Hi {{name}},\nYour order {{order}} is cancelled. Reason: {{reason}}.\nIf you had paid, your refund is on its way and we will write again when it is done.')],
  ['return_requested', 'Return request received', 'We have your return request {{number}}', p('Hi {{name}},\nWe have your return request {{number}} for order {{order}} and will reply soon.')],
  ['return_approved', 'Return approved', 'Return {{number}} is approved', p('Hi {{name}},\nYour return {{number}} is approved. Please keep the items ready in their packaging.')],
  ['return_rejected', 'Return declined', 'About your return {{number}}', p('Hi {{name}},\nWe could not accept return {{number}}. {{note}}')],
  ['return_info_needed', 'Return: more information needed', 'We need a little more about {{number}}', p('Hi {{name}},\nAbout your return {{number}}: {{note}}\nPlease reply from your order page.')],
  ['return_received', 'Returned items received', 'We have your returned items ({{number}})', p('Hi {{name}},\nThe items for return {{number}} have reached us. We will check them and start your refund.')],
  ['refund_update', 'Refund completed', 'Refund of {{amount}} for {{order}}', p('Hi {{name}},\nWe have refunded {{amount}} for order {{order}} to {{where}}. Banks can take 5 to 7 working days to show it.'), 'Your {{store}} refund of {{amount}} for {{order}} has been sent.'],
  ['back_in_stock', 'Back in stock', '{{product}} is back', p('Good news: {{product}} {{variant}} is in stock again.') + btn('Shop now')],
  ['cashback_credited', 'Cashback added', '{{amount}} cashback added to your wallet', p('Hi {{name}},\n{{amount}} from order {{order}} is now in your wallet.')],
  ['abandoned_cart', 'Cart reminder (marketing)', 'You left something in your cart', p('Hi {{name}},\nStill thinking it over? Your cart has: {{items}}.') + btn('Return to your cart') + '<p><a href="{{unsubscribe}}">Unsubscribe</a></p>'],
];
const admin: [string, string][] = [['new_order', 'New order'], ['payment_problem', 'Payment problem'], ['low_stock', 'Low stock'], ['return', 'Return or cancellation request'], ['refund', 'Refund update'], ['shipping_problem', 'Delivery problem'], ['support', 'New support request']];

const policy = (title: string, slug: string, body: string, kind = 'policy') => ({ title, slug, body: p(body), kind, status: 'published', system: true, needsReview: true });
/** Starter texts. Each is flagged so the dashboard asks the owner to review it, ideally with a lawyer, before launch. */
const PAGES = [
  policy('About us', 'about-us', 'Glowora makes colour and care for everyday skin.\nReplace this text with your own story under Website > Pages.', 'page'),
  policy('Privacy policy', 'privacy-policy', '<h2>What we collect</h2>\nWe collect the details you give us to run your account and deliver your orders: your name, email, phone number and addresses. Payments are handled by our payment provider. We never see or store your card details.\n<h2>How we use it</h2>\nWe use your details to process orders, send order updates, answer questions and meet legal duties. We send marketing messages only if you agree, and you can stop them at any time in your account.\n<h2>Who we share it with</h2>\nWe share what is needed with couriers, payment providers and message services that work for us.\n<h2>Your choices</h2>\nYou can see, correct or ask us to delete your details from your account page. Invoices are kept for as long as tax law requires.\n<h2>Contact</h2>\nWrite to us through the contact page to reach our grievance officer.'),
  policy('Terms and conditions', 'terms-and-conditions', '<h2>Orders</h2>\nAn order is accepted when we confirm it. If we cannot supply an item, we cancel it and refund you in full.\n<h2>Prices</h2>\nPrices are in Indian rupees. The final price, with tax and delivery, is shown before you pay.\n<h2>Product information</h2>\nShades can look different on different screens. Please read the ingredients and do a patch test before first use.'),
  policy('Shipping policy', 'shipping-policy', 'We deliver to most PIN codes in India. Enter your PIN code on any product page to see the expected delivery date.\nDelivery charges are shown at checkout before you pay. You will get a tracking number when your order ships.'),
  policy('Return policy', 'return-policy', 'You can request a return from your order page within the return window shown there.\nFor hygiene reasons, some products cannot be returned once opened. This is shown on the product page. Items that arrive damaged, wrong or expired are always covered.'),
  policy('Refund policy', 'refund-policy', 'Refunds for online payments go back to the original payment method. Refunds for cash on delivery orders are paid by bank transfer or UPI, or to your wallet if you choose it.\nWe start the refund after we have checked the returned items. Banks can take 5 to 7 working days to show it.'),
  policy('Cancellation policy', 'cancellation-policy', 'You can cancel an order from your order page before it is packed. After that, you can send a cancellation request and we will stop it if we still can.\nIf you paid online, a full refund starts as soon as the order is cancelled.'),
  policy('Cashback policy', 'cashback-policy', 'When a cashback offer is running, the amount is added to your wallet after the return window of your order closes.\nCashback has an expiry date, shown in your wallet. It can be used on later orders up to the limit shown at checkout and cannot be paid out in cash.'),
];

/** Creates whatever a working store needs. Never overwrites something staff have edited. */
export async function seedEssentials() {
  for (const r of DEFAULT_ROLES) await Role.updateOne({ key: r.key }, r.key === 'super_admin' ? { $set: { ...r, system: true } } : { $setOnInsert: { ...r, system: true } }, { upsert: true });
  const tpl = (event: string, channel: string, d: object) => NotificationTemplate.updateOne({ event, channel }, { $setOnInsert: { enabled: true, sensitive: false, audience: 'customer', ...d } }, { upsert: true });
  for (const [event, name, subject, email, sms, sensitive] of customer) {
    if (email) await tpl(event, 'email', { name, subject, body: email, sensitive: !!sensitive });
    // SMS and WhatsApp stay off until an approved provider template is entered; one-time codes are sent only when switched on in settings.
    if (sms) await tpl(event, 'sms', { name, body: sms, sensitive: !!sensitive, enabled: event === 'phone_otp' });
    if (sms && event !== 'phone_otp') await tpl(event, 'whatsapp', { name, body: sms, enabled: false });
  }
  for (const [t, name] of admin) await tpl(`admin_${t}`, 'email', { name, audience: 'admin', subject: '{{title}}', body: '<p>{{message}}</p><p><a href="{{link}}">Open in the dashboard</a></p>' });
  for (const x of PAGES) await Page.updateOne({ slug: x.slug }, { $setOnInsert: x }, { upsert: true });
  if (!(await ShippingMethod.countDocuments())) await ShippingMethod.create({ name: 'Standard delivery', description: 'Tracked delivery to your door', fee: 4900, freeAbove: 49900, order: 0 });
  const cols = [['Best sellers', 'best-sellers', 'best_sellers', { sort: 'popular', limit: 60 }], ['New arrivals', 'new-arrivals', 'new_arrivals', { sort: 'newest', limit: 60, newWithinDays: 60 }], ['Trending', 'trending', 'trending', { sort: 'rating', limit: 60 }]] as const;
  for (const [name, slug, kind, rules] of cols) await Collection.updateOne({ slug }, { $setOnInsert: { name, kind, mode: 'rule', rules, active: true, order: 0, description: '' } }, { upsert: true });
  if (!(await HomeSection.countDocuments())) await HomeSection.insertMany([
    { type: 'categories', title: 'Shop by category' }, { type: 'hero' }, { type: 'best_sellers', title: 'Best sellers', limit: 10 }, { type: 'daily_deals', title: 'Daily deals', subtitle: 'Prices drop for a short time', limit: 8 }, { type: 'banner_strip', limit: 2 }, { type: 'pairs', title: 'Perfect pairs', subtitle: 'Two that work better together, for less', limit: 4 }, { type: 'new_arrivals', title: 'New arrivals', limit: 10 }, { type: 'featured_collections', title: 'Featured collections', limit: 3 }, { type: 'trending', title: 'Trending now', limit: 10 },
    { type: 'offers', title: 'Offers for you', limit: 4 }, { type: 'campaign', limit: 1 }, { type: 'recommended', title: 'Highly rated', limit: 10 }, { type: 'recently_viewed', title: 'Recently viewed' }, { type: 'reviews', title: 'From people who bought it', limit: 6 }, { type: 'blog', title: 'From the blog', limit: 3 }, { type: 'newsletter', title: 'First to know', subtitle: 'New shades and offers, by email. No more than once a week.' },
  ].map((s, order) => ({ ...s, order })));
  if (!(await Faq.countDocuments())) await Faq.insertMany([['Orders', 'How do I track my order?', 'Open Track order and enter your order number with the email or phone you used. Signed-in customers can also see it under My orders.'], ['Orders', 'Can I change or cancel my order?', 'You can cancel from the order page until your order is packed. To change a shade or address, cancel and place a new order.'], ['Delivery', 'When will my order arrive?', 'Enter your PIN code on any product page to see the expected dates.'], ['Returns', 'How do I return something?', 'Open the order and choose Return items. We reply by email.'], ['Payments', 'Which payment methods can I use?', 'The options for your order are shown at checkout.']].map(([group, question, answer], order) => ({ group, question, answer, order })));
}
