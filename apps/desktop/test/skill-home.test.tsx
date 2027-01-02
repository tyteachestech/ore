import { expect, test } from "bun:test";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { Window } from "happy-dom";
import { act } from "react";
import type { Item, Skill, Try } from "../src/ore";
import { drafts } from "../src/review-drafts";
import { SkillHome, useSkillOpening, type SkillHomeProps } from "../src/skill/SkillHome";
import { withRoot } from "./fixtures/root";

const nothing = () => {};
const source = { id: "source", title: "Story spine", status: "reading", type: "article", words: 300, skills: ["learning"] } as unknown as Item;
const next = { ...source, id: "next", title: "Show, do not tell", status: "inbox" } as Item;
/** Everything on the page read, with a source he is in, one more, and no tries. */
const loaded: SkillHomeProps = {
  skill: { id: "learning", name: "Learning" } as Skill, first: null, toread: [source, next], past: 0, questions: [], tries: [] as Try[], parts: [], written: false, since: 0, recalls: [],
  failed: { sources: false, tries: false, questions: false, note: false }, blocked: false,
  onReview: nothing, onRead: nothing, onReading: nothing, onPast: nothing, onAdd: nothing, onTry: nothing, onTries: nothing, onPlan: async () => true, onQuestion: nothing, onQuestions: nothing, onAsk: nothing, onNote: nothing, onPart: nothing, onCopy: nothing, onWrite: nothing,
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

/** Types into a field as he does. */
const type = (w: Window, el: HTMLTextAreaElement, words: string) => act(async () => {
  el.focus();
  Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(el, words);
  el.dispatchEvent(new w.Event("input", { bubbles: true }) as unknown as Event);
  el.dispatchEvent(new w.KeyboardEvent("keyup", { bubbles: true }) as unknown as Event); // React read no DOM as it loaded, so it hears a change by the keys
});
const draw = (root: { render: (n: React.ReactNode) => void }, props: Partial<SkillHomeProps>) =>
  act(async () => root.render(<TooltipProvider><SkillHome {...loaded} {...props} /></TooltipProvider>));

test("an answer typed under the question due is Review's own draft, goes with Check answer, and nothing typed still starts a review", () => withRoot(async (w, slot, root) => {
  const first = { id: "typed-here", question: "Why does spacing work?", kind: "prompt" as const };
  const started: unknown[][] = [];
  const props = { first, onReview: (...a: unknown[]) => void started.push(a) };
  await draw(root, props);
  const field = () => slot.querySelector<HTMLTextAreaElement>(".sh-answer")!;
  const go = () => slot.querySelector<HTMLButtonElement>(".home-go")!;
  expect(go().textContent).toBe("Start review");
  await type(w, field(), "Forgetting makes recall harder");
  expect(drafts.answers(first).active?.text).toBe("Forgetting makes recall harder");
  expect(go().textContent).toBe("Check answer");
  await act(async () => go().click());
  expect(started).toEqual([[false, "check"]]);
  // Review types in the same draft; the overview shows what is there once Review closes.
  await draw(root, { ...props, blocked: true });
  drafts.keep(first, "Forgetting makes recall harder, and hard recall lasts");
  await draw(root, props);
  expect(field().value).toBe("Forgetting makes recall harder, and hard recall lasts");
  // Rated: the next question starts blank.
  drafts.delete(first.id);
  await draw(root, { ...props, first: { ...first, id: "next-one", question: "What is interleaving?" } });
  expect([field().value, go().textContent]).toEqual(["", "Start review"]);
}));

test("↵ checks a Fact and is a new line in an Explain answer; a question about a hidden part of a picture takes no answer without the picture", () => withRoot(async (w, slot, root) => {
  const started: unknown[][] = [];
  const at = (first: SkillHomeProps["first"]) => draw(root, { first, onReview: (...a: unknown[]) => void started.push(a) });
  const enter = () => act(async () => void slot.querySelector(".sh-answer")!.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }) as unknown as Event));
  await at({ id: "a-fact", question: "Who?", kind: "card" });
  await enter();
  expect(started).toHaveLength(0); // nothing typed: nothing to check
  await type(w, slot.querySelector<HTMLTextAreaElement>(".sh-answer")!, "Bjork");
  await enter();
  expect(started).toEqual([[false, "check"]]);
  await at({ id: "an-explain", question: "Why?", kind: "prompt" });
  await type(w, slot.querySelector<HTMLTextAreaElement>(".sh-answer")!, "Because");
  await enter();
  expect(started).toHaveLength(1);
  await at({ id: "a-figure", question: "What is here?", kind: "card", figure_file: "x.png" });
  expect(slot.querySelector(".sh-answer")).toBeNull();
  await at({ id: "a-picture", question: "What does this do?\n\n![](images/a.png)", kind: "prompt" });
  expect(slot.querySelector(".sh-answer")).toBeNull(); // the overview draws neither pictures nor blocks
  for (const id of ["a-fact", "an-explain"]) drafts.delete(id);
}));

