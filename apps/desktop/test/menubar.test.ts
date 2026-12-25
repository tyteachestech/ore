import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["window", "document", "KeyboardEvent"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { BINDINGS, comboOf, is, rebind, resetKeys } = await import("../src/keys");
// Install the composition and duplicate-key listeners on this test's own window,
// even if another test already imported the menu module with a different window.
const { keydownFor, menuSpec, runMenu }: typeof import("../src/menubar") = await import("../src/menubar?bindings-test" as string);
const { History } = await import("../src/history");

const keymap = Object.fromEntries(BINDINGS.map((b) => [b.id, b.combo])) as Parameters<typeof menuSpec>[0];
type Row = { id?: string; label?: string; accel?: string | null; enabled?: boolean; predef?: string };
type Where = { reader: boolean; review: boolean; sound?: boolean };
const rows = (where: Where = { reader: false, review: false }) => menuSpec(keymap, where).flatMap((m) => m.items as Row[]);
const row = (id: string, where?: Where) => rows(where).find((r) => r.id === `ore:${id}`)!;

describe("menu bar", () => {
  test("shows ⌘ ⌃ ⌥ shortcuts from the keymap, never a plain key or a system-wide one", () => {
    expect(row("palette").accel).toBe("Super+KeyK");
    expect(row("sidebar").accel).toBe("Shift+Super+KeyS");
    expect(row("archive").accel).toBe("Shift+Super+KeyA");
    expect(row("notes").accel).toBeNull(); // "N" would fire while he types
    expect(row("quick-quiz").accel).toBeNull(); // macOS already runs it
    const rebound = { ...keymap, palette: "Shift+Meta+KeyP" };
    expect((menuSpec(rebound, { reader: false, review: false }).flatMap((m) => m.items as Row[]).find((r) => r.id === "ore:palette")!).accel).toBe("Shift+Super+KeyP");
  });

  test("Source items work only in the reader, Review's card items only in Review", () => {
    expect(row("rename").enabled).toBe(false);
    expect(row("rename", { reader: true, review: false }).enabled).toBe(true);
    expect(row("retire-card").enabled).toBe(false);
    expect(row("retire-card", { reader: false, review: true }).enabled).toBe(true);
    // Review ▸ Later, with its ⌘L (D192).
    expect([row("later").enabled, row("later", { reader: false, review: true }).enabled, row("later").accel]).toEqual([false, true, "Super+KeyL"]);
    expect(row("review").enabled).toBe(true);
  });

  // The real menu bar read "Copy link to original" beside "Copy Path", and "Find: filter sources, or search the
  // open source": the keymap's labels are written for the shortcuts sheet (F756).
  test("every menu item is worded as a Mac menu item: title case, no explanation after a colon or in brackets", () => {
    const small = new Set(["a", "an", "the", "and", "or", "in", "of", "to", "/"]);
    for (const r of rows()) {
      if (!r.label) continue;
      expect(r.label).not.toMatch(/[:(]/);
      const words = r.label.replace(/…$/, "").split(" ");
      for (const [i, w] of words.entries()) if (i === 0 || !small.has(w)) expect([r.label, w[0]]).toEqual([r.label, w[0]!.toUpperCase()]);
    }
    expect(row("filter").label).toBe("Find…");
    expect(row("nav-back").label).toBe("Back");
  });

  test("every item names a real binding once", () => {
    const ids = rows().flatMap((r) => (r.id ? [r.id.slice(4)] : []));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(BINDINGS.some((b) => b.id === id)).toBe(true);
  });

  test("a menu click replays the shortcut as the keydown the handlers match", () => {
    for (const b of BINDINGS) expect(comboOf(keydownFor(b.combo) as unknown as KeyboardEvent)).toBe(b.combo);
  });

  test("one key press that reaches both the page and the menu runs once", () => {
    let runs = 0;
    const on = (e: KeyboardEvent) => comboOf(e) === keymap.sidebar && runs++;
    window.addEventListener("keydown", on as unknown as EventListener);
    runMenu("sidebar", keymap, 1000);
    expect(runs).toBe(1);
    runMenu("sidebar", keymap, 2000); // a second click later runs again
    expect(runs).toBe(2);
    window.removeEventListener("keydown", on as unknown as EventListener);
  });

  test("Edit ▸ Undo walks the app history, but a text field undoes its own typing", () => {
    expect(row("undo").accel).toBe("Super+KeyZ");
    expect(rows().some((r) => r.predef === "undo" || r.predef === "redo")).toBe(false);
    let keys = 0;
    const on = (e: KeyboardEvent) => comboOf(e) === keymap.undo && keys++;
    window.addEventListener("keydown", on as unknown as EventListener);
    const native: string[] = [];
    (document as unknown as { execCommand: (c: string) => boolean }).execCommand = (c) => (native.push(c), true);
    runMenu("undo", keymap, 5000);
    expect([keys, native.length]).toEqual([1, 0]);
    const field = document.createElement("textarea");
    document.body.appendChild(field);
    field.focus();
    // Clicked into but not typed in: macOS keeps one undo run per window, so ⌘Z is the app's.
    runMenu("undo", keymap, 5500);
    expect([keys, native.length]).toEqual([2, 0]);
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    runMenu("undo", keymap, 6000);
    runMenu("redo", keymap, 7000);
    expect([keys, native]).toEqual([2, ["undo", "redo"]]);
    // A step taken after the typing (a skill ticked from a filter he typed) is the newer one.
    new History().push({ message: "Filed under AI", undo: async () => {} });
    runMenu("undo", keymap, 7500);
    expect([keys, native.length]).toEqual([3, 2]);
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    field.setAttribute("data-app-undo", ""); // Review's empty answer: nothing of its own to undo
    runMenu("undo", keymap, 8000);
    expect(keys).toBe(4);
    field.remove();
    window.removeEventListener("keydown", on as unknown as EventListener);
  });

  test("Edit ▸ Undo and Redo reach the focused answer drawing without altering app history", () => {
    const pad = document.createElement("div");
    pad.setAttribute("data-answer-drawing", "");
    const tool = pad.appendChild(document.createElement("button"));
    document.body.appendChild(pad);
    const events: string[] = [];
    pad.addEventListener("keydown", (e) => { events.push(comboOf(e) ?? ""); e.stopPropagation(); });
    const outside = () => events.push("app");
    window.addEventListener("keydown", outside);
    try {
      tool.focus();
      runMenu("undo", keymap, 10000);
      runMenu("redo", keymap, 11000);
      pad.remove();
      runMenu("undo", keymap, 12000);
      expect(events).toEqual([keymap.undo, keymap.redo, "app"]);
    } finally {
      pad.remove();
      window.removeEventListener("keydown", outside);
    }
  });

  // Found in the real Mac window: with Settings open, Go > Home and Review > Start Review were lit and did nothing,
  // since Settings keeps the keys to itself and a menu click runs as its key.
  test("with Settings open, only what works over it stays lit", () => {
    const where = { reader: true, review: false, settings: true };
    for (const id of ["settings", "palette", "shortcuts", "undo", "redo"]) expect(row(id, where).enabled).toBe(true);
    for (const id of ["home", "go-feed", "review", "add", "file", "sidebar", "notes", "finish-source", "archive", "filter"]) expect(row(id, where).enabled).toBe(false);
    expect(row("home", { reader: true, review: false }).enabled).toBe(true);
  });

  test("with What to review open, the commands it swallows are greyed out", () => {
    const where = { reader: false, review: false, picking: true };
    for (const id of ["home", "add", "settings", "palette", "review", "sidebar"]) expect(row(id, where).enabled).toBe(false);
    expect(row("undo", where).enabled).toBe(true);
  });

  test("Listen is greyed out on a source with sound of its own, where it does nothing (D195)", () => {
    expect(row("listen", { reader: true, review: false }).enabled).toBe(true);
    expect(row("listen", { reader: true, review: false, sound: true }).enabled).toBe(false);
    expect(row("rename", { reader: true, review: false, sound: true }).enabled).toBe(true);
  });

  test("a menu click runs its own command, never one in the other scope that shares its key", () => {
    resetKeys();
    const seen: string[] = [];
    const on = (e: KeyboardEvent) => {
      for (const id of ["listen", "forward-alt", "play-alt"] as const) if (is(e, id)) seen.push(id);
    };
    window.addEventListener("keydown", on as unknown as EventListener);
    runMenu("listen", keymap, 20000);
    expect(seen).toEqual(["listen"]);
    // Listen moved to the player's K (Previous post, which a silent source shares, moved off it first): the menu still runs Listen.
    expect(rebind("prev-post", "Shift+KeyK")).toBeNull();
    expect(rebind("listen", "KeyK")).toBeNull();
    seen.length = 0;
    runMenu("listen", { ...keymap, listen: "KeyK" }, 21000);
    expect(seen).toEqual(["listen"]);
    // The key itself still reaches both; the reader picks by the source (Reader.tsx).
    seen.length = 0;
    document.body.dispatchEvent(keydownFor("KeyL"));
    expect(seen).toEqual(["forward-alt"]);
    window.removeEventListener("keydown", on as unknown as EventListener);
    resetKeys();
  });
});

test("the Mac menu names the next action for the active reader (F757)", () => {
  const labels = (on: boolean) => menuSpec(keymap, { reader: true, review: false, sidebar: on, panel: on, note: on, pinned: on, listening: on }).flatMap((m) => m.items.map((i) => i.label));
  expect(labels(true)).toEqual(expect.arrayContaining(["Hide Sidebar", "Hide Side Panel", "Hide Note", "Unpin Source", "Stop Listening"]));
  expect(labels(false)).toEqual(expect.arrayContaining(["Show Sidebar", "Show Side Panel", "Show Note", "Pin Source", "Listen"]));
});

test("Go follows the toolbar history and course boundaries, including during Review", () => {
  const go = (where: Parameters<typeof menuSpec>[1]) => menuSpec(keymap, where)
    .find(m => m.title === "Go")!.items.filter((i: Row) => /ore:(nav|lesson)-/.test(i.id ?? "")).map((i: Row) => i.enabled);
  const first = { reader: true, review: false, canBack: true, canForward: false, prevLesson: false, nextLesson: true };
  expect(go(first)).toEqual([true, false, false, true]);
  expect(go({ ...first, canBack: false, canForward: true, prevLesson: true, nextLesson: false })).toEqual([false, true, true, false]);
  expect(go({ ...first, review: true })).toEqual([false, false, false, false]);
});

test("a Mac shortcut being composed cannot fire a menu action", () => {
  const key = new w.KeyboardEvent("keydown", { code: "KeyK", key: "k", metaKey: true, isComposing: true });
  expect(comboOf(key as unknown as KeyboardEvent)).toBeNull();
  // WebKit's confirming key: the composition has ended, and the key says 229.
  const confirm = new w.KeyboardEvent("keydown", { code: "KeyK", key: "k", metaKey: true, keyCode: 229 });
  expect(comboOf(confirm as unknown as KeyboardEvent)).toBeNull();
});

test("a native accelerator replay during composition leaves the text field alone", () => {
  let presses = 0;
  const on = () => presses++;
  w.addEventListener("keydown", on);
  try {
    w.dispatchEvent(new w.Event("compositionstart"));
    runMenu("sidebar", keymap, 3000);
    expect(presses).toBe(0);
    w.dispatchEvent(new w.Event("compositionend"));
    runMenu("sidebar", keymap, 4000);
    expect(presses).toBe(1);
  } finally {
    w.dispatchEvent(new w.Event("compositionend"));
    w.removeEventListener("keydown", on);
  }
});
