import { expect, test } from "bun:test";
import { glow, onPulse, pulse } from "../src/Lamp";
import { MOVES, advance, puppet, start } from "../src/mole-motion";
import { REST, drawing } from "../src/mole-shape";

// The lamp (D263) follows real work and goes dark when nothing runs.

test("lamp: a pulse lights it and it fades to nothing between pulses", () => {
  expect(glow("never")).toBe(0);
  pulse("voice", 1000);
  expect(glow("voice", 400, 1000)).toBe(1);
  expect(glow("voice", 400, 1200)).toBeCloseTo(0.5);
  expect(glow("voice", 400, 5000)).toBe(0);
  pulse("voice", 5000);
  expect(glow("voice", 400, 5000)).toBe(1);
});

test("lamp: the mole's lamp is lit only while he thinks, in motion and still", () => {
  expect(REST.glow).toBe(0);
  expect(MOVES.thinking.to?.glow).toBeGreaterThan(0);
  expect(MOVES.thinking.still.glow).toBeGreaterThan(0);
  for (const [mood, m] of Object.entries(MOVES)) if (mood !== "thinking") expect([mood, m.to?.glow ?? 0, m.still?.glow ?? 0]).toEqual([mood, 0, 0]);
  const s = puppet();
  start(s, "thinking");
  advance(s, 1500);
  expect(s.v.glow).toBeGreaterThan(0.3);
});

test("lamp: real words wake just the listening miner and brighten only his lens", () => {
  const s = puppet();
  start(s, "thinking");
  expect(advance(s, 5000)).toBe(false);
  const quiet = drawing(s.v);
  const off = onPulse("words", () => advance(s, 350, 1));
  pulse("listen");
  expect(drawing(s.v)).toEqual(quiet);
  pulse("words");
  const bright = drawing(s.v);
  expect(bright.lamp).toBeGreaterThan(quiet.lamp);
  expect(bright).toEqual({ ...quiet, lamp: bright.lamp });
  off();
  advance(s, 2000);
  pulse("words");
  expect(drawing(s.v)).toEqual(quiet);
});

test("lamp: the first words after resuming a still reply never restart the glance", () => {
  const s = puppet();
  start(s, "thinking", true);
  const held = drawing(s.v);
  advance(s, 1200, 1); // The second glance would be underway.
  const bright = drawing(s.v);
  expect(bright.lamp).toBeGreaterThan(held.lamp);
  expect(bright).toEqual({ ...held, lamp: bright.lamp });
  expect(advance(s, 2000)).toBe(false);
  expect(drawing(s.v)).toEqual(held);
});
