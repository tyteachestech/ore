// Tutor runs in a new module on each launch. Keep the chat files and device
// drafts, and hold the read of the picked chat independently of its first reply.
import { rmSync } from "node:fs";
import { readChat, saveChat } from "../../../packages/core/src/chats";
import { tempLibrary } from "../../../packages/core/test/helpers";
import type { TutorChat } from "../src/Tutor";
import { History, Stale } from "../src/history";
import type { Notify } from "../src/util";
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { quiet } from "./fixtures/stub";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "NodeFilter", "HTMLInputElement", "CustomEvent", "Event", "KeyboardEvent", "dispatchEvent",
  "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame",
  "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const prior = globals.map(k => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true,
    value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]);
});
const { createRoot } = await import("react-dom/client");

let launch = 0;
const answer = (text: string) => ({ reply: "Answered " + text, citations: [], general: true, hint: false, exercise: null, card: null });
const file = (text: string) => ({ kind: "text" as const, path: "files/" + text, name: text + ".txt" });

for (const delay of ["clipboard read", "file copy"]) test(`Tutor: overlapping pastes keep the fourth file and refuse the fifth during a slow ${delay}`, async () => {
  const lib = await tempLibrary();
  const fourth = Promise.withResolvers<void>();
  const copied: string[] = [], notices: string[] = [];
  let clipboard: string[] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (call: string, { args = [] }: { args?: string[] } = {}) => {
    if (call === "clipboard_files") {
      const paths = clipboard;
      if (delay === "clipboard read" && paths[0] === "four") await fourth.promise;
      return paths;
    }
    if (call !== "ore") return null;
    if (args[0] === "settings") return { library: lib.root };
    if (args[0] !== "chat" || !args[1]?.startsWith("--attach=")) throw new Error("Unexpected command " + args);
    const name = args[1].slice("--attach=".length);
    copied.push(name);
    if (delay === "file copy" && name === "four") await fourth.promise;
    return { ...file(name), root: lib.root };
  } } });
  const { Tutor, useTutorChat }: typeof import("../src/Tutor") = await import("../src/Tutor?launch" + ++launch);
  const { HintProvider } = await import("../src/Hint");
  const noop = () => {};
  const notify: Notify = message => { notices.push(message); return quiet(message); };
  function Host() {
    const chat = useTutorChat(notify);
    return <HintProvider><Tutor chat={chat} docked={false} sources={[]} skills={[]} reading={null} selection={null} skillPage={null}
      onTakeSelection={noop} onOpen={noop} onClose={noop} onWrite={noop} onQuiz={noop} onFit={noop} /></HintProvider>;
  }
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  const paste = (...names: string[]) => act(async () => {
    clipboard = names;
    const event = Object.assign(new w.Event("paste", { bubbles: true, cancelable: true }), { clipboardData: { types: ["Files"], files: [] } });
    slot.querySelector("textarea")!.dispatchEvent(event as unknown as Event);
    expect(event.defaultPrevented).toBe(true);
  });
  try {
    await act(async () => root.render(<Host />));
    await paste("one", "two", "three");
    await paste("four");
    expect(copied).toEqual(delay === "file copy" ? ["one", "two", "three", "four"] : ["one", "two", "three"]);
    await paste("five");
    clipboard = [];
    await act(async () => fourth.resolve());
    expect([...slot.querySelectorAll(".tutor-chip-title")].map(el => el.textContent)).toEqual(["one.txt", "two.txt", "three.txt", "four.txt"]);
    expect(copied).toEqual(["one", "two", "three", "four"]);
    expect(notices).toEqual(["A message takes up to 4 files"]);
  } finally {
    fourth.resolve();
    await act(async () => root.unmount());
    slot.remove();
    rmSync(lib.root, { recursive: true, force: true });
  }
});

