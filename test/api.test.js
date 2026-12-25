'use strict';
// Calls the function over HTTP, with the real Catalyst SDK and a fake Data Store.
const { after, before, beforeEach, mock, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const { catalystHeaders, startFake } = require('../dev/fake-catalyst');
const { DAILY_LIMIT } = require('../functions/tips_api/rules');

let fake;
let server;
let logged;

before(async () => {
  fake = await startFake(); // First, because the SDK reads the address when it loads.
  const handler = require('../functions/tips_api');
  server = http.createServer((req, res) => handler(Object.assign(req, { headers: { ...req.headers, ...catalystHeaders } }), res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
});
after(() => { fake.stop(); server.closeAllConnections(); server.close(); });
beforeEach(() => {
  Object.assign(fake, { rows: [], calls: 0, refuse: null, dropAnswers: 0 });
  mock.restoreAll();
  logged = mock.method(console, 'error', () => {}).mock;
});

const newTip = (changes) => ({ key: randomUUID(), title: "O'Brien's tip", text: 'Label both ends of a cable 🙂', ...changes });
async function call(method, path, body, headers = { 'content-type': 'application/json' }) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), headers: res.headers };
}

test('publishes a tip, lists it and reads it by its id', async () => {
  const created = await call('POST', '/tips', newTip({ title: "  O'Brien's tip " }));
  assert.equal(created.status, 201);
  const { id, created_ms: ms, ...rest } = created.body;
  assert.deepEqual(rest, { title: "O'Brien's tip", text: 'Label both ends of a cable 🙂' }); // no tip_key
  assert.equal(id, fake.rows[0].ROWID);
  assert.ok(Math.abs(Date.now() - ms) < 5000);
  assert.deepEqual((await call('GET', '/tips')).body, { tips: [created.body] });
  assert.deepEqual((await call('GET', `/tips/${id}`)).body, created.body);
});

test('the newest tip comes first, 50 at most', async () => {
  for (let i = 1; i <= 60; i++) fake.rows.push({ ROWID: String(i), tip_key: `k${i}`, title: `t${i}`, body_text: 'x', created_ms: String(i) });
  const { tips } = (await call('GET', '/tips')).body;
  assert.deepEqual([tips.length, tips[0].title, tips[49].title], [50, 't60', 't11']);
});

test('the same tip sent 20 times at once is saved once, and everybody gets that one', async () => {
  const tip = newTip();
  const answers = await Promise.all(Array.from({ length: 20 }, (_, i) => call('POST', '/tips', { ...tip, key: i % 2 ? tip.key : tip.key.toUpperCase() })));
  assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([201]));
  assert.equal(new Set(answers.map((a) => a.body.id)).size, 1);
  assert.equal(fake.rows.length, 1);
});

test('a lost answer from Data Store does not save the tip twice', async () => {
  fake.dropAnswers = 1; // The row is saved, then the connection breaks and the SDK sends it again.
  const answer = await call('POST', '/tips', newTip());
  assert.deepEqual([answer.status, fake.rows.length], [201, 1]);
  assert.equal(answer.body.id, fake.rows[0].ROWID);
});

test('wrong input is refused and never reaches Data Store', async () => {
  const wrong = [
    newTip({ key: undefined }), newTip({ key: 'abc' }), newTip({ key: "' OR '1'='1" }), newTip({ key: [randomUUID()] }), newTip({ key: `${randomUUID()}\n` }),
    newTip({ title: '' }), newTip({ title: '  ' }), newTip({ title: 5 }), newTip({ title: 'x'.repeat(81) }),
    newTip({ text: null }), newTip({ text: 'x'.repeat(1001) }), {}, [], null, 'not json',
  ];
  for (const body of wrong) assert.equal((await call('POST', '/tips', body)).status, 400, JSON.stringify(body));
  assert.equal((await call('POST', '/tips', newTip({ text: 'x'.repeat(20000) }))).status, 413);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) {
    assert.equal((await call('POST', '/tips', newTip(), { 'content-type': type })).status, 415, type);
  }
  for (const id of ['abc', '1%27', '9999999999999999999', '-1']) assert.equal((await call('GET', `/tips/${id}`)).status, 404, id);
  assert.equal(fake.calls, 0);
});

test('the longest title and text fit', async () => {
  const { body } = await call('POST', '/tips', newTip({ title: 'x'.repeat(80), text: 'y'.repeat(1000) }));
  assert.deepEqual([body.title.length, body.text.length], [80, 1000]);
});

test('unknown tips, addresses and methods', async () => {
  assert.equal((await call('GET', '/tips/123')).status, 404);
  assert.equal((await call('GET', '/')).status, 404);
  assert.equal((await call('GET', '/tips/1/2')).status, 404);
  const answer = await call('DELETE', '/tips/1');
  assert.deepEqual([answer.status, answer.headers.get('allow')], [405, 'GET']);
});

test('the daily limit closes the form for new tips, and older ones do not count', async () => {
  const old = Date.now() - 25 * 60 * 60 * 1000;
  const fill = (created) => Array.from({ length: DAILY_LIMIT }, (_, i) => ({ ROWID: `${i}`, tip_key: `${created}${i}`, title: 't', body_text: 'x', created_ms: String(created) }));
  fake.rows = fill(old);
  assert.equal((await call('POST', '/tips', newTip())).status, 201);
  fake.rows = fill(Date.now());
  const refused = await call('POST', '/tips', newTip());
  assert.deepEqual([refused.status, refused.body.error.code, fake.rows.length], [429, 'daily_limit', DAILY_LIMIT]);
  assert.equal((await call('GET', '/tips')).status, 200);
});

test('no CORS headers in the code, because Catalyst adds them', async () => {
  const answer = await call('GET', '/tips', undefined, { origin: 'https://example.com' });
  assert.deepEqual([...answer.headers.keys()].filter((name) => name.startsWith('access-control')), []);
});

test('a failure is a 500 without details, and the log has chosen fields only', async () => {
  fake.refuse = Object.assign(new Error('internal detail'), { status: 500, code: 'INTERNAL_SERVER_ERROR' });
  const answer = await call('GET', '/tips');
  assert.deepEqual([answer.status, answer.body.error.message], [500, 'Something went wrong']);
  assert.deepEqual(logged.calls[0].arguments[1], { status: 500, code: 'INTERNAL_SERVER_ERROR', message: 'internal detail' });
  // A missing table has the code INVALID_ID too. That must not look like a missing tip.
  fake.refuse = Object.assign(new Error('No such resource'), { status: 404, code: 'INVALID_ID' });
  assert.equal((await call('GET', '/tips/1')).status, 500);
  fake.refuse = Object.assign(new Error('busy'), { status: 429, code: 'TOO_MANY_REQUESTS' });
  assert.deepEqual((await call('GET', '/tips')).body.error.code, 'busy');
});

test('the SDK gets a scope and the app every time', () => {
  const source = readFileSync(require.resolve('../functions/tips_api/store'), 'utf8');
  assert.deepEqual(source.match(/zcAuth\.init\(.*?\)/g), ["zcAuth.init(req, { scope: 'admin' })"]);
  assert.deepEqual(source.match(/new \w+\(.*?\)/g), ['new Datastore(app)']);
});
