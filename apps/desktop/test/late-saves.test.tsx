import { afterAll, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { ANSWER_CHANGED } from "../../../packages/core/src/marks";
import type { Question, Skill } from "../src/ore";

// Words he types while an earlier save is still out: the late reply, or its failure, takes nothing he typed since.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const KEYS = ["window", "document", "HTMLElement", "HTMLTextAreaElement", "Element", "Node", "CustomEvent", "Event", "navigator", "localStorage", "MutationObserver", "ResizeObserver",
  "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"] as const;
const prior = KEYS.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of KEYS) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  KEYS.forEach((k, i) => (prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]));
});
let answer: (args: string[]) => unknown = () => null;
const calls: string[][] = [];
(w as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = { invoke: async (_: string, { args }: { args: string[] }) => (args[0] === "cards" ? [] : (calls.push(args), answer(args))) };
beforeEach(() => void (calls.length = 0));

const { createRoot } = await import("react-dom/client");
const { HintProvider } = await import("../src/Hint");
const { AddTry } = await import("../src/Forge");
const { Goal } = await import("../src/SkillPage");
const { announce, useAnswer } = await import("../src/Questions");
const { Stale } = await import("../src/history");
const { forget } = await import("./fixtures/stub");

function mount() {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  const field = () => box.querySelector("textarea")!;
  return {
    box, field,
    show: (el: React.ReactNode) => act(async () => root.render(<HintProvider>{el}</HintProvider>)),
    type: (v: string) => act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), v);
      field().dispatchEvent(new w.Event("input", { bubbles: true }) as unknown as Event);
    }),
    done: () => act(async () => (root.unmount(), box.remove())),
  };
}

test("a try whose add fails keeps the plan as he corrected it meanwhile", async () => {
  const t = mount();
  const out = Promise.withResolvers<boolean>();
  const form = () => <AddTry skill="writing" onAdd={() => out.promise} onClose={() => {}} />;
  await t.show(form());
  await t.type("First words");
  await act(async () => t.box.querySelector("button")!.click());
  await t.type("Corrected words");
  await act(async () => out.resolve(false));
  await t.show(null);
  await t.show(form());
  expect(t.field().value).toBe("Corrected words");
  await t.done();
});

test("a goal that fails to save leaves the field he opened again as he typed it", async () => {
  const t = mount();
  const out = Promise.withResolvers<void>();
  answer = () => out.promise;
  await t.show(<Goal skill={{ id: "cooking", name: "Cooking" } as Skill} onChanged={() => {}} notify={() => forget()} />);
  const open = () => act(async () => t.box.querySelector<HTMLElement>("[role=button]")!.click());
  await open();
  await t.type("A hot dinner");
  await act(async () => void t.field().dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event));
  await open();
  await t.type("Two courses in half an hour");
  await act(async () => out.reject("Disk full"));
  expect(t.field()?.value).toBe("Two courses in half an hour");
  await t.done();
});

const q = { id: "q1", item: "s1", exact: "Why?", status: "open", answers: [{ ts: "2026-12-01T00:00:00.000Z", text: "Old words" }], matches: [] } as unknown as Question;
type Step = { undo?: () => Promise<unknown>; redo?: () => Promise<unknown> };
/** One question's answer on screen, with the steps it puts on the history. */
function question(t: ReturnType<typeof mount>) {
  const steps: Step[] = [];
  const notify = ((_m: string, _k: string, undo?: Step["undo"], redo?: Step["redo"]) => (undo && steps.push({ undo, redo }), forget())) as unknown as Parameters<typeof useAnswer>[0]["notify"];
  let now!: ReturnType<typeof useAnswer>;
  const Probe = () => ((now = useAnswer({ q, notify, onSaved: (s, how) => announce(q, s, how, notify, () => {}) })), null);
  return { steps, get now() { return now; }, show: (key: number) => t.show(<Probe key={key} />) };
}