async function firstReply({ early = true, refuse, plain = false }: { early?: boolean; refuse?: "read" | "write"; plain?: boolean }) {
  let refused = false;
  const fail = () => {
    refused = true;
    throw new Error("Test: conversation unavailable");
  };
  const lib = await tempLibrary();
  const reply = Promise.withResolvers<ReturnType<typeof answer>>();
  const read = Promise.withResolvers<void>();
  const sent: string[] = [];
  const history: string[][] = [];
  let hold = false;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (call: string, { args = [], stdin }: { args?: string[]; stdin?: string } = {}) => {
    if (call !== "ore") return null;
    if (args[0] === "settings") return { library: lib.root };
    if (args[0] === "chat" && args.includes("--set")) {
      if (!refused && refuse === "write" && JSON.parse(stdin!).turns[1]?.message === "B") fail();
      return saveChat(lib, stdin!, { merge: true });
    }
    if (args[0] === "chat") {
      const chat = readChat(lib, args[1]!);
      // Let the reply to A land. Interrupt only the handoff to B.
      if (!refused && refuse === "read" && chat.turns[0]?.reply === "Answered A") fail();
      if (hold) await read.promise;
      return { ...chat, root: lib.root };
    }
    if (args[0] === "tutor") {
      sent.push(args[1]!);
      history.push(stdin ? JSON.parse(stdin).map((t: { reply: string }) => t.reply) : []);
      return sent.length === 1 ? reply.promise : answer(args[1]!);
    }
    throw new Error("Unexpected command " + args[0]);
  } } });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const stepErrors: unknown[] = [];
  const steps = new History((_, error) => stepErrors.push(error));
  const notify: Notify = (message, _, undo, redo) => {
    if (!undo) return quiet(message);
    const step = { message, undo, redo };
    steps.push(step);
    return Object.assign(() => steps.forget(step), { undo: () => steps.take(step), hold: (p: Promise<unknown>) => steps.hold(step, p) });
  };
  let chat!: TutorChat;
  async function mount() {
    const { useTutorChat }: typeof import("../src/Tutor") = await import("../src/Tutor?launch" + ++launch);
    function Host() {
      chat = useTutorChat(notify);
      return null;
    }
    await act(async () => root.render(<Host />));
  }
  const type = (input: string) => act(async () => chat.setDraft((d) => ({ ...d, input })));
  const ask = async (message: string) => {
    await type(message);
    const question = plain ? { message } : { message, item: "source " + message, selected: "quote " + message, files: [file(message)] };
    await act(async () => chat.ask(question, [], chat.draft.id, true));
  };
  await mount();
  await ask("A");
  const id = chat.current!.id;
  if (early) {
    await ask("B");
    await ask("C");
  }
  return {
    type, ask, sent, history, steps, stepErrors, get chat() { return chat; }, get refused() { return refused; },
    fresh: () => act(async () => chat.fresh()),
    open: () => act(async () => chat.open(id)),
    async startRead() {
      hold = true;
      await act(async () => { void chat.open(id); });
    },
    finish: (ok: boolean) => act(async () => ok ? reply.resolve(answer("A")) : reply.reject("Could not answer A")),
    async release() {
      hold = false;
      await act(async () => read.resolve());
    },
    async restart() {
      await act(async () => root.render(null));
      hold = false;
      await mount();
      await act(async () => chat.open(id));
    },
    async close() {
      await act(async () => root.unmount());
      rmSync(lib.root, { recursive: true, force: true });
    },
  };
}

async function opening(early = true) {
  const view = await firstReply({ early });
  await view.fresh();
  await view.startRead();
  expect(view.chat.canSwitch).toBe(false);
  await view.ask("D");
  await view.ask("E");
  expect(view.sent).toEqual(["A"]);
  return view;
}

function expectDrafts(chat: TutorChat, typing: boolean, expected = ["B", "C", "D", "E"]) {
  const d = chat.draft;
  const qs = [...(typing ? [] : [d]), ...(d.saved ?? [])];
  expect(d.input).toBe(typing ? "Newest typing" : expected[0]!);
  expect(qs.map(q => q.input)).toEqual(expected);
  for (const q of qs) {
    expect(q.place).toMatchObject({ item: "source " + q.input, selected: "quote " + q.input });
    expect(q.files).toEqual([file(q.input)]);
  }
  expect(d.queued ?? []).toHaveLength(0);
}

