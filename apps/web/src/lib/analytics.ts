/** Google Analytics runs only when the store has set a measurement ID and the visitor has agreed. */
export const consent = { get: () => { try { return localStorage.getItem('gw_consent'); } catch { return 'no'; } }, set: (v: 'yes' | 'no') => { try { localStorage.setItem('gw_consent', v); } catch { /* blocked */ } window.dispatchEvent(new Event('gw-consent')); } };
export function track(event: string, params: Record<string, unknown> = {}) { const w = window as any; if (w.gtag && consent.get() === 'yes') w.gtag('event', event, { currency: 'INR', ...params }); }
