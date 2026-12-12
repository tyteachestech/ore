import { expect, test } from "bun:test";
import { writeNewCard } from "../src/cards.ts";
import { addText } from "../src/ingest/index.ts";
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
