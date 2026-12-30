# Known limits and assumptions

## Limits

- **No outside service has been tried with a real account**: Razorpay, SMTP, MSG91, WhatsApp, Shiprocket, Cloudinary, Google sign-in, Analytics and MongoDB Atlas.
- Browser tests run in Chromium only. Safari and Firefox have not been checked.
- There has been no load test with real traffic volumes and no outside security test.
- Website edits can take about 30 seconds to appear.
- Request limits are counted separately in each copy of the API.
- Return pickups and cash refunds are arranged by hand and then recorded.
- Search matches words and parts of words. It does not correct spelling mistakes.
- One store, one warehouse, rupees and English only. Delivery within India only.
- Test orders count in reports, and the dashboard marks them. A live store cannot create them.
- Hair care was left out for now, as you asked. It can be added as a category without a developer.

## Assumptions

- Prices include GST. This is a setting.
- Delivery is ₹49, free from ₹499. Returns are open for 7 days. Cash on delivery goes up to ₹5,000. All are settings.
- Refunds for returns do not include the delivery charge. This is a setting.
- Net revenue is order value less tax and less refunds. The tax inside refunds is not taken off twice.
- Guests can order without an account.
- Marketing messages go only to people who agreed.
- Policy texts are starting points, not legal advice.
