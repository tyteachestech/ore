import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act, useEffect } from "react";
import { withRoot } from "./fixtures/root";
import { newRun, PartRecall, RecallRecap, useHeld } from "../src/PartRecall";
import type { Item, Skill, Try } from "../src/ore";
import { wakeOpenScreens } from "../src/util";

// F2300: the recap after Recall or Ten minutes offered "Review only <skill>'s exercises" with nothing due, and the
// press opened "All caught up". It offers Review once the skill's own review is known to hold something.
type Recap = { choices: () => string[]; focused: () => string; answer: (due: number) => Promise<void> };
const recap = (check: (r: Recap) => Promise<void>, readNext?: Item, rehearse?: { t: Try; go: () => void }) => withRoot(async (w, slot, root) => {
  let reply = (_: unknown) => {};
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: (_: string, { args }: { args: string[] }) => {
    expect(args.slice(0, 2)).toEqual(["due", "--review"]);
    return new Promise((r) => (reply = r));
  } } });
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={{ id: "story", name: "Storytelling", goal: "Tell one" } as Skill} run={newRun()} rehearse={rehearse} readNext={readNext} onDig={readNext && (() => {})} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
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

/** A recall already compared: what `useHeld` keeps of one he left and came back to. */
function Compared({ r }: { r: { text: string; lines: string[]; left_out: number[] } }) {
  const [, set] = useHeld<unknown>("stats 0 How sure is a mean state", null);
  useEffect(() => set({ at: "compared", r }), []);
  return null;
}

test("Recall shows his note's lines as the note does, beside what he wrote and in the recap: formulas set, no backslash before a dash", () => withRoot(async (w, slot, root) => {
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => [] } });
  const lines = ["Standard error: $$SE = \\frac{s}{\\sqrt{n}}$$ and the interval", "\\- skew needs a larger n"];
  const skill = { id: "stats", name: "Statistics" } as Skill;
  await act(async () => root.render(<Compared r={{ text: "The sd over root n", lines, left_out: [2] }} />));
  await act(async () => root.render(<TooltipProvider><PartRecall
    skill={skill} at={0} part="How sure is a mean" lines={lines} blocked={false}
    add={async () => false} onRun={() => {}} onOpenAt={() => {}} onNext={() => {}} onRecap={() => {}} onClose={() => {}}
  /></TooltipProvider>));
  expect(slot.querySelectorAll(".theirs li .katex")).toHaveLength(1);
  expect(slot.querySelectorAll(".theirs li")[1]!.textContent).toBe("- skew needs a larger n (you left this out)");
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={skill} run={{ ...newRun(), missed: [lines[1]!] }} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
  expect(slot.querySelector(".recap-did")!.textContent).toContain("Left out: “- skew needs a larger n”");
}));

test("a planned try comes first in the recap, in place of Back, which the link at the top still is", async () => {
  let went = 0;
  await recap(async (r) => {
    expect(r.choices()).toEqual(["Rehearse your try: Open on the change"]);
    expect(document.querySelector(".recap-choice .p")?.textContent).toBe("When I start a talk");
    await r.answer(2);
    expect(r.choices()).toEqual(["Rehearse your try: Open on the change", REVIEW]);
    await act(async () => document.querySelector<HTMLElement>(".recap-choice")!.click());
    expect(went).toBe(1);
    expect(document.querySelector(".skill-back")?.textContent).toBe("Note");
  }, undefined, { t: { id: "t", status: "open", note: "Open on the change", when: "I start a talk" } as unknown as Try, go: () => went++ });
});
