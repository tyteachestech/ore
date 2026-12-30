// bun codex-out/state/elm-recall.ts
// Keep the same skill page mounted as the learner goes through Recall and back.
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init";
import { setNotes } from "../../packages/core/src/notes";
import { readPartRecalls } from "../../packages/core/src/parts";
import { recallPart } from "../../packages/core/src/ai/part-recall";

const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLTextAreaElement", "Element", "Node", "CustomEvent", "Event",
  "navigator", "CSS", "localStorage", "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame",
  "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { useRecalls, cameWords } = await import("../../apps/desktop/src/skill/RecallMenu");
const { ore, opt } = await import("../../apps/desktop/src/ore");
const root = mkdtempSync(join(import.meta.dir, "elm-rec-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
const slot = document.createElement("div");
document.body.append(slot);
const app = createRoot(slot);
try {
  mkdirSync(join(root, ".git"));
  const skill = "writing";
  const lib = await initLibrary(root, [{ id: skill, name: "Writing", priority: "P2" }]);
  const lines = ["Open with a question.", "Tell a story."];
  const part = "Openings";
  await setNotes(lib, { skill }, "## Openings\n\n" + lines.join("\n\n"));
  await recallPart(lib, skill, part, lines[0]!, 0, [lines[1]!]);
  w.__TAURI_INTERNALS__ = { invoke: async (_: string, { args }: { args: string[] }) => {
    assert.equal(args[0], "recall-part");
    if (args.includes("--list")) return readPartRecalls(lib, skill);
    const flag = (k: string) => args.find(s => s.startsWith("--" + k + "="))!.slice(k.length + 3);
    // The iPhone's self-marked command. No AI.
    return recallPart(lib, skill, flag("part"), flag("text"), Number(flag("at")) - 1, JSON.parse(flag("left-out")));
  }};
  function Page() { return h("small", null, cameWords(useRecalls(skill).get(part))); }
  const render = (key: string) => act(async () => app.render(h(Page, { key })));
  await render("visit");
  assert.match(slot.textContent!, /^1 line came/);
  await act(async () => {
    // PartRecall.tsx:120, the command issued on "I had them all".
    await ore("recall-part", skill, opt("part", part), opt("at", "1"), opt("text", lines.join(" ")), opt("left-out", JSON.stringify({ lines, left_out: [] })));
  });
  await render("visit");
  const shown = slot.textContent;
  const expected = cameWords(readPartRecalls(lib, skill).at(-1));
  await render("new-visit");
  console.log({ shown, expected, afterLeavingAndReturning: slot.textContent });
  assert.equal(slot.textContent, expected);
  assert.equal(shown, expected, "The open note must show this recall, not the preceding one");
} finally {
  await act(async () => app.unmount());
  await w.happyDOM.close();
  rmSync(root, { recursive: true, force: true });
}
