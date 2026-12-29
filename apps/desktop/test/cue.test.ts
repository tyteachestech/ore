import { describe, expect, test } from "bun:test";
import { cue, cueLevels, cueSource, CUE_LEVELS } from "../src/cue";

describe("a fading hint before No idea", () => {
  test("the first hint keeps each word's first letter and its length, nothing more", () => {
    expect(cue("Spacing beats cramming", 1)).toBe("S______ b____ c_______");
  });

  test("the second hint gives the first half of the words whole", () => {
    expect(cue("Spacing beats cramming for long retention", 2)).toBe("Spacing beats cramming f__ l___ r________");
  });

  test("punctuation, numbers and markdown marks stay as they are, so the shape reads", () => {
    expect(cue("**Lower** retention, in 2 days.", 1)).toBe("L____ r________, i_ 2 d___.");
  });

  test("a one-word answer still hides most of itself on the first hint and shows half on the second", () => {
    expect(cue("Retrievability", 1)).toBe("R_____________");
    expect(cue("Retrievability", 2)).toBe("Retriev_______");
  });

  test("an Explain exercise hints its first key point, a Fact its answer", () => {
    expect(cueSource({ kind: "prompt", answer: "Long model answer.", rubric: ["Retrieval strengthens memory", "Spacing"] })).toBe("Retrieval strengthens memory");
    expect(cueSource({ kind: "prompt", answer: "Only an answer.", rubric: [] })).toBe(""); // no key point: no hint
    expect(cueSource({ kind: "card", answer: "Hippocampus", rubric: [] })).toBe("Hippocampus");
  });

  test("a number is masked like a word, so a point that turns on one doesn't give it away", () => {
    expect(cue("1945", 1)).toBe("1___");
    expect(cue("Ended in 1945", 1)).toBe("E____ i_ 1___");
  });

  test("an underscore inside a word stays part of it, so snake_case keeps its length", () => {
    expect(cue("use snake_case names", 1)).toBe("u__ s_________ n____");
  });

  test("a hint that would spell the answer out whole is not offered", () => {
    expect(cueLevels("Spacing beats cramming")).toBe(2);
    expect(cueLevels("7")).toBe(0); // its first letter is all of it
    expect(cueLevels("Vitamin C")).toBe(1); // the second would read "Vitamin C"
    expect(cueLevels("World War 2")).toBe(1);
    expect(cueLevels("x_")).toBe(0); // an underscore of its own hides nothing
    expect(cueLevels("")).toBe(0);
  });

  // Rehearsal, book M29: its TeX was masked letter by letter ("$(x + 1) \\c___ 2_$").
  test("a formula is hidden or shown whole, never its TeX with holes", () => {
    const point = "Start with the bottom times the top: $(x + 1) \\cdot 2x$";
    expect(cue(point, 1)).toBe("S____ w___ t__ b_____ t____ t__ t__: ____");
    expect(cue(point, 2)).toBe("Start with the bottom t____ t__ t__: ____");
    expect(cue("$x^2$ over the bottom squared", 2)).toBe("\u0002x^2\u0003 over the b_____ s______");
    expect(cue("It is \\(2x\\) here", 1)).toBe("I_ i_ ____ h___");
    expect(cue("$5 and $10", 1)).toBe("$5 a__ $1_");
    expect(cueLevels("$nx^{n-1}$")).toBe(0); // hidden whole, it says nothing
  });

  test("there are two hints, then No idea", () => expect(CUE_LEVELS).toBe(2));
});
