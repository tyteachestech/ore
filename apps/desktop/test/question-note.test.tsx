import { expect, test } from "bun:test";
import { withRoot } from "./fixtures/root";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act } from "react";
import { noteParts } from "../../../packages/core/src/note-parts";
import { drafts } from "../src/Questions";
import { citesOf } from "../src/skill/Margin";
import { QuestionsView } from "../src/skill/QuestionsView";
import { canRecall } from "../src/skill/RecallMenu";
import type { Question, Skill } from "../src/ore";

// Month 7: an answer to a skill whose note had no heading never reached the note, though the button said it would, and one
// he pieced together himself was signed with the book he had only asked the question in, which said the opposite.
test("his answer goes into a note with no heading, signed with the sources of its pieces and no other", () => withRoot(async (w, slot, root) => {
  const answer = "The lead decides which problem matters. The how is theirs.";
  const asked = { id: "q", item: "taylor", item_title: "Scientific Management", exact: "no back talk", note: "What is left for a lead?", typed: false, ts: "2029-10-01T00:00:00Z", status: "open", matches: [], answers: undefined as object[] | undefined };
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (args[0] === "answer" ? { ...asked, status: "done", ...(saved && { answers: saved }) } : []) } });
  let saved: object[] | undefined;
  const put: unknown[][] = [], struck: string[] = [];
  let adds = true, undone: (() => Promise<void>) | undefined;
  const show = (key: string, text: string | null, over: object) => act(async () => (drafts.set("q", answer), root.render(<TooltipProvider><QuestionsView
    key={key} skill={{ id: "s", name: "Leading" } as Skill} qs={{ qs: [{ ...asked, answers: [], ...over } as unknown as Question], failed: null, retrying: false, reload() {}, retry() {}, writing() {} } as never}
    edits={{ setStatus() {}, remove() {}, reword: async () => true }} parts={noteParts(text ?? "")} cites={citesOf(text ?? "", noteParts(text ?? ""))} noteText={text}
    append={async (...a) => (put.push(a), adds)} strike={async (l) => void struck.push(l)} notify={((_m: string, _k: string, undo?: () => Promise<void>) => { undone = undo; }) as never} open="q" onOpen={() => {}} asking={false} onAsking={() => {}}
    onSource={() => {}} onPart={() => {}} onReview={() => {}} onAdded={() => {}} /></TooltipProvider>)));
  const send = async () => {
    await act(async () => [...slot.querySelectorAll("button")].find((b) => b.textContent!.startsWith("That’s my answer"))!.click());
    return put.splice(0).map((a) => a.slice(0, 3));
  };
  await show("plain", "In the moment: wait.", {});
  expect(await send()).toEqual([[`- ${answer}`, undefined, undefined]]);
  await show("pieces", "## Asking\n\nWait.", { answers: [{ ts: "2029-10-02T00:00:00Z", text: "One", item: "gitlab", item_title: "GitLab" }, { ts: "2029-10-03T00:00:00Z", text: "Two", item: "charity", item_title: "Charity [x]" }, { ts: "2029-10-04T00:00:00Z", text: "Mine" }] });
  expect(await send()).toEqual([[`- ${answer} ([GitLab](ore:item/gitlab), [Charity x](ore:item/charity))`, "Asking", 0]]);
  // A piece taken out just before is out of its line too.
  saved = [{ ts: "2029-10-02T00:00:00Z", text: "One", item: "gitlab" }, { ts: "2029-10-04T00:00:00Z", text: "Mine" }];
  await show("removed", "## Asking\n\nWait.", { answers: [{ ts: "2029-10-02T00:00:00Z", text: "One", item: "gitlab", item_title: "GitLab" }, { ts: "2029-10-03T00:00:00Z", text: "Two", item: "charity", item_title: "Charity" }] });
  expect(await send()).toEqual([[`- ${answer} ([GitLab](ore:item/gitlab))`, "Asking", 0]]);
  saved = undefined;
  // Undo takes the line back out only when the answer put it there.
  await act(async () => undone!());
  expect(struck.splice(0)).toHaveLength(1);
  adds = false;
  await show("had", "Wait.", {});
  await send();
  await act(async () => undone!());
  expect(struck).toEqual([]);
  adds = true;
  // Before the note is read nothing is put in it.
  await show("unread", null, {});
  expect(await send()).toEqual([]);
  // Once there it says so, with no heading to name; an older answer that never got there can still be added.
  const done = { status: "done", answers: [{ ts: "2029-10-05T00:00:00Z", text: answer }] };
  await show("in", `Wait.\n\n- ${answer}`, done);
  expect(slot.querySelector(".desk-earned button")?.textContent).toBe("In your note");
  await show("short", "- FSRS", { status: "done", answers: [{ ts: "2029-10-05T00:00:00Z", text: "FSRS" }] });
  expect(slot.querySelector(".desk-earned button")?.textContent).toBe("In your note");
  // Its sources after it, a year in one's name or not; and it is found in the part that has it, not one with a longer word.
  const short = { status: "done", answers: [{ ts: "2029-10-05T00:00:00Z", text: "Wait" }] };
  await show("cited", "## Lead\n\nKeep them waiting.\n\n## Asking\n\n- Wait ([Scheduling (2026)](ore:item/x), [GitLab](ore:item/gitlab))", short);
  expect(slot.querySelector(".desk-earned button")?.textContent).toBe("In your note, under Asking");
  await show("aside", "## Lead\n\n- Wait (as they do)\n\n## Asking\n\n- Wait", short);
  expect(slot.querySelector(".desk-earned button")?.textContent).toBe("In your note, under Asking");
  await show("longer", "- Wait for him", short);
  expect(slot.querySelector(".desk-put .settings-btn")).toBeTruthy();
  await show("out", "Wait.", done);
  await act(async () => slot.querySelector<HTMLButtonElement>(".desk-put .settings-btn")!.click());
  expect(put).toEqual([[`- ${answer}`, undefined, undefined]]);
}));

