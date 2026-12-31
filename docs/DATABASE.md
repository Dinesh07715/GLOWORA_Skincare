# Database

MongoDB with Mongoose. Definitions with every field and index are in `apps/api/src/models`. The brief asked for MongoDB Atlas and also mentioned relational design: links between collections are ids, and orders copy the name, price and tax of each item so later product edits never change old orders.

Money fields are whole paise. All collections have `createdAt` and `updatedAt`.

| Collection | Holds | Notable rules |
|---|---|---|
| Product | Text, pictures, categories, SEO, price range | Unique `slug`. Text index for search |
| Variant | One shade or size: SKU, MRP, price, deal, stock | Unique `sku`. `onHand` minus `reserved` is available |
| StockMovement | Every stock change and who made it | Never edited |
| StockAlert | People waiting for an item | One waiting alert per person and item |
| Category, Brand, Collection | How products are grouped | Unique `slug`. Collections are hand-picked or rule-based |
| Review | Rating, text, photos, reply | One per customer and product |
| Media | Uploaded files | |
| Customer, Address | Accounts, consent, address book | Unique `email` |
| AdminUser, Role | Staff and permissions | Unique `email`. Secrets are encrypted |
| Session, AuthToken, LoginEvent | Sign-ins, links and codes | Stored as hashes. Expire by themselves |
| Cart, Wishlist | Per customer, or per browser for guests | One cart per person |
| Order | Items, totals, tax split, status history | Unique `number`, `invoiceNumber` and `idempotencyKey` |
| Payment | Each attempt | Unique `gatewayOrderId` |
| WebhookEvent | Gateway messages already handled | Unique per provider and event. Kept 180 days |
| Refund, ReturnRequest | Money back and goods back | Refunds can never pass the amount paid |
| Shipment | Parcels out and back, tracking | |
| Promotion, CouponUsage | Coupons and offers, and their use | Unique `code`. One use per order |
| WalletTransaction, CashbackCampaign | Store credit | Unique `key` stops double credit |
| ShippingMethod, ShippingZone, Pincode | Delivery options and areas | Unique `pincode` |
| HomeSection, Banner, Page, BlogPost, Faq, StoreLocation, Vacancy | Website content | |
| SupportTicket, Newsletter | Enquiries and subscribers | |
| NotificationTemplate, Notification, AdminAlert | Messages and their results | Private links are not kept |
| Segment, Campaign | Marketing | |
| Setting, Sequence | Store settings, number counters | |
| Job | Background queue | Finished jobs go after 14 days |
| AuditLog | What staff changed | No route can edit it |

## Order steps

`pending_payment` → `placed` → `confirmed` → `processing` → `packed` → `shipped` → `out_for_delivery` → `delivered`

Side paths: `cancelled`, `delivery_failed`, `rto_initiated` → `rto_received` (the parcel came back). The server refuses any other step.

Returns: `requested` → `approved` → `received` → `inspected` → `refunded`, or `info_needed`, `rejected`, `cancelled`.

## Changing the database

`npm run migrate` creates missing indexes and runs each entry in `apps/api/src/db/migrate.ts` once. Add new entries at the end, and never edit one that has shipped.
