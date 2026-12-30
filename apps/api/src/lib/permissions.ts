export const MODULES = {
  dashboard: 'Dashboard', products: 'Products', categories: 'Categories, brands and collections', inventory: 'Inventory', orders: 'Orders',
  customers: 'Customers', payments: 'Payments', refunds: 'Returns and refunds', coupons: 'Coupons and offers', content: 'Website content',
  reviews: 'Reviews', shipping: 'Shipping', wallet: 'Wallet and cashback', marketing: 'Marketing', notifications: 'Notifications',
  reports: 'Reports', support: 'Support requests', settings: 'Store settings', staff: 'Staff and roles', logs: 'Activity logs',
} as const;
export type Module = keyof typeof MODULES;
/** Actions that move money or reveal personal data in bulk need their own permission beyond module "write". */
export const SENSITIVE = {
  'refunds:approve': 'Approve and send refunds', 'wallet:adjust': 'Credit or debit customer wallets', 'customers:export': 'Export customer data',
  'orders:cancel': 'Cancel orders', 'products:delete': 'Delete products', 'marketing:send': 'Send campaigns',
} as const;
export type Permission = `${Module}:read` | `${Module}:write` | keyof typeof SENSITIVE;
export const ALL_PERMISSIONS: Permission[] = [...(Object.keys(MODULES) as Module[]).flatMap((m) => [`${m}:read`, `${m}:write`] as Permission[]), ...(Object.keys(SENSITIVE) as Permission[])];

const rw = (...m: Module[]) => m.flatMap((x) => [`${x}:read`, `${x}:write`] as Permission[]);
const ro = (...m: Module[]) => m.map((x) => `${x}:read` as Permission);
export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: 'super_admin', name: 'Super Admin', description: 'Full access to everything, including staff and settings', permissions: ALL_PERMISSIONS },
  { key: 'store_manager', name: 'Store Manager', description: 'Runs the whole store except staff accounts', permissions: ALL_PERMISSIONS.filter((p) => !p.startsWith('staff:')) },
  { key: 'product_manager', name: 'Product Manager', description: 'Manages products, categories and reviews', permissions: [...rw('products', 'categories', 'reviews'), ...ro('dashboard', 'inventory'), 'products:delete'] },
  { key: 'inventory_manager', name: 'Inventory Manager', description: 'Manages stock levels', permissions: [...rw('inventory'), ...ro('dashboard', 'products', 'categories')] },
  { key: 'order_manager', name: 'Order Manager', description: 'Processes orders, shipments and returns', permissions: [...rw('orders', 'shipping', 'refunds'), ...ro('dashboard', 'customers', 'payments', 'products', 'inventory'), 'orders:cancel'] },
  { key: 'marketing_manager', name: 'Marketing Manager', description: 'Manages offers, content and campaigns', permissions: [...rw('coupons', 'content', 'marketing'), ...ro('dashboard', 'products', 'categories', 'reports', 'wallet', 'notifications'), 'marketing:send'] },
  { key: 'support', name: 'Customer Support', description: 'Helps customers with orders and questions', permissions: [...rw('support', 'reviews'), ...ro('dashboard', 'orders', 'customers', 'refunds', 'shipping')] },
  { key: 'finance_manager', name: 'Finance Manager', description: 'Handles payments, refunds and reports', permissions: [...rw('payments', 'refunds', 'wallet'), ...ro('dashboard', 'orders', 'customers', 'reports', 'coupons'), 'refunds:approve', 'wallet:adjust'] },
];