test("a piece of an answer that saves late leaves the next piece he is typing", async () => {
  const t = mount(), a = question(t);
  const out = Promise.withResolvers<void>();
  answer = async () => (await out.promise, { ...q, answers: [...q.answers, { ts: "2026-12-02T00:00:00.000Z", text: "First piece" }] });
  await a.show(1);
  await act(async () => a.now.setText("First piece"));
  let sent!: Promise<void>;
  await act(async () => void (sent = a.now.send("contribution")));
  await a.show(2); // to another question and back
  await act(async () => a.now.setText("Second piece"));
  await act(async () => (out.resolve(), sent));
  await a.show(3);
  expect(a.now.text).toBe("Second piece");
  await act(async () => a.now.setText(""));
  await t.done();
});

test("Undo of a piece of his answer says which words it takes back, keeps their time, and is stale once they changed elsewhere", async () => {
  const t = mount(), a = question(t);
  const [old] = q.answers as [Question["answers"][number]];
  answer = (args) => ({ ...q, answers: args.some((x) => x.startsWith("--remove")) ? [] : [{ ...old, text: args.find((x) => x.startsWith("--text="))!.slice(7) }] });
  await a.show(1);
  await act(async () => void (await a.now.piece(old).onSave("New words")));
  await act(async () => void (await a.now.piece({ ...old, text: "New words" }).onSave("")));
  expect(calls.map((c) => c.slice(2))).toEqual([
    [`--edit=${old.ts}`, "--text=New words", "--if-text=Old words"],
    [`--remove=${old.ts}`, "--if-text=New words"],
  ]);
  calls.length = 0;
  await act(async () => void (await a.steps[1]!.undo!()));
  await act(async () => void (await a.steps[0]!.undo!()));
  expect(calls.map((c) => c.slice(2))).toEqual([
    ["--text=New words", `--at=${old.ts}`],
    [`--edit=${old.ts}`, "--text=Old words", "--if-text=New words"],
  ]);
  answer = () => Promise.reject(ANSWER_CHANGED);
  await act(async () => expect(a.steps[0]!.redo!()).rejects.toBeInstanceOf(Stale));
  await t.done();
});

test("a second correction to a piece goes on from the words last saved when the first one failed", async () => {
  const t = mount(), a = question(t);
  const [old] = q.answers as [Question["answers"][number]];
  const out = Promise.withResolvers<void>();
  await a.show(1);
  calls.length = 0;
  answer = () => out.promise;
  let first!: Promise<unknown>, second!: Promise<unknown>;
  await act(async () => void (first = Promise.resolve(a.now.piece(old).onSave("First try"))));
  await act(async () => void (second = Promise.resolve(a.now.piece({ ...old, text: "First try" }).onSave("Second try"))));
  answer = () => ({ ...q, answers: [{ ...old, text: "Second try" }] });
  await act(async () => (out.reject("Disk full"), await Promise.allSettled([first, second])));
  expect(calls.at(-1)!.slice(2)).toEqual([`--edit=${old.ts}`, "--text=Second try", "--if-text=Old words"]);
  expect(a.now.answers.map((c) => c.text)).toEqual(["Second try"]);
  await t.done();
});

test("Undo of Answered leaves the question answered when the piece it added changed since, and picks up where a failed write left it", async () => {
  const steps: Step[] = [];
  const notify = ((_m: string, _k: string, undo?: Step["undo"]) => (undo && steps.push({ undo }), forget())) as unknown as Parameters<typeof useAnswer>[0]["notify"];
  const piece = { ts: "2026-12-02T00:00:00.000Z", text: "Because" };
  announce(q, { question: { ...q, answers: [...q.answers, piece] }, added: piece.ts } as unknown as Parameters<typeof announce>[1], "done", notify, () => {});
  calls.length = 0;
  answer = () => Promise.reject(ANSWER_CHANGED);
  await expect(steps[0]!.undo!()).rejects.toBeInstanceOf(Stale);
  expect(calls.map((c) => c[0])).toEqual(["answer"]);
  answer = (args) => (args[0] === "annotate" ? Promise.reject("Disk full") : q);
  await expect(steps[0]!.undo!()).rejects.toThrow("Disk full");
  answer = () => q;
  await steps[0]!.undo!();
  expect(calls.map((c) => c[0])).toEqual(["answer", "answer", "annotate", "annotate"]);
});
