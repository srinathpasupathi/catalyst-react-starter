'use strict';
// Builds the web app for real and looks at what would be public. Also runs src/api.js.
const { after, before, mock, test } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { mkdtempSync, readFileSync, readdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB = join(__dirname, '..', 'web');
const VITE = join(WEB, 'node_modules', 'vite');
const API = 'https://demo.development.catalystserverless.com/server/tips_api/';
const out = mkdtempSync(join(tmpdir(), 'tips-web-'));
after(() => rmSync(out, { recursive: true, force: true }));

// Resolves with the exit code and the output. Variables from the environment win over .env files.
const build = (env) => new Promise((resolve) => {
  execFile(process.execPath, [join(VITE, 'bin', 'vite.js'), 'build', '--outDir', out, '--emptyOutDir'],
    { cwd: WEB, env: { ...process.env, VITE_API_URL: API, ...env }, timeout: 60_000 },
    (err, stdout, stderr) => resolve({ ok: !err, text: stdout + stderr }));
});
const files = () => readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));

test('the build has the API address in it, and no other variable', async () => {
  const { ok, text } = await build({ TIPS_SECRET: 'canary-not-public' });
  assert.ok(ok, text);
  const all = files().map((file) => readFileSync(file, 'utf8')).join('\n');
  assert.ok(all.includes('demo.development.catalystserverless.com/server/tips_api'));
  assert.ok(!all.includes('canary-not-public') && !all.includes('TIPS_SECRET'));
  assert.ok(!files().some((file) => /\.env|\.map$/.test(file)));
});

test('a page below / can be reloaded: files have absolute addresses', async () => {
  assert.ok((await build()).ok);
  const links = [...readFileSync(join(out, 'index.html'), 'utf8').matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  assert.ok(links.length >= 2);
  for (const link of links) assert.match(link, /^\/assets\//);
});

test('the build stops at a new public variable and at a missing or wrong address', async () => {
  const secret = await build({ VITE_MAIL_KEY: 'canary-value' });
  assert.ok(!secret.ok && secret.text.includes('VITE_MAIL_KEY would be public'), secret.text);
  assert.ok(!secret.text.includes('canary-value'));
  for (const url of ['', 'http://demo.example.com/server/tips_api', '/server/tips_api', 'https://YOUR_PROJECT_DOMAIN.development.catalystserverless.com/server/tips_api']) {
    const answer = await build({ VITE_API_URL: url });
    assert.ok(!answer.ok && answer.text.includes('Set VITE_API_URL'), url);
  }
});

test('src/api.js', async (t) => {
  let vite;
  let api;
  let answers;
  let sent;
  before(async () => {
    const { createServer } = await import(pathToFileURL(join(VITE, 'dist', 'node', 'index.js')));
    vite = await createServer({ root: WEB, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
    api = await vite.ssrLoadModule('/src/api.js');
    globalThis.location = { host: 'tips.example.com' };
    mock.method(globalThis, 'fetch', async (url, options) => {
      sent.push([url, options]);
      const [status, body] = answers.shift() ?? [];
      if (!status) throw new TypeError('Failed to fetch');
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    });
  });
  after(async () => { mock.restoreAll(); await vite?.close(); });
  const play = (...list) => { answers = list; sent = []; };

  await t.test('sends no cookies', async () => {
    play([200, { tips: [] }]);
    assert.deepEqual(await api.listTips(), []);
    assert.equal(sent[0][1].credentials, 'omit');
  });
  await t.test('tries again after a 429, with the same body', async () => {
    play([429, '<html>'], [201, { id: '1' }]);
    assert.deepEqual(await api.addTip({ key: 'k', title: 't', text: 'x' }), { id: '1' });
    assert.equal(sent.length, 2);
    assert.equal(sent[0][1].body, sent[1][1].body);
  });
  await t.test('gives up after three tries, and at once when the daily limit is reached', async () => {
    play([429, {}], [429, {}], [429, {}], [200, {}]);
    await assert.rejects(api.listTips(), { status: 429 });
    assert.equal(sent.length, 3);
    play([429, { error: { code: 'daily_limit', message: 'No more new tips today' } }]);
    await assert.rejects(api.addTip({}), { message: 'No more new tips today' });
    assert.equal(sent.length, 1);
  });
  await t.test('HTML with status 200 is an error, not a tip', async () => {
    play([200, '<!doctype html>']);
    await assert.rejects(api.getTip('1'), /Something went wrong/);
  });
  await t.test('a blocked answer names Authorized Domains in the console, not to the visitor', async () => {
    const logged = mock.method(console, 'error', () => {}).mock;
    play([]);
    await assert.rejects(api.listTips(), /could not be reached/);
    assert.match(logged.calls[0].arguments[0], /add tips\.example\.com to Authorized Domains/);
  });
});
