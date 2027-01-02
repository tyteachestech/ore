import { TooltipProvider } from "@radix-ui/react-tooltip";
import { expect, test } from "bun:test";
import { act } from "react";
import type { Skill } from "../src/ore";
import type { Notify } from "../src/util";
import { withRoot } from "./fixtures/root";
import { forget } from "./fixtures/stub";

test("Recall follows its wording through a Reader trip, failed Undo, Undo and Redo, only in its own run", () => withRoot(async (w, slot, root) => {
  const { useSkillRecall } = await import("../src/skill/recall-run");
  const { hold } = await import("../src/PartRecall");
  const { useNotes } = await import("../src/Notes");
  const skill = { id: "wording", name: "Teaching" } as Skill;
  const part = "Retrieval", lines = ["Quiz first."], text = "Ask before explaining.";
  let file = "## Retrieval\n\nQuiz first.", fail = false;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args, stdin }: { args: string[]; stdin?: string }) => {
    if (args[0] !== "notes") return [];
    if (stdin) {
      if (fail) throw "Disk full";
      file = JSON.parse(stdin).set;
    }
    if (args.includes(`--append=${text}`)) file += "\n\n" + text;
    return { text: file, dir: "/lib", added: true };
  } } });
  let undo!: () => Promise<unknown>, redo!: () => Promise<unknown>;
  const notify: Notify = (name, _, back, again) => {
    if (name.startsWith("Added")) [undo, redo] = [back!, again!];
    return forget();
  };
  let recall!: ReturnType<typeof useSkillRecall>;
  function Page() {
    const notes = useNotes({ skill: skill.id }, notify);
    recall = useSkillRecall({
      skill, notes, parts: [{ heading: part, depth: 2, lines }], tries: { ts: [] } as never,
      blocked: false, notify, host: { current: slot }, toPart() {}, tenButton: () => null, onOpenSource() {}, onPassage() {}, onRehearse() {},
    });
    return <TooltipProvider>{recall.view}</TooltipProvider>;
  }
  const start = () => act(async () => {
    recall.start(0);
    hold("wording 0 Retrieval state", { at: "compared", r: { id: "attempt", part, text, lines, left_out: [] } });
  });
  const add = () => slot.querySelector<HTMLButtonElement>(".part-acts .btn")!;
  await act(async () => root.render(<Page />));
  await start();
  await act(async () => add().click());
  expect(file).toContain(text);
  expect(add().disabled).toBe(true);
  await act(async () => root.render(null));
  await act(async () => root.render(<Page />));
  fail = true;
  await act(async () => { await expect(undo()).rejects.toBeDefined(); });
  expect(add().disabled).toBe(true);
  fail = false;
  await act(async () => { await undo(); });
  expect(file).not.toContain(text);
  expect(add().disabled).toBe(false);
  await act(async () => { await redo(); });
  expect(add().disabled).toBe(true);
  await act(async () => slot.querySelector<HTMLButtonElement>(".part-acts .pill-btn")!.click());
  expect(slot.textContent).toContain("Added your wording to Retrieval");
  await act(async () => { await undo(); });
  expect(slot.textContent).not.toContain("Added your wording");
  await start();
  await act(async () => { await redo(); });
  expect(add().disabled).toBe(false);
}));
