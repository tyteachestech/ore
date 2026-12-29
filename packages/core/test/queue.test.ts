import { describe, expect, test } from "bun:test";
import { returnFirst, addNew, orderQueue, pace, placeRetries, winFirst, type QueueEntry } from "../src/queue.ts";

let n = 0;
function e(over: Partial<QueueEntry>): QueueEntry {
  n++;
  return {
    id: `C${String(n).padStart(3, "0")}`, kind: "card", state: "live", content_type: "fact", item: "I1",
    skills: ["ai"], topics: ["t"], priority: "P1", question: "q", due: "2026-10-01T00:00:00.000Z",
    retrievability: 0.5, relearn: false, ...over,
  };
}
const ids = (q: QueueEntry[]) => q.map((x) => x.id);

describe("due queue ordering", () => {
  test("interleaves topics round-robin, each topic sorted by weight × (1 − R)", () => {
    const a1 = e({ id: "a1", topics: ["agents"], retrievability: 0.2 });
    const a2 = e({ id: "a2", topics: ["agents"], retrievability: 0.6 });
    const a3 = e({ id: "a3", topics: ["agents"], retrievability: 0.9 });
    const b1 = e({ id: "b1", topics: ["memory"], retrievability: 0.3 });
    const b2 = e({ id: "b2", topics: ["memory"], retrievability: 0.7 });
    const c1 = e({ id: "c1", topics: ["writing"], retrievability: 0.5 });
    expect(ids(orderQueue([a3, b2, c1, a1, b1, a2]))).toEqual(["a1", "b1", "c1", "a2", "b2", "a3"]);
  });

  test("an uneven backlog keeps the long topic in order after the other topics run out (F1566)", () => {
    const long = Array.from({ length: 20_000 }, (_, i) => e({ id: `a${String(i).padStart(5, "0")}`, topics: [] }));
    const short = Array.from({ length: 20_000 }, (_, i) => e({ id: `b${String(i).padStart(5, "0")}`, topics: [String(i)] }));
    const start = performance.now();
    const queue = orderQueue([...long, ...short]);
    expect(performance.now() - start).toBeLessThan(500);
    expect(ids(queue)).toEqual(ids([long[0]!, ...short, ...long.slice(1)]));
  });

  test("priority weight dominates retrievability; ties broken by priority", () => {
    const p3low = e({ id: "p3", priority: "P3", topics: ["x"], retrievability: 0 }); // 1 × 1 = 1
    const p1mid = e({ id: "p1", priority: "P1", topics: ["x"], retrievability: 0.5 }); // 3 × .5 = 1.5
    expect(ids(orderQueue([p3low, p1mid]))).toEqual(["p1", "p3"]);
    // equal score 1.0: P2 at R=.5 vs P3 at R=0 → P2 first under the tie
    const p2tie = e({ id: "p2", priority: "P2", topics: ["y"], retrievability: 0.5 });
    const p3tie = e({ id: "p3b", priority: "P3", topics: ["y"], retrievability: 0 });
    expect(ids(orderQueue([p3tie, p2tie]))).toEqual(["p2", "p3b"]);
  });

  test("definitions from one source stay together; same-topic concepts adjacent", () => {
    const d1 = e({ id: "d1", content_type: "definition", item: "SRC", topics: ["agents"], retrievability: 0.1 });
    const d2 = e({ id: "d2", content_type: "definition", item: "SRC", topics: ["agents"], retrievability: 0.95 });
    const d3 = e({ id: "d3", content_type: "definition", item: "SRC", topics: ["memory"], retrievability: 0.9 });
    const k1 = e({ id: "k1", content_type: "concept", topics: ["memory"], retrievability: 0.2 });
    const k2 = e({ id: "k2", content_type: "concept", topics: ["memory"], retrievability: 0.99 });
    const f1 = e({ id: "f1", content_type: "fact", topics: ["agents"], retrievability: 0.3 });
    const q = ids(orderQueue([d2, k2, f1, d3, k1, d1]));
    expect(q).toEqual(["d1", "d3", "d2", "k1", "k2", "f1"]);
    const pos = (id: string) => q.indexOf(id);
    expect(Math.abs(pos("k1") - pos("k2"))).toBe(1);
    expect([pos("d1"), pos("d2"), pos("d3")].sort()).toEqual([0, 1, 2]);
  });

  test("a topic with many concepts takes turns with the others, three adjacent at a time (month rehearsal, papers M40)", () => {
    // One paper is one topic: a session after days away was one paper long.
    const rag = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((retrievability, i) => e({ id: `r${i}`, content_type: "concept", topics: ["rag"], retrievability }));
    const cot = [0.15, 0.25].map((retrievability, i) => e({ id: `c${i}`, content_type: "concept", topics: ["cot"], retrievability }));
    const f = e({ id: "f", topics: ["react"], retrievability: 0.35 });
    expect(ids(orderQueue([...rag, ...cot, f]))).toEqual(["r0", "r1", "r2", "c0", "c1", "f", "r3", "r4", "r5", "r6"]);
    // The likeliest recall brings its own three, not the paper, whose earlier three then wait their turn.
    const kept = [...rag.slice(0, 3), ...cot, ...rag.slice(3, 5).toReversed(), { ...rag[5]!, retrievability: 0.45 }];
    expect(ids(winFirst(kept))).toEqual(["r4", "r3", "r5", "c0", "c1", "r0", "r1", "r2"]);
    // One that stood between two of a paper's threes doesn't leave them to run on: the rest of its own stay there, or
    // the next other exercise comes between.
    const [r, c] = [rag.map((x) => ({ ...x, retrievability: 0.2 })), cot.map((x, i) => ({ ...x, retrievability: 0.8 + i / 10 }))];
    const g = e({ id: "g", topics: ["tools"], retrievability: 0.3 });
    expect(ids(winFirst([...r.slice(0, 3), ...c, ...r.slice(3, 6), g]))).toEqual(["c1", "r0", "r1", "r2", "c0", "r3", "r4", "r5", "g"]);
    expect(ids(winFirst([...r.slice(0, 3), { ...f, retrievability: 0.9 }, ...r.slice(3, 6), g, r[6]!]))).toEqual(["f", "r0", "r1", "r2", "g", "r3", "r4", "r5", "r6"]);
    // A paper with nothing left to stand between its threes doesn't come to the front whole (second review of #964).
    const many = Array.from({ length: 10 }, (_, i) => e({ id: `a${i}`, content_type: "concept", topics: ["rag"], retrievability: 0.1 + i * 0.08 }));
    expect(ids(winFirst(orderQueue([...many, { ...f, retrievability: 0.15 }])))).toEqual(["a8", "a6", "a7", "f", "a3", "a4", "a5", "a0", "a1", "a2", "a9"]);
    // Nor does the likely recall brought forward between misses.
    const misses = [1, 2, 3].map((i) => e({ id: `m${i}`, topics: [`m${i}`], retrievability: 0.1 }));
    expect(ids(pace([...misses, ...r.slice(0, 3), { ...f, retrievability: 0.9 }, ...r.slice(3, 6)]))).toEqual(["m1", "m2", "m3", "r0", "r1", "r2", "f", "r3", "r4", "r5"]);
  });

  test("relearn passes last in the ordered group; placeRetries brings them forward", () => {
    const due = e({ id: "due", retrievability: 0.5 });
    const draft = e({ id: "draft", state: "draft", due: null, retrievability: 0 });
    const relearn = e({ id: "relearn", retrievability: 0, relearn: true });
    expect(ids(orderQueue([relearn, due, draft]))).toEqual(["draft", "due", "relearn"]);
  });

  test("a retry right after its miss waits three exercises, new ones filling the gap when no due are left; two in one slot keep their urgency order", () => {
    const n = (id: string) => e({ id, state: "draft", due: null, retrievability: 0 });
    const r = (id: string, retrievability: number) => e({ id, retrievability, relearn: true });
    expect(ids(placeRetries([n("n1"), n("n2"), n("n3"), n("n4")], [r("miss", 0)], [{ card: "miss" }]))).toEqual(["n1", "n2", "n3", "miss", "n4"]);
    // The miss is the last of its reviews, though the card was reviewed before it too.
    expect(ids(placeRetries([n("n1"), n("n2"), n("n3")], [r("miss", 0)], [{ card: "miss" }, { card: "x" }, { card: "miss" }]))).toEqual(["n1", "n2", "n3", "miss"]);
    const old = [{ card: "a" }, { card: "b" }, { card: "x" }, { card: "y" }, { card: "z" }];
    expect(ids(placeRetries([n("n1")], [r("b", 0.5), r("a", 0.9)], old))).toEqual(ids(placeRetries([], [r("b", 0.5), r("a", 0.9)], old)).concat("n1"));
  });

  test("a pending retry comes first when only new exercises remain", () => {
    const draft = e({ id: "draft", state: "draft", due: null, retrievability: 0 });
    const relearn = e({ id: "relearn", retrievability: 0, relearn: true });
    expect(ids(placeRetries([draft], [relearn], [{ card: "relearn" }, { card: "x" }, { card: "y" }, { card: "z" }]))).toEqual(["relearn", "draft"]);
  });
});

