// bun:sqlite for the core on iPhone over sql.js (SQLite in WebAssembly). The index is disposable
// (D5). A checked local copy lets the same file scan as the Mac update just the rows that changed.
// sql.js's stock build has FTS4, not FTS5: the search statements are rewritten for it, without bm25's
// ranking (after exact titles a source's text comes first, then the rest by id: a rowid changes each time a source is written).
import initSqlJs, { type Database as SqlJsDb, type SqlValue, type Statement } from "sql.js";
import { hashOf } from "../../../../packages/core/src/sync/crypto";

let SQL: Awaited<ReturnType<typeof initSqlJs>> | null = null;
export async function ready(wasmUrl: string) {
  SQL = await initSqlJs({ locateFile: () => wasmUrl });
}

const open = new Map<string, SqlJsDb>();
type Snapshot = { owner: string; bytes: Uint8Array; hash: string };
// The 10,000-exercise library needs 9 MB. Bound the extra copy on a phone, before exporting.
// Leave the search index in memory if search has already filled it with whole articles.
const MAX_SNAPSHOT = 16 * 1024 * 1024;
export async function snapshotIndex(path: string, owner: string): Promise<Snapshot | undefined> {
  const db = open.get(path);
  if (!db) return;
  const pragma = (name: string) => Number(db.exec("pragma " + name)[0]?.values[0]?.[0]);
  if (pragma("page_count") * pragma("page_size") > MAX_SNAPSHOT || db.exec("select 1 from fts limit 1").length) return;
  const bytes = db.export();
  return { owner, bytes, hash: await hashOf(bytes) };
}

/** Offer the image before the first open. Even a read that started on time can finish after
 * a command has built a newer index. A miss always leaves that command free to start empty. */
export async function restoreIndex(path: string, owner: string, value: unknown): Promise<boolean> {
  const image = value as Partial<Snapshot> | null;
  if (!SQL || open.has(path) || image?.owner !== owner || !(image.bytes instanceof Uint8Array)) return false;
  if (image.bytes.length > MAX_SNAPSHOT || await hashOf(image.bytes) !== image.hash || open.has(path)) return false;
  let db: SqlJsDb | undefined;
  try {
    db = new SQL.Database(image.bytes);
    db.exec("select 1 from files limit 1");
    open.set(path, db);
    return true;
  } catch {
    db?.close();
    return false;
  }
}

/** FTS4 spells FTS5's `name unindexed` columns as a `notindexed=name` option. FTS4's default
 * tokenizer folds only ASCII case; FTS5's default is unicode61, which folds every letter's case and
 * removes accents, so it is named here to find "cafe" and "μνημη" as the Mac does. */
const fts4Columns = (cols: string) => {
  const list = cols.split(",").map((c) => c.trim());
  const hidden = list.filter((c) => / unindexed$/i.test(c)).map((c) => `notindexed=${c.split(" ")[0]}`);
  return `using fts4(${[...list.map((c) => c.split(" ")[0]), ...hidden, "tokenize=unicode61"].join(", ")})`;
};
const fix = (sql: string) =>
  sql
    .replace(/using fts5\(([^)]*)\)/gi, (_, cols: string) => fts4Columns(cols))
    // FTS4's snippet takes the column after the marks; FTS5's before them.
    .replace(/snippet\(fts, (-?\d+), ('[^']*'), ('[^']*'), ('[^']*'), (\d+)\)/g, "snippet(fts, $2, $3, $4, $1, $5)")
    .replace(/bm25\(fts(, [\d.]+)*\)/g, "((kind <> 'item') || ref)")
    .replace(/pragma (busy_timeout|journal_mode)[^;]*;?/gi, "");
const bind = (p: unknown[]): SqlValue[] => p.map((v) => (typeof v === "boolean" ? Number(v) : v === undefined ? null : (v as SqlValue)));
const params = (p: unknown[]) => bind(p.length === 1 && Array.isArray(p[0]) ? p[0] : p);
/** FTS5's prefix query is `"word"*`; FTS4 wants the star inside the quotes. */
const matchParams = (sql: string, p: unknown[]) => {
  const values = params(p);
  // Only the MATCH expression uses FTS syntax. Later parameters can be literal source titles.
  for (const match of sql.matchAll(/\b(?:fts|body|chars) match \?/gi)) {
    const i = sql.slice(0, match.index).split("?").length - 1;
    const term = values[i];
    if (typeof term === "string") values[i] = term.replace(/"([^"]*)"\*/g, '"$1*"');
  }
  return values;
};

export class Database {
  private db: SqlJsDb;
  // An index rebuild writes thousands of rows with the same few statements. Keep them for
  // this transaction only, so a rollback or schema change starts with a clean slate.
  private writes?: Map<string, Statement>;
  /** One database per path for the life of the app: every command opens the index, and rebuilding it each time would be slow. */
  constructor(path: string, _o?: unknown) {
    if (!SQL) throw new Error("sqlite not ready");
    let db = open.get(path);
    if (!db) open.set(path, (db = new SQL.Database()));
    this.db = db;
  }
  exec(sql: string) {
    const s = fix(sql);
    if (s.trim()) this.db.exec(s);
  }
  run(sql: string, p: unknown[] = []) {
    this.write(sql, bind(p));
  }
  private write(sql: string, values: SqlValue[]) {
    if (this.writes && values.length) {
      let statement = this.writes.get(sql);
      if (!statement) {
        const s = fix(sql);
        if (!s.trim()) return;
        statement = this.db.prepare(s);
        this.writes.set(sql, statement);
      }
      statement.run(values);
    } else {
      const s = fix(sql);
      if (s.trim()) this.db.run(s, values);
    }
    return this.db;
  }
  query<T = Record<string, SqlValue>, _P = unknown>(sql: string) {
    const db = this.db;
    const all = (...p: unknown[]): T[] => {
      const st = db.prepare(fix(sql));
      try {
        st.bind(matchParams(sql, p));
        const out: T[] = [];
        // getAsObject reads every column name through WebAssembly for each
        // exercise. Read them once after the first step. As on the Mac, a
        // later column with the same name wins (the reviewed draft's state).
        if (st.step()) {
          const columns = st.getColumnNames();
          do {
            const values = st.get();
            const row: Record<string, SqlValue> = {};
            for (let i = 0; i < columns.length; i++) row[columns[i]!] = values[i]!;
            out.push(row as T);
          } while (st.step());
        }
        return out;
      } finally {
        st.free();
      }
    };
    return {
      all,
      get: (...p: unknown[]): T | null => all(...p)[0] ?? null,
      run: (...p: unknown[]) => this.write(sql, params(p)),
      values: (...p: unknown[]) => all(...p).map((r) => Object.values(r as object)),
    };
  }
  prepare<T = Record<string, SqlValue>>(sql: string) {
    return this.query<T>(sql);
  }
  transaction<A extends unknown[], R>(fn: (...a: A) => R) {
    return (...a: A): R => {
      this.db.exec("begin");
      this.writes = new Map();
      try {
        const r = fn(...a);
        this.db.exec("commit");
        return r;
      } catch (e) {
        this.db.exec("rollback");
        throw e;
      } finally {
        for (const st of this.writes.values()) st.free();
        this.writes = undefined;
      }
    };
  }
  close() {}
}
