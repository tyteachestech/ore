import { expect, test } from "bun:test";
import { appendNoteText } from "../src/notes.ts";
import { noteParts, partHeads, partText, proseLines } from "../src/note-parts.ts";

// F2183: a `# comment` in a code block was counted as a heading, so Contents' picks landed one heading off.
test("a note's part headings leave out lines in code blocks and closing #s", () => {
  const note = "# Learning\n\n```sh\n# not a heading\n```\n\n## Spacing ##\n\n#### Too deep\n\n### Why\n";
  expect(partHeads(proseLines(note)).map((h) => [h.depth, h.heading])).toEqual([[1, "Learning"], [2, "Spacing"], [3, "Why"]]);
});

// A part's lines are the ideas he wrote, to recall in words: the editor's toggle tags and callout marker are how the
// file stores a block, not lines of his (the compare listed "</details>" as a line he left out, and on the iPhone he
// tapped it).
test("a part's lines leave out the toggle and callout markup the editor writes, keeping their words", () => {
  const note = [
    "## Spacing",
    "",
    "<details><summary>Why it works</summary>",
    "",
    "Forgetting makes the next recall stronger.",
    "",
    "</details>",
    "",
    "<details><summary><h3>Toggle heading</h3></summary>",
    "",
    "- Space the reviews",
    "",
    "</details>",
    "",
    "> [!note]",
    "> Short gaps first.",
    "",
    "![](images/curve.png)",
    "",
    "![The forgetting curve](images/curve2.png)",
    "![Diagram](diagrams/map.excalidraw)", // the name Ore gives every drawing, not a line of his (month 5, historian M18)
    "",
  ].join("\n");
  expect(noteParts(note)[0]!.lines).toEqual([
    "Why it works",
    "Forgetting makes the next recall stronger.",
    "Toggle heading",
    "Space the reviews",
    "Short gaps first.",
    "The forgetting curve",
  ]);
});

test("a part's lines hold a link's words, not its address", () => {
  const note = "## After the talk\n\n- Slides: [Why our deploys got boring](ore:item/01N4G9NQXF0RF0QNR0EJBAV8GM)\n- [Pauses](https://en.wikipedia.org/wiki/Pause_(speech)) work; `on[0](e)` is code\n";
  expect(noteParts(note)[0]!.lines).toEqual(["Slides: Why our deploys got boring", "Pauses work; `on[0](e)` is code"]);
  // Two links of the same words stay two lines he can tell apart, and mark one of.
  expect(noteParts("## Talks\n\n- [Demo](https://youtu.be/a1)\n- [Demo](https://youtu.be/b2)\n")[0]!.lines).toEqual(["[Demo](https://youtu.be/a1)", "[Demo](https://youtu.be/b2)"]);
});

test("a dig kept in the note is no part to recall: its heading is a date, and it was a recall itself (month rehearsal)", () => {
  const note = "# Memory\n\nFour things at once.\n\n## Dig, 2027-01-16\n\nDoolittle on working memory.\n\n### Dweck\n\nNot yet.\n\n## Goal try, 2026-11-02\n\nAn old one.\n\n## Digging in\n\nMine.";
  expect(noteParts(note).map((p) => [p.heading, p.lines])).toEqual([
    ["Memory", ["Four things at once.", "Mine."]],
    ["Dig, 2027-01-16", []],
    ["Dweck", []],
    ["Goal try, 2026-11-02", []],
    ["Digging in", ["Mine."]],
  ]);
});

// Month rehearsal: a paragraph was one line, so "Nothing central left out" was said of one with half its ideas missing.
test("a paragraph is its sentences, each a line he can have left out", () => {
  const said = "Separate what someone saw from what they concluded. **A word that shifts breaks it.** Dr. Hume, e.g. Book 1, weighs it (see p. 4). Is it likely? I don't know, etc. and so on.";
  expect(noteParts(`## Clear thinking\n\n${said}\n\n| Term. | Use. |\n`)[0]!.lines).toEqual([
    "Separate what someone saw from what they concluded.",
    "**A word that shifts breaks it.**",
    "Dr. Hume, e.g. Book 1, weighs it (see p. 4).",
    "Is it likely?",
    "I don't know, etc. and so on.",
    "| Term. | Use. |",
  ]);
  expect(noteParts("## Clear thinking\n\nIt was cold. Было холодно. 寒かった。\n")[0]!.lines).toEqual(["It was cold.", "Было холодно.", "寒かった。"]);
});

test("a comment with several sentences stays out of the lines to recall", () => {
  expect(noteParts("## My topic\n\n<!-- First thought. Second thought. -->\n\nAn idea.")[0]!.lines).toEqual(["An idea."]);
  // Over several lines too: a heading inside is no part, and a recall still lands under the part it was for.
  const note = "## My topic\n\n<!-- First thought.\nSecond thought.\n\n## Hidden\n-->\n\nAn idea.\n\n- <!-- Not this.\n  Nor this. -->\n\n## Next\n\nMore.";
  expect(noteParts(note).map((p) => [p.heading, p.lines])).toEqual([["My topic", ["An idea."]], ["Next", ["More."]]]);
  expect(appendNoteText(note, "Recalled.", "Next", undefined, 1)).toBe(`${note}\n\nRecalled.`);
  // A comment's marks in code are code.
  expect(noteParts("## Web\n\n```\n<!--\n```\n\nOne.\n\n## Arrows\n\nA --> B.").map((p) => p.heading)).toEqual(["Web", "Arrows"]);
});

test("a paragraph without spaces between Japanese sentences has one idea per sentence", () => {
  expect(noteParts("## Weather\n\n寒かった。雪が降った。（見えた？）晴れた！")[0]!.lines).toEqual(["寒かった。", "雪が降った。", "（見えた？）", "晴れた！"]);
  // What someone said, and who said it, is one idea.
  expect(noteParts("## Weather\n\n「行こう。」と彼は言った。“走吧。”他说。「見えた？」 晴れた！")[0]!.lines).toEqual(["「行こう。」と彼は言った。", "“走吧。”他说。", "「見えた？」", "晴れた！"]);
  expect(noteParts("## Phones\n\n寒い。 iPhoneは高い。")[0]!.lines).toEqual(["寒い。", "iPhoneは高い。"]);
});

test("a part is copied as he wrote it, its code and the parts under it with it, up to the next of its level", () => {
  const note = "# Learning\n\n## Spacing\n\nSpace it.\n\n```sh\n# not a heading\n```\n\n### Why\n\nHard is good.\n\n## Testing\n\nRecall.\n";
  const at = noteParts(note).findIndex((p) => p.heading === "Spacing");
  expect(partText(note, at)).toBe("## Spacing\n\nSpace it.\n\n```sh\n# not a heading\n```\n\n### Why\n\nHard is good.");
  expect(partText(note, 99)).toBe("");
});
