// The one message that waits on a reply (D301): never lost, never sent where he didn't send it.
// The tutor's hook runs headless on a mock `ore`; a relaunch is a fresh copy of the module on the same
// device storage.
import { rmSync } from "node:fs";
import { readChat, saveChat } from "../../../packages/core/src/chats";
import { tempLibrary } from "../../../packages/core/test/helpers";
import type { TutorChat } from "../src/Tutor";
import { onPulse } from "../src/Lamp";
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { quiet } from "./fixtures/stub";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia"];
const prior = globals.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
g.IS_REACT_ACT_ENVIRONMENT = true;
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => (prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]));
});
const { createRoot } = await import("react-dom/client");
const { flushKept } = await import("../src/util");

let launch = 0;
const answer = (text: string) => ({ reply: `Answered ${text}`, citations: [], general: true, hint: false, exercise: null, card: null });

/** A tutor whose replies wait until the test lets each one land or fail. */
async function tutor() {
  localStorage.clear();
  const lib = await tempLibrary();
  const replies = new Map<string, ReturnType<typeof Promise.withResolvers<ReturnType<typeof answer>>>>();
  const reply = (m: string) => replies.get(m) ?? replies.set(m, Promise.withResolvers<ReturnType<typeof answer>>()).get(m)!;
  const sent: { message: string; selected?: string }[] = [];
  const streams = new Map<string, string>();
  type Progress = (event: { payload: { stream: string; reply: string } }) => void;
  const listeners = new Map<number, Progress>();
  let sequence = 0;
  Object.assign(w, {
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener(_event: string, id: number) { listeners.delete(id); } },
    __TAURI_INTERNALS__: {
      transformCallback(fn: Progress) { listeners.set(++sequence, fn); return sequence; },
      invoke: async (call: string, { args = [], stdin, event, handler }: { args?: string[]; stdin?: string; event?: string; handler?: number } = {}) => {
        if (call === "plugin:event|listen" && handler !== undefined) {
          if (event !== "ore-progress") listeners.delete(handler);
          return handler;
        }
        if (call !== "ore") return null;
        if (args[0] === "settings") return { library: lib.root };
        if (args[0] === "chat" && args.includes("--set")) return saveChat(lib, stdin!, { merge: true });
        if (args[0] === "chat" && lost) throw lost;
        if (args[0] === "chat") return { ...readChat(lib, args[1]!), root: lib.root };
        if (args[0] === "tutor") {
          streams.set(args[1]!, args.find((a) => a.startsWith("--stream="))!.slice("--stream=".length));
          const selected = args.find((a) => a.startsWith("--selected="))?.slice("--selected=".length);
          sent.push({ message: args[1]!, ...(selected ? { selected } : {}) });
          return reply(args[1]!).promise;
        }
        throw new Error(`Unexpected command ${args[0]}`);
      },
    },
  });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  let chat!: TutorChat;
  let lost: string | null = null;
  const mount = async () => {
    const { useTutorChat }: typeof import("../src/Tutor") = await import(`../src/Tutor?launch${++launch}`);
    function Host() {
      chat = useTutorChat(quiet);
      return null;
    }
    await act(async () => root.render(<Host />));
  };
  await mount();
  return {
    sent,
    get chat() { return chat; },
    ask: (message: string, selected?: string) => act(async () => chat.ask({ message, item: "s1", ...(selected ? { selected } : {}) })),
    /** He sends while a reply is still being written: the message waits for it. */
    queue: (message: string, selected?: string) => act(async () => chat.queue({ message, item: "s1", ...(selected ? { selected } : {}) }, [])),
    land: (m: string) => act(async () => reply(m).resolve(answer(m))),
    words: (m: string, reply: string) => act(async () => {
      for (const hear of listeners.values()) hear({ payload: { stream: streams.get(m)!, reply } });
    }),
    fail: (m: string) => act(async () => reply(m).reject("Could not answer")),
    /** Why its chats can't be read, or null. */
    lose: (why: string | null) => void (lost = why),
    fresh: () => act(async () => chat.fresh()),
    open: (id: string) => act(async () => chat.open(id)),
    async restart(flush = true) {
      await act(async () => root.render(null));
      if (flush) await flushKept(); // what the app writes as it quits
      await mount();
    },
    async close() {
      await act(async () => root.unmount());
      rmSync(lib.root, { recursive: true, force: true });
    },
  };
}

/** What a quit leaves of a message that waited: it stands in its chat unsent, with all it was asked about. */
const cutOff = { message: "B", item: "s1", selected: "a passage", at: "p-3", files: [{ kind: "image", path: "files/b.png", name: "b.png" }] } as const;

