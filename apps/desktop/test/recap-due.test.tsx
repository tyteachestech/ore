import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { newRun, RecallRecap } from "../src/PartRecall";
import type { Skill } from "../src/ore";

// F2300: the recap after Recall or Ten minutes offered "Review only <skill>'s exercises" with nothing due, and the
// press opened "All caught up". It offers Review once the skill's own review is known to hold something.
const recap = (due: number, check: (choices: () => string[]) => void) => withRoot(async (w, slot, root) => {
  let answer = (_: unknown) => {};
  let asked: string[] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: (_: string, { args }: { args: string[] }) => (asked = args, new Promise((r) => (answer = r))) } });
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={{ id: "story", name: "Storytelling" } as Skill} run={newRun()} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
  const choices = () => [...slot.querySelectorAll(".recap-choice")].map((b) => b.textContent ?? "");
  expect(choices()).toEqual(["Back to the note"]);
  expect(asked.slice(0, 2)).toEqual(["due", "--review"]);
  await act(async () => answer(Array.from({ length: due }, () => ({}))));
  check(choices);
});

test("the recap offers Review only a skill's exercises once some are known to be due (F2300)", () => recap(3, (choices) => {
  expect(choices()[0]).toContain("Review only Storytelling’s exercises3 due now");
  // The first choice has the keys, also when it comes after the others.
  expect(document.activeElement?.textContent).toBe(choices()[0]!);
}));

test("the recap offers no Review with nothing due (F2300)", () => recap(0, (choices) => {
  expect(choices()).toEqual(["Back to the note"]);
  expect(document.activeElement?.textContent).toBe("Back to the note");
}));
