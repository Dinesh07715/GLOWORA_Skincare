import { z } from 'zod';

const bool = (d: boolean) => z.string().optional().transform((v) => (v === undefined || v === '' ? d : v === 'true' || v === '1'));
const opt = z.string().optional().transform((v) => (v ? v : undefined));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/glowora?replicaSet=rs0'),
  APP_SECRET: z.string().default('dev-only-secret-change-me-dev-only-secret'),
  STORE_URL: z.string().url().default('http://localhost:3000'),
  ADMIN_URL: z.string().url().default('http://localhost:3001'),
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
  TRUST_PROXY: z.coerce.number().default(1),
  RUN_WORKER_IN_API: bool(true),
  LOG_LEVEL: z.string().default('info'),
  UPLOAD_DIR: z.string().default('./uploads'),
  REVALIDATE_SECRET: opt,
  // Payments
  PAYMENT_TEST_MODE: bool(false),
  RAZORPAY_KEY_ID: opt, RAZORPAY_KEY_SECRET: opt, RAZORPAY_WEBHOOK_SECRET: opt,
  // Media
  CLOUDINARY_CLOUD_NAME: opt, CLOUDINARY_API_KEY: opt, CLOUDINARY_API_SECRET: opt,
  // Email
  SMTP_HOST: opt, SMTP_PORT: z.coerce.number().default(587), SMTP_USER: opt, SMTP_PASS: opt, EMAIL_FROM: opt,
  // SMS
  MSG91_AUTH_KEY: opt, MSG91_SENDER_ID: opt,
  // WhatsApp Cloud API
  WHATSAPP_PHONE_NUMBER_ID: opt, WHATSAPP_ACCESS_TOKEN: opt,
  // Courier
  SHIPROCKET_EMAIL: opt, SHIPROCKET_PASSWORD: opt, SHIPROCKET_PICKUP_LOCATION: opt, SHIPROCKET_WEBHOOK_TOKEN: opt,
  // Social login
  GOOGLE_CLIENT_ID: opt, GOOGLE_CLIENT_SECRET: opt,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error('Invalid environment configuration:\n' + parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
}
export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

if (isProd) {
  if (env.APP_SECRET.startsWith('dev-only') || env.APP_SECRET.length < 32) throw new Error('APP_SECRET must be set to a random string of at least 32 characters in production');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required in production');
  if (env.PAYMENT_TEST_MODE) throw new Error('PAYMENT_TEST_MODE cannot be enabled in production');
  if (env.RAZORPAY_KEY_ID && !env.RAZORPAY_WEBHOOK_SECRET) throw new Error('RAZORPAY_WEBHOOK_SECRET is required when Razorpay is configured');
}
