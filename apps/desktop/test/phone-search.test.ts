// Search on the iPhone runs the core's own SQL over sql.js, whose stock build has FTS4, not FTS5
// (src/phone/sqlite.ts rewrites it). Run the real search so its SQL and bindings change together.
import { beforeAll, expect, spyOn, test } from "bun:test";
import { Database as MacDatabase } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { LibraryIndex } from "../../../packages/core/src/db";
import { Database, ready } from "../src/phone/sqlite";

const core = readFileSync(new URL("../../../packages/core/src/db.ts", import.meta.url), "utf8");
const statement = (re: RegExp) => {
  const m = core.match(re);
  if (!m) throw new Error(`not in db.ts: ${re}`);
  return m[0];
};

let index: LibraryIndex;
beforeAll(async () => {
  await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", import.meta.dir));
  const db = new Database("phone-search-test");
  // The phone build substitutes this adapter for bun:sqlite.
  index = new LibraryIndex(db as unknown as LibraryIndex["db"], { root: "phone-search-test" });
  db.exec(statement(/create table meta[^;]*;/));
  db.exec(statement(/create virtual table fts using fts5\([^)]*\);/));
  db.exec(statement(/create table sources\([^;]*;/));
  db.exec(statement(/create table cards\([^;]*;/));
  const add = "insert into fts (kind, ref, item, title, body) values (?, ?, ?, ?, ?)";
  db.run(add, ["item", "d", "d", "Study tips", "Spaced repetition helps."]);
  db.run(add, ["item", "a", "a", "Spaced repetition", "Reviewing at growing intervals beats cramming."]);
  db.run(add, ["card", "c1", "b", "How the web works", "A browser asks a server for a page."]);
  db.run(add, ["item", "u", "u", "Unicode", "We met at a café. ΜΝΗΜΗ. Привет."]);
  db.run("insert into fts (kind, ref, item, title, body, chars) values (?, ?, ?, ?, ?, ?)", ["item", "j", "j", "日本語", "毎朝勉強する。", "日 本 語 毎 朝 勉 強 す る"]);
});

const search = (q: string) => index.search(q);

// F1826
test("iPhone search excludes the contents of unsaved previews and archived sources", () => {
  for (const [id, archived, preview] of [["open", 0, 0], ["saved", 1, 0], ["preview", 0, 1]] as const) {
    index.db.run("insert into sources (path, id, indexed, archived, preview) values (?, ?, 1, ?, ?)", [id, id, archived, preview]);
    index.db.run("insert into fts (kind, ref, item, title, body) values ('notes', ?, ?, 'Notes', 'Metacognition')", [id, id]);
  }
  expect(search("Metacognition").map((hit) => hit.item)).toEqual(["open"]);
});

test("an exact title comes before an earlier body match on the phone", () => {
  expect(index.search("spaced repetition", 1).map((h) => h.ref)).toEqual(["a"]);
});

test("opening a result doesn't put another of its source's matches first: the text leads, then what he marked in turn (month rehearsal, thinker M20)", () => {
  const add = (kind: string, ref: string) => index.db.run("insert into fts (kind, ref, item, title, body) values (?, ?, 'mill', 'On Liberty', 'An infallible judge')", [kind, ref]);
  add("item", "mill");
  add("card", "k2");
  add("card", "k1");
  const refs = () => search("infallib").map((h) => h.ref);
  const before = refs();
  // Opened, the source is written, and its row in the index is made again.
  index.db.run("delete from fts where ref = 'mill'");
  add("item", "mill");
  expect(refs()).toEqual(before);
  expect(before).toEqual(["mill", "k1", "k2"]);
});

test("finds a word in a source's text, marked in its snippet", () => {
  const hits = search("cramming");
  expect(hits.map((h) => h.ref)).toEqual(["a"]);
  expect(hits[0]!.snippet).toContain("[cramming]");
});

test("the start of a word finds it, as FTS5's prefix query does", () => {
  expect(search("cram").map((h) => h.ref)).toEqual(["a"]);
});

test("the kind, ref and item columns aren't searched", () => {
  expect(search("card")).toEqual([]);
});

test("a word inside Japanese is found from its letters side by side, as on the Mac (Codex sweep 4)", () => {
  expect(search("勉強").map((h) => h.ref)).toEqual(["j"]);
  expect(search("勉朝")).toEqual([]);
});

test("a word is found without its accent or in another letter case, Greek and Cyrillic too, as on the Mac (F590)", () => {
  for (const q of ["café", "cafe", "ΜΝΗΜΗ", "μνημη", "Привет", "привет"]) expect([q, search(q).map((h) => h.ref)]).toEqual([q, ["u"]]);
});

test("the phone preserves literal quote and star characters in an exact title", () => {
  const title = 'Study "tips"*';
  index.db.run("insert into fts (kind, ref, item, title, body) values (?, ?, ?, ?, ?)", ["item", "literal", "literal", title, ""]);
  expect(index.search(title, 1).map((h) => h.ref)).toEqual(["literal"]);
});

// F1994
test("reading exercises on the phone asks SQLite for column names once and keeps the reviewed state", () => {
  const db = new Database("phone-exercise-rows");
  db.exec(statement(/create table cards\([^;]*;/));
  db.exec(statement(/create table card_state\([^;]*;/));
  db.exec("insert into cards(id, state, skills, topics) values ('a', 'draft', '[]', '[]'), ('b', 'draft', '[\"learning\"]', '[]')");
  db.exec("insert into card_state(id, reps, retention) values ('b', 1, 0.85)");
  const lib = new LibraryIndex(db as unknown as LibraryIndex["db"], { root: "phone-exercise-rows" });
  const probe = db["db"].prepare("select 1");
  const names = spyOn(Object.getPrototypeOf(probe) as typeof probe, "getColumnNames");
  probe.free();
  try {
    const rows = lib.cards();
    expect(rows).toHaveLength(2);
    expect(rows.find(row => row.id === "a")).toMatchObject({ state: "draft", retention: 0.9, fsrs: null });
    expect(rows.find(row => row.id === "b")).toMatchObject({ state: "live", retention: 0.85, skills: ["learning"] });
    expect(names).toHaveBeenCalledTimes(1);
  } finally {
    names.mockRestore();
  }
});

// F1717
test("a phone index rebuild prepares each batch write once and releases it even if the batch fails", () => {
  const db = new Database("phone-index-batch");
  db.exec("create table sources (id text primary key, title text, done int)");
  const sql = "insert into sources values (?,?,?)";
  const write = db.query(sql);
  const prepare = spyOn(db["db"], "prepare");
  const writes = () => prepare.mock.calls.filter(([s]) => s === sql).length;
  try {
    db.transaction(() => {
      for (let i = 0; i < 10; i++) db.run(sql, [String(i), "Title " + i, true]);
      write.run("x", undefined, false);
    })();
    expect(writes()).toBe(1);
    expect(db.query("select * from sources where id=?").get("x")).toEqual({ id: "x", title: null, done: 0 });
    expect(() => db.transaction(() => {
      write.run("y", "Transient", false);
      write.run("x", "Duplicate", true);
    })()).toThrow(/unique/i);
    expect(writes()).toBe(2);
    expect(db.query("select * from sources where id=?").get("y")).toBeNull();
    db.transaction(() => write.run(["y", "Retried", true]))();
    expect(writes()).toBe(3);
    expect(db.query("select * from sources where id=?").get("y")).toEqual({ id: "y", title: "Retried", done: 1 });
    db.exec("drop table sources");
  } finally {
    prepare.mockRestore();
  }
});

test("a hyphenated word is one word on the phone too, and a highlight's snippet is its own words, not Ore's label", () => {
  const add = "insert into fts (kind, ref, item, title, body) values (?, ?, ?, ?, ?)";
  index.db.run(add, ["annotation", "h1", "a", "card: Self-consistency", "Voting over samples is self-consistency at work."]);
  index.db.run(add, ["item", "sr", "sr", "Agents", "Speech helps self-regulation. Consistency matters."]);
  const hits = search("self-consistency");
  expect(hits.map((h) => h.ref)).toEqual(["h1"]);
  expect(hits[0]!.snippet.replace(/[[\]]/g, "")).toBe("Voting over samples is self-consistency at work.");
});

for (const engine of ["FTS5", "FTS4"]) {
  const make = (name: string) => {
    const db = engine === "FTS4" ? new Database(name) : new MacDatabase(":memory:");
    db.exec(core.match(/const SCHEMA = `([^`]+)`/)![1]!);
    return new LibraryIndex(db as LibraryIndex["db"], { root: name });
  };

  test(`${engine} counts distinct places before limiting sources in last-touched order`, () => {
    const lib = make("many-places");
    try {
      const add = (ref: string) => lib.db.run("insert into fts values ('annotation', ?, 'a', 'card: Handbook', 'Retrieval', '')", [ref]);
      lib.db.transaction(() => {
        for (let i = 0; i < 501; i++) add(String(i));
        add("0"); // a copied folder
        lib.db.run("insert into fts values ('notes', 'z', 'z', 'My notes: Essay', 'Retrieval', ''), ('skill-notes', 'practice', null, 'Notes: Practice', 'Retrieval', '')");
        for (const [id, archived, preview] of [["old", 1, 0], ["feed", 0, 1]] as const) {
          lib.db.run("insert into sources (path, id, indexed, archived, preview) values (?, ?, 1, ?, ?)", [id, id, archived, preview]);
          lib.db.run("insert into fts values ('item', ?, ?, 'Title', 'Retrieval', '')", [id, id]);
        }
      })();
      const groups = (limit: number) => lib.search("retriev", limit, false, ["old", "feed", "z", "a"], undefined, { fold: true });
      expect(groups(2).map(h => [h.item, h.matches])).toEqual([["z", 1], ["a", 501]]);
      expect(groups(3)[2]?.ref).toBe("practice");
      const all = lib.search("retriev", Infinity, false, undefined, undefined, { only: "a" });
      expect(all).toHaveLength(501);
      expect(groups(2)[1]!.ref).toBe(all[0]!.ref);
      expect(all.every(h => h.snippet.includes("[Retrieval]"))).toBe(true);
    } finally {
      lib.close();
    }
  });

  test(`${engine} folded and expanded matches keep real words and exclude generated labels`, () => {
    const lib = make("own-words");
    try {
      const add = (kind: string, ref: string, title: string, body: string, chars = "") =>
        lib.db.run("insert into fts values (?, ?, 'a', ?, ?, ?)", [kind, ref, title, body, chars]);
      add("annotation", "h", "card: Forests", "Café, self-consistency, 毎朝勉強する。", "毎 朝 勉 強 す る");
      add("annotation", "k", "keep: Forests", "B₁₂", "B12");
      add("notes", "n", "My notes: Forests", "Cardamom grows here.");
      add("card", "q", "Where does water go?", "Into the soil.");
      const title = 'Study "tips"*';
      add("item", "a", title, "");
      for (const mode of [{ fold: true }, { only: "a" }]) {
        for (const [q, ref] of Object.entries({ card: "n", cafe: "h", "forests caf": "h", "self-consist": "h", "勉強": "h", b12: "k", water: "q", [title]: "a", keep: "", notes: "", forests: "" })) {
          const hits = lib.search(q, 20, false, undefined, undefined, mode);
          expect([q, hits.map(h => h.ref)]).toEqual([q, ref ? [ref] : []]);
        }
      }
    } finally {
      lib.close();
    }
  });
}
