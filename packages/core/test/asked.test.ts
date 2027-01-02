import { expect, test } from "bun:test";
import { asked } from "../src/asked.ts";

test("a search reads quotes as words side by side and a dash as what to leave out", () => {
  expect(asked('learning "spaced repetition" -electrical')).toEqual({ text: "learning spaced repetition", phrases: ["spaced repetition"], not: ["electrical"] });
  expect(asked('memory -"long term"')).toEqual({ text: "memory", phrases: [], not: ["long term"] });
});

test("only words to leave out, a quote still open, a hyphen and an arrow are plain words", () => {
  for (const q of ["-electrical", '"spaced rep', "state-of-the-art", "a map (A -label-> B)"]) expect(asked(q)).toEqual({ text: q, phrases: [], not: [] });
});
