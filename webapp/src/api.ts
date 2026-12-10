const tg = (window as any).Telegram?.WebApp;

/** Telegram initData, or ?dev=<id> for local work in a normal browser (server must allow dev auth) */
function auth() {
  if (tg?.initData) return `tma ${tg.initData}`;
  const dev = new URLSearchParams(location.search).get('dev');
  return dev ? `dev ${dev}` : '';
}

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: auth(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error ?? 'error', j.message ?? r.statusText);
  return j;
}

export const telegram = tg;

export const fmt = (n: number, max = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: max }).format(n);
