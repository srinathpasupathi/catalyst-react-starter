# React starter for Catalyst by Zoho

Deploy a React app built with Vite on [Catalyst by Zoho](https://catalyst.zoho.com/) Slate, with one function as its API and Data Store as its database.

I work on Catalyst at Zoho. This is my own example, not an official Zoho product.

**About Catalyst by Zoho:** it is an [agent-ready, full-stack cloud](https://catalyst.zoho.com/). One project brings front-end hosting, functions, app hosting, databases, file storage, sign-in, jobs, events and AI services. Coding agents can work with it through [agent skills](https://catalyst.zoho.com/catalyst-agent-skills.html), an [MCP server](https://docs.catalyst.zoho.com/en/ai-toolkit/catalyst-mcp-server/overview/) and a [CLI mode without prompts](https://docs.catalyst.zoho.com/en/ai-toolkit/ni-cli/motivation/).

The sample app is a page of short tips. Everybody can read them and add one, and each tip has its own address. There is no sign-in.

```text
web/  React + Vite, on Slate             https://YOUR_APP.onslate.com
  |   fetch, from one address to another
  v
functions/tips_api/  Advanced I/O        https://YOUR_PROJECT.development.catalystserverless.com/server/tips_api
  index.js   routes                      Node.js 24
  rules.js   input checks, daily limit
  store.js   the only file that calls Catalyst
  v
Tips         a table in Data Store
```

## Status

Measured on 25 December 2026 in the Development environment (India data centre). The commands and outputs are in [RESULTS.md](RESULTS.md).

- **Run live:** the function with all its routes, wrong input, one key sent 2 and 20 times at once, and the daily limit. The web app on Slate: the build, the reload of a page like `/tips/123`, both ways to set `VITE_API_URL`, and the message a browser shows without step 5. The page also published and read tips on the live function, but through a local proxy, so on one address.
- **Not tested: step 5, and so the published web app together with the function.** A call from Slate to the function after adding the domain to Authorized Domains has not been tried.
- **Tested locally only:** a lost answer from Data Store. The 20 automated tests run on Node.js 24, with the real `@zcatalyst` packages and a small fake Data Store.
- **Also not tested:** the Production environment, a deploy from Git, and the first deploy of a new Slate app, which is when `slate-config.toml` is read. The test used an app that was already there, with the same settings.

## Deploy it

The quickest way is to open the folder in a coding agent and paste the prompt from [PROMPT.md](PROMPT.md). To do it yourself, you need Node.js 22 or later, a Catalyst project and the CLI (`npm install -g zcatalyst-cli`, then `catalyst login`).

1. **Create the table.** In the console, open **CloudScale > Data Store** and create `Tips`:

   | Column | Type | Mandatory | Unique |
   |---|---|---|---|
   | `tip_key` | Var Char, 50 | yes | **yes** |
   | `title` | Var Char, 100 | yes | no |
   | `body_text` | Text | yes | no |
   | `created_ms` | BigInt | yes | no |

   Then open its [Scopes & Permissions](https://docs.catalyst.zoho.com/en/cloud-scale/help/data-store/scopes-and-permissions/) and clear every permission of **App User**. Only the function should reach the table.

2. **Deploy the function.** It prints its address. The project ID is in the [General settings](https://docs.catalyst.zoho.com/en/getting-started/set-up-a-catalyst-project/general-settings/) of your project, and the org ID is part of the [console URL](https://docs.catalyst.zoho.com/en/getting-started/catalyst-organizations/).

   ```bash
   git clone https://github.com/srinathpasupathi/catalyst-react-starter.git
   cd catalyst-react-starter
   npm run setup
   catalyst init --org YOUR_ORG_ID -p YOUR_PROJECT_ID -ni
   catalyst deploy --only functions:tips_api
   ```

   Open that address with `/tips` at the end. You should see `{"tips":[]}`.

3. **Tell the web app where the function is.** Copy the example, and put the address from step 2 into the copy.

   ```bash
   cp web/.env.example web/.env.production
   ```

4. **Deploy the web app.** Open **Slate** in the console once and click **Start Exploring**. Then:

   ```bash
   catalyst deploy slate tips-web
   ```

   Slate builds the app, and the CLI waits and prints its address. Do not use `--only slate:tips-web`: it does not wait, and also reports success when the build fails. After a failed build, look for `Build ended with status: Failed`: the exit code is 0 all the same, and the reason can be missing. `npm run build --prefix web` on your machine shows it.

5. **Allow the web app to read the answers.** In **CloudScale > Authentication > Whitelisting**, click **Add Domain** under Authorized Domains, enter the host name of the web app (`YOUR_APP.onslate.com`) and switch on **CORS** ([docs](https://docs.catalyst.zoho.com/en/cloud-scale/help/authentication/whitelisting/authorized-domains/implementation/)). The page only opens after an authentication type has been set up, although this app has no sign-in. Hosted Authentication without Public Signup is enough.

6. Open the web app, publish a tip, and reload its page.

## Try it on your machine

No Catalyst account is needed. The function runs with a fake Data Store that forgets everything when you stop it.

```bash
npm run setup
npm test
npm run dev        # the function, on port 3000
npm run dev:web    # the web app, in a second terminal
```

## Where people get stuck

### The address of the function

Slate and functions have different host names. `fetch('/server/tips_api/tips')` works on your machine, because Vite passes it on, but on Slate it goes to the wrong place. So a deployed app needs the full address, and [each environment has its own](https://docs.catalyst.zoho.com/en/serverless/help/functions/advanced-io/):

| Environment | Address |
|---|---|
| Your machine | `/server/tips_api`, through the proxy in `web/vite.config.js` |
| Development | `https://YOUR_PROJECT.development.catalystserverless.com/server/tips_api` |
| Production | the same without `.development` |

The ending `.com` is different in other data centres. Copy the address that the deploy prints. An Advanced I/O function has no `/execute` at the end.

`web/.env.production` has a confusing name: "production" is the word Vite uses for every `vite build`. It is not the Production environment of Catalyst. Both environments read this file. Before you run `catalyst deploy slate --production`, put the Production address in it. Otherwise your live site works with test data.

### "Blocked by CORS policy"

A browser does not show a page the answer from another host name, unless that answer allows it. Without step 5, the page says that the server could not be reached, and the console of the browser says:

```text
Access to fetch at 'https://.../server/tips_api/tips' from origin 'https://YOUR_APP.onslate.com' has been
blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

- **Fix it in Authorized Domains, not in the code.** Catalyst answers the browser's preflight request itself, before your function runs (measured), so code in the function cannot help there. And if the function sets the header too, it is there twice, and browsers refuse that.
- **Every host name needs its own entry.** That includes a custom domain and a [preview address](https://docs.catalyst.zoho.com/en/slate/help/deployment-previews/).
- **A blocked `GET` did reach the function.** Only the answer is hidden. `curl` works all the time, because CORS is a rule for browsers only.
- When too many requests arrive at once, Catalyst answers 429 before the function runs. `web/src/api.js` tries again twice.

### A reload gives a 404

`/tips/123` exists only inside React. There is no such file, so the web server has to send `index.html` instead. Slate did that by itself for this app, with the framework `react-vite` (measured): every address without a file answered 200 with the page. Nothing in this repo asks for it, and the Slate help pages do not describe it, so check it with step 6.

A `_redirects` file, which some guides recommend, made no difference in this test. A rule in it that should have sent one address to another was ignored.

If a reload fails for you, replace `BrowserRouter` with `HashRouter` in `web/src/main.jsx`. Addresses then look like `/#/tips/123`, and no server rule is needed.

Keep `base: '/'` in `web/vite.config.js`. With `'./'`, the reloaded page looks for its files in `/tips/assets/` and stays empty.

### What ends up in the public files

| Variable | Public? |
|---|---|
| A name that starts with `VITE_`, once the code uses it | **Yes.** Vite writes the value into the JavaScript |
| Any other name in an `.env` file or in the console of Slate | Not by Vite. But do not put secrets there: the CLI uploads `.env` files with the source |
| `env_variables` of the function | No. They stay on the server |

**Never put a key into the web app.** Everybody who opens the page can read it in the developer tools, also when it is encoded or split. A key belongs in the function: the page calls the function, and the function calls the other service.

The build helps you with that. It stops at every `VITE_` name that is not on the list in `web/check-env.js`.

The value is fixed when Slate builds the app. After a change, deploy again.

## Who can write to a public endpoint

Everybody. There is no sign-in, so any script can send tips.

| What stops it? | |
|---|---|
| CORS and Authorized Domains | **No.** They stop other websites in a browser. A script ignores them |
| Checking the `Origin` header | **No.** A script can send any value |
| A key in the React code | **No.** It is public |
| An address that nobody knows | **No.** It is in the public JavaScript |
| Checks of type and length in the function | Partly. No broken or huge rows, but still spam |
| The daily limit in this repo | Partly. It keeps the table small. One person can use it up for everybody |
| [Throttling in API Gateway](https://docs.catalyst.zoho.com/en/cloud-scale/help/api-gateway/key-concepts/) | Partly. It slows a script down |
| [Catalyst Authentication](https://docs.catalyst.zoho.com/en/cloud-scale/help/authentication/introduction/), checked in the function | **Yes**, for everybody without an account. You also know who wrote what |

This starter has the checks and the daily limit: 200 new tips in 24 hours. Change `DAILY_LIMIT` in `functions/tips_api/rules.js`. With 0, nobody can add a tip. It counts first and inserts then, so requests that arrive together can pass it by a few.

Delete unwanted tips in the console, in the table `Tips`.

## The API

```bash
API=https://YOUR_PROJECT.development.catalystserverless.com/server/tips_api

curl "$API/tips"           # the newest 50
curl "$API/tips/ID"
curl -X POST "$API/tips" -H 'Content-Type: application/json' \
  -d '{"key":"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e","title":"Label both ends of a cable","text":"Then you never have to follow it by hand."}'
```

`key` is a new random UUID for each tip. If the same key comes twice, for example after a lost answer, the function returns the tip that is already there. The unique column decides that, also when both requests arrive together. Once the daily limit is reached, a repeat gets the 429 too.

| Status | When |
|---|---|
| 200, 201 | Done, saved |
| 400, 413, 415 | Wrong input, more than 16 KB, not JSON |
| 404, 405 | No such tip or address, wrong method |
| 429 | `daily_limit`, or too many requests at once |
| 500 | Something failed. The function log says what |

## Make it yours

- **Bring your own React app:** copy `web/.catalyst/slate-config.toml`, `web/cli-config.json` and `web/check-env.js`, use `BASE` from `web/src/api.js`, and point `slate` in `catalyst.json` at your folder.
- **Change the fields** in `rules.js`, `store.js`, the table and the form.

## Things that can catch you out

- **Old SDK versions on Node 20.** `@zcatalyst/*` 1.x needs Node.js 22 or later. On Node 20, a plain `npm install @zcatalyst/auth` quietly installs 0.0.4. Keep the versions pinned.
- **`slate-config.toml` counts only for the first deploy.** After that, change the build settings in the console.
- **A deploy from Git has no `web/.env.production`,** because git ignores it. Set `VITE_API_URL` in the [environment variables of Slate](https://docs.catalyst.zoho.com/en/slate/help/environment-variables/) instead, and deploy again.
- **A variable in Slate wins over `web/.env.production`** (measured). If the web app calls an old address, look there.
- **`You have reached the maximum number of deployed apps for this project`:** Slate has a default limit for each project. Delete an app that you no longer need, or ask Catalyst support to raise the limit.
- **A 500 on `/tips` right after the setup** usually means that the table is missing or has another name. The log then says `INVALID_ID` or a ZCQL error.
- **If you add an API key for another service,** do not call the variable `API_KEY`. Catalyst reserves that name.
- **Catalyst adds a technical cookie of its own** to answers from functions. The app itself sets none.

## When not to use this

- **Your page needs server rendering.** Use [Next.js on Slate](https://docs.catalyst.zoho.com/en/slate/help/introduction/).
- **People should see only their own data.** You need a sign-in, and a check in the function for each request.
- **You already have an Express app that serves the React files.** Put it on [AppSail](https://docs.catalyst.zoho.com/en/serverless/help/appsail/introduction/). Then there is one address and no CORS.

## Limits

Limits of Catalyst itself that this repo mentions are defaults or what one test project showed, not fixed ceilings. Catalyst support can raise soft limits on request: write to support@zohocatalyst.com with your project, the limit and the number you need. See [Catalyst limits and how to raise them](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).

## Related examples

- [catalyst-crud-quickstart](https://github.com/srinathpasupathi/catalyst-crud-quickstart): start here: the smallest REST API with a database
- [catalyst-nextjs-starter](https://github.com/srinathpasupathi/catalyst-nextjs-starter): deploy a Next.js app with a database behind it
- [catalyst-express-starter](https://github.com/srinathpasupathi/catalyst-express-starter): deploy an Express app, or move your own
- [catalyst-saas-starter](https://github.com/srinathpasupathi/catalyst-saas-starter): start a multi-tenant web app with workspaces and roles

All examples, sorted by what you want to build: [catalyst-examples](https://github.com/srinathpasupathi/catalyst-examples).

## License

[MIT](LICENSE)
