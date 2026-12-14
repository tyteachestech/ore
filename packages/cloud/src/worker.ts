import { Container } from "@cloudflare/containers";
import { DurableObject } from "cloudflare:workers";
import { randomBytes } from "node:crypto";
import { limiter } from "./auth.ts";
import { aiFromEnv, authFromEnv, BUSY, handler, HOURLY, json, MAX_UPLOAD, TOO_BIG, type Sync } from "./handler.ts";
import { library, syncRoute, type Blobs, type Library as Log } from "./library.ts";
import { apns, devices, wroteIt, type Devices, type Sent } from "./push.ts";
import { objectSql } from "./sql.ts";
import { capped } from "./web.ts";

/** Ore Cloud on Cloudflare (D402, #550). The Worker sends every request to one Durable Object, `Ore`, which
 *  answers the routes as the Bun server does (handler.ts) and keeps the accounts, the AI ledger and the spent
 *  sign-in nonces in its own SQLite; being one, its limits count everyone's requests, as one server's did.
 *  An import goes on, unread, to the `Importer` Container (container.ts), which has none of the secrets.
 *  Reopen the one Durable Object if it is ever the slow part: a second user is far from that. */

interface Env {
  ORE: DurableObjectNamespace<Ore>;
  IMPORTER: DurableObjectNamespace<Importer>;
  LIBRARY: DurableObjectNamespace<Library>;
  /** Ore Sync's sealed files, every library's, each under its library's own prefix. */
  SYNC: R2Bucket;
  ORE_SESSION_SECRET?: string;
  ORE_ANTHROPIC_KEY?: string;
  ORE_AI_ALLOWANCE?: string;
  ORE_AI_TOTAL?: string;
  ORE_BILLING?: string;
  ORE_APPLE_AUDIENCE?: string;
  ORE_SIGN_UPS?: string;
  ORE_APPLE_SERVICE_ID?: string;
  ORE_APPLE_TEAM_ID?: string;
  ORE_APPLE_KEY_ID?: string;
  ORE_APPLE_KEY?: string;
  /** Ore Sync's silent push (push.ts): the APNs key's id and its .p8 text, with ORE_APPLE_TEAM_ID. Without them
   *  no iPhone is woken; it syncs when opened. */
  ORE_APNS_KEY_ID?: string;
  ORE_APNS_KEY?: string;
}

/** The iPhone app, which Apple's pushes are for. */
const PHONE_APP = "com.tylerpoelking.ore.phone";
const DAY = 86_400_000;
/** A push token as iOS gives it, in hex. */
const PUSH_TOKEN = /^[0-9a-f]{64,200}$/i;

/** The caller's address, as the Worker passes it on: Cloudflare writes `cf-connecting-ip` itself. */
const CALLER = "x-ore-caller";
/** The Worker's own question to `Ore`, whose person a session is: set only by the Worker, taken off every request
 *  from outside. */
const WHO = "x-ore-who";

export class Importer extends Container<Env> {
  override defaultPort = 8080;
  /** Asleep a little after the last import, so the next one in a session doesn't wait for it to start. */
  override sleepAfter = "3m";
}

/** One person's library on Ore Sync (docs/design/ore-sync.md): its log in this object's own SQLite, its sealed
 *  files in R2 under its own prefix. Being one object per library, its writes come one at a time. Reached only
 *  through `Ore`, which has checked the session and names the object after the person. */
