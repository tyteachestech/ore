import { expect, test } from "bun:test";
import { act } from "react";
import { Finish } from "../src/Finish";
import { HintProvider } from "../src/Hint";
import { useToast } from "../src/Toast";
import type { Doc } from "../src/ore";
import { withRoot } from "./fixtures/root";

let id = 0;
function panel(check: (t: {
  slot: HTMLElement;
  calls: string[][];
  reply: Map<string, () => unknown>;
  click: (label: string) => Promise<void>;
  leave: () => Promise<void>;
  reopen: () => Promise<void>;
  history: ReturnType<typeof useToast>["history"];
}) => Promise<void>, recall?: string, was: Partial<Doc> = {}) {
  return withRoot(async (w, slot, root) => {
    const doc = { id: `exit-${++id}`, title: "Tides", body: "The tide turns.", skills: [], status: "reading", recall: recall && { text: recall }, ...was } as unknown as Doc;
    const calls: string[][] = [];
    const reply = new Map<string, () => unknown>([
      ["show", () => ({ annotations: [] })],
      ["enrich", () => ({ item: doc.id, cards: [{}] })],
    ]);
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
      calls.push(args);
      return reply.get(args[0]!)?.();
    } } });
    let toast!: ReturnType<typeof useToast>;
    function Host({ open }: { open: boolean }) {
      toast = useToast();
      return <HintProvider>
        {open && <Finish doc={doc} blocked={false} notify={toast.notify} setReveal={() => {}} onCancel={(r) => calls.push(["back", r?.recall?.text ?? ""])}
          onDone={() => calls.push(["close"])} flushNotes={async () => true} onNotes={() => {}} />}
        {toast.view}
      </HintProvider>;
    }
    await act(async () => root.render(<Host open />));
    const click = (label: string) => act(async () => {
      [...slot.querySelectorAll(".quiz-foot button")].find((b) => b.textContent?.startsWith(label))!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await check({ slot, calls, reply, click, history: toast.history, leave: () => act(async () => root.render(<Host open={false} />)), reopen: () => act(async () => root.render(<Host open />)) });
  });
}

for (const exit of ["Home", "Done", "Home while saving"]) {
  test(`Finish owns Undo and drafts once on ${exit}`, () => panel(async ({ click, calls, reply, leave, history, slot }) => {
    const save = Promise.withResolvers<void>();
    if (exit === "Home while saving") reply.set("status", () => save.promise);
    await click("Just mark done");
    expect(history.undoName).toContain("Finished");
    if (exit === "Done") await click("Done");
    await leave();
    await act(async () => save.resolve());
    expect(calls.filter(([cmd]) => cmd === "enrich")).toHaveLength(1);
    expect(calls.filter(([cmd]) => cmd === "close")).toHaveLength(exit === "Done" ? 1 : 0);
    expect(slot.querySelector(".toast")?.textContent).toContain("Finished");
    await act(async () => { history.undo(); });
    expect(calls.at(-1)).toMatchObject({ 0: "status", 2: "reading" });
    expect(history.canUndo).toBe(false);
    await act(async () => { history.redo(); });
    expect(calls.at(-1)).toMatchObject({ 0: "status", 2: "done" });
    expect(calls.filter(([cmd]) => cmd === "enrich")).toHaveLength(1);
  }));
}

test("a refused Finish leaves the previous Redo usable", () => panel(async ({ click, history, reply, slot }) => {
  let redone = false;
  const point = { message: "Added Key point", undo: async () => {}, redo: async () => { redone = true; } };
  history.push(point);
  await act(async () => {
    slot.dispatchEvent(new window.KeyboardEvent("keydown", { key: "z", code: "KeyZ", metaKey: true, bubbles: true, cancelable: true }));
  });
  const redo = () => slot.querySelector<HTMLButtonElement>(".toast-undo");
  expect(redo()?.textContent).toBe("Redo");
  const save = Promise.withResolvers<void>();
  reply.set("status", () => save.promise);
  await click("Just mark done");
  expect(history.undoName).toContain("Finished");
  expect(history.canRedo).toBe(false);
  expect(redo()).toBeNull();
  await act(async () => save.reject(new Error("disk full")));
  expect(history.redoName).toBe(point.message);
  expect(redo()?.textContent).toBe("Redo");
  await act(async () => redo()!.click());
  expect(redone).toBe(true);
}));

