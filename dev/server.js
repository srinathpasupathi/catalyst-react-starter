'use strict';
// Runs the function on http://127.0.0.1:3000/server/tips_api with a fake Data Store.
// Tips live in memory and are gone when you stop it. Vite sends /server/tips_api here.
const http = require('node:http');
const { catalystHeaders, startFake } = require('./fake-catalyst');

const BASE = '/server/tips_api';

async function main() {
  await startFake();
  const handler = require('../functions/tips_api');
  const port = Number(process.env.PORT || 3000);
  http.createServer((req, res) => {
    if (!req.url.startsWith(`${BASE}/`)) return res.writeHead(404).end();
    req.url = req.url.slice(BASE.length); // Catalyst also takes this part off.
    Object.assign(req.headers, catalystHeaders);
    return handler(req, res);
  }).listen(port, '127.0.0.1', () => console.log(`API on http://127.0.0.1:${port}${BASE}/tips`));
}

main();
