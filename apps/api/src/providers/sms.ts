import { env } from '../config/env.js';
import { callJson } from './http.js';
export const smsConfigured = () => !!env.MSG91_AUTH_KEY;
/** MSG91 Flow API. India requires a DLT-approved template, so SMS is always sent by template id with named variables. */
export async function sendSms(m: { to: string; templateId?: string; variables: Record<string, unknown> }) {
  if (!m.templateId) throw new Error('No MSG91 template id is set for this message. Add it under Notifications > Templates');
  const vars = Object.fromEntries(Object.entries(m.variables).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, String(v ?? '')]));
  const r = await callJson('https://control.msg91.com/api/v5/flow/', { method: 'POST', headers: { authkey: env.MSG91_AUTH_KEY! }, json: { template_id: m.templateId, ...(env.MSG91_SENDER_ID ? { sender: env.MSG91_SENDER_ID } : {}), short_url: '0', recipients: [{ mobiles: '91' + m.to, ...vars }] } });
  if (r.type !== 'success') throw new Error('MSG91: ' + (r.message ?? 'rejected'));
  return { provider: 'msg91', id: String(r.message ?? r.request_id ?? '') };
}
