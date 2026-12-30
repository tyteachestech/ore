import { expect, test } from "bun:test";
import { act } from "react";
import { withRoot } from "./fixtures/root";
import { HintProvider } from "../src/Hint";
import type { TutorChat, TutorTurn } from "../src/Tutor";

test("a reading starter takes the selected words once and leaves the typed draft and its files", () => withRoot(async (_, slot, root) => {
  const { Tutor } = await import("../src/Tutor");
  const sent: TutorTurn[] = [];
  const files = [{ path: "log.txt", kind: "text", name: "log.txt" }];
  const chat = {
    draft: { input: "My question", mentions: [], files },
    carry: [], turns: [], ask: (turn: TutorTurn) => sent.push(turn), setDraft() {},
  } as unknown as TutorChat;
  const words = "Withhold the notes.";
  await act(async () => root.render(<HintProvider>
    <Tutor chat={chat} docked={false} onFit={() => {}} reading={{ id: "s", title: "Controls", skills: [] }}
      selection={words} lastSelection={() => words} skillPage={null} sources={[]} skills={[]}
      onOpen={() => {}} onClose={() => {}} onQuiz={() => {}} onWrite={() => {}} />
  </HintProvider>));
  await act(async () => slot.querySelector<HTMLButtonElement>(".tutor-starters button")!.click());
  expect(sent[0]).toMatchObject({ message: "Explain this simply", selected: words, item: "s" });
  expect(sent[0]?.files).toBeUndefined();
  expect(slot.querySelector('[aria-label="Leave the selected words out"]')).toBeNull();
  expect(slot.querySelector("textarea")!.value).toBe("My question");
  await act(async () => slot.querySelector<HTMLButtonElement>(".ask-send")!.click());
  expect(sent[1]).toMatchObject({ message: "My question", files });
  expect(sent[1]?.selected).toBeUndefined();
}));