test("Finish announces success only after the status write succeeds", () => panel(async ({ click, reply, slot }) => {
  const live = () => slot.querySelector('.toasts[aria-live="polite"] .sr-only')?.textContent;
  const save = Promise.withResolvers<void>();
  reply.set("status", () => save.promise);
  await click("Just mark done");
  expect(live()).toBe("");
  await act(async () => save.reject(new Error("disk full")));
  expect(slot.querySelector('[role="alert"]')?.textContent).toContain("disk full");
  expect(live()).toBe("");
  reply.delete("status");
  await click("Just mark done");
  expect(live()).toBe("Finished “Tides”");
}));

test("an undone or failed Finish leaves nothing to draft on exit", () => panel(async ({ click, calls, reply, leave, history }) => {
  reply.set("status", () => { throw new Error("offline"); });
  await click("Just mark done");
  expect(history.canUndo).toBe(false);
  reply.delete("status");
  await click("Just mark done");
  await act(async () => { history.undo(); });
  await leave();
  expect(calls.some(([cmd]) => cmd === "enrich")).toBe(false);
  expect(calls.at(-1)?.[2]).toBe("reading");
}));

test("a recall left unsaved is absent from the Finish receipt, even over an earlier recall", () => panel(async ({ click, reply, slot }) => {
  reply.set("recall", () => { throw new Error("disk full"); });
  reply.set("show", () => ({ annotations: [{ intent: "keep" }] }));
  await click("Continue");
  await click("Mark done without saving");
  expect(slot.querySelector(".quiz-made-list")?.textContent).toBe("1 highlight");
}, "My earlier recall."));

test("words left unsaved go back to the Reader once Finish is taken back, never as saved", () => panel(async ({ click, calls, reply, slot, leave, history, reopen }) => {
  reply.set("recall", () => { throw new Error("disk full"); });
  await click("Continue");
  await click("Mark done without saving");
  await act(async () => { history.undo(); });
  await leave();
  await reopen();
  expect(slot.textContent).not.toContain("Your recall, saved");
  await click("Keep reading");
  expect(calls.at(-1)).toEqual(["back", "Tides follow the moon."]);
}, "Tides follow the moon."));

test("Redo of a source finished before keeps the day it was first finished", () => panel(async ({ click, calls, history }) => {
  await click("Just mark done");
  await act(async () => { history.undo(); });
  await act(async () => { history.redo(); });
  expect(calls.at(-1)).toEqual(["status", calls.at(-1)![1]!, "done", "--at=2026-10-01T09:00:00.000Z"]);
}, undefined, { status: "done", finished_at: "2026-10-01T09:00:00.000Z" }));

test("Finish counts a recall saved on retry even if feedback fails", () => panel(async ({ click, reply, slot }) => {
  reply.set("recall", () => { throw new Error("disk full"); });
  await click("Continue");
  let saved = false;
  reply.set("recall", () => {
    if (saved) throw new Error("offline");
    saved = true;
    return {};
  });
  await click("Continue");
  expect(slot.querySelector(".quiz-made-list")?.textContent).toBe("Your recall, saved to the source note");
  expect(slot.textContent).toContain("Recall feedback failed");
}, "Tides follow the moon."));

test("Finish with no recall or highlights omits the list", () => panel(async ({ click, slot }) => {
  await click("Just mark done");
  expect(slot.textContent).toContain("Source finished");
  expect(slot.querySelector(".quiz-made-list")).toBeNull();
}));

test("Undo during the status save still owns the finish after navigation", () => panel(async ({ click, calls, reply, leave, history }) => {
  const save = Promise.withResolvers<void>();
  reply.set("status", () => save.promise);
  await click("Just mark done");
  await act(async () => { history.undo(); });
  await leave();
  await act(async () => save.resolve());
  expect(calls.filter(([cmd]) => cmd === "status").map((a) => a[2])).toEqual(["done", "reading"]);
  expect(calls.some(([cmd]) => cmd === "enrich")).toBe(false);
  await act(async () => { history.redo(); });
  expect(calls.filter(([cmd]) => cmd === "enrich")).toHaveLength(1);
}));

test("Redo can draft once if Undo stopped Finish while waiting for feedback", () => panel(async ({ click, calls, reply, leave, history }) => {
  const feedback = Promise.withResolvers<void>();
  let saved = false;
  reply.set("recall", () => saved ? feedback.promise : (saved = true, {}));
  await click("Continue");
  await click("Done");
  await leave();
  expect(calls.some(([cmd]) => cmd === "enrich")).toBe(false);
  await act(async () => { history.undo(); });
  await act(async () => feedback.resolve());
  expect(calls.some(([cmd]) => cmd === "enrich")).toBe(false);
  await act(async () => { history.redo(); });
  expect(calls.filter(([cmd]) => cmd === "enrich")).toHaveLength(1);
}, "Tides follow the moon."));
