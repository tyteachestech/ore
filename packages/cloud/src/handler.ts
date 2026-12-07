import { AI, aiRoute, anthropic, ledger, type Ai } from "./ai.ts";
import { appleSecret, type AppleWeb } from "./accounts.ts";
import { appleKeys, cloudAuth, KeysUnavailable, limiter, type Auth } from "./auth.ts";
import type { Sql } from "./sql.ts";
import { web, WEB_ROUTES } from "./web.ts";

/** Ore Cloud's server (D355, #545). POST /auth/nonce gives the app a nonce to ask Apple with; POST /auth/apple takes
 *  `{ identityToken, nonce }` from Sign in with Apple and answers `{ session, account }`; every other route needs that session as `Authorization: Bearer …` (#551).
 *  DELETE /session signs this device out; DELETE /account deletes the account, all the server keeps about a person. POST /import: a link comes as JSON `{ "url": … }`; a file as the request body with
 *  its name in `?name=`, or, with the files it links to, as JSON `{ name, bytes, beside: { name: bytes } }`
 *  in base64. The reply is JSON: `{ id, files: { path: base64 } }`, or `{ refused }` with the next step.
 *  POST /ai runs one AI task on Ore's own AI (ai.ts, #554). */

/** What the phone sends (#549): a link, or a file's name and bytes, with the files it links to beside it
 *  (a Markdown note's images), by name, so they come in as they do on the Mac. */
export type ImportJob = { url: string } | { name: string; bytes: Uint8Array; beside?: Record<string, Uint8Array> };

/** A source bigger than this is refused before it is read: the Mac's own import has no such limit, but a
 *  server must not let one upload fill its disk. Revisit with the phone's real largest PDFs. */
export const MAX_UPLOAD = 200 * 1024 * 1024;
export const BUSY = { refused: "Ore's server is busy just now. Try again in a minute." };
export const TOO_BIG = { refused: "This file is too big for Ore's server. Add it on your Mac." };

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
export const reply = (text: string) => new Response(text, { headers: { ...HEADERS, "content-type": "application/json" } });

/** Reads one import and answers the reply's JSON text: in a process of its own on the server (isolate.ts). */
export type Run = (job: ImportJob) => Promise<string>;

/** Does one admitted import: `count` says whether it still fits the account's hour, and is asked only once
 *  the request is one the server would read. Bun reads it here (`local`); Cloudflare hands the request,
 *  unread, to the import Container (worker.ts), so there it is asked before. */
export type Importer = (req: Request, url: URL, count: () => boolean) => Promise<Response>;

export const HOURLY = { refused: "That's a lot of imports in an hour. Wait a little, then send this again." };

/** The import read on this server, with `run`. */
export const local = (run: Run): Importer => (req, url, count) => importRoute(req, url, async (job) => (count() ? reply(await run(job)) : json(HOURLY, 429)));

/** Imports at once, per account and on the server, and per account in an hour (F762): each
 *  one may hold a 200 MB file in memory and on disk several times over, so a person sending many at once
 *  must not fill the server for everyone. Reopen with the phone's real use (#552). */
export const IMPORTS = { perAccount: 2, total: 4, perHour: 120 };

/** A sign-in is a few hundred bytes; more than this isn't one, and no more than this is read. */
const MAX_SIGN_IN = 16 * 1024;

async function capped(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}

async function signIn(req: Request, auth: Auth): Promise<Response> {
  const raw = await capped(req, MAX_SIGN_IN);
  if (raw === null) return json({ error: "too big" }, 413);
  let body: { identityToken?: unknown; nonce?: unknown } | null;
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json({ error: "the body isn't JSON" }, 400);
  }
  const { identityToken: token, nonce } = body ?? {};
  if (typeof token !== "string" || !token || typeof nonce !== "string" || !nonce) return json({ error: "give Apple's identityToken and the nonce it was asked with" }, 400);
  // When Apple's keys can't be had it is the server's trouble, and the caller is told to try again.
  let done;
  try {
    done = await auth.accounts.signInApple(token, nonce);
  } catch (e) {
    console.error("sign-in:", e instanceof Error ? e.message : e);
    if (e instanceof KeysUnavailable) return json({ error: "Ore's server can't reach Apple just now. Try again in a minute." }, 503);
    throw e;
  }
  if (!done) return json({ error: "Apple's sign-in didn't check out. Sign in again." }, 401);
  const { id, plan } = done.account;
  return json({ session: done.session, account: { id, plan } });
}

