import { MAX_FILE, TOO_BIG, type Entry, type Old, type Put } from "@ore/core/sync/client";

export { MAX_FILE, TOO_BIG };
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

/** What a library may hold, as it stands (each file's newest version, sealed): free up to 1 GB (D405).
 *  Old versions don't count against it. */
export const ROOM = 1024 ** 3;
/** Days a replaced or deleted version is kept, to merge from and to go back to (Obsidian Sync Standard keeps a month). */
export const KEEP_DAYS = 30;
/** Old versions a library may hold at once, beyond its room: past this the oldest go before their 30 days, so
 *  writing one file over and over can't pile up storage (D405 leaves old versions out of the 1 GB). */
export const HISTORY = ROOM;

/** Old versions one list answers with: the newest replaced. A library's whole history can run to tens of thousands. */
export const LISTED = 5000;

/** Files a library may hold (F1386): every file is a row in a first sync's `changes` answer, which the object builds
 *  in its 128 MB. Deleting makes room, but a deleted file's row stays (a device learns the delete from it), so the
 *  rows end at twice this. A library of 1,000 sources syncs a few thousand files; the stress library (1,900 sources,
 *  8,000 exercises) about 20,000. */
export const FILES = 100_000;
/** Writes a library takes in an hour (F1386): each costs Cloudflare row writes, and nothing else bounds them. A
 *  device sends one file at a time, so a first sync of a few thousand files stays far under; a bigger one goes on
 *  in the next hour. */
export const WRITES = 20_000;

export const GONE = "This library was just deleted from Ore Sync.";
export const OVER_FILES = `Your library holds Ore Sync's most files (${FILES.toLocaleString("en-US")}), so this new file waits on this device. Remove what you no longer need from the library's folder on your Mac to make room (archiving a source doesn't).`;
/** The rows are full, which deleting can't change: no step to offer but the truth. */
export const OVER_ROWS = `Ore Sync has followed ${(FILES * 2).toLocaleString("en-US")} files in this library over time, counting those since deleted, and can't follow more, so this new file waits on this device.`;
export const OVER_WRITES = "Ore Sync has taken a great many changes from this library in the last hour, so the rest wait on this device and go in the next hour.";
export const OVER_ROOM = "Your library is past Ore Sync's free 1 GB, so this change waits on this device. Remove a big file (a video or an audiobook) to make room.";

export interface Library {
  changes(since: number): { entries: Entry[]; seq: number; log: string };
  /** The sealed bytes of a version this library still keeps, or null. */
  blob(name: string): Promise<Uint8Array | null>;
  put(id: string, base: number, sealed: Uint8Array | null): Promise<Put>;
  /** Replaced and deleted versions still kept, newest replaced first: ids and sizes, never a name. */
  versions(): Old[];
  /** Drops what was replaced more than KEEP_DAYS ago; answers how many versions went. */
  prune(): Promise<number>;
  /** Old versions still waiting for their days to pass, which want a later prune. */
  waiting(): number;
  /** Everything, for good: the account was deleted. */
  wipe(): Promise<void>;
  used(): number;
}

