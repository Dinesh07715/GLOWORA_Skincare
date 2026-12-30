export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: Record<string, string>) { super(message); } }
/** Every call to the server goes through here. Paged lists come back whole; everything else is unwrapped. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const form = opts.body instanceof FormData; let res: Response;
  try { res = await fetch(`/api/admin${path}`, { method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: { 'X-Requested-With': 'glowora', ...(opts.body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? (opts.body as FormData) : opts.body !== undefined ? JSON.stringify(opts.body) : undefined }); }
  catch { throw new ApiError(0, 'offline', 'Could not reach the server. Check your internet and try again'); }
  const j: any = await res.json().catch(() => null);
  if (!res.ok) { if (res.status === 401 && !path.startsWith('/auth/login')) window.dispatchEvent(new Event('gw-signed-out')); throw new ApiError(res.status, j?.error?.code ?? 'error', j?.error?.message ?? 'Something went wrong. Please try again', j?.error?.details); }
  return (j && 'pages' in j ? j : j?.data) as T;
}
export const post = (path: string, body: unknown = {}) => api(path, { method: 'POST', body });
export const put = (path: string, body: unknown = {}) => api(path, { method: 'PUT', body });
export const del = (path: string) => api(path, { method: 'DELETE' });
/** For form problems this lists what to fix; the same text also appears beside each box. */
export const errText = (e: unknown) => { if (!(e instanceof ApiError)) return 'Something went wrong. Please try again'; const all = e.code === 'validation_error' && e.details ? [...new Set(Object.values(e.details))] : []; return all.length ? all.slice(0, 4).join('. ') : e.message; };
export async function upload(files: File[], kind: 'images' | 'video' = 'images') { const f = new FormData(); files.forEach((x) => f.append(kind === 'images' ? 'files' : 'file', x)); const r = await api(`/media/${kind}`, { body: f }); return (kind === 'images' ? r.media : [r.media]) as { url: string; name: string }[]; }
export const qs = (o: Record<string, unknown>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