describe("new exercises that share one topic (D469)", () => {
  const draft = (id: string, item: string, topic = "delivery") => e({ id, item, topics: [topic], state: "draft", due: null, retrievability: 0 });
  const served = (left: QueueEntry[]) => {
    const out: QueueEntry[] = [];
    while (left.length) addNew(out, left);
    return ids(out);
  };
  test("three from one source, then another's; with one source left it runs on", () => {
    const post = [1, 2, 3, 4, 5].map((i) => draft(`post${i}`, "POST")), book = [1, 2].map((i) => draft(`book${i}`, "BOOK"));
    expect(served([...post, ...book])).toEqual(["post1", "post2", "post3", "book1", "post4", "post5", "book2"]);
    expect(served(post.slice())).toEqual(ids(post));
  });
  test("another topic still comes first, and a source whose exercises change topic isn't cut short", () => {
    const a = [1, 2, 3, 4].map((i) => draft(`a${i}`, "A")), other = draft("b1", "B", "slides"), same = draft("c1", "C");
    expect(served([...a, same, other]).slice(0, 4)).toEqual(["a1", "a2", "a3", "b1"]);
    const mixed = [draft("m1", "M", "x"), draft("m2", "M", "y"), draft("m3", "M", "x"), draft("m4", "M", "y")];
    expect(served([...mixed, draft("n1", "N", "x")]).slice(0, 4)).toEqual(["m1", "m2", "m3", "m4"]);
  });
});