const name = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function library(db: Sql, blobs: Blobs, opts: { room?: number; history?: number; files?: number; writes?: number; now?: () => number } = {}): Library {
  const room = opts.room ?? ROOM;
  const files = opts.files ?? FILES, writes = opts.writes ?? WRITES;
  const history = opts.history ?? HISTORY;
  /** True while the library is being wiped: a write that comes in meanwhile is refused, and one already waiting on
   *  its bytes takes them back, so nothing is left behind the wipe. */
  let wiping = false;
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000));
  db.run("CREATE TABLE IF NOT EXISTS sync_files (id TEXT PRIMARY KEY, version INTEGER NOT NULL, blob TEXT, size INTEGER NOT NULL, seq INTEGER NOT NULL)");
  db.run("CREATE INDEX IF NOT EXISTS sync_files_seq ON sync_files (seq)");
  db.run("CREATE TABLE IF NOT EXISTS sync_versions (blob TEXT PRIMARY KEY, id TEXT NOT NULL, version INTEGER NOT NULL, size INTEGER NOT NULL, replaced INTEGER)");
  // `log` names this log; a new one when it is emptied, so a device knows to send everything again.
  db.run("CREATE TABLE IF NOT EXISTS sync_head (one INTEGER PRIMARY KEY CHECK (one = 1), seq INTEGER NOT NULL, log TEXT NOT NULL)");
  db.run("INSERT OR IGNORE INTO sync_head (one, seq, log) VALUES (1, 0, ?)", name());
  // The hour of the last write and how many it has had (F1386): kept here, since the object forgets its memory whenever it sleeps.
  db.run("CREATE TABLE IF NOT EXISTS sync_hour (one INTEGER PRIMARY KEY CHECK (one = 1), at INTEGER NOT NULL, n INTEGER NOT NULL)");
  const hour = () => Math.floor(now() / 3600);
  const spent = () => db.get<{ n: number }>("SELECT n FROM sync_hour WHERE at = ?", hour())?.n ?? 0;
  const head = () => db.get<{ seq: number }>("SELECT seq FROM sync_head")!.seq;
  const current = (id: string) => db.get<Entry>("SELECT seq, id, version, blob, size FROM sync_files WHERE id = ?", id);
  const held = () => db.get<{ size: number; files: number; rows: number }>("SELECT COALESCE(SUM(size), 0) AS size, COUNT(blob) AS files, COUNT(*) AS rows FROM sync_files")!;
  /** Old versions' rows go before their bytes, so a version is never listed without them. */
  const drop = async (gone: string[]) => {
    for (let i = 0; i < gone.length; i += 500) {
      const part = gone.slice(i, i + 500);
      db.run(`DELETE FROM sync_versions WHERE blob IN (${part.map(() => "?").join(",")})`, ...part);
      await blobs.remove(part);
    }
  };
  /** Old versions past HISTORY: the oldest replaced go first. */
  const trim = async () => {
    let over = (db.get<{ n: number | null }>("SELECT SUM(size) AS n FROM sync_versions WHERE replaced IS NOT NULL")!.n ?? 0) - history;
    if (over <= 0) return;
    const gone: string[] = [];
    for (const v of db.all<{ blob: string; size: number }>("SELECT blob, size FROM sync_versions WHERE replaced IS NOT NULL ORDER BY replaced, rowid")) {
      if (over <= 0) break;
      gone.push(v.blob);
      over -= v.size;
    }
    await drop(gone);
  };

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
        if (wiping) return { ok: false, refused: GONE };
        const was = current(id);
        if ((was?.version ?? 0) !== base) return { ok: false, current: was ?? { seq: 0, id, version: 0, blob: null, size: 0 } };
        if (!sealed) return null;
        const all = held();
        if (all.size - (was?.size ?? 0) + size > room) return { ok: false, refused: OVER_ROOM };
        if (!was && all.rows >= files * 2) return { ok: false, refused: OVER_ROWS };
        if (!was?.blob && all.files >= files) return { ok: false, refused: OVER_FILES };
        return null;
      };
      const n = spent();
      if (n >= writes) return { ok: false, refused: OVER_WRITES, wait: true };
      const early = check();
      if (early) return early;
      // A delete of what isn't there is already done.
      const was = current(id);
      if (!sealed && !was?.blob) return { ok: true, entry: was ?? { seq: 0, id, version: 0, blob: null, size: 0 } };
      // Counted before the bytes go, so writes sent at once can't all pass.
      db.run("INSERT OR REPLACE INTO sync_hour (one, at, n) VALUES (1, ?, ?)", hour(), n + 1);
      // The bytes go first; the log takes them only if nobody wrote this file meanwhile (a Durable Object lets
      // other requests in while it waits on R2), all in one step with no wait in it.
      const blob = sealed ? name() : null;
      if (sealed && blob) {
        await blobs.put(blob, sealed);
        const late = check();
        if (late) {
          await blobs.remove([blob]);
          return late;
        }
      }
      const seq = head() + 1;
      db.run("UPDATE sync_head SET seq = ?", seq);
      const prev = current(id);
      if (prev?.blob) db.run("UPDATE sync_versions SET replaced = ? WHERE blob = ?", now(), prev.blob);
      const entry: Entry = { seq, id, version: base + 1, blob, size };
      db.run("INSERT INTO sync_files (id, version, blob, size, seq) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version, blob = excluded.blob, size = excluded.size, seq = excluded.seq", id, entry.version, blob, size, seq);
      if (blob) db.run("INSERT INTO sync_versions (blob, id, version, size, replaced) VALUES (?, ?, ?, ?, NULL)", blob, id, entry.version, size);
      await trim();
      return { ok: true, entry };
    },
    versions: () => db.all<Old>("SELECT id, version, blob, size, replaced FROM sync_versions WHERE replaced IS NOT NULL ORDER BY replaced DESC, rowid DESC LIMIT ?", LISTED),
    async prune() {
      const old = db.all<{ blob: string }>("SELECT blob FROM sync_versions WHERE replaced IS NOT NULL AND replaced < ?", now() - KEEP_DAYS * 86400).map((r) => r.blob);
      await drop(old);
      return old.length;
    },
    waiting: () => db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sync_versions WHERE replaced IS NOT NULL")!.n,
    async wipe() {
      wiping = true;
      try {
        // Rows first, in one step with no wait, so no write can slip in between the list and the delete.
        const all = db.all<{ blob: string }>("SELECT blob FROM sync_versions").map((r) => r.blob);
        db.run("DELETE FROM sync_versions");
        db.run("DELETE FROM sync_files");
        db.run("UPDATE sync_head SET seq = 0, log = ?", name());
        for (let i = 0; i < all.length; i += 500) await blobs.remove(all.slice(i, i + 500));
      } finally {
        wiping = false;
      }
    },
    used: () => held().size,
  };
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
const ID = /^[\w-]{43}$/;
const BLOB = /^[\w-]{22}$/;

