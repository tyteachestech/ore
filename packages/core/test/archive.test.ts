import { describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { openIndex } from "../src/db.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { allItems, createItem, findItem, listItems, setItemArchived, setItemPinned } from "../src/items.ts";
import { addSkill, loadSkills, removeSkill, restoreSkill } from "../src/skills.ts";
import { getNotes, setNotes } from "../src/notes.ts";
import { findCard, writeNewCard } from "../src/cards.ts";
import { addHighlight } from "../src/annotations.ts";
import { paths } from "../src/library.ts";
import { tempLibrary } from "./helpers.ts";

const search = (lib: Awaited<ReturnType<typeof tempLibrary>>, q: string) => {
  const index = openIndex(lib);
  try {
    return index.search(q).map((h) => h.item);
  } finally {
    index.close();
  }
};

describe("archive a source", () => {
  test("hides it from lists and search, keeps its files, and --undo brings it back", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Interleaving mixes problem types." });
    const id = item.meta.id;
    expect(search(lib, "interleaving")).toContain(id);
    await setItemArchived(lib, id, true);
    expect(listItems(lib).map((i) => i.meta.id)).not.toContain(id);
    expect(listItems(lib, { archived: true }).map((i) => i.meta.id)).toEqual([id]);
    expect(allItems(lib).map((i) => i.meta.id)).toEqual([id]); // live and archived in one read
    expect(findItem(lib, id).body).toBe(item.body);
    expect(search(lib, "interleaving")).not.toContain(id);
    await setItemArchived(lib, id, false);
    expect(findItem(lib, id).meta.archived_at).toBeUndefined();
    expect(search(lib, "interleaving")).toContain(id);
  });
});

describe("search terms with + or #", () => {
  test('"c++" finds C++, not every c-word; "c#" finds C# only', async () => {
    const lib = await tempLibrary();
    const cpp = (await addSnippet(lib, { text: "Templates in C++ are compile-time." })).item.meta.id;
    const cs = (await addSnippet(lib, { text: "LINQ makes C# queries short." })).item.meta.id;
    const cats = (await addSnippet(lib, { text: "Cats sleep a lot, c is a letter." })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))].sort();
    expect(items("c++")).toEqual([cpp]);
    expect(items("C#")).toEqual([cs]);
    expect(items("c++ templates")).toEqual([cpp]);
    expect(items("c")).toEqual([cpp, cs, cats].sort());
  });
});

describe("a search for the words side by side, and without a word", () => {
  test('"spaced repetition" finds the phrase only, and -electrical leaves out the sources that hold it', async () => {
    const lib = await tempLibrary();
    const phrase = (await addSnippet(lib, { text: "Spaced repetition beats cramming before an exam." })).item.meta.id;
    const apart = (await addSnippet(lib, { text: "Repetition that is spaced out over weeks beats cramming." })).item.meta.id;
    const power = (await addSnippet(lib, { text: "Spaced repetition of electrical tests on a power transformer." })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))].sort();
    expect(items("spaced repetition")).toEqual([phrase, apart, power].sort());
    expect(items('"spaced repetition"')).toEqual([phrase, power].sort());
    expect(items("“spaced repetition” -electrical")).toEqual([phrase]);
    expect(items('cramming -"spaced repetition"')).toEqual([apart]);
    // Still typing the phrase, a hyphen inside a word and a lone -word ask as they did.
    expect(items('"spaced repet')).toEqual([phrase, apart, power].sort());
    expect(items("-electrical")).toEqual([power]);
    // A highlight in a source that holds the word goes with it.
    await addHighlight(findItem(lib, power), { exact: "Spaced repetition", intent: "keep" });
    expect(items("spaced -electrical")).toEqual([phrase, apart].sort());
  });
});

