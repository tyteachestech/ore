import { expect, test } from "bun:test";
import { audit } from "../corpus/audit";
import { words } from "../corpus/original";

const rules = (body: string) => audit({ type: "epub" }, body).map((f) => f.rule);

test("the corpus audit flags a chapter's number and title split into two headings, and labels set as headings (#614)", () => {
  const split = "# 1\n\n# The Ferry Puzzle\n\nText.\n\n# 2\n\n## The Raft\n\nText.\n";
  expect(rules(split)).toContain("heading-split-in-two");
  const labels = "# One\n\n## Original story:\n\nA.\n\n## Source:\n\nB.\n\n## Note:\n\nC.\n";
  expect(rules(labels)).toContain("heading-is-a-label");
  const fine = "# 1. The Ferry Puzzle\n\nText.\n\n# 2. The Raft\n\nText.\n";
  expect(rules(fine)).not.toContain("heading-split-in-two");
  expect(rules(fine)).not.toContain("heading-is-a-label");
});

// Hindi joins a vowel sign or a virama to its letter as a combining mark: split there, स्मृति was three words.
test("the corpus counts a word written with combining marks as one word (Hindi, Arabic with its vowel marks)", () => {
  expect(words("स्मृति मस्तिष्क की क्षमता है")).toEqual(["स्मृति", "मस्तिष्क", "की", "क्षमता", "है"]);
  expect(words("كِتَاب جديد")).toHaveLength(2);
});
