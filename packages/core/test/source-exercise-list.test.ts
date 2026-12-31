import { expect, test } from "bun:test";
import { copyFileSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { listCards, writeNewCard } from "../src/cards.ts";
import { createItem } from "../src/items.ts";
import { fileItemSkills } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

async function pair() {
  const lib = await tempLibrary();
  const source = async (title: string) => (await createItem(lib, { type: "article", title, body: title })).meta.id;
  const a = await source("Trees"), b = await source("Stones");
  const make = (item: string, skill: string) => writeNewCard(lib, {
    kind: "card", item, skills: [skill], topics: [], content_type: "fact", question: "What?", answer: skill, rubric: [],
  });
  return { lib, a, b, card: make(a, "learning"), make };
}

test("cards --item reads only this source's warm files and keeps list order and filters", async () => {
  const { lib, a, b, card, make } = await pair();
  const other = make(b, "learning");
  make(a, "habits");
  const { reads, result } = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const list = async f => (await studyCommands.cards.run([], f)).data;
    const item = "${a}";
    const all = await list({});
    const cold = await list({ item });
    active = true;
    const warm = await list({ item: item.slice(-18) });
    const filtered = await list({ item, state: "draft", skill: "learning" });
    const result = { expected: all.filter(c => c.item === item), cold, warm, filtered };
  `);
  expect(result.cold).toEqual(result.expected);
  expect(result.warm).toEqual(result.expected);
  expect(result.filtered).toMatchObject([{ id: card.meta.id }]);
  expect(reads).not.toContain(other.path);
});

test("source membership retries a temporarily unreadable exercise even with the same stamp", async () => {
  const { lib, a, card } = await pair();
  const { result } = readProbe(lib, `
    let busy = true;
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      if (busy && p === ${JSON.stringify(card.path)}) throw Object.assign(Error("busy"), { code: "EBUSY" });
      return read(p, ...args);
    }}));
    const { listCards } = await import(core + "cards.ts");
    const ids = () => listCards(lib, "${a}").map(c => c.meta.id);
    const first = ids();
    busy = false;
    const result = [first, ids()];
  `);
  expect(result).toEqual([[], [card.meta.id]]);
});

test("a changed phone disk stamp moves a same-size exercise between sources", async () => {
  const { lib, a, b, card } = await pair();
  const { result } = readProbe(lib, `
    const path = ${JSON.stringify(card.path)};
    let diskStamp = "phone:1";
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      const s = stat(p, ...args);
      return p === path ? { mtimeMs: 1, size: s.size, diskStamp } : s;
    }}));
    const { listCards } = await import(core + "cards.ts");
    const ids = item => listCards(lib, item).map(c => c.meta.id);
    const before = ids("${a}");
    fs.writeFileSync(path, read(path, "utf8").replace("${a}", "${b}"));
    diskStamp = "phone:2";
    const result = [before, ids("${b}"), ids("${a}")];
  `);
  expect(result).toEqual([[card.meta.id], [card.meta.id], []]);
});

test("membership without a file stamp is rebuilt from the exercise", async () => {
  const { lib, a, b, card } = await pair();
  const { mtimeMs, ctimeMs, size } = statSync(card.path);
  const old = { path: card.path, mtime: mtimeMs, ctime: ctimeMs, size, meta: { id: card.meta.id, item: b } };
  writeFileSync(join(lib.root, ".index", "cards-by-source.json"), JSON.stringify({ version: 1, files: [old] }));
  expect(listCards(lib, a).map(c => c.meta.id)).toEqual([card.meta.id]);
});

for (const warm of [true, false]) test(`a busy original leaves the copy visible only for reading (${warm ? "warm" : "cold"})`, async () => {
  const { lib, a, b, card } = await pair();
  const copy = card.path.replace(/\.md$/, " 2.md");
  const content = readFileSync(card.path, "utf8").replace(a, b);
  writeFileSync(copy, content);
  const { result } = readProbe(lib, `
    let busy = false;
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      if (busy && p === ${JSON.stringify(card.path)}) throw Object.assign(Error("busy"), { code: "EBUSY" });
      return read(p, ...args);
    }}));
    const { listCards } = await import(core + "cards.ts");
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const { fileItemSkills } = await import(core + "skills.ts");
    const item = "${b}";
    const shown = async () => (await studyCommands.cards.run([], { item })).data.map(c => c.id);
    if (${warm}) listCards(lib, item);
    busy = true;
    const visible = await shown();
    const scoped = listCards(lib, item, { readOnly: true }).map(c => c.meta.id);
    const filed = await fileItemSkills(lib, item, ["habits"]).then(() => true, e => e.message);
    busy = false;
    const result = { visible, scoped, filed, recovered: await shown() };
  `);
  expect(result).toEqual({ visible: [card.meta.id], scoped: [card.meta.id], filed: warm ? true : expect.stringContaining("original exercise"), recovered: [] });
  expect(readFileSync(copy, "utf8")).toBe(content);
});

test("a failed stat cannot hide an exercise the ordinary list can still read", async () => {
  const { lib, a, card } = await pair();
  const { result } = readProbe(lib, `
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (p === ${JSON.stringify(card.path)}) throw Object.assign(Error("busy"), { code: "EBUSY" });
      return stat(p, ...args);
    }}));
    const { listCards } = await import(core + "cards.ts");
    const result = listCards(lib, "${a}", { readOnly: true }).map(c => c.meta.id);
  `);
  expect(result).toEqual([card.meta.id]);
});

test("a source is filed with its exercise when that exercise's file was renamed in lower case", async () => {
  const lib = await tempLibrary();
  const { meta } = await createItem(lib, { type: "article", title: "Oak", body: "An oak is a tree." });
  const card = writeNewCard(lib, { kind: "card", item: meta.id, skills: [], topics: [], content_type: "fact", question: "An oak is a …?", answer: "Tree", rubric: [] });
  renameSync(card.path, join(dirname(card.path), basename(card.path).toLowerCase()));
  for (const skill of ["learning", "teaching"]) await fileItemSkills(lib, meta.id, [skill]); // cold, then from the membership cache
  expect(listCards(lib, meta.id)[0]!.meta.skills).toContain("teaching");
});

test("a damaged exercise beside its copy names the file to mend, and its source can still be listed", async () => {
  const { lib, a, card } = await pair();
  copyFileSync(card.path, card.path.replace(/\.md$/, " 2.md"));
  for (const text of ["\n", "---\nid: [\n---\n"]) {
    writeFileSync(card.path, text);
    expect(() => listCards(lib, a)).toThrow(`cards/${card.meta.id}.md is damaged`);
  }
  expect(listCards(lib, a, { readOnly: true }).map((c) => c.meta.id)).toEqual([card.meta.id]);
});

test("the iPhone's reader, whose errors carry a code, also calls a damaged exercise damaged", async () => {
  const { lib, a, card } = await pair();
  copyFileSync(card.path, card.path.replace(/\.md$/, " 2.md"));
  writeFileSync(card.path, "---\nid: [\n---\n");
  const { result } = readProbe(lib, `
    Object.defineProperty(Bun.YAML, "parse", { value: require(Bun.resolveSync("yaml", core)).parse });
    const { listCards } = await import(core + "cards.ts");
    let result = "listed";
    try { listCards(lib, "${a}"); } catch (e) { result = e.message; }
  `);
  expect(result).toContain("is damaged");
});

test("an original busy only for a moment is never called damaged", async () => {
  const { lib, a, card } = await pair();
  copyFileSync(card.path, card.path.replace(/\.md$/, " 2.md"));
  const { result } = readProbe(lib, `
    let once = true;
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      if (once && p === ${JSON.stringify(card.path)}) { once = false; throw Object.assign(Error("busy"), { code: "EBUSY" }); }
      return read(p, ...args);
    }}));
    const { listCards } = await import(core + "cards.ts");
    let result = "listed";
    try { listCards(lib, "${a}"); } catch (e) { result = e.message; }
  `);
  expect(result).toBe(`The original exercise ${card.meta.id} could not be read. Try again in a moment.`);
});
