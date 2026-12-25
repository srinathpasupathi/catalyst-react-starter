'use strict';
// A small in-memory stand-in for the Data Store REST API, so that the real @zcatalyst
// packages run on your machine. It knows only the calls in store.js, and it is not
// proof of how the real service behaves. It is never deployed.
const http = require('node:http');

const COLUMNS = ['tip_key', 'title', 'body_text', 'created_ms'];
const fail = (status, code) => Object.assign(new Error(code), { status, code });

async function startFake() {
  const fake = { rows: [], calls: 0, refuse: null, dropAnswers: 0 };
  let nextId = 9007199254740993n; // Longer than a JavaScript number can hold exactly.

  function insert([values]) {
    if (Object.keys(values).some((name) => !COLUMNS.includes(name))) throw fail(400, 'INVALID_INPUT');
    if (fake.rows.some((r) => r.tip_key === values.tip_key)) throw fail(409, 'DUPLICATE_VALUE');
    const row = Object.fromEntries(COLUMNS.map((name) => [name, String(values[name])])); // Numbers become text.
    row.title = row.title.slice(0, 100); // The app has to check the length itself.
    row.ROWID = String(nextId++);
    fake.rows.push(row);
    return [{ ...row }];
  }

  function query(zcql) {
    const wrap = (rows) => rows.map(({ tip_key: _, ...row }) => ({ Tips: row }));
    let match;
    if (zcql === 'SELECT ROWID, title, body_text, created_ms FROM Tips ORDER BY created_ms DESC LIMIT 1,50') {
      return wrap([...fake.rows].sort((a, b) => b.created_ms - a.created_ms).slice(0, 50));
    }
    if ((match = /^SELECT COUNT\(ROWID\) FROM Tips WHERE created_ms >= (\d+)$/.exec(zcql))) {
      return [{ Tips: { 'COUNT(ROWID)': String(fake.rows.filter((r) => Number(r.created_ms) >= Number(match[1])).length) } }];
    }
    if ((match = /^SELECT ROWID, title, body_text, created_ms FROM Tips WHERE tip_key = '([^']*)' LIMIT 1$/.exec(zcql))) {
      return wrap(fake.rows.filter((r) => r.tip_key.toLowerCase() === match[1].toLowerCase()).slice(0, 1)); // = ignores case
    }
    throw fail(400, 'ZCQL_ERROR');
  }

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const path = new URL(req.url, 'http://local').pathname.replace(/^\/baas\/v1\/project\/\w+/, '');
    fake.calls++;
    let status = 200;
    let data;
    try {
      if (req.headers.authorization !== 'Zoho-oauthtoken admin') throw fail(401, 'NO_ACCESS');
      if (fake.refuse) throw fake.refuse;
      const id = /^\/table\/Tips\/row\/(\d+)$/.exec(path)?.[1];
      if (path === '/query') data = query(JSON.parse(Buffer.concat(chunks)).query);
      else if (path === '/table/Tips/row' && req.method === 'POST') data = insert(JSON.parse(Buffer.concat(chunks)));
      else if (id && req.method === 'GET') data = fake.rows.find((r) => r.ROWID === id) ?? null;
      else throw fail(400, 'BAD_REQUEST');
    } catch (err) {
      if (!err.status) throw err;
      status = err.status;
      data = { error_code: err.code, message: err.message };
    }
    if (path === '/table/Tips/row' && fake.dropAnswers-- > 0) return req.socket.destroy();
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: status === 200 ? 'success' : 'failure', data }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.X_ZOHO_CATALYST_CONSOLE_URL = `http://127.0.0.1:${server.address().port}`; // The SDK reads it when it loads.
  fake.stop = () => { server.closeAllConnections(); server.close(); };
  return fake;
}

// What Catalyst adds to a request before the function sees it. The caller is not signed in.
const catalystHeaders = {
  'x-zc-projectid': '1',
  'x-zc-project-key': '1',
  'x-zc-environment': 'Development',
  'x-zc-project-domain': 'example.test',
  'x-zc-admin-cred-type': 'token',
  'x-zc-admin-cred-token': 'admin',
};

module.exports = { startFake, catalystHeaders };
