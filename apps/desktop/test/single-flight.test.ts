// The iPhone's sync runs one at a time, and a run that never ends (a call lost while iOS suspended the app) can't hold
// every later sync behind it (F1254: the first sync stalled at file 106 of 545 for hours).
import { expect, test } from "bun:test";
import { answered, singleFlight, withTimeout } from "../src/phone/single-flight";

test("a second call joins the one running; once it ends the next call starts anew", async () => {
  let starts = 0;
  let finish!: () => void;
  const run = singleFlight(() => (starts++, new Promise<void>((ok) => (finish = ok))), 1000);
  const a = run();
  const b = run();
  expect(starts).toBe(1);
  finish();
  await Promise.all([a, b]);
  void run();
  expect(starts).toBe(2);
});

test("a run older than its limit is let go: the next call starts a fresh one", async () => {
  let starts = 0;
  let now = 0;
  const run = singleFlight(() => (starts++, new Promise<void>(() => {})), 1000, () => now);
  void run();
  now = 500;
  void run();
  expect(starts).toBe(1);
  now = 1500;
  void run();
  expect(starts).toBe(2);
});

test("a call that never answers fails after its time, in words", async () => {
  await expect(withTimeout(new Promise(() => {}), 20, "Ore Cloud didn’t answer.")).rejects.toThrow("Ore Cloud didn’t answer.");
  expect(await withTimeout(Promise.resolve(3), 20, "x")).toBe(3);
});

test("a manual check waits for a fresh pass after the active sync", async () => {
  const finishing: (() => void)[] = [];
  const run = singleFlight(() => new Promise<void>((resolve) => finishing.push(resolve)), 1000);
  const first = run();
  const asked = run(true);
  const another = run(true);
  expect(finishing).toHaveLength(1);
  finishing[0]!();
  await first;
  await new Promise((ok) => setTimeout(ok, 0));
  expect(finishing).toHaveLength(2);
  finishing[1]!();
  await Promise.all([asked, another]);
  expect(finishing).toHaveLength(2);
});

test("a manual check never waits on a run that will not answer: it starts its own once that run is stale (F1271)", async () => {
  let starts = 0;
  const run = singleFlight(() => (starts++, new Promise<void>(() => {})), 30);
  void run();
  const asked = run(true);
  await new Promise((ok) => setTimeout(ok, 60));
  expect(starts).toBe(2);
  void asked;
});

test("time the app spent suspended never counts against an answer: only seconds awake do", async () => {
  const every = globalThis.setInterval;
  let tick = () => {};
  globalThis.setInterval = ((f: () => void) => ((tick = f), every(() => {}, 1e6))) as typeof setInterval;
  try {
    // Back after an hour away: iOS runs the timer once, and the answer comes just after it.
    const late = Promise.withResolvers<string>();
    const kept = answered(late.promise, 3, "no answer");
    tick();
    late.resolve("saved");
    expect(await kept).toBe("saved");
    const lost = answered(new Promise(() => {}), 3, "no answer");
    for (let i = 0; i < 3; i++) tick();
    await expect(lost).rejects.toThrow("no answer");
  } finally {
    globalThis.setInterval = every;
  }
});
