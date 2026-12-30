import { every } from './jobs.js';
import { refreshDeals } from './catalog.js';
import { expirePendingPayments, reconcileOpenPayments } from './payments.js';
import { expireWalletCredits } from './wallet.js';
import { launchScheduled, remindAbandonedCarts } from './campaigns.js';
import { refreshTracking } from './shipments.js';
import './returns.js';
import './inventory.js';

every('deals', 60_000, refreshDeals);
every('expire_payments', 60_000, expirePendingPayments);
every('reconcile_payments', 10 * 60_000, reconcileOpenPayments);
every('wallet_expiry', 3600_000, expireWalletCredits);
every('campaigns', 60_000, launchScheduled);
every('abandoned_carts', 15 * 60_000, remindAbandonedCarts);
every('tracking', 30 * 60_000, refreshTracking);
