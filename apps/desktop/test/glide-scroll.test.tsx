import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act, createRef } from "react";

const was = new Map<string, unknown>();
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "getComputedStyle", "navigator", "MutationObserver", "addEventListener", "removeEventListener"] as const) {
  was.set(k, (globalThis as Record<string, unknown>)[k]);
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
for (const [k, v] of [["matchMedia", () => ({ matches: false })], ["IS_REACT_ACT_ENVIRONMENT", true]] as const) {
  was.set(k, (globalThis as Record<string, unknown>)[k]);
  (globalThis as Record<string, unknown>)[k] = v;
}
afterAll(() => was.forEach((v, k) => void ((globalThis as Record<string, unknown>)[k] = v)));

const { createRoot } = await import("react-dom/client");
const { useGlide } = await import("../src/glide");

/** A page that scrolls around a list that may scroll itself, 72 px rows, in a window 300 px high. */
function setUp(scrolls: "page" | "list") {
  const list = createRef<HTMLDivElement>();
  const Page = ({ rows, open }: { rows: string[]; open?: string }) => {
    useGlide(list, rows, `toread|${open ?? null}|`);
    const own = (it: "page" | "list") => ({ overflowY: it === scrolls ? "auto" : "visible" }) as const;
    return <div className="page" style={own("page")}><div className="skill-col" style={{ overflowY: "visible" }}>
      {!open && <div className="list" ref={list} style={own("list")}>{rows.map((r) => <div key={r} id={`row-${r}`} />)}</div>}
    </div></div>;
  };
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const moved: string[] = [];
  const box = () => at.querySelector<HTMLElement>(`.${scrolls}`)!;
  // happy-dom's windows share this prototype, so what is laid over it here is taken off in `done`: end-screen sounds in another file went by this `animate`.
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const over = ["offsetTop", "getBoundingClientRect", "animate"], had = over.map((k) => Object.getOwnPropertyDescriptor(proto, k));
  Object.defineProperty(proto, "offsetTop", { configurable: true, get(this: HTMLElement) { return [...(this.parentElement?.children ?? [])].indexOf(this) * 72; } });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const top = this.id.startsWith("row-") ? this.offsetTop - box().scrollTop : 0;
    return { top, bottom: this.id.startsWith("row-") ? top + 72 : 300 } as DOMRect;
  };
  proto.animate = function (this: HTMLElement, frames: { transform: string }[]) { moved.push(`${this.id} ${frames[0]!.transform}`); return {}; };
  return {
    moved, box,
    draw: (rows: string[], open?: string) => act(() => root.render(<Page rows={rows} open={open} />)),
    scrollTo: (top: number) => { box().scrollTop = top; box().dispatchEvent(new (w as unknown as typeof globalThis).Event("scroll")); },
    done: () => { act(() => root.unmount()); at.remove(); over.forEach((k, i) => had[i] ? Object.defineProperty(proto, k, had[i]) : delete proto[k]); },
  };
}

test("a source archived while it is open: back on the list, no row slides (F2481)", () => {
  const t = setUp("list");
  t.draw(["a", "b", "c", "d"]);
  t.scrollTo(120);
  t.draw(["a", "b", "c", "d"], "b");
  t.draw(["a", "c", "d"], "b");
  t.draw(["a", "c", "d"]);
  expect(t.moved).toEqual([]);
  // And the next one that leaves the list still closes its gap.
  t.draw(["a", "d"]);
  expect(t.moved).toEqual(["row-d translateY(72px)"]);
  t.done();
});

test("a skill page, whose page scrolls and not the list: a source leaving near its end leaves the rows under it still (F2482)", () => {
  const t = setUp("page");
  t.draw(["a", "b", "c"]);
  t.scrollTo(72);
  // The page is 72 px shorter, so the browser brings it up as the row goes, before it tells of a scroll.
  const c = document.getElementById("row-b")!;
  const remove = c.parentElement!.removeChild.bind(c.parentElement);
  c.parentElement!.removeChild = ((n: Node) => { t.box().scrollTop = 0; return remove(n); }) as typeof remove;
  t.draw(["a", "c"]);
  expect(t.moved).toEqual(["row-a translateY(-72px)"]);
  t.done();
});
