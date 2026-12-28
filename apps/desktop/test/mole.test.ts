import { expect, test } from "bun:test";
import { HOVER, MOVES, advance, hoverMove, puppet, start } from "../src/mole-motion";
import { REST, drawing } from "../src/mole-shape";

const moods = Object.keys(MOVES) as (keyof typeof MOVES)[];
const interval = 1000 / 60;

test("Ore-Mole.gif: a crooked brim, open eyes, curled whiskers and the lens out at rest", () => {
  const face = drawing(REST);
  expect(face.cap).toBe("translate(48.83 43.01)rotate(-10.34)scale(1 1)");
  expect(face.face).toBe("translate(54.61 54.2)rotate(-8.24)scale(1 1)");
  expect(face.left).toBe(face.right);
  expect(face.left).toStartWith("M0 -8.12");
  expect(face.moustache).toContain("22 9.2");
  expect(face.lamp).toBe(0);
});

test("all expressions are distinct and whole, one-shots return exactly to rest, held poses stop requesting frames", () => {
  const stills = new Set<string>(), idle = drawing(REST);
  for (const mood of moods) {
    const s = puppet();
    start(s, mood, true);
    stills.add(JSON.stringify(drawing(s.v)));
    const live = puppet();
    start(live, mood);
    let changed = false, moving = true;
    for (let t = 0; moving && t < 6000; t += interval) {
      moving = advance(live, interval);
      const a = drawing(live.v);
      if (!changed && JSON.stringify(a) !== JSON.stringify(idle)) changed = true;
      expect(Object.values(a).join(" ")).not.toMatch(/NaN|undefined|Infinity/);
      expect(a.head).toContain("50 94");
      if (mood !== "thinking") expect(a.lamp).toBe(0);
    }
    expect([mood, moving, changed]).toEqual([mood, false, true]);
    if (mood === "thinking" || mood === "lookdown") {
      expect(live.mood).toBe(mood);
      expect(live.v.up).toBeLessThan(0);
    } else {
      expect(live.mood).toBe("idle");
      expect(drawing(live.v)).toEqual(idle);
    }
  }
  expect(stills.size).toBe(26);
});

test("the helmet follows the eyes, the reply lifts both whiskers and the hat tip winks with one eye", () => {
  const s = puppet();
  start(s, "thinking");
  advance(s, 175);
  expect(s.v.look).toBeLessThan(s.v.turn);
  advance(s, 2800);
  expect(s.v.up).toBeLessThan(0);
  start(s, "happy");
  advance(s, 310);
  expect(s.v.smile).toBeGreaterThan(0.85);
  expect(s.v.puff).toBeGreaterThan(0.7);
  expect(drawing(s.v).left).toBe(drawing(s.v).right);
  start(s, "tip");
  advance(s, 475);
  expect(s.v.wink).toBeGreaterThan(0.9);
  expect(s.v.tip).toBeGreaterThan(0.9);
  expect(drawing(s.v).left).not.toBe(drawing(s.v).right);
});

test("interrupting a gesture preserves the pose and velocity, including the frame rate changing mid-turn", () => {
  const sample = (hz: number) => {
    const s = puppet();
    for (const mood of ["tip", "thinking", "surprised", "happy", "idle"] as const) {
      const before = { ...s.v }, velocity = { ...s.vel };
      start(s, mood);
      expect(s.v).toEqual(before);
      expect(s.vel).toEqual(velocity);
      for (let i = 0; i < hz / 2; i++) advance(s, 1000 / hz);
    }
    return drawing(s.v);
  };
  for (const hz of [30, 90, 120, 144]) expect(sample(hz)).toEqual(sample(60));
});

test("the pointer landing on him: any of twelve friendly moves, each one that ends, never the same twice running (D320)", () => {
  expect(new Set(HOVER).size).toBe(12);
  for (const m of HOVER) { expect(MOVES[m].end).toBeGreaterThan(0); expect(MOVES[m].end).toBeLessThanOrEqual(2000); }
  const seen = new Set<string>();
  for (const last of [null, ...HOVER]) for (let r = 0; r < 1; r += 1 / 97) {
    const m = hoverMove(last, r);
    expect(HOVER).toContain(m);
    expect(m).not.toBe(last);
    seen.add(m);
  }
  expect(seen.size).toBe(12);
});

test("F-new-mole-cadence: the glance moves every frame, even between 120 Hz ticks", () => {
  for (const hz of [90, 144, 165]) {
    const s = puppet();
    start(s, "thinking");
    let last = s.v.look;
    for (let i = 0; i < hz / 6; i++) {
      advance(s, 1000 / hz);
      expect(s.v.look).toBeLessThan(last);
      last = s.v.look;
    }
  }
});

test("the blink and hat tip land at the same time through uneven frames", () => {
  const sample = (frames: number[]) => {
    const s = puppet();
    start(s, "tip");
    for (const ms of frames) advance(s, ms);
    return drawing(s.v);
  };
  expect(sample([37, 45, 32, 14, 55, 30, 49])).toEqual(sample([262]));
});