/** Ore Sync's routes for one signed-in person's library, under /sync:
 *  GET /sync/changes?since=N → `{ entries, seq }`; GET /sync/blobs/<name> → the sealed bytes;
 *  PUT /sync/files/<id>?base=N with the sealed bytes, or DELETE /sync/files/<id>?base=N → `{ entry }`,
 *  409 `{ current }` when another device wrote first, 507 `{ refused }` past the library's room or its files, and
 *  429 past an hour's writes: a device goes on to its next file after a 507, and stops until its next sync after a 429. */
export async function syncRoute(lib: Library, req: Request, url: URL): Promise<Response> {
  const path = url.pathname;
  if (path === "/sync/changes") {
    if (req.method !== "GET") return json({ error: "use GET" }, 405);
    const since = Number(url.searchParams.get("since") ?? 0);
    if (!Number.isSafeInteger(since) || since < 0) return json({ error: "since is a whole number" }, 400);
    return json(lib.changes(since));
  }
  if (path === "/sync/versions") {
    if (req.method !== "GET") return json({ error: "use GET" }, 405);
    return json({ versions: lib.versions() });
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
    // Its length is said up front, so a file over the limit is refused unread and one under it is read in one
    // piece: a Durable Object has 128 MB, and a body read in chunks and joined would need twice its size.
    const length = Number(req.headers.get("content-length"));
    if (!req.headers.has("content-length") || !Number.isSafeInteger(length)) return json({ error: "send the file's length" }, 411);
    if (length > MAX_FILE) return json({ refused: TOO_BIG }, 413);
    sealed = new Uint8Array(await req.arrayBuffer());
    if (sealed.byteLength > MAX_FILE) return json({ refused: TOO_BIG }, 413);
    if (sealed.byteLength < 33) return json({ error: "that isn't a sealed file" }, 400);
  }
  const res = await lib.put(id, base, sealed);
  if (res.ok) return json({ entry: res.entry });
  if ("current" in res) return json({ current: res.current }, 409);
  return res.wait ? json({ error: res.refused }, 429) : json({ refused: res.refused }, 507);
}
