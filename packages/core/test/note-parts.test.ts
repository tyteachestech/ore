import { expect, test } from "bun:test";
import { partHeads, proseLines } from "../src/note-parts.ts";

// F-new-skill-contents-code: a `# comment` in a code block was counted as a heading, so Contents' picks landed one heading off.
test("a note's part headings leave out lines in code blocks and closing #s", () => {
  const note = "# Learning\n\n```sh\n# not a heading\n```\n\n## Spacing ##\n\n#### Too deep\n\n### Why\n";
  expect(partHeads(proseLines(note)).map((h) => [h.depth, h.heading])).toEqual([[1, "Learning"], [2, "Spacing"], [3, "Why"]]);
});
