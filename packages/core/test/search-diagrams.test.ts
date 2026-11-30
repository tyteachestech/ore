import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createItem } from "../src/items.ts";
import { openIndex } from "../src/db.ts";
import { setDiagram } from "../src/diagrams.ts";
import { tempLibrary } from "./helpers.ts";

const scene = (label: string) =>
  JSON.stringify({ type: "excalidraw", version: 2, elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width: 160, height: 70 }, { id: "t", type: "text", containerId: "a", text: label, x: 0, y: 0, width: 10, height: 10 }], appState: {}, files: {} });

// Real-use round 4, drawer: a label he wrote in a drawing was found by no search, though its file name was.
test("search finds a note by the words in a diagram it links, as they read now", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Spacing", body: "# Spacing\n\nRetrieval practice beats cramming.\n" });
  writeFileSync(join(a.dir, "notes.md"), "A map.\n\n![Diagram](diagrams/map.excalidraw)\n");
  await setDiagram(lib, a.meta.id, "map", scene("Correct with evidence"));
  let index = openIndex(lib);
  expect(index.search("evidence").map((h) => h.kind)).toEqual(["notes"]);
  index.close();
  // The drawing changes and the note's own file does not: the row follows the drawing.
  await new Promise((r) => setTimeout(r, 20));
  await setDiagram(lib, a.meta.id, "map", scene("Refresh keeps me honest"));
  index = openIndex(lib);
  expect(index.search("evidence")).toHaveLength(0);
  expect(index.search("refresh")).toHaveLength(1);
  // A drawing the note no longer links is not his note's words.
  writeFileSync(join(a.dir, "notes.md"), "A map, gone.\n");
  index.close();
  index = openIndex(lib);
  expect(index.search("refresh")).toHaveLength(0);
  index.close();
});
