/** JSON request with a timeout. Errors carry the provider's message, never our credentials. */
export async function callJson(url: string, init: RequestInit & { json?: unknown } = {}): Promise<any> {
  const { json, ...rest } = init;
  const res = await fetch(url, { ...rest, body: json === undefined ? rest.body : JSON.stringify(json), headers: { 'content-type': 'application/json', accept: 'application/json', ...(rest.headers as any) }, signal: AbortSignal.timeout(20_000) });
  const text = await res.text(); let data: any; try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 200) }; }
  if (!res.ok) { const m = data?.error?.description ?? data?.error?.message ?? data?.message ?? 'Request failed'; throw Object.assign(new Error(`${new URL(url).hostname} ${res.status}: ${typeof m === 'string' ? m : JSON.stringify(m).slice(0, 200)}`), { status: res.status, data }); }
  return data;
}