const ROUTES: Record<string, string> = { "/health": "GET", "/auth/nonce": "POST", "/auth/apple": "POST", "/account": "DELETE", "/session": "DELETE", "/import": "POST", "/ai": "POST" };

/** Ore Sync (docs/design/ore-sync.md): each person's library log (library.ts), wherever the server keeps them. */
export interface Sync {
  route(person: string, req: Request, url: URL): Promise<Response>;
  /** The person's library, every version, for good: their account was deleted. */
  wipe(person: string): Promise<void>;
}

/** `who` is the caller's address, for the sign-in limit. */
export const handler = (auth: Auth, allowed: (who: string) => boolean, importer: Importer, ai?: Ai, db?: Sql, sync?: Sync) => {
  const running = new Map<string, number>();
  const kept = (name: string) => (db ? { sql: db, name } : undefined);
  const hourly = limiter(IMPORTS.perHour, 3600, undefined, undefined, kept("imports"));
  let total = 0;
  const now = auth.now ?? (() => Math.floor(Date.now() / 1000));
  const askAi = ai && aiRoute(ai, now, limiter(AI.perMinute, 60, now, undefined, kept("ai")));
  return async function handle(req: Request, who = "unknown"): Promise<Response> {
  const url = new URL(req.url);
  const webMethods = WEB_ROUTES[url.pathname];
  if (webMethods) return webMethods.includes(req.method) ? web(req, url, auth, allowed, who) : json({ error: `use ${webMethods[0]}` }, 405);
  const isSync = url.pathname.startsWith("/sync/");
  const method = ROUTES[url.pathname];
  if (!method && !isSync) return json({ error: "not found" }, 404);
  if (method && req.method !== method) return json({ error: `use ${method}` }, 405);
  // For the deploy's own check that the server is up (#550); says nothing else.
  if (url.pathname === "/health") return json({ ok: true });
  if (url.pathname === "/auth/nonce") return json({ nonce: await auth.nonces.issue() });
  if (url.pathname === "/auth/apple") return allowed(who) ? signIn(req, auth) : json({ error: "Too many sign-ins. Wait a few minutes and try again." }, 429);
  // Signed in or nothing: the session is checked before any of the request is read, and its account must
  // still be the one it was made for (a deleted account's sessions stop at once, for good).
  const bearer = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const account = bearer ? await auth.accounts.open(bearer) : null;
  if (!account) return json({ error: "Sign in to Ore Cloud first." }, 401);
  const sub = account.id;
  if (url.pathname === "/session") {
    await auth.accounts.end(bearer!);
    return json({ signedOut: true });
  }
  if (isSync) return sync ? sync.route(sub, req, url) : json({ error: "Ore Sync isn't on this server." }, 503);
  if (url.pathname === "/account") {
    // The library first: once the account is gone nothing could ask for it again.
    try {
      await sync?.wipe(sub);
    } catch (e) {
      console.error("library wipe:", e instanceof Error ? e.message : e);
      return json({ error: "Ore Cloud couldn't delete your synced library just now, so your account is still here. Try again in a minute." }, 503);
    }
    await auth.accounts.remove(account);
    return json({ deleted: true });
  }
  if (url.pathname === "/ai") return askAi ? askAi(account, (max) => capped(req, max), req.signal) : json({ error: "Ore's own AI isn't set up on this server." }, 503);
  const mine = running.get(sub) ?? 0;
  if (mine >= IMPORTS.perAccount) return json({ refused: "Ore's server is still reading the last ones you sent. Wait for one to finish, then send this again." }, 429);
  if (total >= IMPORTS.total) return json(BUSY, 503);
  running.set(sub, mine + 1);
  total++;
  try {
    return await importer(req, url, () => hourly(sub));
  } finally {
    total--;
    const left = (running.get(sub) ?? 1) - 1;
    if (left) running.set(sub, left);
    else running.delete(sub);
  }
  };
};

