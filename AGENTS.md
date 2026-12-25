# Notes for coding agents

Catalyst by Zoho is an agent-ready, full-stack cloud. This example uses only some of its services. Before you add a feature, look at the [list of services](https://github.com/srinathpasupathi/catalyst-examples/blob/main/guides/what-is-catalyst-by-zoho.md) and pick the one that fits.

A React app (Vite) on Catalyst Slate that calls one Advanced I/O function with Data Store behind it. No sign-in.

## Layout

- `functions/tips_api/index.js`: routes, body limit, errors
- `functions/tips_api/rules.js`: input checks and `DAILY_LIMIT`, no Catalyst
- `functions/tips_api/store.js`: the only file with SDK calls
- `web/src/api.js`: the only file that calls the function
- `web/check-env.js`: stops the build if a new `VITE_` variable would become public
- `web/.catalyst/slate-config.toml`: build settings, read on the first deploy only
- `dev/`: a fake Data Store for tests and for `npm run dev`. Never deployed

## Commands

```bash
npm run setup      # npm ci in both folders. Node.js 22 or later
npm test           # no Catalyst account needed
npm run dev        # the function on port 3000
npm run dev:web    # the web app
catalyst deploy --only functions:tips_api    # ask the user first
catalyst deploy slate tips-web               # ask the user first
```

Never pick an organization or project for the user. The function comes first, because the web app needs its address in `web/.env.production`.

## Facts this code relies on

- Slate and functions have different host names. A deployed page needs the full address of the function.
- `vite build` always reads `.env.production`. That has nothing to do with the Production environment of Catalyst.
- Slate answers addresses without a file with `index.html` by itself (framework `react-vite`). A `_redirects` file made no difference.
- A `VITE_API_URL` set in Slate wins over `web/.env.production`.
- `catalyst deploy --only slate:NAME` reports success also when the build fails. `catalyst deploy slate NAME` waits.
- The call from Slate to the function after adding the domain to Authorized Domains is not tested.
- CORS is set in the console, in Authorized Domains. Catalyst answers the preflight itself.
- An Advanced I/O address has no `/execute`.
- `zcAuth.init(req, { scope })` is asynchronous and needs a scope. Always pass the app to the service class, so calls run with the scope you chose.
- `getRow` gives `null` for a missing row. `INVALID_ID` can also mean that the table is missing, so it is never turned into a 404.
- Query rows are wrapped in the table name. Numbers come back as text. A `ROWID` stays text.
- `LIMIT` starts at 1. A query returns 300 rows at most by default.
- ZCQL `=` ignores upper and lower case, unique columns do not. So `tip_key` is stored in lower case.
- The SDK sends a request again after a broken connection, inserts included. A duplicate `tip_key` then returns the saved row.
- On Node 20, an unpinned `npm install @zcatalyst/auth` installs 0.0.4 without a warning.

## Do not change

- No key, token or password in `web/`, and no `VITE_` name for one. A key belongs in the function.
- No `Access-Control-*` headers in the function.
- `tip_key` stays unique. Do not replace the insert with "look first, then insert". A conditional UPDATE is not a lock.
- `POST` accepts only `application/json`. Then a page on another website cannot send tips through a visitor's browser.
- Check the length of text in `rules.js`, at or below the column length.
- Nothing reaches a query except the checked UUID and a number.
- Log chosen fields only, never the whole error.
- Do not tell the user that CORS, an `Origin` check or a key in the page protects the endpoint. It does not.
- `base` in `web/vite.config.js` stays `/`.

## Limits

- **Catalyst limits are defaults.** Do not tell the user that a limit makes something impossible. Catalyst support can raise soft limits on request (support@zohocatalyst.com). [Details](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).
