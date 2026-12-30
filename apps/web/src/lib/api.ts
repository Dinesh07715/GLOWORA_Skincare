export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: Record<string, string>) { super(message); } }
/** Every browser call goes through here. Paged lists come back whole; everything else is unwrapped. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const form = opts.body instanceof FormData; let res: Response;
  try {
    res = await fetch(`/api/store${path}`, { method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: { 'X-Requested-With': 'glowora', ...(opts.body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}), ...opts.headers }, body: form ? (opts.body as FormData) : opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch { throw new ApiError(0, 'offline', 'We could not connect. Check your internet and try again'); }
  const j: any = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, j?.error?.code ?? 'error', j?.error?.message ?? 'Something went wrong. Please try again', j?.error?.details);
  return (j && 'pages' in j ? j : j?.data) as T;
}
export const get = <T = any>(path: string) => api<T>(path);
export const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again');

const box = (k: string) => ({
  read: (): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } },
  write: (v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is full or blocked */ } },
});
export const recent = box('gw_recent'), guestWish = box('gw_wish');
/** Guests open their own order again with the private token that checkout returned. */
export const orderToken = { get: (n: string) => { try { return localStorage.getItem(`gw_order_${n}`) ?? ''; } catch { return ''; } }, set: (n: string, t: string) => { try { localStorage.setItem(`gw_order_${n}`, t); } catch { /* blocked */ } } };
