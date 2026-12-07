import type { Entry, Put } from "@ore/core/sync/client";
import type { Sql } from "./sql.ts";

// One library's log on Ore Sync (docs/design/ore-sync.md, "The server"): each file's newest version in order, a
// sequence that grows by one with each accepted write, and every version's sealed bytes for 30 days after it is
// replaced. It never sees a name, a path or a word: ids and sealed bytes only. On Cloudflare one Durable Object
// per library runs it (worker.ts), so its writes come one at a time; the tests run it on Bun's SQLite.

/** Where sealed versions are kept, by name: R2 on Cloudflare, a map in the tests. */
export interface Blobs {
  put(name: string, bytes: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array | null>;
  remove(names: string[]): Promise<void>;
}

/** What a library may hold, as it stands (each file's newest version, sealed): free up to 1 GB (D-new-sync-free).
 *  Old versions don't count against it. */
export const ROOM = 1024 ** 3;
/** Days a replaced or deleted version is kept, to merge from and to go back to (Obsidian Sync Standard keeps a month). */
export const KEEP_DAYS = 30;
/** Cloudflare takes no request body over 100 MB on the zone's plan: a bigger file waits on the Mac. */
export const MAX_FILE = 100 * 1024 * 1024;

export const OVER_ROOM = "Your library is past Ore Sync's free 1 GB, so this change waits on this device. Remove a big file (a video or an audiobook) to make room.";

export interface Library {
  changes(since: number): { entries: Entry[]; seq: number; log: string };
  /** The sealed bytes of a version this library still keeps, or null. */
  blob(name: string): Promise<Uint8Array | null>;
  put(id: string, base: number, sealed: Uint8Array | null): Promise<Put>;
  /** Drops what was replaced more than KEEP_DAYS ago; answers how many versions went. */
  prune(): Promise<number>;
  /** Everything, for good: the account was deleted. */
  wipe(): Promise<void>;
  used(): number;
}

const name = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function library(db: Sql, blobs: Blobs, opts: { room?: number; now?: () => number } = {}): Library {
  const room = opts.room ?? ROOM;
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000));
  db.run("CREATE TABLE IF NOT EXISTS sync_files (id TEXT PRIMARY KEY, version INTEGER NOT NULL, blob TEXT, size INTEGER NOT NULL, seq INTEGER NOT NULL)");
  db.run("CREATE INDEX IF NOT EXISTS sync_files_seq ON sync_files (seq)");
  db.run("CREATE TABLE IF NOT EXISTS sync_versions (blob TEXT PRIMARY KEY, id TEXT NOT NULL, version INTEGER NOT NULL, replaced INTEGER)");
  // `log` names this log; a new one when it is emptied, so a device knows to send everything again.
  db.run("CREATE TABLE IF NOT EXISTS sync_head (one INTEGER PRIMARY KEY CHECK (one = 1), seq INTEGER NOT NULL, log TEXT NOT NULL)");
  db.run("INSERT OR IGNORE INTO sync_head (one, seq, log) VALUES (1, 0, ?)", name());
  const head = () => db.get<{ seq: number }>("SELECT seq FROM sync_head")!.seq;
  const current = (id: string) => db.get<Entry>("SELECT seq, id, version, blob, size FROM sync_files WHERE id = ?", id);
  const used = () => db.get<{ n: number | null }>("SELECT SUM(size) AS n FROM sync_files")!.n ?? 0;

  return {
    changes(since) {
      const entries = db.all<Entry>("SELECT seq, id, version, blob, size FROM sync_files WHERE seq > ? ORDER BY seq", since);
      return { entries, ...db.get<{ seq: number; log: string }>("SELECT seq, log FROM sync_head")! };
    },
    async blob(blob) {
      if (!db.get("SELECT 1 FROM sync_versions WHERE blob = ?", blob)) return null;
      return blobs.get(blob);
    },
    async put(id, base, sealed) {
      const size = sealed?.byteLength ?? 0;
      const check = (): Put | null => {
        const now = current(id);
        if ((now?.version ?? 0) !== base) return { ok: false, current: now ?? { seq: 0, id, version: 0, blob: null, size: 0 } };
        if (sealed && used() - (now?.size ?? 0) + size > room) return { ok: false, refused: OVER_ROOM };
        return null;
      };
      const early = check();
      if (early) return early;
      // A delete of what isn't there is already done.
      const was = current(id);
      if (!sealed && !was?.blob) return { ok: true, entry: was ?? { seq: 0, id, version: 0, blob: null, size: 0 } };
      // The bytes go first; the log takes them only if nobody wrote this file meanwhile (a Durable Object lets
      // other requests in while it waits on R2), all in one step with no wait in it.
      const blob = sealed ? name() : null;
      if (sealed && blob) await blobs.put(blob, sealed);
      const late = check();
      if (late) {
        if (blob) await blobs.remove([blob]);
        return late;
      }
      const seq = head() + 1;
      db.run("UPDATE sync_head SET seq = ?", seq);
      const prev = current(id);
      if (prev?.blob) db.run("UPDATE sync_versions SET replaced = ? WHERE blob = ?", now(), prev.blob);
      const entry: Entry = { seq, id, version: base + 1, blob, size };
      db.run("INSERT INTO sync_files (id, version, blob, size, seq) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version, blob = excluded.blob, size = excluded.size, seq = excluded.seq", id, entry.version, blob, size, seq);
      if (blob) db.run("INSERT INTO sync_versions (blob, id, version, replaced) VALUES (?, ?, ?, NULL)", blob, id, entry.version);
      return { ok: true, entry };
    },
    async prune() {
      const old = db.all<{ blob: string }>("SELECT blob FROM sync_versions WHERE replaced IS NOT NULL AND replaced < ?", now() - KEEP_DAYS * 86400).map((r) => r.blob);
      for (let i = 0; i < old.length; i += 500) {
        const part = old.slice(i, i + 500);
        await blobs.remove(part);
        db.run(`DELETE FROM sync_versions WHERE blob IN (${part.map(() => "?").join(",")})`, ...part);
      }
      return old.length;
    },
    async wipe() {
      const all = db.all<{ blob: string }>("SELECT blob FROM sync_versions").map((r) => r.blob);
      for (let i = 0; i < all.length; i += 500) await blobs.remove(all.slice(i, i + 500));
      db.run("DELETE FROM sync_versions");
      db.run("DELETE FROM sync_files");
      db.run("UPDATE sync_head SET seq = 0, log = ?", name());
    },
    used,
  };
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
const ID = /^[\w-]{43}$/;
const BLOB = /^[\w-]{22}$/;

