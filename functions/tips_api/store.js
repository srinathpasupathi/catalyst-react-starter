'use strict';
// The only file that talks to Catalyst.
const { zcAuth } = require('@zcatalyst/auth');
const { Datastore } = require('@zcatalyst/datastore');

const TABLE = 'Tips';
const COLUMNS = 'ROWID, title, body_text, created_ms';

// Call this in every request: the SDK reads headers that Catalyst adds to the request.
async function openStore(req) {
  // Admin scope, because visitors do not sign in and the table is closed for them.
  const app = await zcAuth.init(req, { scope: 'admin' });
  // Always pass the app to the service class, so calls run with the scope you chose.
  const datastore = new Datastore(app);
  // Each row of a query is wrapped in the table name.
  const query = async (zcql) => (await datastore.executeZCQLQuery(zcql)).map((row) => row[TABLE]);

  return {
    // A query returns 300 rows at most. The first row is number 1.
    newest: async () => (await query(`SELECT ${COLUMNS} FROM ${TABLE} ORDER BY created_ms DESC LIMIT 1,50`)).map(toTip),
    async get(id) {
      const row = await datastore.table(TABLE).getRow(id); // null if there is no such row
      return row ? toTip(row) : null;
    },
    async countSince(ms) {
      const [row] = await query(`SELECT COUNT(ROWID) FROM ${TABLE} WHERE created_ms >= ${Number(ms)}`);
      return Number(row?.['COUNT(ROWID)'] ?? 0);
    },
    // The unique column tip_key decides. If the same tip is sent twice, the second one gets the saved row.
    async add({ key, title, text }) {
      try {
        const row = { tip_key: key, title, body_text: text, created_ms: Date.now() };
        return toTip(await datastore.table(TABLE).insertRow(row));
      } catch (err) {
        if (err?.code !== 'DUPLICATE_VALUE') throw err;
        // readTip lets only a UUID through, so the key is safe inside the quotes.
        const [saved] = await query(`SELECT ${COLUMNS} FROM ${TABLE} WHERE tip_key = '${key}' LIMIT 1`);
        if (!saved) throw err;
        return toTip(saved);
      }
    },
  };
}

// Numbers come back as text. tip_key stays on the server.
const toTip = (row) => ({ id: row.ROWID, title: row.title, text: row.body_text, created_ms: Number(row.created_ms) });

module.exports = { openStore };
