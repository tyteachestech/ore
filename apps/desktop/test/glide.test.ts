import { expect, test } from "bun:test";
import { Glob } from "bun";
import { cssMs, easeStep, glidePlan } from "../src/glide";

// D284: a source that leaves closes its gap; one that comes back opens one. Nothing else slides.
const m = (o: Record<string, number>) => new Map(Object.entries(o));

test("a row that leaves: the rows below move up by its height", () => {
  expect(glidePlan(m({ a: 0, b: 72, c: 144 }), m({ a: 0, c: 72 }))).toEqual({ moved: [["c", 72]], added: [], removed: 1 });
});

test("a row that leaves a list scrolled to its end: the shorter list is pulled down, so the rows above come down and the ones below stand still (F2441)", () => {
  expect(glidePlan(m({ a: 0, b: 72, c: 144 }), m({ a: 0, c: 72 }), 72)).toEqual({ moved: [["a", -72]], added: [], removed: 1 });
  // Near the end, only part of it is pulled.
  expect(glidePlan(m({ a: 0, b: 72, c: 144 }), m({ a: 0, c: 72 }), 30)!.moved).toEqual([["a", -30], ["c", 42]]);
});

test("a row that comes back with Undo arrives, the rows below move down", () => {
  expect(glidePlan(m({ a: 0, c: 72 }), m({ a: 0, b: 72, c: 144 }))).toEqual({ moved: [["c", -72]], added: ["b"], removed: 0 });
});

test("a refilter (rows both leave and arrive), a big change or no change slides nothing", () => {
  expect(glidePlan(m({ a: 0, b: 72 }), m({ a: 0, c: 72 }))).toBeNull();
  expect(glidePlan(m({ a: 0, b: 72 }), m({ a: 0, b: 72 }))).toBeNull();
  const many = m(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`r${i}`, i * 72])));
  expect(glidePlan(many, m({ r0: 0 }))).toBeNull();
});

test("the glide's speeds and curve come from the motion tokens, and search results never rise", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const glide = readFileSync(new URL("../src/glide.ts", import.meta.url), "utf8");
  expect(glide).toContain('motionMs("--t-4", 300)');
  expect(glide).not.toMatch(/cubic-bezier\(/);
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  expect(app).toContain("useGlide(listRef, lines, `${listView}|${openId}|${q ? byText.length : \"\"}`)");
});

test("a motion token reads the same however the build writes it: 300ms and .3s (F2413)", () => {
  // The release build's CSS minifier writes 300ms as .3s; read as 0.3 ms, every move timed in code was over at once.
  expect(["300ms", " 300ms", ".3s", "0.3s", "16ms", ""].map(cssMs)).toEqual([300, 300, 300, 300, 16, NaN]);
});

test("a motion token's time is only read through motionMs or cssMs", async () => {
  const src = `${import.meta.dir}/../src`;
  const own: string[] = [];
  for await (const f of new Glob("**/*.{ts,tsx}").scan(src)) if (/parse(?:Float|Int)\((?:css|token|\w+\.getPropertyValue|getComputedStyle\([^)]*\)\.getPropertyValue)\(/.test(await Bun.file(`${src}/${f}`).text())) own.push(f);
  expect(own).toEqual([]);
});

test("what eases a little each frame keeps its pace at 120 frames a second", () => {
  const after = (fps: number) => {
    let left = 1;
    for (let i = 0; i < fps / 10; i++) left -= left * easeStep(0.16, 1000 / fps);
    return left;
  };
  expect(easeStep(0.16, 1000 / 60)).toBeCloseTo(0.16, 6);
  expect(after(120)).toBeCloseTo(after(60), 6);
});
