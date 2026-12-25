import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "getComputedStyle", "navigator"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
const kept = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

/** Counts the observers made and still connected. */
const live = new Set<FakeObserver>();
class FakeObserver {
  watched = new Set<Element>();
  constructor(private entries: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
    live.add(this);
  }
  near = (target: Element) => this.entries([{ isIntersecting: true, target }]);
  observe = (el: Element) => void this.watched.add(el);
  unobserve = (el: Element) => void this.watched.delete(el);
  disconnect = () => void live.delete(this);
}
(globalThis as Record<string, unknown>).IntersectionObserver = FakeObserver;

const { createRoot } = await import("react-dom/client");
const { flushSync } = await import("react-dom");
const { LongList, OnScreen, useLite } = await import("../src/Lite");
const { renderToStaticMarkup } = await import("react-dom/server");

// One observer per scrolling list: each time a list's container mounted again (a screen switch), its
// old observer stayed in a module map for good, holding the detached list.
test("a list's observer goes once its rows are gone", () => {
  for (let round = 0; round < 3; round++) {
    const list = document.createElement("div");
    list.style.overflowY = "auto";
    document.body.append(list);
    const root = createRoot(list);
    act(() => root.render(["a", "b"].map((id) => <div key={id} id={`row-${round}-${id}`}><OnScreen id={`row-${round}-${id}`}>{id}</OnScreen></div>)));
    expect(live.size).toBe(1);
    act(() => root.unmount());
    list.remove();
  }
  expect(live.size).toBe(0);
});

// F1685
test("a long scroll prepares nearby menus in batches in both directions, leaving distant rows light", () => {
  const list = document.createElement("div");
  list.style.overflowY = "auto";
  document.body.append(list);
  const root = createRoot(list);
  const Menu = () => <span>{useLite() ? "title" : "menu"}</span>;
  try {
    act(() => root.render(Array.from({ length: 80 }, (_, i) =>
      <div key={i} id={`item-${i}`}><OnScreen id={`item-${i}`}><Menu /></OnScreen></div>,
    )));
    const observer = [...live][0]!;
    act(() => observer.near(list.children[35]!));
    const ready = () => [...list.children].filter((row) => row.textContent === "menu");
    for (const i of [34, 35, 36]) expect(ready()).toContain(list.children[i]!);
    expect(ready().length).toBeLessThan(20);
    expect(observer.watched.size).toBe(80 - ready().length);
  } finally {
    act(() => root.unmount());
    list.remove();
  }
  expect(live.size).toBe(0);
});

// F931
test("a long list draws the rows on screen first, down to where he left it or the row he is on, then every row", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => <i key={i}>{i}</i>);
  const first = (list: React.ReactElement) => renderToStaticMarkup(list).split("<i>").length - 1;
  expect(first(<LongList>{rows(1900)}</LongList>)).toBeLessThan(60);
  expect(first(<LongList upTo={700}>{rows(1900)}</LongList>)).toBeGreaterThan(720);
  kept.set("ore.list-scroll", JSON.stringify({ toread: 30_000 }));
  // 30,000 px down is row 750 at the shortest.
  expect(first(<LongList place="toread">{rows(1900)}</LongList>)).toBeGreaterThan(770);
  kept.clear();
  expect(first(<LongList>{rows(12)}</LongList>)).toBe(12);

  const at = document.createElement("div");
  const root = createRoot(at);
  let drawn = 0;
  act(() => root.render(<LongList onDrawn={() => void (drawn = at.childElementCount)}>{rows(1900)}</LongList>));
  expect(at.childElementCount).toBe(1900);
  expect(drawn).toBe(1900); // told of the last rows too: a slide after a change measures them all (glide.ts)
  act(() => root.render(<LongList>{rows(1901)}</LongList>));
  expect(at.lastElementChild!.textContent).toBe("1900");
  act(() => root.unmount());
  // He types to a row near the end, then moves the pointer: the row he is on stays the same one.
  const jumped = createRoot(at);
  let measured = 0;
  for (const upTo of [84, 85]) act(() => jumped.render(<LongList upTo={upTo} onDrawn={() => void measured++}>{rows(100)}</LongList>));
  expect(measured).toBe(1); // not again for each row he moves over
  const row = at.children[85];
  flushSync(() => jumped.render(<LongList>{rows(100)}</LongList>));
  expect(at.children[85]).toBe(row!);
  act(() => jumped.unmount());
});
