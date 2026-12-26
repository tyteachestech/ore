import { expect, test } from "bun:test";
import { mkdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { sourceExcerpt } from "../src/excerpt.ts";
import { createItem, setItemArchived } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

test("the first passage skips section titles, media and page markers, even without a blank line", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, {
    type: "markdown", title: "Practice",
    body: "# Practice\n<!-- page 1 -->\n\n![Cover](cover.png)\n\n## Getting started\nTry [recall](https://example.com/) **first**.\n\nMore.",
  });
  expect(sourceExcerpt(lib, relative(lib.root, item.docPath))).toEqual({ id: item.meta.id, text: "Try recall first." });
});

test("the first passage keeps comments and operators across blank lines in fenced code", async () => {
  const lib = await tempLibrary();
  for (const fence of ["```", "~~~~"]) {
    const item = await createItem(lib, {
      type: "markdown", title: "Products",
      body: `# Products\n${fence}python\n# Compare input\n\nx*y\n${fence}\nNext paragraph.`,
    });
    expect(sourceExcerpt(lib, relative(lib.root, item.docPath))?.text).toBe("# Compare input x*y");
  }
  const quoted = await createItem(lib, { type: "markdown", title: "Example", body: "> ~~~md\n> > ~~~\n> # comment\n> ~~~\nNext" });
  expect(sourceExcerpt(lib, relative(lib.root, quoted.docPath))?.text).toBe("> ~~~ # comment");
});

test("a fence cut off by the opening limit still protects its code", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, {
    type: "markdown", title: "Generics",
    body: "````java\n  # Input types\n```\n \t\nList<String> names;\n" + "\n".repeat(8192) + "outside\n````",
  });
  expect(sourceExcerpt(lib, relative(lib.root, item.docPath))?.text).toBe("# Input types ``` List<String> names;");
});

test("a long book in a renamed folder needs no whole document or search index", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "epub", title: "Book", body: "A".repeat(359) + "📚".repeat(500_000) });
  const dir = join(dirname(item.dir), "My book");
  renameSync(item.dir, dir);
  const path = relative(lib.root, join(dir, "doc.md"));
  const probe = readProbe(lib, `
    const { sourceExcerpt } = await import(core + "excerpt.ts");
    active = true;
    const result = sourceExcerpt(lib, ${JSON.stringify(path)});
  `);
  expect(probe.reads).toEqual([]);
  expect(probe.result.text).toBe("A".repeat(359) + "📚…");
});

test("an unavailable, archived or out-of-library document has no preview", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "snippet", title: "Reminder", body: "Read me." });
  const path = relative(lib.root, item.docPath);
  expect(sourceExcerpt(lib, "items/2020/gone/doc.md")).toBeUndefined();
  expect(sourceExcerpt(lib, "../" + path)).toBeUndefined();
  expect(sourceExcerpt(lib, item.docPath)).toBeUndefined();
  const copy = join(dirname(item.dir), "linked");
  mkdirSync(copy);
  symlinkSync(item.docPath, join(copy, "doc.md"));
  expect(sourceExcerpt(lib, relative(lib.root, join(copy, "doc.md")))).toBeUndefined();
  await setItemArchived(lib, item.meta.id, true);
  expect(sourceExcerpt(lib, path)).toBeUndefined();
  writeFileSync(item.docPath, "---\nid: " + item.meta.id + "\nprivate: " + "x".repeat(64_000) + "\n---\nLong header");
  expect(sourceExcerpt(lib, path)).toBeUndefined();
});

test("the first passage skips underlined headings without skipping a list before a rule", async () => {
  const lib = await tempLibrary();
  for (const [first, passage] of [
    ["Methods\n=======\n\n", "Try retrieval before rereading."],
    ["An imported chapter\r\n=======\r\n\r\n", "Try retrieval before rereading."],
    ["Methods **and**\nresults\n------\n", "Try retrieval before rereading."],
    ["- Plan\n---\n", "Plan"],
    ["Practice\n========\nMethods\n-------\n", "Try retrieval before rereading."],
    ["Methods\n-\n", "Try retrieval before rereading."],
  ] as const) {
    const item = await createItem(lib, { type: "markdown", title: "Notes", body: first + "Try retrieval before rereading." });
    expect(sourceExcerpt(lib, relative(lib.root, item.docPath))?.text).toBe(passage);
  }
});

