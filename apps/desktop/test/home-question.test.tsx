import { expect, jest, test } from "bun:test";
import { act } from "react";
import { dropAhead } from "../src/ahead";
import { HintProvider } from "../src/Hint";
import { Home } from "../src/Home";
import type { Skill, Today } from "../src/ore";
import { rememberToday } from "../src/ReviewPick";
import { withRoot } from "./fixtures/root";

test("Home explains a slow first question after today arrives, then clears the status", () => withRoot(async (w, slot, root) => {
  const today = { due: 1, counts: true, skills: [{ skill: "writing", due: 1 }], week: [], unreadable: [], active_ms: 0, goal_ms: 600_000 } as unknown as Today;
  rememberToday(today);
  const due = Promise.withResolvers<unknown>();
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
    args[0] === "today" ? today : args[0] === "due" ? due.promise : [] } });
  const status = () => slot.querySelector(".home-said [role=status]");
  jest.useFakeTimers();
  try {
    await act(async () => root.render(<HintProvider>
      <Home notify={(() => {}) as never} items={[]} skills={[{ id: "writing", name: "Writing" } as Skill]} reload={0}
        onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} />
    </HintProvider>));
    expect(status()).toBeNull();
    await act(async () => void jest.advanceTimersByTime(1000));
    expect(status()?.textContent).toBe("Loading question…");
    expect(slot.querySelector(".home-acts")?.hasAttribute("data-away")).toBe(true);
    await act(async () => due.resolve({ first: { id: "one", question: "Where to begin?" }, queue: [{ skills: ["writing"] }] }));
    expect(status()).toBeNull();
    expect(slot.querySelector(".home-ask")?.textContent).toBe("Where to begin?");
  } finally {
    jest.useRealTimers();
    dropAhead();
  }
}));
