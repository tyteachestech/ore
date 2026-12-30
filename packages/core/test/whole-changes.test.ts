import { expect, test } from "bun:test";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listCards, writeNewCard } from "../src/cards.ts";
import { openIndex } from "../src/db.ts";
import { snapshot } from "../src/history.ts";
import { addSnippet, addText } from "../src/ingest/index.ts";
import { findItem, listItems, updateItemMeta } from "../src/items.ts";
import { openLibrary, paths, type Library } from "../src/library.ts";
import { withLock } from "../src/lock.ts";
import { setNotes } from "../src/notes.ts";
import { acceptSuggestedSkill, addSkill, loadSkills, removeSkill, restoreSkill } from "../src/skills.ts";
import { shownTries } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";

// A change to several files lands whole or not at all, and two at once are one (the Astra swarm of 2026-12-30).

const inCloud = (file: string) => writeFileSync(join(file, "..", `.${file.split("/").at(-1)}.icloud`), "");
async function source(lib: Library, skills: string[]) {
  const { item } = await addSnippet(lib, { text: "Retrieval helps memory.", skills });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics: [], content_type: "fact", question: "What helps memory?", answer: "Retrieval", rubric: [] });
  return { id: item.meta.id, doc: findItem(lib, item.meta.id).docPath, card: card.path };
}

test("deleting a skill whose settings file is still in iCloud changes nothing, so trying again deletes all of it", async () => {
  const lib = await tempLibrary();
  await addSkill(lib, "Woodwork");
  const s = await source(lib, ["woodwork"]);
  const was = [readFileSync(s.doc, "utf8"), readFileSync(s.card, "utf8")];
  inCloud(paths.skills(lib));
  await expect(removeSkill(lib, "woodwork", { archive: true })).rejects.toThrow("is in iCloud");
  expect([readFileSync(s.doc, "utf8"), readFileSync(s.card, "utf8")]).toEqual(was);
});

test("a suggested skill that can't be filed everywhere stays a suggestion, and no skill is made", async () => {
  const lib = await tempLibrary();
  const s = await source(lib, []);
  await updateItemMeta(lib, s.id, (m) => ({ ...m, suggested_skill: { name: "Woodwork", hook: "" } }));
  const before = loadSkills(lib).skills.length;
  inCloud(s.card);
  await expect(acceptSuggestedSkill(lib, s.id)).rejects.toThrow("is in iCloud");
  expect([loadSkills(lib).skills.length, findItem(lib, s.id).meta.suggested_skill?.name, findItem(lib, s.id).meta.skills]).toEqual([before, "Woodwork", []]);
  expect(listCards(lib, s.id)[0]!.meta.skills).toEqual([]);
});

test("a new skill never takes the folder of a deleted one whose note is still in iCloud", async () => {
  const lib = await tempLibrary();
  mkdirSync(paths.skillNotes(lib), { recursive: true });
  inCloud(join(paths.skillNotes(lib), "woodwork"));
  expect((await addSkill(lib, "Woodwork")).id).toBe("woodwork-2");
});

test("a library that lost skills.yaml is never taken for none when all it holds is a skill's note", async () => {
  const lib = await tempLibrary();
  await addSkill(lib, "Woodwork");
  await setNotes(lib, { skill: "woodwork" }, "Measure twice.\n");
  renameSync(paths.skills(lib), join(lib.root, "skills 2.yaml"));
  expect(() => openLibrary(lib.root)).toThrow("skills.yaml is missing from your library");
});

test("the same words pasted into two skills at once are one source, filed under both", async () => {
  const lib = await tempLibrary();
  await addSkill(lib, "Woodwork");
  await addSkill(lib, "Cooking");
  const text = "# Sharpening\n\nA sharp edge is safer than a dull one.";
  let pastes: Promise<unknown>[] = [];
  await withLock(paths.lock(lib), async () => { // both look for the words before either writes them
    pastes = ["woodwork", "cooking"].map((skill) => addText(lib, text, { skills: [skill] }));
    await Bun.sleep(300);
  });
  await Promise.all(pastes);
  expect(listItems(lib).map((i) => [...i.meta.skills].sort())).toEqual([["cooking", "woodwork"]]);
});

test("a snapshot asked for while a change is being saved says so, not that nothing changed", async () => {
  const lib = await tempLibrary();
  Bun.spawnSync(["git", "init", "-q", lib.root]);
  await addSnippet(lib, { text: "New words." });
  expect(await withLock(paths.lock(lib), () => snapshot(lib, { force: true }))).toEqual({ committed: false, busy: true });
  expect(snapshot(lib, { force: true }).busy).toBeUndefined();
});

test("Home opens no highlights of a source filed under no skill", async () => {
  const lib = await tempLibrary();
  const { id } = await source(lib, []);
  const index = openIndex(lib);
  try {
    const item = index.items().find((i) => i.id === id)!;
    let read = 0;
    shownTries({ lib, items: () => [{ ...item, get path() { read++; return item.path; } }] } as never);
    expect(read).toBe(0);
  } finally {
    index.close();
  }
});

test("Undo of a deleted skill waits on no exercise filed elsewhere", async () => {
  const lib = await tempLibrary();
  await addSkill(lib, "Woodwork");
  await source(lib, ["woodwork"]);
  const other = await source(lib, ["learning"]);
  const { removed } = await removeSkill(lib, "woodwork");
  inCloud(other.card);
  expect((await restoreSkill(lib, removed)).id).toBe("woodwork");
});