export class Library extends DurableObject<Env> {
  private log: Log;
  private devices: Devices;
  private push: ((token: string) => Promise<Sent>) | null;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const prefix = `${ctx.id.toString()}/`;
    const blobs: Blobs = {
      put: async (name, bytes) => void (await env.SYNC.put(prefix + name, bytes)),
      get: async (name) => {
        const obj = await env.SYNC.get(prefix + name);
        return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
      },
      remove: async (names) => (names.length ? env.SYNC.delete(names.map((n) => prefix + n)) : undefined),
    };
    const db = objectSql(ctx.storage.sql);
    this.log = library(db, blobs);
    this.devices = devices(db);
    const kept = { get: async () => (await ctx.storage.get<{ jwt: string; at: number }>("apnsToken")) ?? null, set: (v: { jwt: string; at: number }) => ctx.storage.put("apnsToken", v) };
    this.push = env.ORE_APNS_KEY && env.ORE_APNS_KEY_ID && env.ORE_APPLE_TEAM_ID ? apns({ keyId: env.ORE_APNS_KEY_ID, teamId: env.ORE_APPLE_TEAM_ID, key: env.ORE_APNS_KEY, topic: PHONE_APP }, fetch, Date.now, kept) : null;
    // A device's keep-alive is answered without waking the object (WebSocket hibernation: idle lines cost nothing).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  /** The log's newest sequence and its id (a new one when the log starts again), as the live line says them. */
  private head() {
    const { seq, log } = this.log.changes(Number.MAX_SAFE_INTEGER);
    return { seq, log };
  }
  override async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // The live line (live.ts in core): the log's newest sequence now, then after every write. Nothing else is said.
    if (url.pathname === "/sync/live") {
      if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return json({ error: "open it as a WebSocket" }, 426);
      const [device, here] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(here!);
      here!.send(JSON.stringify(this.head()));
      return new Response(null, { status: 101, webSocket: device });
    }
    if (url.pathname === "/sync/devices" && req.method === "POST") {
      // A push token is a few hundred bytes: no more than this is read (F-new-push-token-body).
      const raw = await capped(req, 4096);
      if (raw === null) return json({ error: "too big" }, 413);
      let token: unknown;
      try {
        token = (JSON.parse(raw) as { token?: unknown } | null)?.token;
      } catch {}
      if (typeof token !== "string" || !PUSH_TOKEN.test(token)) return json({ error: "token is the push token iOS gave, in hex" }, 400);
      return json({ device: this.devices.add(token.toLowerCase(), Date.now()) });
    }
    const leaving = url.pathname.match(/^\/sync\/devices\/([\w-]{1,40})$/)?.[1];
    if (leaving && req.method === "DELETE") {
      this.devices.remove(leaving);
      return json({ removed: true });
    }
    if (url.pathname === "/wipe") {
      await this.log.wipe();
      this.ctx.storage.sql.exec("DELETE FROM sync_devices");
      // The account is gone: its devices' live lines end with it.
      for (const line of this.ctx.getWebSockets()) line.close(1000, "deleted");
      await this.ctx.storage.delete("pruneAt");
      await this.ctx.storage.deleteAlarm();
      return json({ wiped: true });
    }
    const before = this.head().seq;
    const res = await syncRoute(this.log, req, url);
    const now = this.head();
    if (now.seq !== before) {
      // The library's iPhones, but the one that wrote, are woken to pull (or later, past Apple's few an hour).
      // Only for the request that wrote: a read that waited on R2 while an iPhone's write landed names no device,
      // and would wake that iPhone for its own write.
      if (this.push && wroteIt(req.method, res.status)) {
        const tokens = this.devices.wrote(url.searchParams.get("device"), Date.now());
        if (tokens.length) this.ctx.waitUntil(this.wake(tokens));
      }
      const news = JSON.stringify(now);
      for (const line of this.ctx.getWebSockets()) {
        try {
          line.send(news);
        } catch {}
      }
    }
    // Old versions go a day at a time once there are any to go.
    if (req.method !== "GET" && !(await this.ctx.storage.get<number>("pruneAt"))) await this.ctx.storage.put("pruneAt", Date.now() + DAY);
    await this.schedule();
    return res;
  }
  private async wake(tokens: string[]) {
    if (!this.push) return;
    for (const t of tokens) {
      const sent = await this.push(t);
      if (sent === "gone") this.devices.forget(t);
      else if (sent === "failed") this.devices.failed(t, Date.now());
    }
  }
  /** One alarm for both: the next prune and the next later wake, whichever comes first. */
  private async schedule() {
    // A library from before the push kept its prune in a bare alarm: given its day here, so it isn't dropped.
    if ((await this.ctx.storage.get<number>("pruneAt")) === undefined && this.log.waiting() > 0) await this.ctx.storage.put("pruneAt", Date.now() + DAY);
    const next = Math.min((await this.ctx.storage.get<number>("pruneAt")) ?? Infinity, this.devices.next() ?? Infinity);
    if (next === Infinity) return void (await this.ctx.storage.deleteAlarm());
    if ((await this.ctx.storage.getAlarm()) !== next) await this.ctx.storage.setAlarm(next);
  }
  override webSocketMessage() {}
  override webSocketClose(line: WebSocket, code: number) {
    try {
      line.close(code === 1005 ? 1000 : code);
    } catch {}
  }
  override async alarm() {
    const now = Date.now();
    const pruneAt = await this.ctx.storage.get<number>("pruneAt");
    // An alarm set before pruneAt was kept (it was the prune's alone) counts as the prune's.
    if (pruneAt === undefined || pruneAt <= now) {
      await this.log.prune();
      if (this.log.waiting() > 0) await this.ctx.storage.put("pruneAt", now + DAY);
      else await this.ctx.storage.delete("pruneAt");
    }
    if (this.push) await this.wake(this.devices.due(now));
    await this.schedule();
  }
}

