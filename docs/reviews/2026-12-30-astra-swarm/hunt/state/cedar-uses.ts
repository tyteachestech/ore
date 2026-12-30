// bun codex-out/state/cedar-uses.ts [newer|failure|control]
// The same window history and inverse as the skill page, against a scratch on-disk try.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { defaultSkillsYaml } from "../../packages/core/src/skills";
import { addTry, markTried, listTries, tryView, reflections } from "../../packages/core/src/tries";
import { History } from "../../apps/desktop/src/history";

const mode = process.argv[2] ?? "newer";
const lib = { root: mkdtempSync(join(import.meta.dir, "cedar-uses-")) };
try {
  process.env.ORE_LIBRARY = lib.root;
  process.env.ORE_NO_ENRICH = "1";
  process.env.ORE_DEVICE = "example";
  for (const dir of ["items", "reviews", "cards", ".ore", ".index"]) mkdirSync(join(lib.root, dir));
  const skill = "math";
  writeFileSync(join(lib.root, "skills.yaml"), defaultSkillsYaml([{ id: skill, name: "Math", priority: "P2" }]));
  const { tried } = await addTry(lib, { skill, plan: "Draw the triangle." });
  const first = "Label the right angle.", second = "Use a longer side.", third = "Draw a diagram on the board.";
  await markTried(lib, tried.id, { reflection: first, again: true, at: "2026-12-01T00:00:00.000Z" });
  const read = () => listTries(lib, { skill })[0]!;
  const description = () => {
    const t = read();
    return { status: t.status, words: reflections(t), plan: t.note };
  };
  let undos = 0;
  // No browser or CLI. Pass through just the commands this step makes.
  const { writeUse } = await import("../../apps/desktop/src/Forge");
  (globalThis as any).window = { __TAURI_INTERNALS__: {
    invoke: async (cmd: string, { args }: { args: string[] }) => {
      if (cmd !== "ore" || args[0] !== "tried") throw new Error("Unexpected call");
      const val = (key: string) => args.find((s) => s.startsWith("--" + key + "="))?.slice(key.length + 3);
      const undo = args.includes("--undo");
      if (undo && ++undos === 2 && mode === "failure") throw new Error("Deliberate write failure");
      const result = await markTried(lib, args[1]!, { undo, reflection: val("text"), next: val("next"), ifPlan: val("if-plan"), again: args.includes("--again"), at: val("at"), last: val("last"), mine: args.includes("--mine") });
      return tryView(result.item, result.tried);
    },
  }};
  const step = writeUse(read(), second, false);
  const before = description();
  await step.run();
  if (mode === "newer") {
    // A later write from outside this window, as if from the phone or the CLI.
    await markTried(lib, tried.id, { reflection: third, next: "Label each side.", at: new Date(Date.now() + 10_000).toISOString() });
  }
  const afterSave = description();
  let signal: (e?: unknown) => void;
  const history = new History((_, e) => signal(e), () => signal());
  history.push({ message: step.msg, undo: step.undo, redo: step.run });
  const reverse = () => new Promise<unknown>((resolve, reject) => {
    signal = resolve;
    if (!history.undo()) reject(new Error("No Undo available"));
  });
  const failure = await reverse();
  const afterFirstUndo = description();
  if (mode === "failure" && failure && history.canUndo) await reverse();
  const after = description();
  console.log({ mode, before, afterSave, failure: String(failure ?? ""), afterFirstUndo, after });
  if (mode === "newer") {
    if (!after.words.includes(third) || after.plan !== "Label each side.") throw new Error("Undo erased the other writer’s reflection and plan");
  } else if (JSON.stringify(after) !== JSON.stringify(before)) {
    throw new Error("Undo did not restore the earlier try");
  }
} finally {
  rmSync(lib.root, { recursive: true, force: true });
}
