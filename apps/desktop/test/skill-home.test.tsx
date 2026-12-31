import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act } from "react";
import type { Item, Skill, Try } from "../src/ore";
import { SkillHome, type SkillHomeProps } from "../src/skill/SkillHome";
import { withRoot } from "./fixtures/root";

const nothing = () => {};
const source = { id: "source", title: "Story spine", status: "reading", type: "article", words: 300, skills: ["learning"] } as unknown as Item;
/** Everything on the page read, with one source and no tries. */
const loaded: SkillHomeProps = {
  skill: { id: "learning", name: "Learning" } as Skill, first: null, toread: [source], past: 0, questions: [], tries: [] as Try[], parts: [], written: false, since: 0, recalls: [],
  failed: { sources: false, tries: false, questions: false, note: false }, blocked: false,
  onReview: nothing, onRead: nothing, onReading: nothing, onAdd: nothing, onTry: nothing, onTries: nothing, onQuestion: nothing, onQuestions: nothing, onAsk: nothing, onNote: nothing, onPart: nothing, onWrite: nothing,
  menus: { source: () => [], try: () => [], question: () => [] },
};

test("a skill's covers wait for the next thing and the tries over them, so none moves from under his press", () => withRoot(async (_w, slot, root) => {
  const covers = async (props: Partial<SkillHomeProps>) => {
    await act(async () => root.render(<TooltipProvider><SkillHome {...loaded} {...props} /></TooltipProvider>));
    return slot.querySelectorAll("button.sh-cover").length;
  };
  expect(await covers({ tries: null })).toBe(0);
  expect(await covers({ first: undefined })).toBe(0);
  expect(await covers({})).toBe(1);
  // Tries that can't be read hold nothing back, and a slow read holds the page back a second at most.
  expect(await covers({ tries: null, failed: { ...loaded.failed, tries: true } })).toBe(1);
  expect(await covers({ tries: null })).toBe(0);
  await act(async () => { await Bun.sleep(1100); });
  expect(slot.querySelectorAll("button.sh-cover")).toHaveLength(1);
}));
