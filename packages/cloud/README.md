# Ore Cloud

The optional hosted server (D355): it imports a source for the iPhone when the Mac is off, runs AI for someone with no Claude or ChatGPT plan, and keeps Ore Sync's sealed copy of a library. The app never needs it. An import runs on a scratch library in memory and is gone when the job ends; a synced library is sealed on the device with a key the server never has.

## What is in it

| File | What it does |
| --- | --- |
| `src/handler.ts` | The routes (`/health`, `/auth/nonce`, `/auth/apple`, `/account`, `/import`, `/ai`), and the settings read from the environment |
| `src/worker.ts` | Cloudflare (D402): the Worker, the `Ore` Durable Object that answers the routes and keeps the accounts, the AI ledger and spent nonces in its SQLite, a `Library` Durable Object per person for Ore Sync, and the `Importer` Container |
| `src/library.ts` | Ore Sync (`docs/design/ore-sync.md`): one library's log of sealed files, its `/sync/*` routes, the free 1 GB (D405) and the 30 days of old versions. Sealed bytes live in R2 (`ore-sync`, made by the deploy); the server never sees a name or a word |
| `src/container.ts` | What runs in the import Container: `/import` only, no secrets |
| `src/server.ts` | The same server with Bun on a machine of your own, the accounts in a SQLite file (`src/sqlite.ts`); the tests drive it |
| `src/auth.ts` | Sign in with Apple: Apple's token checked against a nonce the server gave, and the sign-in limit |
| `src/web.ts` | The Mac's sign-in: Apple's page in the browser, then a one-time code to the app on 127.0.0.1, traded with the app's secret |
| `src/accounts.ts` | Accounts and sessions, kept by better-auth (D404) in the server's SQLite; only its own calls are used, none of its web routes |
| `src/guard.ts` | `fetch` that refuses any private address (loopback, LAN, the cloud's metadata address, IPv6 spellings of them), hop by hop through redirects |
| `src/import.ts` | One import: a link or an uploaded file into a scratch library, its doc.md and pictures sent back |
| `src/isolate.ts`, `src/import-worker.ts` | Each import in a process of its own: a time limit, first to be killed when memory runs out, none of the server's secrets (F761) |
| `src/ai.ts` | Ore's own AI: a month's dollars per person and for the whole server |
| `deploy/Dockerfile`, `wrangler.jsonc` | The import Container's image, and Cloudflare's settings |

## Settings

| Variable | |
| --- | --- |
| `ORE_SESSION_SECRET` | At least 32 random characters (`openssl rand -base64 48`). Signs every session; never in git. Required with Bun; on Cloudflare the Durable Object makes and keeps its own unless this is set |
| `ORE_CLOUD_DB` | Bun only, required: the full path of the accounts file |
| `ORE_ANTHROPIC_KEY` | Turns on Ore's own AI; without it `/ai` is off |
| `ORE_AI_ALLOWANCE`, `ORE_AI_TOTAL` | Dollars a month per person (4) and for the whole server (20) |
| `ORE_BILLING` | `on` keeps the AI to Pro accounts |
| `ORE_SIGN_UPS` | `closed` lets only the accounts that exist sign in: a new Apple ID gets none (set in `wrangler.jsonc` until launch) |
| `ORE_APPLE_AUDIENCE` | The app ids Sign in with Apple accepts |
| `ORE_APPLE_SERVICE_ID`, `ORE_APPLE_TEAM_ID`, `ORE_APPLE_KEY_ID`, `ORE_APPLE_KEY` | The Mac's sign-in, Apple's page in the browser (`src/web.ts`): the Services ID (its return URL `https://api.getore.app/api/auth/callback/apple`), the team, and the Sign in with Apple key's id and its `.p8` text (a secret). Without all four the Mac says it isn't set up yet |
| `ORE_APNS_KEY_ID`, `ORE_APNS_KEY` | Ore Sync's silent push (`src/push.ts`), with `ORE_APPLE_TEAM_ID`: the APNs key's id (in `wrangler.jsonc`) and its `.p8` text (a secret: `bunx wrangler secret put ORE_APNS_KEY < AuthKey_….p8` from this folder). Without them no iPhone is woken; it syncs when opened |
| `HOST`, `PORT`, `ORE_BEHIND_PROXY` | Bun only: where it listens; behind a proxy of your own it trusts `X-Forwarded-For` |

The server refuses to start with `yt-dlp` on its PATH: that tool opens links itself, past the guard.

## Deploy

On Cloudflare (D402, #550), on the $5 Workers plan. Once per account: an API token made from the "Edit Cloudflare Workers" template, with Containers Edit and the zone's DNS Edit added, and the account id go into the repo's secrets as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. R2 is turned on once in the dashboard (R2 › enable): until then the deploy stops at Ore Sync's bucket with Cloudflare's "Please enable R2" (code 10042), and the bucket itself is made by the deploy. Publishing is a [separate manual step](../../docs/WORKFLOW.md#promote-roll-back-publish). The cloud-deploy workflow takes the full master commit SHA and verifies completed tests, stress and cloud image checks for that revision before publishing the Worker, Durable Object and Container. CI builds the image, so the Mac needs no Docker. It answers at `https://api.getore.app` (`routes` in `wrangler.jsonc`), where the deploy then checks `/health` over HTTPS (the repo variable `ORE_CLOUD_URL` overrides the address). Ore's own AI: `bunx wrangler secret put ORE_ANTHROPIC_KEY` from this folder.

Cloudflare takes a request body of at most 100 MB on a zone's free plan, under the server's own 200 MB (`MAX_UPLOAD`): a bigger file is refused by Cloudflare before it reaches Ore.

CI's `cloud` workflow builds the Container's image and checks it answers whenever the server, core, the lockfile or the patches change; `test/worker.test.ts` runs the Worker and its Durable Object in Cloudflare's runtime (`wrangler dev`, Container left out); `test/library-worker.test.ts` runs Ore Sync's `Library` object and R2 there, through a test-only Worker with no sign-in in front (`test/library-worker/`).

## Tests

`bun test packages/cloud` runs headless: sign-in, the guard, imports, the isolate and the deploy files. A test that mocks `fetch` calls `makeHandler(auth, undefined, inProcess)`, since an import in its own process can't see the mock.
