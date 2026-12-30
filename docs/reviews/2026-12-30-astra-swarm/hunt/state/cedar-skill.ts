// bun codex-out/state/cedar-skill.ts undo | draft | recall | unheaded | add | goal
// Headless hooks, as in test/notes-hook.test.ts. Only the Tauri command bridge is stubbed.
import { Window } from "../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultSkillsYaml } from "../../packages/core/src/skills";
import { setNotes, getNotes, appendNote } from "../../packages/core/src/notes";
import { noteParts, readPartRecalls } from "../../packages/core/src/parts";
import { recallPart } from "../../packages/core/src/ai/part-recall";
const mode = process.argv[2] ?? "undo";
const w = new Window();
for (const k of ["window", "document", "Node", "HTMLElement", "HTMLTextAreaElement", "MutationObserver", "ResizeObserver", "getComputedStyle", "navigator", "localStorage", "CustomEvent", "Event", "addEventListener", "removeEventListener", "dispatchEvent", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "Element", "HTMLInputElement", "DocumentFragment"] as const) {
  const v = w[k];
  (globalThis as any)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as Function).bind(w) : v;
}
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h } = await import("../../apps/desktop/node_modules/react/index.js");
const { createRoot } = await import("../../apps/desktop/node_modules/react-dom/client.js");
const box = document.createElement("div");
document.body.appendChild(box);
const root = createRoot(box);
const lib = { root: mkdtempSync(join(import.meta.dir, "cedar-skill-")) };
try {
  process.env.ORE_LIBRARY = lib.root;
  process.env.ORE_NO_ENRICH = "1";
  const skill = { id: "cooking", name: "Cooking", priority: "P2" as const };
  const ref = { skill: skill.id };
  writeFileSync(join(lib.root, "skills.yaml"), defaultSkillsYaml([skill]));
  const words = "Sharpen both sides evenly.";
  const before = mode === "unheaded" ? "A little pressure goes a long way." : "## Angles\n\n- " + words;
  await setNotes(lib, ref, before);
  const q = { id: "question1", item: "source1", exact: "How do I avoid an uneven edge?", status: "open", typed: true, answers: [], matches: [] };
  const hold = Promise.withResolvers<void>();
  let attempted = false, appended = false;
  (w as any).__TAURI_INTERNALS__ = {
    invoke: async (cmd: string, { args, stdin }: { args: string[]; stdin: string }) => {
      if (cmd !== "ore") return;
      const val = (key: string) => args.find((s) => s.startsWith("--" + key + "="))?.slice(key.length + 3);
      if (args[0] === "notes") {
        if (args.includes("--stdin")) {
          const { set, base } = JSON.parse(stdin);
          return setNotes(lib, ref, set, base);
        }
        if (val("append")) {
          const r = await appendNote(lib, ref, val("append")!, val("heading")!, undefined, Number(val("at")) - 1);
          appended = true;
          return r;
        }
        return getNotes(lib, ref);
      }
      if (args[0] === "recall-part") {
        if (args.includes("--list")) return readPartRecalls(lib, ref.skill);
        return recallPart(lib, ref.skill, val("part")!, val("text")!, Number(val("at")) - 1, JSON.parse(val("left-out")!));
      }
      if (args[0] === "answer" && val("text")) {
        attempted = true;
        if (mode === "draft") await hold.promise;
        return { ...q, answers: [{ text: val("text"), ts: "2026-12-30T00:00:00Z" }] };
      }
      if (args[0] === "answer" || args[0] === "annotate") return q;
      if (args[0] === "skills" && args[1] === "set" && mode === "goal") {
        attempted = true;
        await hold.promise;
        throw new Error("Simulated write failure");
      }
      if (args[0] === "cards" || args[0] === "ls") return [];
      throw new Error("Unexpected command " + args);
    },
  };
  const { useNotes, settleNote } = await import("../../apps/desktop/src/Notes");
  const { useAnswer } = await import("../../apps/desktop/src/Questions");
  const { flushKept } = await import("../../apps/desktop/src/util");
  const { ore } = await import("../../apps/desktop/src/ore");
  const noop = () => {};
  let undo: (() => Promise<void>) | undefined;
  const notify = (message: string, kind: string, back?: () => Promise<void>) => {
    if (kind === "error") throw new Error(message);
    if (back) undo = back;
    return noop;
  };
  if (mode === "undo" || mode === "unheaded") {
    const { HintProvider } = await import("../../apps/desktop/src/Hint");
    const { QuestionsView } = await import("../../apps/desktop/src/skill/QuestionsView");
    // Start with the learner's unsent draft.
    let answer: any;
    function Seed() { answer = useAnswer({ q, notify, onSaved: noop } as any); return null; }
    await act(async () => root.render(h(Seed)));
    await act(async () => answer.setText(words));
    function Probe() {
      const n = useNotes(ref, notify as any);
      if (n.text === null) return null;
      return h(HintProvider, null, h(QuestionsView, {
        skill, qs: { qs: [q], reload: noop }, parts: noteParts(n.text), cites: [[]], noteText: n.text, edits: {},
        append: n.append, strike: n.strike, notify, open: q.id, onOpen: noop, asking: false, onAsking: noop, one: true,
      } as any));
    }
    await act(async () => root.render(h(Probe)));
    const send = box.querySelector<HTMLButtonElement>(".desk-acts .pill-btn");
    if (!send || send.disabled) throw new Error("Could not reach That’s my answer");
    await act(async () => { send.click(); });
    await act(async () => { await settleNote("--skill=cooking"); });
    if (mode === "unheaded") {
      const after = getNotes(lib, ref).text;
      console.log({ attempted, appended, before, after });
      if (!attempted || !undo) throw new Error("No saved answer");
      if (!after.includes(words)) throw new Error("That’s my answer skipped the loaded skill note without headings [D472]");
    } else {
      if (!appended || !undo || getNotes(lib, ref).text !== before) throw new Error("Expected an idempotent append and Undo");
      await act(async () => { await undo!(); });
      const after = getNotes(lib, ref).text;
      console.log({ before, after });
      if (after !== before) throw new Error("Undo of That’s my answer erased a line that was in the note before answering [D472]");
    }
  } else if (mode === "draft") {
    let answer: any;
    function Probe() { answer = useAnswer({ q, notify, onSaved: noop } as any); return null; }
    const open = async (key: number) => act(async () => root.render(h(Probe, { key })));
    await open(1);
    await act(async () => answer.setText(words));
    let sending!: Promise<void>;
    await act(async () => { sending = answer.send("contribution"); });
    if (!attempted) throw new Error("Save was not started");
    await open(2);
    const more = "Try a finer grit on the second pass.";
    await act(async () => answer.setText(more));
    await act(async () => { hold.resolve(); await sending; await flushKept(); });
    const visible = answer.text;
    await open(3);
    console.log({ visible, persisted: localStorage.getItem("ore.answer-drafts"), reopened: answer.text });
    if (visible === more && answer.text !== more) throw new Error("A late save of the previous piece discarded the next draft");
  } else if (mode === "goal") {
    const { HintProvider } = await import("../../apps/desktop/src/Hint");
    const { Goal } = await import("../../apps/desktop/src/SkillPage");
    const notices: string[] = [];
    await act(async () => root.render(h(HintProvider, null, h(Goal, {
      skill, onChanged: noop, notify: (s: string) => (notices.push(s), noop),
    } as any))));
    const open = async () => act(async () => { box.querySelector<HTMLElement>(".skill-goal-row [role=button]")!.click(); });
    const field = () => box.querySelector<HTMLTextAreaElement>(".skill-goal-edit textarea")!;
    const type = async (v: string) => act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), v);
      field().dispatchEvent(new w.Event("input", { bubbles: true }) as never);
    });
    await open();
    await type("Cook a hot dinner");
    await act(async () => { field().dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never); });
    if (!attempted) throw new Error("No goal save");
    await open();
    const revised = "Cook two courses in 30 minutes";
    await type(revised);
    if (field().value !== revised) throw new Error("Could not edit goal");
    await act(async () => { hold.resolve(); });
    console.log({ revised, visible: field()?.value, notices });
    if (field()?.value !== revised) throw new Error("The first goal’s failure discarded the next edit");
  } else if (mode === "add") {
    const { HintProvider } = await import("../../apps/desktop/src/Hint");
    const { AddTry } = await import("../../apps/desktop/src/Forge");
    const writing = Promise.withResolvers<boolean>();
    const open = async (key: number) => act(async () => root.render(h(HintProvider, null, h(AddTry, {
      key, skill: ref.skill, onClose: noop, onAdd: () => { attempted = true; return writing.promise; },
    }))));
    const field = () => box.querySelector<HTMLTextAreaElement>(".forge-add textarea")!;
    const type = async (v: string) => act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), v);
      field().dispatchEvent(new w.Event("input", { bubbles: true }) as never);
    });
    await open(1);
    await type(words);
    await act(async () => { box.querySelector<HTMLButtonElement>(".forge-add button")!.click(); });
    if (!attempted) throw new Error("Add did not start");
    const revised = words + " Alternate every pass.";
    await type(revised);
    await act(async () => { writing.resolve(false); });
    await act(async () => { await flushKept(); });
    const visible = field().value;
    await open(2);
    console.log({ visible, persisted: localStorage.getItem("ore.try-add-drafts"), reopened: field().value });
    if (visible !== revised) throw new Error("Unable to revise the new plan");
    if (field().value !== visible) throw new Error("A failed Add replaced the revised plan with the earlier draft");
  } else if (mode === "recall") {
    const { useRecalls } = await import("../../apps/desktop/src/skill/RecallMenu");
    let history: any;
    function Probe() { history = useRecalls(ref.skill); return null; }
    await act(async () => root.render(h(Probe)));
    const marks = { lines: noteParts(before)[0]!.lines, left_out: [] };
    await act(async () => {
      await ore("recall-part", ref.skill, "--part=Angles", "--at=1", "--text=" + words, "--left-out=" + JSON.stringify(marks));
      root.render(h(Probe));
    });
    const disk = readPartRecalls(lib, ref.skill);
    console.log({ disk: disk.length, visible: history.size });
    if (disk.length !== 1 || history.get("Angles")?.id !== disk[0]!.id) throw new Error("Recall menu misses the recall just saved");
  } else throw new Error("Unknown mode");
} finally {
  await act(async () => root.unmount());
  rmSync(lib.root, { recursive: true, force: true });
  await w.happyDOM.close();
}
