import { env } from '../config/env.js';
import { callJson } from './http.js';
export const whatsappConfigured = () => !!(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN);
/** WhatsApp Cloud API. Business-initiated messages must use an approved template; its single body variable receives the message text. */
export async function sendWhatsApp(m: { to: string; templateName?: string; variables: Record<string, unknown>; body?: string }) {
  if (!m.templateName) throw new Error('No approved WhatsApp template name is set for this message. Add it under Notifications > Templates');
  const text = (m.body ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
  const r = await callJson(`https://graph.facebook.com/v23.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, { method: 'POST', headers: { authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` }, json: { messaging_product: 'whatsapp', to: '91' + m.to, type: 'template', template: { name: m.templateName, language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text }] }] } } });
  return { provider: 'whatsapp', id: r.messages?.[0]?.id as string };
}