// F-new-tutor-reopen-order.
for (const typing of [false, true]) test(`Tutor: quitting mid-read preserves the earlier queue before new questions (${typing ? "newer typing" : "empty input"})`, async () => {
  const view = await opening();
  try {
    if (typing) await view.type("Newest typing");
    await view.restart();
    expectDrafts(view.chat, typing);
    expect(view.sent).toEqual(["A"]);
  } finally {
    await view.close();
  }
});

// F-new-tutor-read-reply.
for (const timing of ["during", "after"] as const) test(`Tutor: a reply arriving ${timing} the chat read releases each question in order`, async () => {
  const view = await opening();
  try {
    if (timing === "after") await view.release();
    await view.finish(true);
    if (timing === "during") await view.release();
    expect(view.sent).toEqual(["A", "B", "C", "D", "E"]);
    expect(view.history[1]).toEqual(["Answered A"]);
    const turns = () => view.chat.turns.map(t => [t.message, t.reply, t.item, t.selected, t.files]);
    const expected = view.sent.map(q => [q, "Answered " + q, "source " + q, "quote " + q, [file(q)]]);
    expect(turns()).toEqual(expected);
    await view.restart();
    expect(turns()).toEqual(expected);
    expect(view.chat.draft.input).toBe("");
    expect(view.chat.draft.saved ?? []).toHaveLength(0);
  } finally {
    await view.close();
  }
});

test("Tutor: a moved question being edited during the read still waits its turn", async () => {
  const view = await opening();
  try {
    const [d, e] = view.chat.draft.queued!;
    await act(async () => view.chat.editWaiting(e!.id, "Edited E"));
    await act(async () => view.chat.moveWaiting(e!.id, d!.id));
    await view.finish(true);
    await view.release();
    expect(view.sent).toEqual(["A", "B", "C"]);
    await act(async () => view.chat.finishWaiting(e!.id, true));
    expect(view.sent).toEqual(["A", "B", "C", "Edited E", "D"]);
    await view.restart();
    expect(view.chat.turns[3]).toMatchObject({ message: "Edited E", item: "source E", selected: "quote E", files: [file("E")] });
  } finally {
    await view.close();
  }
});

// A requested Undo can already be waiting behind another write when the queue leaves the screen.
for (const back of [false, true]) test(`Tutor: a delayed Undo cannot restore a removed question in ${back ? "a reopened queue" : "another chat"}`, async () => {
  const view = await firstReply({});
  const slow = Promise.withResolvers<void>();
  try {
    const [b, c] = view.chat.draft.queued!;
    await act(async () => view.chat.removeWaiting(b!.id));
    view.steps.push({ message: "Another change", undo: () => slow.promise });
    expect(view.steps.undo()?.message).toBe("Another change");
    expect(view.steps.undo()?.message).toBe("Removed from queue");
    await view.fresh();
    await view.ask("Other project");
    await view.type("Private draft");
    if (back) await view.open();
    await act(async () => slow.resolve());
    expect(view.stepErrors).toEqual([expect.any(Stale)]);
    expect(view.steps.canUndo).toBe(false);
    expect(view.chat.draft.queued ?? []).toEqual(back ? [c!] : []);
    expect(view.chat.draft.input).toBe(back ? "" : "Private draft");
    await view.finish(true);
    expect(view.sent).toEqual(["A", "Other project", "C"]);
    if (!back) await view.open();
    expect(view.chat.turns.map(t => t.message)).toEqual(["A", "C"]);
    expect(view.chat.turns[1]).toMatchObject({ selected: "quote C", files: [file("C")] });
  } finally {
    slow.resolve();
    await view.close();
  }
});

