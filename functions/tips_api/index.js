'use strict';
// Routes. A Catalyst Advanced I/O function is a plain Node.js request handler.
// There are no CORS headers here on purpose: Catalyst adds them for Authorized Domains.
const { ApiError, DAILY_LIMIT, MAX_BODY_BYTES, readId, readTip } = require('./rules');
const { openStore } = require('./store');

const DAY = 24 * 60 * 60 * 1000;

module.exports = async (req, res) => {
  try {
    const [collection, id, ...rest] = new URL(`http://local${req.url}`).pathname.split('/').filter(Boolean);
    if (collection !== 'tips' || rest.length) throw new ApiError(404, 'no_route', 'Use /tips or /tips/ID');

    if (req.method === 'GET' && id === undefined) {
      return send(res, 200, { tips: await (await openStore(req)).newest() });
    }
    if (req.method === 'GET') {
      const rowId = readId(id);
      const tip = await (await openStore(req)).get(rowId);
      if (!tip) throw new ApiError(404, 'not_found', 'No such tip');
      return send(res, 200, tip);
    }
    if (req.method === 'POST' && id === undefined) {
      const tip = readTip(await readJson(req)); // before the store is opened
      const store = await openStore(req);
      if (await store.countSince(Date.now() - DAY) >= DAILY_LIMIT) {
        throw new ApiError(429, 'daily_limit', 'No more new tips today. Try again tomorrow');
      }
      return send(res, 201, await store.add(tip));
    }
    res.setHeader('Allow', id === undefined ? 'GET, POST' : 'GET');
    throw new ApiError(405, 'method_not_allowed', `${req.method} is not possible here`);
  } catch (err) {
    if (err instanceof ApiError) return send(res, err.status, { error: { code: err.code, message: err.message } });
    // Data Store can refuse a call when too many run at once. The web app tries again.
    if (err?.statusCode === 429) return send(res, 429, { error: { code: 'busy', message: 'Too many requests. Try again shortly' } });
    // SDK errors are often plain objects. Log chosen fields only, never the whole error.
    console.error('tips_api failed', { status: err?.statusCode, code: err?.code, message: err?.message });
    return send(res, 500, { error: { code: 'internal', message: 'Something went wrong' } });
  }
};

async function readJson(req) {
  // A page on another site can send a form or plain text without asking the browser first. JSON it cannot.
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    throw new ApiError(415, 'not_json', 'Send Content-Type: application/json');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new ApiError(413, 'too_large', 'The body can have 16 KB at most');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'bad_json', 'The body is not valid JSON');
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
