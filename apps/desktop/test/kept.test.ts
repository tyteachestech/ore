// kept(): the drafts he typed and hasn't sent, in localStorage (util.ts).
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const KEYS = ["window", "document", "localStorage", "addEventListener"] as const;
const prior = Object.fromEntries(KEYS.map((k) => [k, g[k]]));
afterAll(() => KEYS.forEach((k) => (g[k] = prior[k])));
g.window = w;
g.document = w.document;
g.localStorage = w.localStorage;
g.addEventListener = w.addEventListener.bind(w);
// Its own copy of util.ts, whose page listeners go on this window (another test file may have loaded it already).
// The query hides the copy from TypeScript, so its type is named here.
const { kept, flushKept, DRAFT_MS }: typeof import("../src/util") = await import("../src/util?kept-test" as string);

test("a draft kept before the store stamped its rows ({...draft, at}) still comes back", () => {
  const at = Date.now() - 1000;
  localStorage.setItem("t.old", JSON.stringify([["c1", { text: "half an answer", conf: 2, asked: "q", at }]]));
  const k = kept<{ text: string; conf?: number; asked: string }>("t.old");
  expect(k.get("c1")).toEqual({ text: "half an answer", conf: 2, asked: "q" });
  expect(k.at("c1")).toBe(at);
});

test("one older than a day reads as gone, without writing while it is read; the next write drops it", () => {
  const old = Date.now() - DRAFT_MS - 1000;
  localStorage.setItem("t.day", JSON.stringify([["a", { v: "stale", at: old }], ["b", { v: "fresh", at: Date.now() }]]));
  const k = kept<string>("t.day");
  const before = localStorage.getItem("t.day");
  expect(k.get("a")).toBeUndefined();
  expect(k.get("b")).toBe("fresh");
  expect(localStorage.getItem("t.day")).toBe(before);
  k.set("c", "new");
  flushKept();
  expect(JSON.parse(localStorage.getItem("t.day")!).map(([id]: [string]) => id).sort()).toEqual(["b", "c"]);
});

test("Review drafts can outlast a day but are dropped after their retention limit", () => {
  const old = Date.now() - DRAFT_MS - 1000;
  const expired = Date.now() - 31 * DRAFT_MS;
  localStorage.setItem("t.age", JSON.stringify([["a", { v: "set aside", at: old }], ["b", { v: "expired", at: expired }]]));
  const k = kept<string>("t.age", 30 * DRAFT_MS);
  const before = localStorage.getItem("t.age");
  expect(kept<string>("t.age").get("a")).toBeUndefined();
  expect(k.get("a")).toBe("set aside");
  expect(k.at("a")).toBe(old);
  expect(k.get("b")).toBeUndefined();
  expect(localStorage.getItem("t.age")).toBe(before);
  k.set("c", "new");
  flushKept();
  expect(JSON.parse(localStorage.getItem("t.age")!).map(([id]: [string]) => id).sort()).toEqual(["a", "c"]);
});

test("a write waits a moment, and goes at once as the app quits or the page goes", () => {
  const k = kept<string>("t.quit");
  k.set("x", "typed just now");
  expect(localStorage.getItem("t.quit")).toBeNull();
  w.dispatchEvent(new w.Event("beforeunload"));
  expect(JSON.parse(localStorage.getItem("t.quit")!)[0][1].v).toBe("typed just now");
});

test("a damaged draft row cannot erase neighboring drafts", () => {
  const entry = { v: "still here", at: Date.now() };
  localStorage.setItem("t.damage", JSON.stringify([["a", entry], null, ["b", entry]]));
  const k = kept<string>("t.damage");
  expect([k.get("a"), k.get("b")]).toEqual(["still here", "still here"]);
});

test("a failed storage write stays pending across a second window's update until the next flush", async () => {
  const k = kept<string>("t.retry");
  const other = kept<string>("t.retry");
  k.set("a", "offline draft");
  const ok = g.localStorage;
  try {
    g.localStorage = { getItem: () => null, setItem: () => { throw Error("quota"); } };
    await flushKept();
  } finally {
    g.localStorage = ok;
  }
  other.set("b", "another draft");
  await flushKept();
  const fresh = kept<string>("t.retry");
  expect([fresh.get("a"), fresh.get("b")]).toEqual(["offline draft", "another draft"]);
});

