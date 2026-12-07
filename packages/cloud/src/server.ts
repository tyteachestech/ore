import type { Ai } from "./ai.ts";
import { limiter, type Auth } from "./auth.ts";
import { guarded } from "./guard.ts";
import { aiFromEnv, authFromEnv, handler, local, MAX_UPLOAD, type Run, type Sync } from "./handler.ts";
import { encode, importJob } from "./import.ts";
import { isolated } from "./isolate.ts";
import { sqlite } from "./sqlite.ts";

/** Ore Cloud run with Bun on one machine of your own: every route in this process, each import in a process
 *  of its own (isolate.ts), the accounts in a SQLite file. Ore's own deploy is Cloudflare's (worker.ts, D402);
 *  this is the same server for the tests and for anyone hosting it themselves. The routes: handler.ts. */

export { IMPORTS, MAX_UPLOAD } from "./handler.ts";

/** The same import in this process, for tests that serve its pages from a stand-in `fetch`. */
export const inProcess: Run = async (job) => JSON.stringify(encode(await importJob(job)));

/** `who` is the caller's address, for the sign-in limit. */
export const makeHandler = (auth: Auth, allowed = limiter(), run: Run = isolated, ai?: Ai, sync?: Sync) => handler(auth, allowed, local(run), ai, undefined, sync);

/** Tools that open links themselves, past the guard on private addresses (guard.ts): the server won't
 *  start where one is installed (F763). A source that needs one says "Add it on your Mac". */
export const unsafeTools = () => ["yt-dlp"].filter((t) => Bun.which(t, { PATH: process.env.PATH }));

/** The caller's address. Behind Ore's own proxy (ORE_BEHIND_PROXY, #550) the socket is always the proxy's,
 *  so it is the last address in X-Forwarded-For, the one the proxy itself wrote; a header is never believed
 *  otherwise, since any caller can send one. */
export const caller = (req: Request, socket: string | undefined, behindProxy: boolean) =>
  (behindProxy ? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() : undefined) || socket || "unknown";

if (import.meta.main) {
  const tools = unsafeTools();
  if (tools.length) throw new Error(`Remove ${tools.join(", ")} from the server: it opens links itself, past Ore's guard on private addresses.`);
  // Named outright: a default beside wherever it was started from would open on an empty one after a move.
  const path = process.env.ORE_CLOUD_DB ?? "";
  if (!path.startsWith("/")) throw new Error("Set ORE_CLOUD_DB to the full path of the accounts file (it is made if missing).");
  const db = sqlite(path);
  const auth = authFromEnv(process.env, db);
  const handle = makeHandler(auth, undefined, undefined, aiFromEnv(process.env, auth, db));
  // Nothing the server opens may reach its own network; each import's process sets the same guard.
  globalThis.fetch = guarded(globalThis.fetch);
  const server = Bun.serve({ port: Number(process.env.PORT ?? 8787), hostname: process.env.HOST ?? "127.0.0.1", fetch: (req, server) => handle(req, caller(req, server.requestIP(req)?.address, !!process.env.ORE_BEHIND_PROXY)), maxRequestBodySize: MAX_UPLOAD + 1 });
  console.log(`Ore Cloud listening on http://${server.hostname}:${server.port}`);
}