/** Ore Sync through the person's own Library object, keyed by their account. */
const objectSync = (ns: DurableObjectNamespace<Library>): Sync => ({
  route: (person, req, url) => ns.getByName(person).fetch(new Request(`http://library${url.pathname}${url.search}`, { method: req.method, headers: req.headers, body: req.body })),
  // A wipe that didn't finish stops the account's deletion, so no library is ever left without an account to wipe it.
  wipe: async (person) => {
    const res = await ns.getByName(person).fetch("http://library/wipe", { method: "POST" });
    if (!res.ok) throw new Error(`the library wasn't wiped (${res.status})`);
  },
});

export class Ore extends DurableObject<Env> {
  private handle: ReturnType<typeof handler>;
  private auth: ReturnType<typeof authFromEnv>;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const db = objectSql(ctx.storage.sql);
    // The session secret is made here on first start and never leaves the Durable Object's own storage, so nobody
    // has to make, paste or keep one; a Worker secret ORE_SESSION_SECRET, if set, wins. Deleting the row signs everyone out.
    db.run("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('session_secret', ?)", randomBytes(48).toString("base64url"));
    const kept = db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'session_secret'")!.value;
    const vars = { ...(env as unknown as Record<string, string | undefined>), ORE_SESSION_SECRET: env.ORE_SESSION_SECRET || kept };
    const auth = authFromEnv(vars, db);
    // Imports are counted toward the hour as they are let in: the Container reads them, so a malformed one counts too.
    const toContainer = async (req: Request, url: URL, count: () => boolean) => {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD) return json(TOO_BIG, 413);
      if (!count()) return json(HOURLY, 429);
      const headers = new Headers();
      for (const h of ["content-type", "content-length"]) if (req.headers.has(h)) headers.set(h, req.headers.get(h)!);
      try {
        const res = await env.IMPORTER.getByName("imports").fetch(new Request(`http://importer/import${url.search}`, { method: "POST", headers, body: req.body }));
        // Anything but Ore's own JSON is Cloudflare's (a Container that couldn't start, or all in use): its words stay here.
        if (res.headers.get("content-type")?.startsWith("application/json")) return res;
        console.error(`import container answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      } catch (e) {
        console.error("import container failed:", e instanceof Error ? e.message : e);
      }
      return json(BUSY, 503);
    };
    // A bad AI setting turns the AI off, said in the log, rather than taking sign-in and /health down with it.
    let ai;
    try {
      ai = aiFromEnv(vars, auth, db);
    } catch (e) {
      console.error("Ore's AI is off:", e instanceof Error ? e.message : e);
    }
    this.auth = auth;
    this.handle = handler(auth, limiter(10, 900, undefined, undefined, { sql: db, name: "sign-in" }), toContainer, ai, db, objectSync(env.LIBRARY));
  }
  override async fetch(req: Request): Promise<Response> {
    if (req.headers.get(WHO)) {
      const bearer = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      const account = bearer ? await this.auth.accounts.open(bearer) : null;
      return account ? json({ person: account.id }) : json({ error: "Sign in to Ore Cloud first." }, 401);
    }
    return this.handle(req, req.headers.get(CALLER) ?? "unknown");
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = new Headers(req.headers);
    headers.set(CALLER, req.headers.get("cf-connecting-ip") ?? "unknown");
    headers.delete(WHO);
    const ore = env.ORE.getByName("ore");
    // Ore Sync's live line goes straight from here to the person's Library object, once `Ore` has said whose the
    // session is: a line held open through `Ore` would keep the one object everyone signs in through awake.
    if (new URL(req.url).pathname === "/sync/live") {
      const who = await ore.fetch(new Request(req.url, { headers: { [WHO]: "1", authorization: req.headers.get("authorization") ?? "" } }));
      if (!who.ok) return who;
      const { person } = (await who.json()) as { person: string };
      return env.LIBRARY.getByName(person).fetch(new Request("http://library/sync/live", { headers: req.headers }));
    }
    return ore.fetch(new Request(req, { headers }));
  },
} satisfies ExportedHandler<Env>;
