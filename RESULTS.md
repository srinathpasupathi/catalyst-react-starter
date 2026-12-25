# Test results

What happened when this starter ran on a real Catalyst project, on 25 December 2026.
I work on Catalyst at Zoho. The tests were run with Claude Code.

**One step is not tested: the domain of the web app was not added to Authorized Domains.** So a call from the published page on Slate to the function, which is how a visitor uses the app, has not been seen working.

## Setup

| | |
|---|---|
| Catalyst environment | Development, India data centre |
| Function | Advanced I/O, stack `node24` |
| Web app | Slate, framework `react-vite`, built with Node.js 22 |
| Tools | Catalyst CLI 1.30.0, Node.js 24, Chrome |
| Data | Made-up tips |

The web app was deployed over a Slate app that was already in the test project, with another name and the same build settings. So the first deploy of a new app, and the reading of `slate-config.toml`, are not tested. The table was created, and the permissions of App User were cleared, through the Catalyst API and not in the console.

One morning and one project, so treat the timings as examples, not as a guarantee.

## Setup time

From a fresh copy of the repo, with the table already there and nothing in npm's cache:

| Step | Done after |
|---|---|
| `npm run setup` | 3 s |
| `catalyst init` | 5 s |
| `catalyst deploy --only functions:tips_api` | 8 s |
| `web/.env.production` written by a script, `catalyst deploy slate <app>`, page is there | 37 s |

```text
$ catalyst deploy --only functions:tips_api
✔ DEPLOYMENT SUCCESSFUL: tips_api
$ curl <address of the function>/tips
{"tips":[]}
$ catalyst deploy slate <app>
Switched to Node.js 22
added 24 packages, and audited 25 packages in 1s
vite v8.4.6 building client environment for production...
✔ Slate(<app>): Build completed successfully!
✔ Catalyst Slate Deploy is Live!
```

React Router 8.5.5 was installed and built there without a problem.

## The function, called directly

| Request | Answer |
|---|---|
| `GET /tips`, `GET /tips/ID` | 200 |
| A new tip with an apostrophe, HTML, Hindi, an emoji and a line break | 201, and the same text came back |
| 80 characters as the title and 1000 as the text, in Hindi script | 201, and the same length came back |
| No key, a key that is not a UUID, empty title, 81 or 1001 characters, a list, broken JSON | 400 |
| A 20 kB text | 413 |
| `text/plain`, form data | 415 |
| `/tips/123`, `/tips/abc`, a quote in the ID, an ID that is too large, `/` | 404 |
| `DELETE /tips/ID`, `PUT /tips` | 405 |

**The daily limit.** In the test copy it was set to two more than the tips already saved. Two new tips got 201, the next two got 429 `daily_limit`, and so did a repeat of a saved tip. The list still answered 200.

## One key, several times at once

| Requests together | Rounds | 201 | 429 from Catalyst | Tips saved in each round |
|---|---|---|---|---|
| 2 | 10 | 20 | 0 | 1 |
| 20 | 5 | 80 | 20 | 1 |

Half of the requests sent the key in upper case. Every 201 in a round had the same ID. The 429 answers came from Catalyst, before the function ran. `web/src/api.js` tries again after those.

## What a browser shows without Authorized Domains

The page opened on Slate, and Chrome refused the answer of the function:

```text
Access to fetch at '<function>/tips' from origin 'https://<app>' has been blocked by CORS policy:
No 'Access-Control-Allow-Origin' header is present on the requested resource.
No readable answer from <function>. If the line above says CORS, add <app> to Authorized Domains in Catalyst.
```

The page said "The server could not be reached. Try again in a moment." After pressing Publish in the same build from another address, the text stayed in the form. The preflight request got a 200 without any `Access-Control` header.

## The page with the live function

For this, Vite's development server passed `/server/tips_api` on to the live function, instead of the one on port 3000. So the page and the function had one address, and CORS played no part.

- A tip with HTML and an emoji in the title was published, shown as text on its own page, still there after a reload, and in the list.
- `/tips/123` said "There is no such tip", and `/nowhere` said "There is no page here".
- Both pages were checked at 1280 and 375 pixels, in light and dark. Nothing was wider than the screen.

## A reload on Slate

| Test | Result |
|---|---|
| Open `/tips/ID`, then reload | The React page both times |
| An address that does not exist, `/deep/path` | 200 with `index.html` |
| A file that does not exist, `/assets/nope.js` | 404 |
| `/.env.production` | 403 |

The first version of this repo had a `_redirects` file for this. With a different rule in it, `/old-address /tips/123 302`, that rule was ignored, and the reload still worked. Without the file it worked too. So the file is gone.

## Where the address of the function comes from

| `web/.env.production` | `VITE_API_URL` in Slate | In the public JavaScript |
|---|---|---|
| set | not set | the value from the file |
| set | set | the value from Slate |
| missing | set | the value from Slate |
| missing | not set | the build stops |

The variable in Slate was set through the Catalyst API. In the last case, the two deploy commands differ:

```text
$ catalyst deploy slate <app>
✖ Slate(<app>): Build ended with status: Failed
✖ Slate Deploy failed
$ catalyst deploy --only slate:<app>
✔ Slate(<app>): Deploy initiated!
✔ Catalyst deploy complete!
```

The first one ended with exit code 0 too, and its output did not have the message from `web/check-env.js`. The page from the last good build stayed online.

## Local tests

```text
$ npm test
pass 20
fail 0
```

Treating a known key as an error, on purpose, made 2 tests fail. Taking out the check of the public variables made 1 test fail.

## Not tested

- A cross-origin call after adding the domain to Authorized Domains
- The Production environment, and a deploy from Git
- The first deploy of a new Slate app
- A lost answer from Data Store and storage errors, on the live project. The local tests cover them