describe("search in other scripts (Codex sweep 4)", () => {
  test("a word inside Japanese, Chinese or Thai prose, written without spaces, is found", async () => {
    const lib = await tempLibrary();
    const ja = (await addSnippet(lib, { text: "毎朝、日本語を勉強しています。少しずつ覚えます。" })).item.meta.id;
    const zh = (await addSnippet(lib, { text: "我每天学习中文，慢慢记住新的词语。" })).item.meta.id;
    const th = (await addSnippet(lib, { text: "ฉันเรียนภาษาไทยทุกเช้าและทบทวนคำศัพท์" })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))];
    expect(items("勉強")).toEqual([ja]);
    expect(items("学习")).toEqual([zh]);
    expect(items("ภาษาไทย")).toEqual([th]);
    expect(items("勉学")).toEqual([]); // its letters apart are not the word
    const index = openIndex(lib);
    expect(index.search("勉強")[0]?.snippet).toContain("[勉強]");
    index.close();
  });

  test("a Japanese word is not found from letters that stand apart in the text (F586)", async () => {
    // Punctuation or a Latin word between letters ends a run: 日本。語。 does not say 日本語.
    const lib = await tempLibrary();
    const apart = (await addSnippet(lib, { text: "日本。語。そしてx本語のメモ。" })).item.meta.id;
    const word = (await addSnippet(lib, { text: "毎朝、日本語を勉強しています。" })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))];
    expect(items("日本語")).toEqual([word]);
    expect(items("本語").sort()).toEqual([apart, word].sort());
  });

  test("a Japanese word broken by a line break inside its paragraph is still found", async () => {
    // A wrapped line (a PDF, a hard-wrapped text) joins the letters on both sides; a blank line does not.
    const lib = await tempLibrary();
    const wrapped = (await addSnippet(lib, { text: "毎朝、日本\n語を勉強しています。" })).item.meta.id;
    await addSnippet(lib, { text: "毎朝、日本\n\n語を勉強しています。" });
    expect([...new Set(search(lib, "日本語"))]).toEqual([wrapped]);
  });

  test("a katakana word with the long-vowel mark is found (F594)", async () => {
    const lib = await tempLibrary();
    const coffee = (await addSnippet(lib, { text: "毎朝コーヒーを飲みます。データも見ます。" })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))];
    expect(items("コーヒー")).toEqual([coffee]);
    expect(items("データ")).toEqual([coffee]);
  });

  test("an accent typed as its own mark finds the same words as one typed with its letter", async () => {
    const lib = await tempLibrary();
    const composed = (await addSnippet(lib, { text: "Η άλφα είναι το πρώτο γράμμα." })).item.meta.id;
    const decomposed = (await addSnippet(lib, { text: "Το α\u0301λφα το μαθαίνουμε πρώτο." })).item.meta.id;
    const items = (q: string) => [...new Set(search(lib, q))].sort();
    expect(items("άλφα")).toEqual([composed, decomposed].sort());
    expect(items("α\u0301λφα")).toEqual([composed, decomposed].sort());
  });
});

describe("small raised and lowered digits", () => {
  test("B12, T3 and m2 as he types them find B₁₂, T₃ and m² in a source's text and title, shown as written", async () => {
    const lib = await tempLibrary();
    const vitamins = (await addSnippet(lib, { text: "Vitamin B₁₂ is needed to make red blood cells." })).item.meta.id;
    const thyroid = (await addSnippet(lib, { text: "The thyroid turns T₄ into T₃, using iodine." })).item.meta.id;
    const area = (await createItem(lib, { type: "article", title: "Rooms of 20 m²", body: "How big is that?\n" })).meta.id;
    const items = (q: string) => [...new Set(search(lib, q))];
    expect(items("B12")).toEqual([vitamins]);
    expect(items("vitamin b12")).toEqual([vitamins]);
    const plain = (await addSnippet(lib, { text: "B12 written plainly." })).item.meta.id;
    expect(items("B₁₂").sort()).toEqual([plain, vitamins].sort());
    const ion = (await addSnippet(lib, { text: "The Ca²+ uptake rose." })).item.meta.id;
    expect(items("Ca²+")).toEqual([ion]);
    expect(items("T3")).toEqual([thyroid]);
    expect(items("m2")).toEqual([area]);
    await addSnippet(lib, { text: `One thing first. ${"More on the subject. ".repeat(40)}Part 30 says one thing.` });
    const index = openIndex(lib);
    try {
      expect(index.search("vitamin b12")[0]!.snippet).toBe("[Vitamin] [B₁₂] is needed to make red blood cells.");
      // Any other query with a number still shows where its words stand together, not the first of them.
      expect(index.search("part 30 says one thing")[0]!.snippet).toContain("[Part] [30] [says] [one] [thing]");
      expect(index.search("b12", 20, false, undefined, undefined, { fold: true }).map((h) => h.item).sort()).toEqual([plain, vitamins].sort());
      const guide = await createItem(lib, { type: "article", title: "Vitamin B₁₂ guide", body: "CO₂-rich gas. One line. Another line.\n" });
      for (const exact of ["One line", "Another line"]) addHighlight(findItem(lib, guide.meta.id), { exact, intent: "keep" });
    } finally {
      index.close();
    }
    const now = openIndex(lib);
    try {
      expect([...items("CO₂-rich"), ...items("CO2-rich")]).toHaveLength(2);
      // Its title's B₁₂ is no match of the highlights in it.
      expect(now.search("guide b12", 20, false, undefined, undefined, { fold: true }).map((h) => h.matches)).toEqual([1]);
    } finally {
      now.close();
    }
  });
});