describe("a session opens on a likely recall (D176)", () => {
  const facts = (rs: number[]) => rs.map((retrievability, i) => e({ id: `f${i}`, topics: [`t${i}`], retrievability }));
  test("the likeliest recall among the first ten comes first; the rest keep their order", () => {
    const q = facts([0.2, 0.3, 0.9, 0.4]);
    expect(ids(winFirst(q))).toEqual(["f2", "f0", "f1", "f3"]);
  });
  test("a likelier card further down than ten stays where it is", () => {
    const q = facts([0.2, 0.25, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.99]);
    expect(ids(winFirst(q))[0]).toBe("f2");
    expect(ids(winFirst(q))[10]).toBe("f10");
  });
  test("a likeliest card served in a block brings its block with it, and leads it", () => {
    // Staying put, it left a session to open on the one exercise he always misses (month rehearsal, papers M40).
    const k1 = e({ id: "k1", content_type: "concept", topics: ["memory"], retrievability: 0.2 });
    const k2 = e({ id: "k2", content_type: "concept", topics: ["memory"], retrievability: 0.95 });
    const f = e({ id: "f", topics: ["x"], retrievability: 0.6 });
    expect(ids(winFirst([k1, k2, f]))).toEqual(["k2", "k1", "f"]);
    expect(ids(winFirst([f, k1, k2]))).toEqual(["k2", "k1", "f"]);
  });
  test("already the likeliest, or nothing to choose from: unchanged", () => {
    const q = facts([0.9, 0.3]);
    expect(winFirst(q)).toBe(q);
    expect(winFirst([])).toEqual([]);
  });
});