for (const paused of [false, true]) test(`Tutor: a saved edit has Undo and Redo while waiting for ${paused ? "an earlier edit" : "a reply"}`, async () => {
  const view = await firstReply({});
  try {
    const [b, c] = view.chat.draft.queued!;
    await view.type("Newest typing");
    if (paused) {
      await act(async () => view.chat.editWaiting(b!.id, "Unfinished B"));
      await view.finish(true);
    }
    const first = view.chat.draft.queued![0]!;
    await act(async () => view.chat.editWaiting(c!.id, "Discard this"));
    await act(async () => view.chat.finishWaiting(c!.id, false));
    expect(view.steps.canUndo).toBe(false);
    await act(async () => view.chat.editWaiting(c!.id, "Revised C"));
    await act(async () => view.chat.finishWaiting(c!.id, true));
    const edited = { ...c!, turn: { ...c!.turn, message: "Revised C" } };
    expect(view.chat.draft.queued).toEqual([first, edited]);
    await act(async () => { expect(view.steps.undo()).toBeDefined(); });
    expect(view.chat.draft.queued).toEqual([first, c!]);
    await act(async () => { expect(view.steps.redo()).toBeDefined(); });
    expect(view.stepErrors).toEqual([]);
    expect(view.chat.draft.queued).toEqual([first, edited]);
    expect(view.chat.draft.input).toBe("Newest typing");
    expect(view.sent).toEqual(["A"]);
    if (paused) await act(async () => view.chat.finishWaiting(b!.id, false));
    else await view.finish(true);
    expect(view.sent).toEqual(["A", "B", "Revised C"]);
    expect(view.chat.turns[2]).toMatchObject({ selected: "quote C", files: [file("C")] });
    expect(view.steps.canUndo).toBe(false);
  } finally {
    await view.close();
  }
});

// F-new-tutor-read-failure.
for (const outcome of ["failed", "failed without an earlier queue", "stopped"] as const) test(`Tutor: questions typed while the chat opened stay unsent if its reply ${outcome}`, async () => {
  const early = outcome !== "failed without an earlier queue";
  const typing = outcome === "failed";
  const view = await opening(early);
  try {
    if (typing) await view.type("Newest typing");
    if (outcome !== "stopped") await view.finish(false);
    await view.release();
    if (outcome === "stopped") await act(async () => view.chat.stop());
    const messages = early ? ["B", "C", "D", "E"] : ["D", "E"];
    expect(view.sent).toEqual(["A"]);
    expectDrafts(view.chat, typing, messages);
    await view.restart();
    expectDrafts(view.chat, typing, messages);
    expect(view.sent).toEqual(["A"]);
  } finally {
    await view.close();
  }
});

// F-new-tutor-queue-away. Reading the conversation and saving the first waiting
// question can both fail after a reply lands. Both must preserve the entire queue.
for (const failure of ["read", "write"] as const) test(`Tutor: a refused background ${failure} keeps both drafts in their own chat`, async () => {
  const view = await firstReply({ refuse: failure, plain: true });
  try {
    await view.type("Newest typing");
    expect(view.chat.draft.queued).toHaveLength(2);
    await view.fresh();
    expect(view.chat.draft.input).toBe("");
    expect(view.chat.draft.queued ?? []).toHaveLength(0);
    await view.ask("Other project");
    await view.finish(true);
    expect(view.refused).toBe(true);
    expect(view.chat.turns.map(t => t.reply)).toEqual(["Answered Other project"]);
    await view.open();
    for (const restart of [false, true]) {
      if (restart) await view.restart();
      expect(view.chat.turns.map(t => t.reply)).toEqual(["Answered A"]);
      expect(view.chat.draft.input).toBe("Newest typing");
      expect(view.chat.draft.saved?.map(q => q.input)).toEqual(["B", "C"]);
      expect(view.chat.draft.queued ?? []).toHaveLength(0);
      expect(view.sent).toEqual(["A", "Other project"]);
    }
  } finally {
    await view.close();
  }
});
