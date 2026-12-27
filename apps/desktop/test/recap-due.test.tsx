import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { newRun, PartRecall, RecallRecap } from "../src/PartRecall";
import type { Item, Skill } from "../src/ore";
import { wakeOpenScreens } from "../src/util";

// F2300: the recap after Recall or Ten minutes offered "Review only <skill>'s exercises" with nothing due, and the
// press opened "All caught up". It offers Review once the skill's own review is known to hold something.
type Recap = { choices: () => string[]; focused: () => string; answer: (due: number) => Promise<void> };
const recap = (check: (r: Recap) => Promise<void>, readNext?: Item) => withRoot(async (w, slot, root) => {
  let reply = (_: unknown) => {};
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: (_: string, { args }: { args: string[] }) => {
    expect(args.slice(0, 2)).toEqual(["due", "--review"]);
    return new Promise((r) => (reply = r));
  } } });
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={{ id: "story", name: "Storytelling", goal: "Tell one" } as Skill} run={newRun()} readNext={readNext} onDig={readNext && (() => {})} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
  await check({
    choices: () => [...slot.querySelectorAll(".recap-choice .t")].map((b) => b.textContent ?? ""),
    focused: () => document.activeElement?.querySelector(".t")?.textContent ?? "",
    answer: (due) => act(async () => reply(Array.from({ length: due }, () => ({})))),
  });
});
const REVIEW = "Review only Storytelling’s exercises", BACK = "Back to the note";

test("the recap offers Review only a skill's exercises once some are known to be due (F2300)", () => recap(async (r) => {
  expect(r.choices()).toEqual([BACK]);
  await r.answer(3);
  expect(r.choices()).toEqual([REVIEW, BACK]);
  expect(r.focused()).toBe(REVIEW); // the first choice has the keys
  // A count that only changes leaves the keys on Back, where he tabbed.
  document.querySelector<HTMLElement>(".recap-choice:last-child")!.focus();
  await act(async () => wakeOpenScreens());
  await r.answer(2);
  expect(r.focused()).toBe(BACK);
  // He reviews them all, by ⌘R from here: Review goes, and the keys it held stay in the recap.
  document.querySelector<HTMLElement>(".recap-choice")!.focus();
  await act(async () => wakeOpenScreens());
  await r.answer(0);
  expect(r.choices()).toEqual([BACK]);
  expect(r.focused()).toBe(BACK);
}));

test("the recap's late Review leaves the keys on the choice he tabbed to (F2300)", () => recap(async (r) => {
  const read = [...document.querySelectorAll<HTMLElement>(".recap-choice")][1]!;
  read.focus();
  await r.answer(3);
  expect(r.choices()).toHaveLength(4);
  expect(r.focused()).toBe("Read next: Cues");
}, { id: "cues", title: "Cues" } as Item));

test("an open recall keeps its original heading when sync inserts another part above it", () => withRoot(async (_, slot, root) => {
  const show = (heading: string) => act(async () => root.render(<TooltipProvider><PartRecall
    skill={{ id: "story", name: "Storytelling" } as Skill} at={0} part={heading} lines={[`About ${heading}.`]} blocked={false}
    add={async () => false} onRun={() => {}} onOpenAt={() => {}} onNext={() => {}} onRecap={() => {}} onClose={() => {}}
  /></TooltipProvider>));
  await show("Beginnings");
  await show("Examples");
  expect(slot.querySelector("h2")?.textContent).toBe("Beginnings");
}));