/** Ore Sync's routes for one signed-in person's library, under /sync:
 *  GET /sync/changes?since=N → `{ entries, seq }`; GET /sync/blobs/<name> → the sealed bytes;
 *  PUT /sync/files/<id>?base=N with the sealed bytes, or DELETE /sync/files/<id>?base=N → `{ entry }`,
 *  409 `{ current }` when another device wrote first, 507 `{ refused }` past the library's room. */
export async function syncRoute(lib: Library, req: Request, url: URL): Promise<Response> {
  const path = url.pathname;
  if (path === "/sync/changes") {
    if (req.method !== "GET") return json({ error: "use GET" }, 405);
    const since = Number(url.searchParams.get("since") ?? 0);
    if (!Number.isSafeInteger(since) || since < 0) return json({ error: "since is a whole number" }, 400);
    return json(lib.changes(since));
  }
  const blob = path.match(/^\/sync\/blobs\/([^/]+)$/)?.[1];
  if (blob !== undefined) {
    if (req.method !== "GET") return json({ error: "use GET" }, 405);
    const bytes = BLOB.test(blob) ? await lib.blob(blob) : null;
    return bytes ? new Response(bytes as Uint8Array<ArrayBuffer>, { headers: { ...HEADERS, "content-type": "application/octet-stream" } }) : json({ error: "not found" }, 404);
  }
  const id = path.match(/^\/sync\/files\/([^/]+)$/)?.[1];
  if (id === undefined) return json({ error: "not found" }, 404);
  if (!ID.test(id)) return json({ error: "a file's id is 43 letters, digits, - or _" }, 400);
  if (req.method !== "PUT" && req.method !== "DELETE") return json({ error: "use PUT or DELETE" }, 405);
  const base = Number(url.searchParams.get("base"));
  if (!url.searchParams.has("base") || !Number.isSafeInteger(base) || base < 0) return json({ error: "base is the version this was made from" }, 400);
  let sealed: Uint8Array | null = null;
  if (req.method === "PUT") {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE) return json({ refused: TOO_BIG }, 413);
    sealed = await capped(req, MAX_FILE);
    if (!sealed) return json({ refused: TOO_BIG }, 413);
    if (sealed.byteLength < 33) return json({ error: "that isn't a sealed file" }, 400);
  }
  const res = await lib.put(id, base, sealed);
  if (res.ok) return json({ entry: res.entry });
  return "current" in res ? json({ current: res.current }, 409) : json({ refused: res.refused }, 507);
}

export const TOO_BIG = "This file is over 100 MB, too big for Ore Sync. It stays on this device.";

async function capped(req: Request, max: number): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) return null;
    chunks.push(chunk);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}
