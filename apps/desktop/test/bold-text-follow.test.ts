import { afterEach, expect, jest, test } from "bun:test";
import { readFileSync } from "node:fs";
import { boldFontWeights } from "../src/phone/dynamic-type";

afterEach(() => void jest.useRealTimers()); // a failed check must not leave the clock stopped for the files after

// Codex verify 2026-11-20 (F409 failed): Ore ran one setting behind Bold Text, and a title never got heavier.

test("Bold Text turned on in the Settings app shows in Ore once it is back, not one return later", async () => {
  // Back from the Settings app, the first answer is still the old setting; iOS hands over the new one a moment later.
  let bold = false;
  const root = { style: new Map<string, string>() };
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible", documentElement: { dataset: {}, style: { setProperty: (k: string, v: string) => root.style.set(k, v) } } });
  const was = (globalThis as any).document;
  (globalThis as any).document = doc;
  const { followAppearance } = await import("../src/phone/appearance");
  // Only Bold Text answers here; the light/dark question is left unanswered.
  // What it leaves running is counted: its once-a-minute question outlived this test and fired inside a later
  // one's wait, 60 seconds on, failing that one with "error: undefined" (F886).
  // On a clock the test moves (it slept 2 s for the one-second second ask).
  jest.useFakeTimers();
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  const running = new Set<unknown>();
  const { setInterval: set, clearInterval: clear } = globalThis;
  globalThis.setInterval = ((...a: Parameters<typeof set>) => { const id = set(...a); running.add(id); return id; }) as typeof set;
  globalThis.clearInterval = ((id: Parameters<typeof clear>[0]) => { running.delete(id); clear(id); }) as typeof clear;
  let asked = 0;
  const stop = followAppearance((async (cmd: string) => (asked++, cmd === "bold_text" ? bold : Promise.reject())) as never, true);
  await settle();
  expect(root.style.get("--bold")).toBe("0");
  doc.dispatchEvent(new Event("visibilitychange")); // asked at once: still the old answer
  await settle();
  expect(root.style.get("--bold")).toBe("0");
  bold = true; // iOS's new setting arrives
  jest.advanceTimersByTime(1000);
  await settle();
  expect(root.style.get("--bold")).toBe("1");
  stop(); // stop leaves no timer or listener behind
  Object.assign(globalThis, { setInterval: set, clearInterval: clear });
  jest.useRealTimers();
  const before = asked;
  doc.dispatchEvent(new Event("visibilitychange"));
  (globalThis as any).document = was;
  expect({ timers: running.size, askedAfterStop: asked - before }).toEqual({ timers: 0, askedAfterStop: 0 });
});

test("on Auto the page follows a light/dark switch made with Ore open within two seconds (F410)", async () => {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible", documentElement: { dataset: {}, style: { setProperty() {} } } });
  const was = (globalThis as any).document;
  (globalThis as any).document = doc;
  try {
    const { followAppearance } = await import("../src/phone/appearance");
    jest.useFakeTimers();
    let asked = 0;
    const stop = followAppearance((async (cmd: string) => (cmd === "system_dark" && asked++, Promise.reject())) as never, true);
    jest.advanceTimersByTime(2000); // Control Center, or sunset: Ore never leaves the screen
    expect(asked).toBe(2);
    doc.visibilityState = "hidden";
    jest.advanceTimersByTime(20_000);
    expect(asked).toBe(2); // nothing to follow while it is out of sight
    stop();
  } finally {
    (globalThis as any).document = was;
  }
});

test("every Geist weight has a heavier face to step up to, so a bold title gets bolder too", () => {
  const faces = [...readFileSync(new URL("../src/retro.css", import.meta.url), "utf8").matchAll(/@font-face \{ font-family: "Geist"; src: url\("([^"]+)"\)[^}]*font-weight: (\d+)(?: (\d+))?;/g)].map((m) => ({ file: m[1], lo: Number(m[2]), hi: Number(m[3] ?? m[2]) }));
  const face = (w: number) => faces.find((f) => w >= f.lo && w <= f.hi)?.file;
  for (const w of [400, 500, 600, 700]) {
    const step = Number(boldFontWeights(`.a { font-weight: ${w} }`).match(/\* (\d+)\)/)![1]);
    expect({ w, bold: face(w + step) }).not.toEqual({ w, bold: face(w) });
  }
});
