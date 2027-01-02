import { expect, jest, test } from "bun:test";
import { act } from "react";
import { HintProvider } from "../src/Hint";
import type { Question, Skill } from "../src/ore";
import { SkillHome, type SkillHomeProps } from "../src/skill/SkillHome";
import { withRoot } from "./fixtures/root";

const ok = { sources: false, tries: false, questions: false, note: false };
const noop = () => {};
const overview: SkillHomeProps = {
  skill: { id: "writing", name: "Writing" } as Skill, first: null, toread: [], past: 0,
  questions: [], tries: [], parts: [], written: false, since: 0, recalls: [], failed: ok, blocked: false,
  onReview: noop, onRead: noop, onReading: noop, onPast: noop, onAdd: noop, onTry: noop, onTries: noop, onPlan: async () => true,
  onQuestion: noop, onQuestions: noop, onAsk: noop, onNote: noop, onPart: noop, onCopy: noop, onWrite: noop,
  menus: { source: () => [], try: () => [], question: () => [] },
};

test("Tries and Questions show their own delayed waits until each loads or fails", () => withRoot(async (_, slot, root) => {
  const show = (props: Partial<SkillHomeProps>) => act(async () => root.render(
    <HintProvider><SkillHome {...overview} {...props} /></HintProvider>
  ));
  const waits = () => [...slot.querySelectorAll("[role=status]")].map((s) => s.textContent);
  jest.useFakeTimers();
  try {
    await show({ tries: null, questions: null });
    expect(waits()).toEqual([]);
    await act(async () => void jest.advanceTimersByTime(500));
    // Questions stand under the tries: they hold their place a second, then say their own wait.
    expect(waits()).toEqual(["Loading tries…"]);
    for (const ms of [600, 400]) await act(async () => void jest.advanceTimersByTime(ms));
    expect(waits()).toEqual(["Loading tries…", "Loading questions…"]);
    await show({ tries: null });
    expect(waits()).toEqual(["Loading tries…"]);
    expect(slot.querySelector(".sh-asks .sh-first")?.textContent).toBe("Ask a question");
    await show({ questions: null });
    await act(async () => void jest.advanceTimersByTime(500));
    expect(waits()).toEqual(["Loading questions…"]);
    expect(slot.querySelector(".sh-try .sh-blank")?.textContent).toBe("When  I’ll ");
    await show({ tries: null, questions: null, failed: { ...ok, questions: true, tries: true } });
    expect(waits()).toEqual([]);
    expect(slot.querySelector(".sh-asks .sh-first")?.textContent).toBe("Your questions didn’t load");
    expect(slot.querySelector(".sh-try .sh-first")?.textContent).toBe("Your tries didn’t load");
  } finally {
    jest.useRealTimers();
  }
}));

test("Questions offers Ask once, including when every question is done", () => withRoot(async (_, slot, root) => {
  const check = async (questions: SkillHomeProps["questions"], failed: boolean, invitation: boolean) => {
    await act(async () => root.render(<HintProvider>
      <SkillHome {...overview} questions={questions} failed={{ ...ok, questions: failed }} />
    </HintProvider>));
    const buttons = [...slot.querySelectorAll<HTMLButtonElement>(".sh-asks button")];
    const ask = buttons.filter((b) => (b.getAttribute("aria-label") || b.textContent) === "Ask a question");
    expect(ask).toHaveLength(1);
    expect(ask[0]!.matches(".sh-first")).toBe(invitation);
    expect(slot.querySelector(".sh-asks .sh-name")?.textContent).toBe("Questions");
  };
  const q: Question = {
    id: "q", item: "item", item_title: "Practice", rev: 1, ts: "2026-12-30T12:00:00Z", intent: "question", status: "open",
    exact: "Why?", prefix: "", suffix: "", start: 0, end: 4, typed: true, answers: [], matches: [],
  };
  await check([], false, true);
  await check([{ ...q, status: "done" }], false, true);
  await check([q], false, false);
  await check(null, false, false);
  await check(null, true, false);
}));
