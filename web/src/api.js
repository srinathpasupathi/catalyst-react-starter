// Slate and the function have different addresses, so a deployed app needs the full one.
// `vite build` puts VITE_API_URL into the code. It cannot change later without a new build.
const BASE = (import.meta.env.VITE_API_URL || '/server/tips_api').replace(/\/+$/, '');
const WAIT_MS = [500, 1500];

export const listTips = async () => (await call('/tips')).tips;
export const getTip = (id) => call(`/tips/${encodeURIComponent(id)}`);
export const addTip = (tip) => call('/tips', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(tip),
});

async function call(path, options) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      // No sign-in here, so no cookies are sent along.
      res = await fetch(BASE + path, { ...options, credentials: 'omit' });
    } catch (err) {
      // The browser gives the same error for "offline" and for "blocked by CORS". Only its console tells which.
      console.error(`No readable answer from ${BASE}. If the line above says CORS, add ${location.host} to Authorized Domains in Catalyst.`);
      throw Object.assign(new Error('The server could not be reached. Try again in a moment.'), { cause: err });
    }
    const body = await res.json().catch(() => null);
    if (res.ok && body) return body;
    const { code, message } = body?.error || {};
    // 429 often comes from Catalyst itself, when many requests arrive at once.
    // A second try of a new tip is safe: the server knows it by its key.
    if (res.status === 429 && code !== 'daily_limit' && attempt < WAIT_MS.length) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS[attempt]));
      continue;
    }
    throw Object.assign(new Error(message || 'Something went wrong. Try again in a moment.'), { status: res.status });
  }
}
