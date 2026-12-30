// bun codex-out/state/elm-ten.ts
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { initLibrary } from "../../packages/core/src/init";
import { getNotes, setNotes } from "../../packages/core/src/notes";
import { noteParts, readPartRecalls } from "../../packages/core/src/parts";
import { recallPart } from "../../packages/core/src/ai/part-recall";
import { pickPart } from "../../apps/desktop/src/ten-minutes";

const root = mkdtempSync(join(import.meta.dir, "elm-ten-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
try {
  mkdirSync(join(root, ".git"));
  const skill = "writing";
  const lib = await initLibrary(root, [{ id: skill, name: "Writing", priority: "P2" }]);
  await setNotes(lib, { skill }, "## Examples\n\nAsk a question.\n\n## Examples\n\nTell a story.");
  const next = () => pickPart(noteParts(getNotes(lib, { skill }).text), readPartRecalls(lib, skill));
  assert.equal(next(), 0);
  // Self-marking, as on iPhone. Supplying [] skips the AI entirely.
  await recallPart(lib, skill, "Examples", "Ask a question.", 0, []);
  const saved = readPartRecalls(lib, skill);
  assert.deepEqual(saved.map(s => s.lines), [["Ask a question."]]);
  console.log("Actually recalled", saved[0]!.lines, "Next chosen", noteParts(getNotes(lib, { skill }).text)[next()!]!.lines);
  assert.equal(next(), 1, "Ten minutes must choose the part that has never been recalled");
} finally {
  rmSync(root, { recursive: true, force: true });
}
