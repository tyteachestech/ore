import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseFrontmatter } from "../src/frontmatter.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { findItem, ItemMetaSchema, setPrequestionAttempt, updateItemMeta } from "../src/items.ts";
import { appendNoteText, setRecall } from "../src/notes.ts";
import { tempLibrary } from "./helpers.ts";

async function setup() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Retrieval practice strengthens memory more than restudy." });
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, prequestions: [{ q: "Why does retrieval beat restudy?" }, { q: "When would restudy be enough?" }] }));
  return { lib, id: item.meta.id };
}

describe("prequestion attempts and free recall (D18)", () => {
  test("before/after and recall round-trip through doc.md; body and text_sha256 untouched", async () => {
    const { lib, id } = await setup();
    const before = findItem(lib, id);
    expect(await setPrequestionAttempt(lib, id, 1, { before: "no idea" })).toEqual({ item: id, n: 1, q: "Why does retrieval beat restudy?", before: "no idea" });
    expect(await setPrequestionAttempt(lib, id, 1, { after: " effortful recall strengthens the trace " })).toEqual({
      item: id, n: 1, q: "Why does retrieval beat restudy?", before: "no idea", after: "effortful recall strengthens the trace",
    });
    const r = await setRecall(lib, id, "Testing yourself works: it's \"effortful\"\nand durable: yes.");
    expect(Object.keys(r.recall)).toEqual(["text", "at"]);
    const after = findItem(lib, id);
    expect(after.body).toBe(before.body);
    expect(after.meta.text_sha256).toBe(before.meta.text_sha256);
    expect(after.meta.prequestions).toEqual([{ q: "Why does retrieval beat restudy?", before: "no idea", after: "effortful recall strengthens the trace" }, { q: "When would restudy be enough?" }]);
    expect(after.meta.recall).toEqual(r.recall);
    const raw = parseFrontmatter(readFileSync(after.docPath, "utf8"));
    expect(ItemMetaSchema.parse(raw.data)).toEqual(after.meta);
  });

  test("prequestion n out of range and flag validation", async () => {
    const { lib, id } = await setup();
    await expect(setPrequestionAttempt(lib, id, 0, { before: "x" })).rejects.toThrow(/out of range \(1-2\)/);
    await expect(setPrequestionAttempt(lib, id, 3, { before: "x" })).rejects.toThrow(/out of range/);
    await expect(setPrequestionAttempt(lib, id, 1, {})).rejects.toThrow(/exactly one of --before or --after/);
    await expect(setPrequestionAttempt(lib, id, 1, { before: "a", after: "b" })).rejects.toThrow(/exactly one/);
    await expect(setPrequestionAttempt(lib, id, 1, { after: "  " })).rejects.toThrow(/empty/);
    const { item: bare } = await addSnippet(lib, { text: "No enrichment yet." });
    await expect(setPrequestionAttempt(lib, bare.meta.id, 1, { before: "x" })).rejects.toThrow(/no prequestions/);
  });

  test("new recall text overwrites the old and clears its feedback", async () => {
    const { lib, id } = await setup();
    await setRecall(lib, id, "first");
    const ai = { vendor: "claude", model: "m", prompt_version: "recall-feedback@1" };
    await updateItemMeta(lib, id, (m) => ({ ...m, recall: { ...m.recall, feedback: { feedback: "ok", questions: [], missed: [], ai } } }));
    expect(findItem(lib, id).meta.recall?.feedback).toBeDefined();
    const r = await setRecall(lib, id, "second");
    expect(findItem(lib, id).meta.recall).toEqual({ text: "second", at: r.recall.at });
    await expect(setRecall(lib, id, " ")).rejects.toThrow(/empty/);
  });

  test("finishing again: a recall that grows the earlier one takes its place in the note; a new one goes beside it", async () => {
    const { lib, id } = await setup();
    await setRecall(lib, id, "FIRST recall text.");
    // The quiz opens holding his earlier recall; he adds to it.
    expect((await setRecall(lib, id, "SECOND FIRST recall text.")).notes).toBe("## Recall\n\nSECOND FIRST recall text.");
    expect((await setRecall(lib, id, "SECOND FIRST recall text. And more.")).notes).toBe("## Recall\n\nSECOND FIRST recall text. And more.");
    // The same recall saved again changes nothing; one written afresh keeps the earlier one too.
    expect((await setRecall(lib, id, "SECOND FIRST recall text. And more.")).notes).toBe("## Recall\n\nSECOND FIRST recall text. And more.");
    expect((await setRecall(lib, id, "Something else entirely.")).notes).toBe("## Recall\n\nSECOND FIRST recall text. And more.\n\nSomething else entirely.");
  });

  test("a recall that grows the earlier one replaces it only under its own heading, never his other sections", () => {
    const both = "## Recall\n\nFIRST.\n\n## Ideas\n\nFIRST.\n";
    expect(appendNoteText(both, "FIRST. More.", "Recall", "FIRST.")).toBe("## Recall\n\nFIRST. More.\n\n## Ideas\n\nFIRST.\n");
    // Copied into another section only: that one stays, and the new recall goes under Recall.
    expect(appendNoteText("## Ideas\n\nFIRST.\n", "FIRST. More.", "Recall", "FIRST.")).toBe("## Ideas\n\nFIRST.\n\n## Recall\n\nFIRST. More.");
    expect(appendNoteText("FIRST.\n\n## Recall\n\nOther.", "FIRST. More.", "Recall", "FIRST.")).toBe("FIRST.\n\n## Recall\n\nOther.\n\nFIRST. More.");
  });

  test("a line for a note with no heading goes after what he has there, and before the first heading or a dig", () => {
    const add = (note: string) => appendNoteText(note, "- Mine.");
    expect(add("")).toBe("- Mine.");
    expect(add("In the moment: wait.\n\nBefore: sleep.\n")).toBe("In the moment: wait.\n\nBefore: sleep.\n\n- Mine.");
    expect(add("Lines.\n\n## Dig, 2029-10-17\n\nAll of it.")).toBe("Lines.\n\n- Mine.\n\n## Dig, 2029-10-17\n\nAll of it.");
    expect(add("```\n# code\n```")).toBe("```\n# code\n```\n\n- Mine.");
    // It is there already only as a line of its own, not as the start of a longer one.
    expect(add("- Mine. And more.")).toBe("- Mine. And more.\n\n- Mine.");
    expect(add("Lines.\n  - Mine.\nMore.")).toBe("Lines.\n  - Mine.\nMore.");
  });

  test("his wording of a recalled part goes at the end of that part, found by its place, whatever its level (D441)", () => {
    const note = "# Learning\n\nIntro.\n\n## Spacing\n\n### Examples\n\nGaps.\n\n## Mixing\n\n### Examples ##\n\nMix.\n";
    // The second "Examples" (part 4), its closing #s and all: never the first, never a new section.
    expect(appendNoteText(note, "Mine.", "Examples", undefined, 4)).toBe("# Learning\n\nIntro.\n\n## Spacing\n\n### Examples\n\nGaps.\n\n## Mixing\n\n### Examples ##\n\nMix.\n\nMine.");
    expect(appendNoteText(note, "Mine.", "Examples", undefined, 2)).toBe("# Learning\n\nIntro.\n\n## Spacing\n\n### Examples\n\nGaps.\n\nMine.\n\n## Mixing\n\n### Examples ##\n\nMix.\n");
    // A note changed since: refused, not written under another part.
    expect(() => appendNoteText(note, "Mine.", "Spacing", undefined, 2)).toThrow(/no longer "Spacing"/);
    // Every other append keeps its own `## ` section: a ### of that name is not it.
    expect(appendNoteText("## Ideas\n\nA.\n\n### Recall\n\nold", "New.", "Recall")).toBe("## Ideas\n\nA.\n\n### Recall\n\nold\n\n## Recall\n\nNew.");
  });
});

test("ore notes --append refuses a place with no heading to put it under, rather than writing somewhere else", async () => {
  const { lib, id } = await setup();
  const { itemCommands } = await import("../../cli/src/cmd-items.ts");
  const was = process.env.ORE_LIBRARY;
  process.env.ORE_LIBRARY = lib.root;
  try {
    await expect((async () => itemCommands.notes!.run([id], { append: "More", at: "1:Why" }))()).rejects.toThrow("--at goes with --heading");
  } finally {
    if (was === undefined) delete process.env.ORE_LIBRARY; else process.env.ORE_LIBRARY = was;
  }
});
