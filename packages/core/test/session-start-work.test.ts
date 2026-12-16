import { expect, test } from "bun:test";
import { writeNewCard } from "../src/cards.ts";
import { addText } from "../src/ingest/index.ts";
import { recordReview } from "../src/study.ts";
import { today } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

test("opening review does not read every exercise to prepare background remixes", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Sketching\n\nSketch before outlining.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What comes first?", answer: "Sketch", rubric: [] });
  const probe = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const result = (await studyCommands.session.run(["start"], {})).data;
  `);
  expect(probe.result.id).toBeTruthy();
  expect(probe.reads).not.toContain(card.path);
});

test("opening Review gets Today and the ordered exercises from one check of the current library", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Sketching\n\nSketch before outlining.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What comes first?", answer: "Sketch", rubric: [] });
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now: new Date(Date.now() - 31 * 86400_000) });
  const expected = today(lib); // Warm the on-disk index, leaving the command's in-memory log empty.
  const probe = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const { data: result } = await studyCommands.due.run([], { review: true, start: true, json: true, skill: ["learning"], "with-today": true });
  `);
  // The ring needs the current level. A forecast for every exercise belongs to Home and the end screen.
  const { active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due } = expected;
  expect(probe.result.today).toEqual({
    active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due,
    skills: expected.skills.map(({ skill, solid, peak, level }) => ({ skill, solid, peak, level })),
  });
  expect(probe.result.queue.map((e: { id: string }) => e.id)).toEqual([card.meta.id]);
  expect(probe.reads.filter((f) => f.includes("/reviews/") && f.endsWith(".jsonl"))).toHaveLength(1);
  // The index has its own check of which skills’ notes to keep. Adding progress and
  // filtering the queue must read settings no more often than an ordinary queue.
  const plain = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const { data: result } = await studyCommands.due.run([], { review: true, start: true, json: true });
  `);
  const settings = (reads: string[]) => reads.filter((f) => f.endsWith("/skills.yaml"));
  expect(settings(plain.reads).length).toBeGreaterThan(0);
  expect(settings(probe.reads)).toEqual(settings(plain.reads));
  // Today's count and the first exercise must use the same FSRS weights, too.
  const weights = (checks: string[]) => checks.filter((f) => f.endsWith("/fsrs-params.json"));
  expect(weights(plain.checks).length).toBeGreaterThan(0);
  expect(weights(probe.checks)).toEqual(weights(plain.checks));
});
