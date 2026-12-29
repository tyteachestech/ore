import { afterAll, beforeAll, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { commands } from "../../cli/src/commands.ts";
import { writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { paths, type Library } from "../src/library.ts";
import { withLock } from "../src/lock.ts";
import { tempLibrary } from "./helpers.ts";

// The app, an agent and Ore Sync save into one folder. Each save reads a file, changes it and writes it back
// while it holds the library's lock; one that doesn't can write over another's change. So while someone else
// holds the lock, no command may change the library, and each must finish once the lock is free.
const saved = { library: process.env.ORE_LIBRARY, enrich: process.env.ORE_NO_ENRICH };
let lib: Library, source: string, question: string, plan: string, card: string, rated: string;
const run = (name: string, args: string[], flags: Record<string, unknown> = {}) => commands[name]!.run(args, { json: true, ...flags } as never);

beforeAll(async () => {
  lib = await tempLibrary();
  process.env.ORE_LIBRARY = lib.root;
  process.env.ORE_NO_ENRICH = "1";
  const { item, annotation } = await addSnippet(lib, { text: "Retrieval beats restudy. Spacing helps too.", intent: "question", skills: ["learning"] });
  source = item.meta.id;
  question = annotation.id;
  plan = (await addSnippet(lib, { text: "Quiz yourself first.", intent: "apply", note: "Quiz first" })).annotation.id;
  card = writeNewCard(lib, { kind: "card", item: source, skills: ["learning"], topics: [], content_type: "fact", question: "What beats restudy?", answer: "Retrieval", rubric: [] }).meta.id;
  rated = ((await run("review", [card], { rating: "3" })).data as { ts: string }).ts;
});
afterAll(() => {
  for (const [key, was] of [["ORE_LIBRARY", saved.library], ["ORE_NO_ENRICH", saved.enrich]] as const) was === undefined ? delete process.env[key] : (process.env[key] = was);
});

/** What the library's files hold, without the index and `.ore`, which nothing of his is in. */
function files(dir = lib.root): string {
  return readdirSync(dir).sort().filter((n) => !/^\.(index|ore|git)$/.test(n)).map((n) => join(dir, n))
    .map((p) => (statSync(p).isDirectory() ? files(p) : `${relative(lib.root, p)}\n${readFileSync(p, "utf8")}`)).join("\n");
}

const SAVES: [string, () => ReturnType<typeof run>][] = [
  ["a note typed in the editor", () => run("notes", [source], { set: "My words." })],
  ["a line added to a note", () => run("notes", [source], { append: "One more.", heading: "Recall" })],
  ["a skill's note", () => run("notes", [], { skill: "learning", set: "My words." })],
  ["a highlight", () => run("highlight", [source], { exact: "Spacing helps", intent: "keep" })],
  ["a change to a highlight", () => run("annotate", [question], { note: "Why?" })],
  ["an answer to a question", () => run("answer", [question], { text: "It is harder." })],
  ["a try's plan", () => run("try", [plan], { when: "Before class" })],
  ["a try he used", () => run("tried", [plan], { text: "It worked." })],
  ["a rating taken back", () => run("review", [card], { undo: rated })],
  ["a rating", () => run("review", [card], { rating: "2" })],
  ["an edited exercise", () => run("card", ["set", card], { answer: "Retrieval practice" })],
  ["an exercise taken out of review", () => run("card", ["retire", card])],
  ["a source read", () => run("status", [source, "done"])],
  ["a source opened", () => run("opened", [source])],
  ["a source renamed", () => run("edit", [source], { title: "Retrieval" })],
  ["a source pinned", () => run("pin", [source])],
  ["a source archived", () => run("archive", [source])],
  ["a skill renamed", () => run("skills", ["set", "learning"], { name: "Learning well" })],
  ["the daily goal", () => run("goal", [], { minutes: "25" })],
  ["a review session", () => run("session", ["start"])],
];

test.each(SAVES)("%s waits for the library's lock, then is saved", async (_, save) => {
  const before = files();
  let going: ReturnType<typeof run> | undefined;
  await withLock(paths.lock(lib), async () => {
    going = save();
    going.catch(() => {});
    await Bun.sleep(80);
    expect(files()).toBe(before);
  });
  await going;
  expect(files()).not.toBe(before);
});