describe("never more than two likely misses in a row (D360)", () => {
  const facts = (rs: number[]) => rs.map((retrievability, i) => e({ id: `f${i}`, topics: [`t${i}`], retrievability }));
  test("after two likely misses the next likely recall is brought forward; everything else keeps its order", () => {
    const q = facts([0.2, 0.3, 0.35, 0.4, 0.45, 0.7, 0.8, 0.9]);
    expect(ids(pace(q))).toEqual(["f0", "f1", "f5", "f2", "f3", "f6", "f4", "f7"]);
  });
  test("with no likely recall left the misses run on: nothing is dropped or held back", () => {
    const q = facts([0.2, 0.3, 0.35, 0.7, 0.4, 0.45, 0.3]);
    expect(ids(pace(q))).toEqual(["f0", "f1", "f3", "f2", "f4", "f5", "f6"]);
  });
  test("a block (confusables, one source's definitions) is never split and never pulled forward", () => {
    const k = [0.2, 0.3, 0.4].map((retrievability, i) => e({ id: `k${i}`, content_type: "concept", topics: ["memory"], retrievability }));
    const d = [0.9, 0.95].map((retrievability, i) => e({ id: `d${i}`, content_type: "definition", item: "S1", topics: ["x"], retrievability }));
    const [a, b] = facts([0.3, 0.8]) as [QueueEntry, QueueEntry];
    // The block of three misses stays whole; the single likely recall comes right after it, ahead of the next miss.
    expect(ids(pace([...k, a, ...d, b]))).toEqual(["k0", "k1", "k2", "f1", "f0", "d0", "d1"]);
  });
  test("a queue that already breathes is returned as it is", () => {
    const q = facts([0.2, 0.7, 0.3, 0.3, 0.8]);
    expect(pace(q)).toBe(q);
    expect(pace([])).toEqual([]);
  });
  test("a block that opens on a miss is not interrupted: the pull waits for the next single miss", () => {
    const [m0, m1, m2, w] = facts([0.2, 0.3, 0.35, 0.8]) as [QueueEntry, QueueEntry, QueueEntry, QueueEntry];
    const d = [0.3, 0.9, 0.3].map((retrievability, i) => e({ id: `d${i}`, content_type: "definition", item: "S1", topics: ["x"], retrievability }));
    expect(ids(pace([m0, m1, ...d, m2, w]))).toEqual(["f0", "f1", "d0", "d1", "d2", "f2", "f3"]);
  });
  test("misses he has just made count: a fetch after two of them opens on a likely recall", () => {
    const q = facts([0.2, 0.3, 0.7]);
    expect(ids(pace(q, 2))).toEqual(["f2", "f0", "f1"]);
    expect(ids(pace(q, 1))).toEqual(["f0", "f2", "f1"]);
  });
  test("a backlog of 40,000 misses is ordered in well under a second", () => {
    const q = Array.from({ length: 40_000 }, (_, i) => e({ id: `m${i}`, topics: [`t${i}`], retrievability: 0.1 }));
    const t0 = performance.now();
    pace(q);
    expect(performance.now() - t0).toBeLessThan(500);
  });
  test("the opening win counts: it is not followed by a third thing moved for nothing", () => {
    const q = winFirst(facts([0.2, 0.3, 0.9, 0.4, 0.7]));
    expect(ids(pace(q))).toEqual(["f2", "f0", "f1", "f4", "f3"]);
  });
});

test("a return opens with eight highest recalls and keeps the rest in normal order", () => {
  const queue = Array.from({ length: 12 }, (_, i) => e({ retrievability: i / 12 }));
  const fresh = e({ due: null, retrievability: 1 });
  const before = structuredClone(queue);
  const out = returnFirst([fresh, ...queue]);
  expect(ids(out.slice(0, 8))).toEqual(ids(queue.slice(4).reverse()));
  expect(ids(out.slice(8))).toEqual(ids([fresh, ...queue.slice(0, 4)]));
  expect(queue).toEqual(before);
});