describe("delete a skill", () => {
  test("untags its sources by default; --archive archives only the ones filed nowhere else", async () => {
    const lib = await tempLibrary();
    const only = (await addSnippet(lib, { text: "Only habits.", skills: ["habits"] })).item.meta.id;
    const both = (await addSnippet(lib, { text: "Habits and focus.", skills: ["habits", "focus-attention"] })).item.meta.id;
    const r = await removeSkill(lib, "habits");
    expect(r).toMatchObject({ skill: { id: "habits" }, untagged: 2, archived: 0 });
    expect(loadSkills(lib).skills.some((s) => s.id === "habits")).toBe(false);
    expect(readFileSync(join(lib.root, "skills.yaml"), "utf8")).toContain("# Skills (D25)");
    expect(findItem(lib, only).meta.skills).toEqual([]);
    expect(findItem(lib, both).meta.skills).toEqual(["focus-attention"]);
    await expect(removeSkill(lib, "habits")).rejects.toThrow('unknown skill "habits"');

    const a = (await addSnippet(lib, { text: "Only focus.", skills: ["focus-attention"] })).item.meta.id;
    expect(await removeSkill(lib, "focus-attention", { archive: true })).toMatchObject({ untagged: 2, archived: 2 });
    expect(findItem(lib, a).meta.archived_at).toBeDefined();
    expect(findItem(lib, only).meta.archived_at).toBeUndefined();
  });

  test("a new skill with a deleted one's name starts with its own empty note, and the deleted one can still come back (Codex sweep 3, lifecycle)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "habits" }, "Week 1: walked daily.\n");
    const r = await removeSkill(lib, "habits");
    const made = await addSkill(lib, "Habits");
    expect(made.id).not.toBe("habits");
    expect(getNotes(lib, { skill: made.id }).text).toBe("");
    await removeSkill(lib, made.id);
    await restoreSkill(lib, r.removed);
    expect(getNotes(lib, { skill: "habits" }).text).toContain("Week 1");
  });

  test("restore puts the skill back in its place, refiles its sources and unarchives what the delete archived", async () => {
    const lib = await tempLibrary();
    const order = () => loadSkills(lib).skills.map((s) => s.id);
    const before = order();
    const only = (await addSnippet(lib, { text: "Only habits.", skills: ["habits"] })).item.meta.id;
    const both = (await addSnippet(lib, { text: "Habits and focus.", skills: ["focus-attention", "habits"] })).item.meta.id;
    const gone = (await addSnippet(lib, { text: "Archived already.", skills: ["habits"] })).item.meta.id;
    await setItemArchived(lib, gone, true);
    const r = await removeSkill(lib, "habits", { archive: true });
    expect(findItem(lib, only).meta.archived_at).toBeDefined();
    await restoreSkill(lib, JSON.parse(JSON.stringify(r.removed)));
    expect(order()).toEqual(before);
    expect(findItem(lib, only).meta.skills).toEqual(["habits"]);
    expect(findItem(lib, only).meta.archived_at).toBeUndefined();
    expect(findItem(lib, both).meta.skills).toEqual(["focus-attention", "habits"]);
    expect(findItem(lib, gone).meta.archived_at).toBeDefined(); // archived before the delete: stays archived
    await expect(restoreSkill(lib, r.removed)).rejects.toThrow("already exists");
  });

  test("restore puts the skill back at its place in each source's and card's skills, so the first skill stays first", async () => {
    const lib = await tempLibrary();
    const item = (await addSnippet(lib, { text: "Habits first, then focus.", skills: ["habits", "focus-attention", "learning"] })).item.meta.id;
    const card = writeNewCard(lib, { kind: "card", item, skills: ["focus-attention", "habits", "learning"], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] }).meta.id;
    const r = await removeSkill(lib, "habits");
    await restoreSkill(lib, JSON.parse(JSON.stringify(r.removed)));
    expect(findItem(lib, item).meta.skills).toEqual(["habits", "focus-attention", "learning"]);
    expect(findCard(lib, card).meta.skills).toEqual(["focus-attention", "habits", "learning"]);
  });

  test("Undo of deleting a skill brings back its hand-written YAML keys and comments (F608)", async () => {
    const lib = await tempLibrary();
    writeFileSync(paths.skills(lib), "# My organization\ncustom: keep-root\nskills:\n  - id: zero\n    name: Zero\n    priority: P1\n  # Skill explanation\n  - id: one\n    name: \"One\" # my label\n    priority: P2\n    custom: keep-skill\n");
    const r = await removeSkill(lib, "one");
    expect(readFileSync(paths.skills(lib), "utf8")).not.toContain("keep-skill");
    await restoreSkill(lib, JSON.parse(JSON.stringify(r.removed)));
    const after = readFileSync(paths.skills(lib), "utf8");
    for (const kept of ["keep-root", "custom: keep-skill", "# my label", "# Skill explanation"]) expect(after).toContain(kept);
    expect(loadSkills(lib).skills.map((s) => [s.id, s.name])).toEqual([["zero", "Zero"], ["one", "One"]]);
  });

  test("restore still takes what a delete printed before it kept places", async () => {
    const lib = await tempLibrary();
    const item = (await addSnippet(lib, { text: "Old undo.", skills: ["habits", "learning"] })).item.meta.id;
    const r = await removeSkill(lib, "habits");
    const old = { ...r.removed, items: r.removed.items.map(({ id, archived }) => ({ id, archived })), cards: [], topics: [] };
    await restoreSkill(lib, old);
    expect(findItem(lib, item).meta.skills).toEqual(["learning", "habits"]);
  });
});

