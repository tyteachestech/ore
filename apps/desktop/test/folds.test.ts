import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

// keepFolds headless: the note's toggles as the editor draws them (`.toggle`, its `.toggle-summary`, `closed` when
// folded). These were journeys in e2e/journeys/notes.ts (F1170, real-use round 16; retired 2026-12-07); the journey
// "a toggle he closed is still closed after a reload" still runs the real editor and caret.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const had = new Map<string, unknown>();
for (const k of ["window", "document", "MutationObserver", "localStorage", "addEventListener"] as const) {
  had.set(k, g[k]);
  const v = (w as unknown as Record<string, unknown>)[k];
  g[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
// Put back what the files run after this one were given: bun runs every test file in one process.
afterAll(() => had.forEach((v, k) => (v === undefined ? delete g[k] : (g[k] = v))));
const { keepFolds } = await import("../src/editor/folds");

const toggle = (title: string, body: string) => {
  const t = document.createElement("div");
  t.className = "toggle";
  t.innerHTML = `<div class="toggle-summary">${title}</div><p>${body}</p>`;
  return t;
};
/** A note's editor as it opens: its toggles drawn, then keepFolds over them. */
const open = (place: string, ...ts: [string, string][]) => {
  const root = document.createElement("div");
  for (const [title, body] of ts) root.append(toggle(title, body));
  const stop = keepFolds(root as unknown as HTMLElement, place);
  const all = () => [...root.querySelectorAll(".toggle")] as unknown as HTMLElement[];
  const closed = () => all().map((t) => `${t.querySelector("p")!.textContent}:${t.classList.contains("closed") ? "closed" : "open"}`).join();
  return { root, stop, all, closed };
};
const settle = () => new Promise((r) => setTimeout(r, 0));

test("a toggle he closed is closed when the note opens again, and open once he opens it", async () => {
  const a = open("note:a", ["Why agents", "Plan first"]);
  a.all()[0]!.classList.add("closed");
  await settle();
  a.stop();
  const b = open("note:a", ["Why agents", "Plan first"]);
  expect(b.closed()).toBe("Plan first:closed");
  b.all()[0]!.classList.remove("closed");
  await settle();
  b.stop();
  expect(open("note:a", ["Why agents", "Plan first"]).closed()).toBe("Plan first:open");
});

test("of two toggles with one title, the one he closed is the closed one when the note opens again (F1170)", async () => {
  const a = open("note:two", ["Example", "Explain spacing"], ["Example", "Rebuild an agent"]);
  a.all()[1]!.classList.add("closed");
  await settle();
  a.stop();
  // What a relaunch reads: the second of its title, by name.
  const { flushKept } = await import("../src/util");
  await flushKept();
  expect(JSON.parse(localStorage.getItem("ore.note-folds")!).find(([k]: [string]) => k === "note:two")[1].v).toEqual(["Example\n1"]);
  expect(open("note:two", ["Example", "Explain spacing"], ["Example", "Rebuild an agent"]).closed()).toBe("Explain spacing:open,Rebuild an agent:closed");
});

test("a closed toggle moved below one with its title stays the closed one, and after the note opens again (real-use round 16)", async () => {
  const a = open("note:move", ["Before a meeting", "First body"], ["Before a meeting", "Second body"]);
  a.all()[0]!.classList.add("closed");
  await settle();
  // A move draws the blocks again as new elements, open, in their new order.
  for (const t of a.all()) t.remove();
  a.root.append(toggle("Before a meeting", "Second body"), toggle("Before a meeting", "First body"));
  await settle();
  expect(a.closed()).toBe("Second body:open,First body:closed");
  a.stop();
  expect(open("note:move", ["Before a meeting", "Second body"], ["Before a meeting", "First body"]).closed()).toBe("Second body:open,First body:closed");
});

test("folds are kept per note: closing one in a note leaves another note's toggle of that title open", async () => {
  const a = open("note:x", ["Same", "In x"]);
  a.all()[0]!.classList.add("closed");
  await settle();
  a.stop();
  expect(open("note:y", ["Same", "In y"]).closed()).toBe("In y:open");
});
