import { MAX_FILE, MAX_REPLACEMENT_FILES, TOO_BIG, type Entry, type FileBase, type Old, type Put, type Replaced, type Replacement } from "@ore/core/sync/client";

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

export const GONE = "This library was just deleted from Ore Sync.";
export const OVER_ROOM = "Your library is past Ore Sync's free 1 GB, so this change waits on this device. Remove a big file (a video or an audiobook) to make room.";

export interface Library {
  changes(since: number): { entries: Entry[]; seq: number; log: string };
  /** The sealed bytes of a version this library still keeps, or null. */
  blob(name: string): Promise<Uint8Array | null>;
  put(id: string, base: number, sealed: Uint8Array | null): Promise<Put>;
  replace(files: Replacement[], sources: FileBase[]): Promise<Replaced>;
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

export function library(db: Sql, blobs: Blobs, opts: { room?: number; history?: number; now?: () => number } = {}): Library {
  const room = opts.room ?? ROOM;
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
  const head = () => db.get<{ seq: number; log: string }>("SELECT seq, log FROM sync_head")!;
  const current = (id: string) => db.get<Entry>("SELECT seq, id, version, blob, size FROM sync_files WHERE id = ?", id);
  const save = (entry: Entry) => {
    const { id, version, blob, size, seq } = entry;
    const prev = current(id);
    if (prev?.blob) db.run("UPDATE sync_versions SET replaced = ? WHERE blob = ?", now(), prev.blob);
    db.run("INSERT INTO sync_files (id, version, blob, size, seq) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version, blob = excluded.blob, size = excluded.size, seq = excluded.seq", id, version, blob, size, seq);
    if (blob) db.run("INSERT INTO sync_versions (blob, id, version, size, replaced) VALUES (?, ?, ?, ?, NULL)", blob, id, version, size);
  };
  const used = () => db.get<{ n: number | null }>("SELECT SUM(size) AS n FROM sync_files")!.n ?? 0;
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

  // A single write uses the same transaction as a folder move. A source can only pay for
  // new bytes in the transaction that retires it, and only once at the exact version seen.
  const publish = async (files: Replacement[], sources: FileBase[]): Promise<Replaced> => {
    const changes = [...sources.map(({ id, base }) => ({ id, base, sealed: null })), ...files];
    if (new Set(changes.map((c) => c.id)).size !== changes.length) throw new Error("Each file must appear once.");
    const check = (): Replaced | null => {
      if (wiping) return { ok: false, refused: GONE };
      let delta = 0;
      for (const { id, base, sealed } of changes) {
        const was = current(id);
        if ((was?.version ?? 0) !== base || (!sealed && !was?.blob)) {
          const entry = was ?? { seq: 0, id, version: 0, blob: null, size: 0 };
          // A plain delete of an absent file is already done. A replacement needs every source.
          if (!files.length && entry.version === base) return { ok: true, entries: [entry] };
          return { ok: false, current: entry };
        }
        delta += (sealed?.byteLength ?? 0) - (was?.size ?? 0);
      }
      if (files.length && used() + delta > room) return { ok: false, refused: OVER_ROOM, room: true };
      return null;
    };
    const early = check();
    if (early) return early;
    const started = head().log;
    const staged: string[] = [];
    let result: Replaced;
    try {
      // R2 can let other requests through on every await. No row points at these bytes yet.
      for (const file of files) {
        const blob = name();
        staged.push(blob);
        await blobs.put(blob, file.sealed);
      }
      result = db.transactionSync<Replaced>(() => {
        const after = head();
        if (started !== after.log) return { ok: false, refused: GONE };
        const late = check();
        if (late) return late;
        // Older devices replay in sequence. Remove every child of the old folder before
        // opening its new spelling on a case-insensitive disk. All rows commit together.
        const entries = changes.map(({ id, base, sealed }, i) => ({
          seq: after.seq + i + 1, id, version: base + 1,
          blob: sealed ? staged[i - sources.length]! : null, size: sealed?.byteLength ?? 0,
        }));
        for (const entry of entries) save(entry);
        db.run("UPDATE sync_head SET seq = ?", after.seq + entries.length);
        return { ok: true, entries };
      });
    } catch (e) {
      if (staged.length) await blobs.remove(staged);
      throw e;
    }
    if (result.ok) await trim();
    else if (staged.length) await blobs.remove(staged);
    return result;
  };

  return {
    changes(since) {
      const entries = db.all<Entry>("SELECT seq, id, version, blob, size FROM sync_files WHERE seq > ? ORDER BY seq", since);
      return { entries, ...head() };
    },
    async blob(blob) {
      if (!db.get("SELECT 1 FROM sync_versions WHERE blob = ?", blob)) return null;
      return blobs.get(blob);
    },
    async put(id, base, sealed) {
      const result = sealed ? await publish([{ id, base, sealed }], []) : await publish([], [{ id, base }]);
      return result.ok ? { ok: true, entry: result.entries[0]! } : result;
    },
    replace(files, sources) {
      if (!files.length || !sources.length) throw new Error("A replacement needs both original and new files.");
      return publish(files, sources);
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
    used,
  };
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
const ID = /^[\w-]{43}$/;
const BLOB = /^[\w-]{22}$/;

/** Only opaque ids, versions and byte counts travel outside the seal. Read the boundaries
 *  before the body so a large or malformed batch can be refused without buffering it. */
function replacement(params: URLSearchParams) {
  const from = params.getAll("from");
  const file = params.getAll("file");
  if (!from.length || !file.length || from.length + file.length > MAX_REPLACEMENT_FILES) return null;
  const sources: FileBase[] = [];
  const files: (FileBase & { size: number })[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const [i, value] of [...from, ...file].entries()) {
    const parts = value.split(".");
    const [id, version, length] = parts;
    const base = Number(version);
    if (!id || !ID.test(id) || seen.has(id) || !version || !/^\d+$/.test(version) || !Number.isSafeInteger(base)) return null;
    seen.add(id);
    if (i < from.length) {
      if (parts.length !== 2 || !base) return null;
      sources.push({ id, base });
    } else {
      const size = Number(length);
      if (parts.length !== 3 || !length || !/^\d+$/.test(length) || !Number.isSafeInteger(size) || size < 33) return null;
      files.push({ id, base, size });
      total += size;
    }
  }
  return { sources, files, total };
}

/** Ore Sync's routes for one signed-in person's library, under /sync:
 *  GET /sync/changes?since=N → `{ entries, seq, log, canReplace }`; GET /sync/blobs/<name> → the sealed bytes;
 *  PUT /sync/files/<id>?base=N with the sealed bytes, or DELETE /sync/files/<id>?base=N → `{ entry }`,
 *  PUT /sync/replace?from=<id>.<base>&file=<id>.<base>.<size> (repeat each) → `{ entries }` in one transaction,
 *  409 `{ current }` when another device wrote first, 507 `{ refused }` past the library's room. */
export async function syncRoute(lib: Library, req: Request, url: URL): Promise<Response> {
  const path = url.pathname;
  if (path === "/sync/changes") {
    if (req.method !== "GET") return json({ error: "use GET" }, 405);
    const since = Number(url.searchParams.get("since") ?? 0);
    if (!Number.isSafeInteger(since) || since < 0) return json({ error: "since is a whole number" }, 400);
    return json({ ...lib.changes(since), canReplace: true });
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
  // A separate route ensures an older server can never mistake a replacement for an ordinary PUT.
  const batch = path === "/sync/replace";
  const id = path.match(/^\/sync\/files\/([^/]+)$/)?.[1];
  if (!batch && !id) return json({ error: "not found" }, 404);
  if (req.method !== "PUT" && (batch || req.method !== "DELETE")) return json({ error: batch ? "use PUT" : "use PUT or DELETE" }, 405);
  const plan = batch ? replacement(url.searchParams) : null;
  if (batch && !plan) return json({ error: "send each file and its version once, with the new files’ sizes" }, 400);
  const base = Number(url.searchParams.get("base"));
  if (id && !ID.test(id)) return json({ error: "a file's id is 43 letters, digits, - or _" }, 400);
  if (id && (!url.searchParams.get("base") || !Number.isSafeInteger(base) || base < 0)) return json({ error: "base is the version this was made from" }, 400);
  let sealed: Uint8Array | null = null;
  if (req.method === "PUT") {
    // Its length is said up front, so a file over the limit is refused unread and one under it is read in one
    // piece: a Durable Object has 128 MB, and a body read in chunks and joined would need twice its size.
    const length = Number(req.headers.get("content-length"));
    if (!req.headers.has("content-length") || !Number.isSafeInteger(length)) return json({ error: "send the file's length" }, 411);
    if (length > MAX_FILE || (plan && plan.total > MAX_FILE)) return json({ refused: TOO_BIG }, 413);
    if (plan && plan.total !== length) return json({ error: "sizes do not match the body" }, 400);
    sealed = new Uint8Array(await req.arrayBuffer());
    if (sealed.byteLength > MAX_FILE) return json({ refused: TOO_BIG }, 413);
    if (sealed.byteLength < 33 || sealed.byteLength !== length) return json({ error: "that isn't a complete sealed file" }, 400);
  }
  let res: Put | Replaced;
  if (plan && sealed) {
    let offset = 0;
    const files = plan.files.map(({ id, base, size }) => {
      const start = offset;
      offset += size;
      return { id, base, sealed: sealed.subarray(start, offset) };
    });
    res = await lib.replace(files, plan.sources);
  } else res = await lib.put(id!, base, sealed);
  if (res.ok) return json("entries" in res ? { entries: res.entries } : { entry: res.entry });
  return "current" in res ? json({ current: res.current }, 409) : json({ refused: res.refused, room: res.room }, 507);
}