export async function importRoute(req: Request, url: URL, go: (job: ImportJob) => Promise<Response>): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD) return json(TOO_BIG, 413);
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  if (type.startsWith("application/json")) {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ error: "the body isn't JSON" }, 400);
    }
    const b = (body ?? {}) as { url?: unknown; name?: unknown; bytes?: unknown; beside?: unknown };
    if (typeof b.name === "string" && typeof b.bytes === "string") {
      const beside = b.beside && typeof b.beside === "object" ? (b.beside as Record<string, unknown>) : {};
      if (Object.values(beside).some((v) => typeof v !== "string")) return json({ error: "beside holds base64 files by name" }, 400);
      const bytes = (v: string) => new Uint8Array(Buffer.from(v, "base64"));
      return go({ name: b.name, bytes: bytes(b.bytes), beside: Object.fromEntries(Object.entries(beside).map(([n, v]) => [n, bytes(v as string)])) });
    }
    const link = b.url;
    if (typeof link !== "string" || !/^https?:\/\//i.test(link)) return json({ error: "give a link starting with http:// or https://" }, 400);
    return go({ url: link });
  }
  const name = url.searchParams.get("name");
  if (!name) return json({ error: "a file needs its name in ?name=" }, 400);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > MAX_UPLOAD) return json(TOO_BIG, 413);
  return go({ name, bytes });
}


type Env = Record<string, string | undefined>;

/** Ore's own AI, when the server has a key for it (ORE_ANTHROPIC_KEY, only ever in its environment): a
 *  month's dollars per person (ORE_AI_ALLOWANCE) and for the whole server (ORE_AI_TOTAL), which also
 *  wants a spend limit set on the key's own workspace at Anthropic. ORE_BILLING=on keeps it to Pro. */
export function aiFromEnv(env: Env, auth: Auth, db: Sql): Ai | undefined {
  const key = env.ORE_ANTHROPIC_KEY;
  if (!key) return undefined;
  const dollars = (name: string, usual: number) => {
    const n = Number(env[name]?.trim() || usual);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} is a number of dollars a month.`);
    return n;
  };
  return { ask: anthropic(key), ledger: ledger(db, auth.secret), allowance: dollars("ORE_AI_ALLOWANCE", 4), total: dollars("ORE_AI_TOTAL", 20), everyone: env.ORE_BILLING !== "on" };
}

/** The server's settings from its environment; it won't start without a session secret of its own. */
export function authFromEnv(env: Env, db: Sql): Auth {
  const secret = env.ORE_SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("Set ORE_SESSION_SECRET to at least 32 random characters (openssl rand -base64 48). It signs every session: keep it out of the repo.");
  return cloudAuth({
    db,
    secret,
    audience: (env.ORE_APPLE_AUDIENCE ?? "com.tylerpoelking.ore,com.tylerpoelking.ore.phone").split(",").map((a) => a.trim()).filter(Boolean),
    keys: appleKeys(),
    web: appleWebFromEnv(env),
  });
}

/** The Mac's sign-in through Apple's web flow (D404), when all four are set: the Services ID, the team, and the Sign in
 *  with Apple key's id and its .p8 text (a secret). Without them the Mac's Sign in says it isn't set up yet. */
export function appleWebFromEnv(env: Env): AppleWeb | undefined {
  const { ORE_APPLE_SERVICE_ID: clientId, ORE_APPLE_TEAM_ID: teamId, ORE_APPLE_KEY_ID: keyId, ORE_APPLE_KEY: key } = env;
  if (!clientId || !teamId || !keyId || !key) return undefined;
  return { clientId, clientSecret: appleSecret({ clientId, teamId, keyId, key }) };
}
