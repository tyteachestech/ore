import { expect, test } from "bun:test";
import { matchSpans } from "../src/match";
import { bySource } from "../src/Palette";

/** The letters Search marks in a name, as the name's own text: what `nameRank` matched it on. */
const marked = (name: string, query: string) => matchSpans(name, query).map(([a, b]) => name.slice(a, b));

test("Search marks the words that matched in a title, at a word's start first, once each (Obsidian's search)", () => {
  expect(marked("Artificial Intelligence - A Guide", "intel")).toEqual(["Intel"]);
  expect(marked("Artificial Intelligence - A Guide", "art guide")).toEqual(["Art", "Guide"]);
  // Inside a word only for three letters or more, as nameRank counts it.
  expect(marked("Teleprompters", "prompt")).toEqual(["prompt"]);
  expect(marked("Training", "ai")).toEqual([]);
  // An acronym marks the initials it spelled.
  expect(marked("Machine Learning", "ml")).toEqual(["M", "L"]);
  // Accents and case don't move the marks.
  expect(marked("Café Society", "cafe")).toEqual(["Café"]);
  expect(marked("Nothing here", "zzz")).toEqual([]);
  // An underscore joins a word for an acronym, as nameRank spells initials (code review).
  expect(marked("Deep_learning Methods", "dm")).toEqual(["D", "M"]);
  // Greek's final sigma folds apart letter by letter, and still marks (code review).
  expect(marked("ΔΡΟΜΟΣ", "δρομος")).toEqual(["ΔΡΟΜΟΣ"]);
  // Two words never take the same place: the second finds its own (code review).
  expect(marked("Artificial art", "art artificial")).toEqual(["Artificial", "art"]);
});

test("Search lists a source once for its matches in the text, in the order the first of each came, the rest under it (Obsidian's search)", () => {
  const hits = [
    { key: "a1", item: "a" },
    { key: "b1", item: "b" },
    { key: "a2", item: "a" },
    { key: "s1", skill: "s" },
    { key: "a3", item: "a" },
  ];
  expect(bySource(hits).map((g) => g.map((h) => h.key))).toEqual([["a1", "a2", "a3"], ["b1"], ["s1"]]);
});