describe("pin a source", () => {
  test("stamps when it was pinned, keeps that stamp on a second pin, and --undo clears it", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Pinned sources come first." });
    const id = item.meta.id;
    const first = (await setItemPinned(lib, id, true)).pinned_at;
    expect(first).toBeString();
    expect((await setItemPinned(lib, id, true)).pinned_at).toBe(first!);
    expect(findItem(lib, id).body).toBe(item.body);
    await setItemPinned(lib, id, false);
    expect(findItem(lib, id).meta.pinned_at).toBeUndefined();
  });

  test("a pinned source moves among the pinned by its pin time; a time that isn't one is refused", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Pinned sources can be put in his order." });
    const id = item.meta.id;
    await setItemPinned(lib, id, true);
    expect((await setItemPinned(lib, id, true, "2020-01-01T00:00:00.000Z")).pinned_at).toBe("2020-01-01T00:00:00.000Z");
    await expect(setItemPinned(lib, id, true, "tomorrow")).rejects.toThrow(/ISO time/);
    expect(findItem(lib, id).meta.pinned_at).toBe("2020-01-01T00:00:00.000Z");
  });

  test("a pin time saved without milliseconds goes back as it was: Undo of an unpin sends the saved time (real-use round 5)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "A pin written by another tool or by hand." });
    await setItemPinned(lib, item.meta.id, false);
    expect((await setItemPinned(lib, item.meta.id, true, "2026-11-25T00:07:41Z")).pinned_at).toBe("2026-11-25T00:07:41Z");
    await expect(setItemPinned(lib, item.meta.id, true, "2026")).rejects.toThrow(/ISO time/);
  });
});

describe("search index with several ore processes at once", () => {
  test("a file two processes both index shows once in search", async () => {
    const lib = await tempLibrary();
    const id = (await addSnippet(lib, { text: "Spacing beats cramming." })).item.meta.id;
    openIndex(lib).close();
    // The second process read the files table before the first committed, so it indexes the same file again.
    const db = new Database(paths.index(lib));
    db.run("delete from files");
    db.close();
    const index = openIndex(lib);
    const hits = index.search("spacing").map((h) => `${h.kind} ${h.ref}`);
    index.close();
    expect(hits).toContain(`item ${id}`);
    expect(hits.length).toBe(new Set(hits).size);
  });
});