test("one failed exit callback cannot prevent other saves or hang Quit", async () => {
  const { beforeFlushKept } = await import("../src/util?kept-test" as string);
  const k = kept<string>("t.flush");
  const stop = beforeFlushKept(() => { throw Error("torn down"); });
  try {
    k.set("a", "last thought");
    const results = await flushKept();
    expect(results.some(r => r.status === "rejected")).toBe(true);
    expect(kept<string>("t.flush").get("a")).toBe("last thought");
  } finally { stop(); }
});

test("an unreadable store cannot be mistaken for an empty one, and invalid JSON does not block new drafts", async () => {
  const k = kept<string>("t.transient");
  k.set("a", "first");
  await flushKept();
  k.set("b", "second");
  const ok = g.localStorage;
  try {
    g.localStorage = { getItem: () => { throw Error("unavailable"); }, setItem: (key: string, value: string) => w.localStorage.setItem(key, value) };
    await flushKept();
  } finally { g.localStorage = ok; }
  localStorage.setItem("t.broken", "invalid");
  kept<string>("t.broken").set("c", "new");
  await flushKept();
  const restored = kept<string>("t.transient");
  expect([restored.get("a"), restored.get("b"), kept<string>("t.broken").get("c")]).toEqual(["first", "second", "new"]);
});

test("a single failure on final flush is retried before quit acknowledgement", async () => {
  const store = kept<string>("t.final");
  const ok = g.localStorage;
  let writes = 0;
  try {
    g.localStorage = {
      getItem: (k: string) => w.localStorage.getItem(k),
      setItem: (k: string, v: string) => {
        if (!writes++) throw Error("temporary");
        w.localStorage.setItem(k, v);
      },
    };
    store.set("id", "last words");
    await flushKept();
  } finally { g.localStorage = ok; }
  expect(kept<string>("t.final").get("id")).toBe("last words");
  expect(writes).toBe(2);
});

test.each(["change", "delete"])("an older pending %s cannot overwrite a newer answer from Quick Quiz", async (action) => {
  const key = "t.windows." + action;
  const store = kept<string>(key);
  store.set("id", "original");
  await flushKept();
  if (action === "change") store.set("id", "earlier answer");
  else store.delete("id");
  const ok = g.localStorage;
  try {
    g.localStorage = { getItem: (k: string) => w.localStorage.getItem(k), setItem: () => { throw Error("full"); } };
    await flushKept();
  } finally { g.localStorage = ok; }
  localStorage.setItem(key, JSON.stringify([["id", { v: "new answer", at: Date.now() + 1 }]]));
  await flushKept();
  expect(kept<string>(key).get("id")).toBe("new answer");
});

test("a Tutor edit is available before any exit hook, while a stale retry leaves newer work in another window alone", async () => {
  const key = "t.immediate";
  const now = Date.now();
  const mine = kept<string>(key, DRAFT_MS, { immediate: true });
  mine.set("chat", "first question", now);
  expect(kept<string>(key).get("chat")).toBe("first question");
  const other = kept<string>(key, DRAFT_MS, { immediate: true });
  other.set("elsewhere", "another chat", now);
  const ok = g.localStorage;
  try {
    g.localStorage = { getItem: (k: string) => w.localStorage.getItem(k), setItem: () => { throw Error("temporary"); } };
    mine.set("chat", "older unsaved edit", now + 1);
  } finally { g.localStorage = ok; }
  other.set("chat", "newest edit", now + 2);
  await flushKept();
  expect([mine.get("chat"), mine.get("elsewhere")]).toEqual(["newest edit", "another chat"]);
  other.delete("chat");
  expect(kept<string>(key).get("chat")).toBeUndefined();
});

// F-new-review-quit-clock. Two windows share a draft. One only updates time spent,
// while the other saves new work after a clock correction and before a storage event.
test.each(["time", "answer"])("an answer beats a timer update when %s is saved last", async (last) => {
  const key = "t.corrected." + last;
  const now = Date.now();
  const original = { revision: "first", text: "before", elapsed: 0 };
  const edited = { revision: "second", text: "after", elapsed: 0 };
  const timed = { ...original, elapsed: 1300 };
  const open = () => kept<typeof original>(key, DRAFT_MS, { revision: v => v.revision });
  open().set("q", original, now);
  await flushKept();
  const first = open(), second = open();
  if (last === "time") {
    first.set("q", edited, now - 300_000);
    second.set("q", timed, now);
  } else {
    first.set("q", timed, now);
    second.set("q", edited, now - 300_000);
  }
  await flushKept();
  expect(open().get("q")).toEqual(edited);
});
