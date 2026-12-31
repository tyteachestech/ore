import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { addHighlight } from "../src/annotations.ts";
import { withIndex } from "../src/db.ts";
import { markTried } from "../src/tries.ts";
import { createItem } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

test("one skill's stats survive a busy unrelated note and the next search sees its edits", async () => {
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Map", body: "Draw a route.", skills: ["learning"] });
  const attempt = addHighlight(book, { exact: "Draw a route.", intent: "apply", note: "Before a walk" });
  await markTried(lib, attempt.id, { reflection: "I found my way." });
  const other = await createItem(lib, { type: "article", title: "River", body: "Water." });
  const note = join(other.dir, "notes.md");
  writeFileSync(note, "tributary");
  withIndex(lib, undefined, index => expect(index.search("tributary")).toHaveLength(1));
  const { result } = readProbe(lib, `
    const note = ${JSON.stringify(note)};
    let busy = false;
    mock.module("node:fs", () => ({ ...fs,
      statSync(path, ...args) {
        if (busy && path === note) throw Object.assign(new Error("note busy"), { code: "EBUSY" });
        return stat(path, ...args);
      }
    }));
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const stats = async skill => studyCommands.stats.run([], { skill }).then(r => r.data, e => e.message);
    const healthy = await stats("learning");
    fs.writeFileSync(note, "watershed");
    busy = true;
    const result = { healthy, one: await stats("learning"), all: await stats(), unknown: await stats("unknown") };
  `);
  expect(result.healthy).toMatchObject([{ skill: "learning", shown: { used: 1 } }]);
  expect(result.one).toEqual(result.healthy);
  expect(result.all).toBe("note busy");
  expect(result.unknown).toBe('unknown skill "unknown"');
  withIndex(lib, undefined, index => {
    expect(index.search("watershed")).toMatchObject([{ item: other.meta.id }]);
    expect(index.search("tributary")).toEqual([]);
  });
});
