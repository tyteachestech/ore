import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { askAhead, askedAhead, dropAhead } from "../src/ahead";
import { ore } from "../src/ore";

const g = globalThis as { window?: unknown };
const window = g.window;
let calls: string[] = [], refuse = false;
beforeEach(() => {
  calls = [];
  refuse = false;
  g.window = { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    calls.push(args.join(" "));
    if (refuse) throw new Error("Library busy");
    return `read ${calls.length}`;
  } }, dispatchEvent() {}, addEventListener() {} };
});
afterEach(() => (setSystemTime(), dropAhead(), void (g.window = window)));

// F1837
test("a read asked ahead answers the same command once, while it is fresh", async () => {
  askAhead("due", "--review");
  expect(askedAhead("due", "--review", "--skill=ai")).toBeUndefined(); // another pick
  expect(await askedAhead<string>("due", "--review")).toBe("read 1");
  expect(askedAhead("due", "--review")).toBeUndefined();
  askAhead("due", "--review");
  setSystemTime(new Date(Date.now() + 61_000));
  expect(askedAhead("due", "--review")).toBeUndefined();
});

test("a read asked ahead is dropped by a change to Today, a failure, or a review that began without it", async () => {
  askAhead("due", "--review");
  await ore("card", "retire", "a");
  expect(askedAhead("due", "--review")).toBeUndefined();
  refuse = true;
  askAhead("due", "--review");
  await new Promise((r) => setTimeout(r, 0));
  expect(askedAhead("due", "--review")).toBeUndefined();
  refuse = false;
  askAhead("due", "--review");
  dropAhead();
  expect(askedAhead("due", "--review")).toBeUndefined();
});
