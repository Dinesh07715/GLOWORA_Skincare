# Launch checklist

## The owner

- [ ] Replace **all demo products, pictures, banners and blog posts**. The photos are general stock from Pexels, and the products, claims and ingredients are invented
- [ ] Have a lawyer read the policies marked "Needs checking" under Website > Pages
- [ ] Enter the registered company name, address, GSTIN and grievance officer in Store settings
- [ ] Ask an accountant to check HSN codes, GST rates and a sample invoice
- [ ] Check cosmetics rules that apply to you: licence or import registration, labels, expiry, country of origin
- [ ] Set delivery charges, areas, PIN codes, the return period and cash on delivery limits
- [ ] Decide each staff member's role, and turn on two-step sign-in for every owner and manager

## The developer

- [ ] Buy the domain and set up HTTPS for all three addresses
- [ ] Set all production variables, with a new `APP_SECRET`
- [ ] Start with an empty database: `migrate`, then `create-admin`. Do not load the demo data
- [ ] Turn on database backups and practise a restore
- [ ] Connect Razorpay, email and Cloudinary, and do each check in [Integrations](INTEGRATIONS.md)
- [ ] Confirm `TRUST_PROXY` shows real visitor addresses
- [ ] Set up alerts for `/health` and errors
- [ ] Have someone independent do a security test before taking real payments

## Together, on the live addresses

- [ ] Place, pay, ship, deliver, return and refund one real small order
- [ ] Place and cancel a cash on delivery order
- [ ] Try a failed payment, and closing the browser while paying
- [ ] Reset a customer password and a staff password by email
- [ ] Check the site on an iPhone and an Android phone
- [ ] Submit `sitemap.xml` to Google Search Console
