# Ore Cloud

The optional hosted server (D355): it imports a source for the iPhone when the Mac is off, and runs AI for someone with no Claude or ChatGPT plan. The app never needs it. It keeps no library: each import runs on a scratch library in memory and is gone when the job ends; the only thing it stores is the accounts file.

## What is in it

| File | What it does |
| --- | --- |
| `src/server.ts` | The routes (`/health`, `/auth/nonce`, `/auth/apple`, `/account`, `/import`, `/ai`), and the settings read from the environment |
| `src/auth.ts` | Sign in with Apple, signed sessions, the accounts file |
| `src/guard.ts` | `fetch` that refuses any private address (loopback, LAN, the cloud's metadata address, IPv6 spellings of them), hop by hop through redirects |
| `src/import.ts` | One import: a link or an uploaded file into a scratch library, its doc.md and pictures sent back |
| `src/isolate.ts`, `src/import-worker.ts` | Each import in a process of its own: a time limit, first to be killed when memory runs out, none of the server's secrets (F761) |
| `src/ai.ts` | Ore's own AI: a month's dollars per person and for the whole server |
| `deploy/` | The image, Caddy for HTTPS, the firewall that closes private addresses to the server, and the scripts below |

## Settings

| Variable | |
| --- | --- |
| `ORE_SESSION_SECRET` | Required: at least 32 random characters (`openssl rand -base64 48`). Signs every session; never in git |
| `ORE_CLOUD_DB` | Required: the full path of the accounts file (the image sets `/data/accounts.db`) |
| `ORE_DOMAIN` | The domain Caddy serves (compose only) |
| `ORE_ANTHROPIC_KEY` | Turns on Ore's own AI; without it `/ai` is off |
| `ORE_AI_ALLOWANCE`, `ORE_AI_TOTAL` | Dollars a month per person (4) and for the whole server (20) |
| `ORE_BILLING` | `on` keeps the AI to Pro accounts |
| `ORE_APPLE_AUDIENCE` | The app ids Sign in with Apple accepts |
| `HOST`, `PORT`, `ORE_BEHIND_PROXY` | Where it listens; behind Caddy it trusts `X-Forwarded-For` |

The server refuses to start with `yt-dlp` on its PATH: that tool opens links itself, past the guard.

## Deploy

Moving to Cloudflare (D-new-cloudflare, #550): a Worker for the routes, Durable Objects in place of the SQLite files, the import in a Container. Until that lands, the steps below describe the Hetzner box that was never put online.

1. Once: `bash packages/cloud/deploy/setup.sh` walks through the account, the server, the domain and `/etc/ore-cloud.env` on the host.
2. Each time: `packages/cloud/deploy/deploy.sh ore-cloud` sends what the image is built from, sets the firewall, rebuilds and waits for `https://<domain>/health`.

CI's `cloud` workflow builds the image and checks it answers `/health` whenever the server, core, the lockfile or the patches change.

## Tests

`bun test packages/cloud` runs headless: sign-in, the guard, imports, the isolate and the deploy files. A test that mocks `fetch` calls `makeHandler(auth, undefined, inProcess)`, since an import in its own process can't see the mock.