test("a new skill asks him to write what he knows until there is something to recall, goal or not", () => {
  const skill = { id: "s", name: "Writing", goal: "Write so a stranger follows" } as Skill;
  expect(canRecall(skill, [], [], undefined, false)).toBe(false);
  expect(canRecall(skill, [], [], undefined, true)).toBe(true);
  expect(canRecall({ ...skill, goal: undefined } as Skill, [], [], undefined, true)).toBe(false);
});

test("a saved question and its Undo and Redo refresh the list without closing a newer question", () => withRoot(async (w, slot, root) => {
  const saved = Promise.withResolvers<void>();
  const writes: string[] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    writes.push(args[0]!);
    if (args[0] === "snippet") await saved.promise;
    return { annotation: { id: "q" } };
  } } });
  let closed = 0, reloads = 0;
  let undo: () => Promise<void>, redo: () => Promise<void>;
  const open = (key: string) => act(async () => root.render(<TooltipProvider><QuestionsView
    key={key} skill={{ id: "s", name: "Learning" } as Skill} qs={{ qs: [], reload: () => reloads++ } as never}
    edits={{ setStatus() {}, remove() {}, reword: async () => true }} parts={[]} cites={[]} noteText="" append={async () => true} strike={async () => {}}
    notify={((_m: string, _k: string, u: typeof undo, r: typeof redo) => { undo = u; redo = r; }) as never}
    open={null} onOpen={() => {}} asking onAsking={(on) => { if (!on) closed++; }}
    onSource={() => {}} onPart={() => {}} onReview={() => {}} onAdded={() => {}} /></TooltipProvider>));
  const type = async (words: string) => {
    const input = slot.querySelector<HTMLInputElement>(".q-ask input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value")!.set!.call(input, words);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new w.KeyboardEvent("keyup", { bubbles: true }) as unknown as Event);
    });
    return input;
  };
  await open("first");
  const first = await type("Which prompts promote transfer?");
  await act(async () => void first.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event));
  expect(first.readOnly).toBe(true);
  await open("second");
  const second = await type("How could I test this next week?");
  await act(async () => saved.resolve());
  expect(reloads).toBe(1);
  expect(closed).toBe(0);
  await act(async () => undo());
  await act(async () => redo());
  expect(reloads).toBe(3);
  expect(closed).toBe(0);
  expect(second.value).toBe("How could I test this next week?");
  expect(document.activeElement).toBe(second);
  expect(writes).toEqual(["snippet", "annotate", "annotate"]);
}));
