import { afterAll, expect, jest, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { Mole, MOVES, type Mood } from "../src/Mole";
const w = new Window();
const g = globalThis as Record<string, unknown>;
const saved = new Map<string, unknown>();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "navigator", "matchMedia", "IS_REACT_ACT_ENVIRONMENT", "requestAnimationFrame", "cancelAnimationFrame"]) saved.set(k, g[k]);
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "navigator"]) g[k] = (w as unknown as Record<string, unknown>)[k];
const reduced = Object.assign(new w.EventTarget(), { matches: true });
g.matchMedia = (q: string) => q.includes("reduced-motion") ? reduced : { matches: true, addEventListener() {}, removeEventListener() {} };
g.IS_REACT_ACT_ENVIRONMENT = true;
const frames = new Map<number, FrameRequestCallback>();
let frame = 0;
g.requestAnimationFrame = (cb: FrameRequestCallback) => (frames.set(++frame, cb), frame);
g.cancelAnimationFrame = (id: number) => frames.delete(id);
function flushFrame(now: number) {
  const current = [...frames.values()];
  frames.clear();
  for (const cb of current) cb(now);
  return current.length;
}
const { createRoot } = await import("react-dom/client");
afterAll(() => { for (const [k, v] of saved) if (v === undefined) delete g[k]; else g[k] = v; });

test("at rest the live miner blinks and glances aside while the old replies stay still", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  const original = w.setTimeout;
  jest.useFakeTimers();
  Object.assign(w, { setTimeout });
  try {
    await act(async () => root.render(<><Mole playful /><Mole bare size={22} /></>));
    const eyes = [...body.querySelectorAll('[data-part="left"]')], faces = [...body.querySelectorAll('[data-part="look"]')];
    const samples = [...eyes, ...faces].map(() => new Set<string | null>());
    const t = performance.now();
    for (let ms = 16; ms <= 36000; ms += 16) {
      jest.advanceTimersByTime(16);
      if (flushFrame(t + ms)) [...eyes, ...faces].forEach((el, i) => samples[i]!.add(el.getAttribute(i < 2 ? "d" : "transform")));
    }
    expect(samples.map((poses) => poses.size > 1)).toEqual([true, false, true, false]);
  } finally {
    await act(async () => root.unmount());
    jest.advanceTimersByTime(10000);
    Object.assign(w, { setTimeout: original });
    jest.useRealTimers();
    reduced.matches = true;
    body.remove();
  }
  expect(frames.size).toBe(0);
});

test("turning on Reduce Motion mid-reply stops the miner immediately and keeps his lamp lit", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  try {
    await act(async () => root.render(<Mole mood="thinking" />));
    expect(frames.size).toBe(1);
    // In Chromium a pending frame can consume the changed query by reading .matches
    // before its listener runs. Deliver the frame first, then any outstanding change.
    let read = false;
    Object.defineProperty(reduced, "matches", { configurable: true, get() { read = true; return true; } });
    const [next] = frames.values();
    frames.clear();
    next!(performance.now() + 16);
    if (!read) reduced.dispatchEvent(new w.Event("change"));
    expect(frames.size).toBe(0);
    expect(Number(body.querySelector("circle")?.getAttribute("r"))).toBeGreaterThan(0);
    await act(async () => root.render(<Mole mood="idle" />));
    expect(Number(body.querySelector("circle")?.getAttribute("r"))).toBe(0);
  } finally {
    Object.defineProperty(reduced, "matches", { configurable: true, writable: true, value: true });
    await act(async () => root.unmount());
    body.remove();
  }
  expect(frames.size).toBe(0);
});

test("hiding the window ends a greeting, and coming back never replays it", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  const hidden = (value: boolean) => {
    Object.defineProperty(w.document, "hidden", { configurable: true, value });
    w.document.dispatchEvent(new w.Event("visibilitychange"));
  };
  try {
    await act(async () => root.render(<Mole playful />));
    const miner = body.querySelector("svg")!;
    miner.dispatchEvent(new w.MouseEvent("click", { bubbles: true }) as unknown as Event);
    expect(miner.getAttribute("data-mood")).toBe("chuckle");
    hidden(true);
    expect(frames.size).toBe(0);
    hidden(false);
    expect(miner.getAttribute("data-mood")).toBe("idle");
    expect(frames.size).toBe(0);
  } finally {
    Reflect.deleteProperty(w.document, "hidden");
    reduced.matches = true;
    await act(async () => root.unmount());
    body.remove();
  }
});

