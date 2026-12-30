import { expect, setSystemTime, test } from "bun:test";
import type { ReviewOpening } from "../src/ore";

const kept = { id: "a", question: "What is a?", skill: "one" };
const read = (ids: string[], first = ids[0]) => ({ first: first && { id: first, question: `What is ${first}, now?` }, queue: ids.map((id) => ({ id, skills: ["two"] })) }) as unknown as ReviewOpening;

test("Home keeps asking the question it opened on while that is still due, and moves on once it isn't", async () => {
  const { opensOn } = await import("../src/HomeNow");
  expect(opensOn(kept, read(["b", "a"]))).toEqual(kept);
  expect(opensOn(kept, read(["b"]))).toEqual({ id: "b", question: "What is b, now?", skill: "two" });
  // The same exercise takes its words as they are now.
  expect(opensOn(kept, read(["a"]))).toEqual({ id: "a", question: "What is a, now?", skill: "two" });
  expect(opensOn(null, read(["b", "a"]))?.id).toBe("b");
  expect(opensOn(kept, read([]))).toBeNull();
});

test("Home opens on the kept question for two days, and on none when what is kept can't be read", async () => {
  const { keptOpening } = await import("../src/HomeNow");
  const g = globalThis as { localStorage?: unknown };
  const before = g.localStorage;
  let value: string | null = null;
  g.localStorage = { getItem: () => value };
  try {
    expect(keptOpening()).toBeUndefined();
    setSystemTime(new Date("2026-12-23T22:00:00"));
    value = JSON.stringify({ at: Date.now(), first: kept });
    setSystemTime(new Date("2026-12-24T08:00:00"));
    expect(keptOpening()).toEqual(kept);
    setSystemTime(new Date("2026-12-26T08:00:00"));
    expect(keptOpening()).toBeUndefined();
    for (value of ["", "{", "3"]) expect(keptOpening()).toBeUndefined();
  } finally {
    g.localStorage = before;
    setSystemTime();
  }
});