for (const left of [false, true])
  test(`a message waiting on a reply is in its chat after a relaunch, ${left ? "one he had left" : "the one on screen"}`, async () => {
    const t = await tutor();
    try {
      await t.ask("A");
      const id = t.chat.current!.id;
      await act(async () => t.chat.queue({ ...cutOff, files: [...cutOff.files] }, []));
      if (left) await t.fresh();
      await t.restart();
      expect(t.chat.turns).toEqual([]);
      await t.restart(); // no second copy
      await t.open(id);
      expect(t.chat.turns.map((x) => x.message)).toEqual(["A", "B"]);
      expect(t.chat.turns[1]).toMatchObject({ ...cutOff, error: expect.any(String) });
      expect(t.sent.map((s) => s.message)).toEqual(["A"]);
      await act(async () => t.chat.retry(t.chat.turns[1]!.id));
      expect(t.sent[1]).toEqual({ message: "B", selected: "a passage" });
    } finally {
      await t.close();
    }
  });

test("a message waiting on a reply stays kept while the library can't be read, and has a chat of its own if its chat is gone", async () => {
  const t = await tutor();
  try {
    await t.ask("A");
    const id = t.chat.current!.id;
    await act(async () => t.chat.queue({ ...cutOff, files: [...cutOff.files] }, []));
    t.lose("The library is locked");
    await t.restart();
    t.lose(`no chat "${id}"`);
    await t.restart();
    t.lose(null);
    await t.restart(); // no second copy
    await t.open(id);
    expect(t.chat.turns.at(-1)).toMatchObject(cutOff);
    expect(t.chat.turns.filter((x) => x.message === "B").length).toBe(1);
  } finally {
    await t.close();
  }
});

for (const how of ["left it waiting", "sent it as its reply landed"])
  test(`a crash just after a waiting message was saved never adds it twice: the app ${how}`, async () => {
    const t = await tutor();
    try {
      await t.ask("A");
      const id = t.chat.current!.id;
      await t.queue("B");
      await flushKept();
      const kept = localStorage.getItem("ore.tutor-waiting")!;
      if (how.startsWith("sent")) await t.land("A");
      await t.restart();
      await flushKept();
      localStorage.setItem("ore.tutor-waiting", kept); // the crash came before it was let go
      await t.restart(false);
      await t.open(id);
      expect(t.chat.turns.map((x) => x.message)).toEqual(["A", "B"]);
    } finally {
      await t.close();
    }
  });

test("only words for the chat on screen wake the miner's lamp, even after switching back or stopping", async () => {
  const t = await tutor();
  let pulses = 0;
  const off = onPulse("tutor", () => pulses++);
  try {
    await t.ask("A");
    const a = t.chat.current!.id;
    await t.fresh();
    await t.ask("B");
    await t.words("A", "Away");
    expect(t.chat.turns[0]!.partial).toBeUndefined();
    expect(pulses).toBe(0);
    await t.words("B", "Here");
    expect(t.chat.turns[0]!.partial).toBe("Here");
    expect(pulses).toBe(1);
    await t.open(a);
    await t.words("B", "Now away");
    expect(pulses).toBe(1);
    await t.words("A", "Back here");
    expect(pulses).toBe(2);
    await act(async () => t.chat.stop());
    await t.words("A", "Too late");
    expect(pulses).toBe(2);
    expect(t.chat.turns[0]).toMatchObject({ stopped: true, reply: "Back here" });
  } finally {
    off();
    await t.close();
  }
});

test("a reply failing in a chat he left leaves the message waiting in this one", async () => {
  const t = await tutor();
  try {
    await t.ask("A");
    await t.fresh();
    await t.ask("C");
    await t.queue("D");
    await t.fail("A");
    expect(t.chat.draft.input).toBe("");
    await t.land("C");
    expect(t.sent.map((s) => s.message)).toEqual(["A", "C", "D"]);
  } finally {
    await t.close();
  }
});

test("a message waiting in a chat he left stays kept when that chat can't be read as its reply lands", async () => {
  const t = await tutor();
  try {
    await t.ask("A");
    const id = t.chat.current!.id;
    await t.queue("B");
    await t.fresh();
    t.lose("The library is locked");
    await t.land("A");
    t.lose(null);
    expect(t.sent.map((s) => s.message)).toEqual(["A"]);
    await t.restart();
    await t.open(id);
    expect(t.chat.turns.map((x) => x.message)).toEqual(["A", "B"]);
  } finally {
    await t.close();
  }
});

test("two waiting messages that join keep the words each was asked about", async () => {
  const t = await tutor();
  try {
    await t.ask("A");
    await t.queue("B", "first passage");
    const second = `${"The second passage. ".repeat(80)}Its last step.`; // whole: his "this" may be its last line
    await t.queue("C", second);
    await t.land("A");
    expect(t.sent).toHaveLength(2);
    expect(t.sent[1]!.selected).toBe("first passage");
    expect(t.sent[1]!.message).toBe(`B\n\n“${second}”\nC`);
  } finally {
    await t.close();
  }
});
