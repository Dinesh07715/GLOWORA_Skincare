# Integrations

**None of these has been tested with a real account**, because no credentials were provided. The code follows each provider's published API, and automated tests cover our side: signatures, repeats, wrong amounts, failures and retries. Do the check in each section before launch. Settings > Connected services shows which keys are present.

## Razorpay (payments and refunds)

1. Create the account and finish KYC. Start with **test** keys.
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Add a webhook to `https://<api address>/api/webhooks/razorpay` with a secret you choose, and set the same text as `RAZORPAY_WEBHOOK_SECRET`. Turn on `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed` and `refund.failed`.
4. Remove `PAYMENT_TEST_MODE` or set it to `false`, then restart.

**Check:** pay with a Razorpay test card. The order must become paid, once. Close the browser right after paying and see that it is still marked paid. Refund it from the dashboard. Repeat with live keys and one small real payment.

## Email (SMTP)

Set the `SMTP_*` values and `EMAIL_FROM`, such as `Glowora <orders@yourdomain.in>`. Add the SPF, DKIM and DMARC records your provider gives you, or messages will land in spam.

**Check:** Settings > Messages > Send test, then ask for a password reset.

## SMS (MSG91)

Indian SMS needs a DLT registration, a sender ID and an approved template for each message. Set `MSG91_AUTH_KEY` and `MSG91_SENDER_ID`, then paste each approved template ID under Settings > Messages. Variable names in the template must match ours, such as `name` and `order`.

**Check:** send a test, then turn on phone codes under Store settings > Customer accounts.

## WhatsApp Business

Set the phone number ID and a permanent access token from Meta. Create and get approval for each template, then paste its name under Settings > Messages. The chat button on the website is separate and needs only the WhatsApp number in Store settings.

## Shiprocket (couriers)

1. Create an **API user** in Shiprocket and set its email and password, plus the exact name of your pickup location.
2. Add a webhook to `https://<api address>/api/webhooks/courier/tracking`, and use the same token as `SHIPROCKET_WEBHOOK_TOKEN`.
3. Choose Shiprocket under Settings > Delivery charges > General.

Until then, staff book the courier themselves and type in its tracking number. Return pickups are always booked by hand.

**Check:** book one real parcel, print its label, and see its tracking change.

## Cloudinary (pictures and videos)

Set the three keys. New uploads go there, and existing files keep working from disk. **Use this on any host whose disk is wiped on restart**, which includes most cloud hosts.

## Google sign-in

Create an OAuth client of type "Web application" with the redirect address `https://<website>/api/store/auth/google/callback`. Set both keys, then turn it on under Store settings > Customer accounts.

## Google Analytics

Paste the measurement ID under Website > Menus and notices > Search engines. Visitors are counted only after they agree.