test("a new skill keeps the page's shapes: a title for a cover with no picture, or one that can't be read, and a blank sentence and page", () => withRoot(async (_w, slot, root) => {
  await draw(root, {});
  expect(slot.querySelector("button.sh-cover .sh-face b")?.textContent).toBe("Show, do not tell");
  expect(slot.querySelector(".sh-lead .desk-pic")).toBeNull(); // never a blank box over the title
  expect(slot.querySelectorAll(".sh-blank, .sh-sheet")).toHaveLength(2);
  await draw(root, { toread: [source, { ...next, thumbnail: "data:image/png;base64,broken" }] });
  expect(slot.querySelector("button.sh-cover .sh-face")).toBeNull();
  await act(async () => void slot.querySelector("button.sh-cover img")!.dispatchEvent(new Event("error")));
  expect(slot.querySelector("button.sh-cover .sh-face b")?.textContent).toBe("Show, do not tell");
}));

test("the source shown large is not under Reading too, and with no other one Reading asks for the next", () => withRoot(async (_w, slot, root) => {
  await draw(root, {});
  expect(slot.querySelector(".sh-ask")?.textContent).toBe("Story spine");
  expect([...slot.querySelectorAll(".sh-cover .t")].map((t) => t.textContent)).toEqual(["Show, do not tell"]);
  await draw(root, { toread: [source] });
  expect(slot.querySelectorAll(".sh-cover")).toHaveLength(0);
  expect(slot.querySelector(".sh-read")?.textContent).toContain("Add something to read");
}));

test("a try that is only an idea is planned on the overview: Plan it asks for its When, then saves it", () => withRoot(async (w, slot, root) => {
  const idea = { id: "an-idea", status: "open", note: "Tell it as a story", ts: "2027-01-01T00:00:00Z", rev: 1 } as unknown as Try;
  const plans: [string, string][] = [], opened: string[] = [];
  const props = { tries: [idea], onTry: (id: string) => void opened.push(id), onPlan: async (t: Try, when: string) => (plans.push([t.id, when]), true) };
  await draw(root, props);
  expect(slot.querySelector(".sh-steps")).toBeNull();
  const field = () => slot.querySelector<HTMLTextAreaElement>(".sh-try .field")!;
  const verb = () => slot.querySelector<HTMLButtonElement>(".sh-try .sh-verb")!;
  await act(async () => verb().click());
  expect(document.activeElement).toBe(field());
  await act(async () => field().click());
  expect([plans, opened]).toEqual([[], []]); // a press in the field is no press on the try
  await type(w, field(), "I open a talk");
  await act(async () => verb().click());
  expect([plans, opened]).toEqual([[["an-idea", "I open a talk"]], []]);
  await draw(root, { ...props, tries: [{ ...idea, when: "I open a talk" }] });
  expect([field(), verb().textContent]).toEqual([null as never, "I used it"]);
  expect(slot.querySelector(".sh-steps [aria-current]")?.textContent).toBe("Planned");
}));

test("words typed for the same question in another window show here before he types over them, and a long pause is not time spent", () => withRoot(async (w, slot, root) => {
  const first = { id: "two-windows", question: "Why test yourself?", kind: "prompt" as const };
  const now = Date.now, start = now();
  try {
    await draw(root, { first });
    const field = () => slot.querySelector<HTMLTextAreaElement>(".sh-answer")!;
    drafts.keep(first, "Half an answer");
    await act(async () => void w.dispatchEvent(new w.Event("storage")));
    expect(field().value).toBe("Half an answer");
    Date.now = () => start;
    await type(w, field(), "Half an answer and");
    Date.now = () => start + 3600_000; // an hour with the phone locked
    await type(w, field(), "Half an answer and the rest");
    await act(async () => slot.querySelector<HTMLButtonElement>(".home-go")!.click());
    expect(drafts.answers(first).active?.elapsedMs).toBe(30_000);
  } finally {
    Date.now = now;
    drafts.delete(first.id);
  }
}));

test("the question he is answering stays while he types, and the new one comes once he leaves the field", () => withRoot(async (w, slot, root) => {
  let due = "What is spacing?";
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => args[0] === "due" ? { queue: [], first: { id: due, question: due, kind: "prompt" } } : null } });
  const Page = ({ n }: { n: number }) => {
    const opening = useSkillOpening({ id: `held-${n}`, name: "Held" } as Skill, false);
    return <TooltipProvider><SkillHome {...loaded} first={opening} /></TooltipProvider>;
  };
  const asked = () => slot.querySelector(".sh-ask")?.textContent;
  await act(async () => root.render(<Page n={1} />));
  await act(async () => void (await Bun.sleep(20)));
  expect(asked()).toBe("What is spacing?");
  await type(w, slot.querySelector<HTMLTextAreaElement>(".sh-answer")!, "Gaps");
  due = "What is interleaving?";
  await act(async () => root.render(<Page n={2} />)); // read again, as when the library changes under him
  await act(async () => void (await Bun.sleep(20)));
  expect(asked()).toBe("What is spacing?");
  await act(async () => { slot.querySelector<HTMLTextAreaElement>(".sh-answer")!.blur(); await Bun.sleep(1050); });
  expect(asked()).toBe("What is interleaving?");
  drafts.delete("What is spacing?");
}));
