import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
export const emailConfigured = () => !!(env.SMTP_HOST && env.EMAIL_FROM);
let t: Transporter | undefined;
export async function sendEmail(m: { to: string; subject: string; html: string }) {
  t ??= nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined, connectionTimeout: 15_000, socketTimeout: 30_000 });
  const r = await t.sendMail({ from: env.EMAIL_FROM, ...m });
  return { provider: 'smtp', id: r.messageId as string };
}