test("a long outline takes at most one Markdown parse and ordinary prose takes none", async () => {
  const lib = await tempLibrary();
  const plain = await createItem(lib, { type: "markdown", title: "Prose", body: "Read this first.\n\nTitle\n-----" });
  const outline = await createItem(lib, { type: "markdown", title: "Outline", body: "- Plan\n" + "-\n".repeat(128) });
  const { result } = readProbe(lib, `
    const parser = Bun.resolveSync("mdast-util-from-markdown", core);
    const { fromMarkdown } = await import(parser);
    let calls = 0;
    mock.module(parser, () => ({ fromMarkdown(md) { calls++; return fromMarkdown(md); } }));
    const { sourceExcerpt } = await import(core + "excerpt.ts");
    const first = sourceExcerpt(lib, ${JSON.stringify(relative(lib.root, plain.docPath))});
    const prose = calls;
    const list = sourceExcerpt(lib, ${JSON.stringify(relative(lib.root, outline.docPath))});
    const result = { first, prose, list, calls };
  `);
  expect(result.first.text).toBe("Read this first.");
  expect(result.prose).toBe(0);
  expect(result.list.text).toBe("Plan");
  expect(result.calls).toBeLessThanOrEqual(1);
});

// ⌘K's preview showed a paper's authors under a match in its fourth section.
test("with a search's line, the passage is the paragraph that line is from, from the sentence it is in", async () => {
  const lib = await tempLibrary();
  const long = "We compare many prompts here. ".repeat(20);
  const item = await createItem(lib, {
    type: "markdown", title: "Agents",
    body: `# Agents\n\nAuthor, Affiliation.\n\n## Methods\n\n${"Filler.\n\n".repeat(9000)}${long}We also build a *self-consistency* baseline (CoT-SC) [^32]\nby sampling. It helps.\n\nNext paragraph.`,
  });
  const path = relative(lib.root, item.docPath);
  expect(sourceExcerpt(lib, path, "…We also build a *[self-consistency]* baseline (CoT-SC) [^32]\nby…")?.text).toBe("…We also build a self-consistency baseline (CoT-SC) by sampling. It helps.");
  expect(sourceExcerpt(lib, path, "…Author, [Affiliation].…")?.text).toBe("Author, Affiliation.");
  // A match in a heading: what is under it too, not the paragraph the line began in.
  expect(sourceExcerpt(lib, path, "…Affiliation.\n\n## [Methods]\n\nFiller.…")?.text).toBe("Methods Filler.");
  // A match in the title alone, or a line no longer there: the opening, as before.
  expect(sourceExcerpt(lib, path, "[Zebra] crossing")?.text).toBe("Author, Affiliation.");
});

test("a search's line finds its paragraph past an ellipsis, a split accent and a heading with nothing after it", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, {
    type: "markdown", title: "Zoo",
    body: "Opening words here.\n\nThen he paused… and the zebra ran home.\n\nA cafe\u0301 near the giraffe house.\n\n## More on quokkas",
  });
  const path = relative(lib.root, item.docPath);
  const near = (line: string) => sourceExcerpt(lib, path, line)?.text;
  expect(near("…Then he paused… and the [zebra] ran home.…")).toBe("Then he paused… and the zebra ran home.");
  expect(near("…A café near the [giraffe] house.…")).toBe("A café near the giraffe house.");
  expect(near("…house.\n\n## More on [quokkas]")).toBe("More on quokkas");
});

test("a search's passage marks its formulas to be drawn, never half of one, and reads a table's cells (month rehearsal, book M51)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, {
    type: "epub", title: "Calculus",
    body: "This requires an undetermined constant $${C}$$, because we have not been told.\n\n| Chapter | PAGE |\n| --- | --- |\n| What to do with Constants | 25 |\n| VI. Sums | 34 |\n\n"
      + `$$${"a+".repeat(80)}b$$ is a long sum, and ${"so on ".repeat(40)}$$${"c+".repeat(80)}d$$ ends it.`,
  });
  const near = (line: string) => sourceExcerpt(lib, relative(lib.root, item.docPath), line)?.text;
  expect(near("…requires an undetermined [constant] $${C}$$, because…")).toBe("This requires an undetermined constant \u0002{C}\u0003, because we have not been told.");
  expect(near("…What to do with [Constants] | 25 | | VI. Sums…")).toBe("Chapter · PAGE · What to do with Constants · 25 · VI. Sums · 34");
  expect(near("…a+a+b$$ is a long [sum], and…")).toMatch(/^…is a long sum, and (?:so on )+…$/);
});