test("a nearby mouse catches his eye, a wave earns a hat tip, and a reply takes priority", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  let now = performance.now();
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += 16) {
      now += 16;
      flushFrame(now);
    }
  };
  try {
    await act(async () => root.render(<Mole playful />));
    const miner = body.querySelector("svg")!;
    miner.getBoundingClientRect = () => new w.DOMRect(180, 180, 40, 40);
    const face = () => miner.querySelector('[data-part="look"]')!.getAttribute("transform");
    const rest = face();
    const point = (x: number, pointerType = "mouse", buttons = 0) => {
      w.document.dispatchEvent(new w.PointerEvent("pointermove", { bubbles: true, pointerType, buttons, clientX: x, clientY: 144 }));
      run(110);
    };
    try {
      point(5); point(145, "touch"); point(145, "mouse", 1);
      expect(face()).toBe(rest);
      point(145);
      const left = face();
      expect(left).not.toBe(rest);
      run(520); // He has time to look over before the first stroke of the wave.
      point(236);
      expect(face()).not.toBe(left);
      point(145);
      expect(miner.getAttribute("data-mood")).toBe("idle");
      point(236);
      expect(miner.getAttribute("data-mood")).toBe("tip");
      await act(async () => root.render(<Mole playful mood="thinking" />));
      point(145); point(236); point(145); point(236);
      expect(miner.getAttribute("data-mood")).toBe("thinking");
      run(5000);
      expect(frames.size).toBe(0);
    } finally { await act(async () => root.unmount()); }
  } finally { reduced.matches = true; body.remove(); }
  expect(frames.size).toBe(0);
});

test("the miner has two clear eyes and a moustache cut out of a single silhouette, even with two on screen", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  try {
    await act(async () => root.render(<><Mole /><Mole bare size={36} mood="thinking" /></>));
    const [button, tutor] = [...body.querySelectorAll("svg.mole")];
    const ids = new Set<string>();
    for (const face of [button!, tutor!]) {
      expect(face.getAttribute("aria-hidden")).toBe("true");
      const id = face.querySelector("mask")?.id;
      expect(id).toBeTruthy();
      ids.add(id!);
      expect(face.querySelector("[mask]")?.getAttribute("mask")).toBe(`url(#${id})`);
      expect(face.querySelectorAll("mask path")).toHaveLength(3);
    }
    expect(ids.size).toBe(2);
    expect(Number(button!.querySelector("circle")?.getAttribute("r"))).toBe(0);
    expect(Number(tutor!.querySelector("circle")?.getAttribute("r"))).toBeGreaterThan(6);
    // Same room as the old artwork so the field does not move. He sits at y=94 of the 100-unit drawing.
    expect(Number(tutor!.getAttribute("height"))).toBeCloseTo(36 * 18 / 22);
    const [, y, width, height] = tutor!.getAttribute("viewBox")!.split(" ").map(Number);
    expect(width).toBe(100);
    expect(y! + height!).toBeCloseTo(94);
  } finally { await act(async () => root.unmount()); body.remove(); }
});

test("D253/D261: every emotion draws the same paths from the smallest return note to the empty library", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  try {
    for (const mood of ["idle", ...Object.keys(MOVES)] as Mood[]) {
      let large: string[] | undefined;
      for (const size of [112, 96, 64, 48, 40, 36, 32, 24, 22]) {
        await act(async () => root.render(<Mole mood={mood} size={size} />));
        const svg = body.querySelector("svg")!;
        expect(Number(svg.getAttribute("width"))).toBe(size);
        expect(svg.getAttribute("data-mood")).toBe(mood);
        const paths = [...svg.querySelectorAll("path")].map((p) => `${p.getAttribute("class")}:${p.getAttribute("d")}`);
        expect(paths.length).toBeGreaterThan(0);
        expect(paths.every((p) => !p.includes("NaN"))).toBe(true);
        if (large) expect(paths).toEqual(large); else large = paths;
      }
    }
  } finally { await act(async () => root.unmount()); body.remove(); }
});

test("a deliberate tickle of the moustache earns a chuckle, separate from the hat wave", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  let now = performance.now();
  try {
    await act(async () => root.render(<Mole bare playful />));
    const miner = body.querySelector("svg")!;
    miner.getBoundingClientRect = () => new w.DOMRect(180, 180, 40, 33);
    const move = (x: number, y: number) => {
      w.document.dispatchEvent(new w.PointerEvent("pointermove", { pointerType: "mouse", clientX: x, clientY: y }));
      now += 80;
      flushFrame(now);
    };
    move(145, 145); move(235, 145); move(145, 145);
    move(208, 204); move(192, 204); move(208, 204);
    expect(miner.getAttribute("data-mood")).toBe("idle");
    move(192, 204);
    expect(miner.getAttribute("data-mood")).toBe("chuckle");
  } finally {
    await act(async () => root.unmount());
    reduced.matches = true;
    body.remove();
  }
});

test("Whiskers greets a resting pointer, never a passing pointer or a click", async () => {
  const body = document.createElement("div"); document.body.append(body);
  const root = createRoot(body);
  reduced.matches = false;
  jest.useFakeTimers();
  try {
    await act(async () => root.render(<button><Mole playful /></button>));
    const btn = w.document.querySelector("button")!;
    const point = (type: string) => btn.dispatchEvent(new w.PointerEvent(type, { pointerType: "mouse", bubbles: true }));
    const mood = () => btn.querySelector("svg")!.getAttribute("data-mood");
    for (const cancel of ["pointerleave", "pointerdown", "scroll"]) {
      point("pointerenter");
      jest.advanceTimersByTime(80);
      point(cancel);
      jest.advanceTimersByTime(500);
      expect(mood()).toBe("idle");
    }
    point("pointerenter");
    jest.advanceTimersByTime(500);
    expect(mood()).not.toBe("idle");
  } finally {
    await act(async () => root.unmount());
    jest.useRealTimers();
    reduced.matches = true;
    body.remove();
  }
});
