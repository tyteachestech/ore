import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Item, SearchHit } from "../src/ore";

const w = new Window();
const keys = ["window", "document", "HTMLElement", "HTMLInputElement", "KeyboardEvent", "Element", "Node", "NodeFilter", "Event", "CustomEvent", "navigator", "localStorage", "CSS", "ResizeObserver", "MutationObserver", "getComputedStyle", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const g = globalThis as Record<string, unknown>;
const before = keys.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of keys) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  keys.forEach((k, i) => (before[i] ? Object.defineProperty(g, k, before[i]!) : delete g[k]));
});

// Tyler's library, 2026-12-11: every one of the 20 matches ⌘K asked for was in a source already listed by its
// title, so "In the text" was empty and six sources that hold the word in their text never showed.
test("⌘K lists a source that matches only in its text, however many matches the sources found by title have", async () => {
  const [{ createRoot }, { Palette }] = await Promise.all([import("react-dom/client"), import("../src/Palette")]);
  const item = (id: string, title: string) => ({ id, title, type: "article", status: "reading", skills: [], captured_at: "2026-11-01T00:00:00Z" }) as unknown as Item;
  const items = [item("ai", "Artificial intelligence"), ...Array.from({ length: 30 }, (_, i) => item(`t${i}`, `Turing essay ${i}`))];
  const hit = (kind: string, ref: string, of: string) => ({ kind, ref, item: of, title: "Highlight", snippet: "on [intelligence]" }) as unknown as SearchHit;
  // As the library answers: best first, the source named for the word filling the top with its own highlights.
  const found = [...Array.from({ length: 25 }, (_, i) => hit("annotation", `h${i}`, "ai")), ...Array.from({ length: 30 }, (_, i) => hit("item", `t${i}`, `t${i}`))];
  Object.assign(w, {
    __TAURI_INTERNALS__: {
      convertFileSrc: (p: string) => p,
      invoke: async (_: string, { args }: { args: string[] }) => {
        if (args[0] !== "search") return [];
        const out = args.find((a) => a.startsWith("--without="))?.slice(10).split(",") ?? [];
        return found.filter((h) => !out.includes(h.item!)).slice(0, 20);
      },
    },
  });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const none = () => {};
  await act(async () => root.render(<Palette actions={[]} recent={[]} items={items} retrySources={async () => {}} skills={[]} skill={null} onSkill={none} onSkillNote={none} onOpen={none} onCreated={none} onClose={none} />));
  try {
    const input = document.querySelector<HTMLInputElement>("[cmdk-input]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, "intelligence");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(() => new Promise<void>((r) => setTimeout(r, 250)));
    const inText = [...document.querySelectorAll("[cmdk-item]")].map((r) => r.textContent ?? "").filter((t) => t.includes("Turing essay"));
    expect(inText[0]).toContain("Turing essay 0");
    // Best first and no more than a list can be read through.
    expect(inText).toHaveLength(20);
    // A second query must clear those passages immediately, before another search can answer.
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, "anotherword");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.querySelectorAll("[cmdk-item] .palette-hit")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    at.remove();
  }
});

// F1294
test("⌘K lists a source once for its matches in the text, so one with many never hides the others; → shows the rest and folds them", async () => {
  const [{ createRoot }, { Palette }] = await Promise.all([import("react-dom/client"), import("../src/Palette")]);
  const item = (id: string, title: string) => ({ id, title, type: "article", status: "reading", skills: [], captured_at: "2026-11-01T00:00:00Z" }) as unknown as Item;
  const items = [item("book", "A long book"), ...Array.from({ length: 30 }, (_, i) => item(`t${i}`, `Turing essay ${i}`))];
  const hit = (kind: string, ref: string, of: string) => ({ kind, ref, item: of, title: "card: passage", snippet: `on [intelligence] ${ref}` }) as unknown as SearchHit;
  const found = [...Array.from({ length: 25 }, (_, i) => hit("annotation", `h${i}`, "book")), ...Array.from({ length: 30 }, (_, i) => hit("item", `t${i}`, `t${i}`))];
  Object.assign(w, {
    __TAURI_INTERNALS__: {
      convertFileSrc: (p: string) => p,
      invoke: async (_: string, { args }: { args: string[] }) => {
        if (args[0] !== "search") return [];
        const only = args.find((a) => a.startsWith("--only="))?.slice(7);
        if (only) return found.filter((h) => h.item === only);
        // As the library answers `--fold`: each source's best match, with how many it has.
        return [...new Map(found.map((h) => [h.item, { ...found.find((f) => f.item === h.item)!, matches: found.filter((f) => f.item === h.item).length }])).values()].slice(0, 20);
      },
    },
  });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const opened: (string | undefined)[][] = [];
  const none = () => {};
  await act(async () => root.render(<Palette actions={[]} recent={[]} items={items} retrySources={async () => {}} skills={[]} skill={null} onSkill={none} onSkillNote={none} onOpen={(...a) => opened.push(a as string[])} onCreated={none} onClose={none} />));
  try {
    const input = document.querySelector<HTMLInputElement>("[cmdk-input]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, "intelligence");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(() => new Promise<void>((r) => setTimeout(r, 250)));
    const rows = () => [...document.querySelectorAll("[cmdk-item]:has(.palette-hit)")];
    const selected = () => document.querySelector('[cmdk-item][data-selected="true"]')!.textContent ?? "";
    const press = (key: string) => act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
    expect(rows()).toHaveLength(20);
    expect(rows().filter((r) => r.textContent!.includes("A long book"))).toHaveLength(1);
    expect(rows()[1]!.textContent).toContain("Turing essay 0");
    expect(rows()[0]!.querySelector("button")!.getAttribute("aria-label")).toBe("25 matches, show all");
    expect(selected()).toContain("A long book");
    expect(rows()[0]!.querySelector("button")!.textContent).toBe("25");
    // The caret still moves through his words: → is the list's only past the last of them.
    input.setSelectionRange(3, 3);
    await press("ArrowRight");
    expect(rows()).toHaveLength(20);
    input.setSelectionRange(12, 12);
    await press("ArrowRight");
    expect(rows()).toHaveLength(44);
    // ← stays the caret's, to go back into the word. → again folds them.
    await press("ArrowLeft");
    expect(rows()).toHaveLength(44);
    await press("ArrowRight");
    expect(rows()).toHaveLength(20);
    // Not the list's: a key the input method is still using, or one held to run the caret to the end.
    for (const held of [{ isComposing: true }, { repeat: true }]) {
      await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", ...held, bubbles: true, cancelable: true })));
      expect(rows()).toHaveLength(20);
    }
    await press("ArrowRight");
    await press("ArrowDown");
    await press("Enter");
    await act(() => new Promise<void>((r) => setTimeout(r, 0)));
    expect(opened).toEqual([["book", "ann:h1"]]);
  } finally {
    await act(async () => root.unmount());
    at.remove();
  }
});

test("⌘K previews only the selected source and ignores a late answer for the preceding choice", async () => {
  const [{ createRoot }, { Palette }] = await Promise.all([import("react-dom/client"), import("../src/Palette")]);
  const items = ["First", "Second", "Third"].map((id) => ({
    id, title: id + " essay", path: id + "/doc.md", type: "markdown", skills: ["practice"], captured_at: "2026-11-01T00:00:00Z",
  } as Item));
  const calls: string[][] = [];
  let release!: () => void;
  const held = new Promise<void>((resolve) => release = resolve);
  Object.assign(w, {
    __TAURI_INTERNALS__: {
      convertFileSrc: (p: string) => p,
      invoke: async (_: string, { args }: { args: string[] }) => {
        if (args[0] !== "excerpt") return [];
        calls.push(args.slice(1));
        const id = args[1]!.split("/")[0];
        if (id === "First") await held;
        return [{ id, text: id + " passage <em>as typed</em>" }];
      },
    },
  });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const none = () => {};
  await act(async () => root.render(<Palette actions={[]} recent={[]} items={items} retrySources={async () => {}} skills={[]} skill={null} onSkill={none} onSkillNote={none} onOpen={none} onCreated={none} onClose={none} sourceActions={() => []} />));
  try {
    const input = at.querySelector<HTMLInputElement>("[cmdk-input]")!;
    const type = async (query: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, query);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    };
    await type("essay");
    expect(calls).toEqual([["First/doc.md"]]);
    await type("Second");
    expect(calls).toEqual([["First/doc.md"], ["Second/doc.md"]]);
    expect(at.textContent).toContain("Second passage <em>as typed</em>");
    expect(at.querySelector("em")).toBeNull();
    await act(async () => release());
    expect(at.textContent).toContain("Second passage");
    expect(at.textContent).not.toContain("First passage");
    await type("zzzzzz");
    expect(at.textContent).not.toContain("Second passage");
  } finally {
    release();
    await act(async () => root.unmount());
    at.remove();
  }
});

test("a completed paste searches once without the typing delay and a replacement owns the result", async () => {
  const { jest } = await import("bun:test");
  const [{ createRoot }, { Palette }] = await Promise.all([import("react-dom/client"), import("../src/Palette")]);
  const queries: string[] = [];
  let late!: (hits: unknown[]) => void;
  Object.assign(w, {
    __TAURI_INTERNALS__: {
      convertFileSrc: (p: string) => p,
      invoke: async (_: string, { args }: { args: string[] }) => {
        if (args[0] !== "search") return [];
        queries.push(args[1]!);
        if (queries.length === 1) return new Promise<unknown[]>((resolve) => { late = resolve; });
        if (queries.length === 2) throw new Error("Index busy");
        return [];
      },
    },
  });
  const at = document.body.appendChild(document.createElement("div"));
  const root = createRoot(at);
  const none = () => {};
  jest.useFakeTimers();
  const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
  try {
    await act(async () => root.render(<Palette actions={[]} recent={[]} items={[]} retrySources={async () => {}} skills={[]} skill={null} onSkill={none} onSkillNote={none} onOpen={none} onAsk={none} onCreated={none} onClose={none} />));
    const input = at.querySelector<HTMLInputElement>("[cmdk-input]")!;
    const edit = (value: string, inputType = "insertFromPaste", isComposing = false) => act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
      input.dispatchEvent(new w.InputEvent("input", { bubbles: true, inputType, isComposing }) as unknown as Event);
    });
    await edit("a");
    await advance(170);
    await edit("typed", "insertText");
    await advance(50);
    await edit("composing", "insertFromPaste", true);
    await advance(50);
    expect(queries).toEqual([]);
    await edit("first");
    await advance(1);
    expect(queries).toEqual(["--query=first"]);
    expect(at.querySelector('[data-value="ask"]')).toBeNull();
    await edit("second");
    await advance(1);
    expect(at.textContent).toContain("Index busy");
    await act(async () => late([{ kind: "item", ref: "old", title: "Stale result" }]));
    expect(at.textContent).toContain("Index busy");
    expect(at.textContent).not.toContain("Stale result");
    await edit("third", "insertText");
    await advance(50);
    expect(queries).toEqual(["--query=first", "--query=second"]);
    await advance(150);
    expect(queries).toEqual(["--query=first", "--query=second", "--query=third"]);
  } finally {
    await act(async () => root.unmount());
    at.remove();
    jest.useRealTimers();
  }
});

/** Search on screen, with `reply` answering each command, and a way to type into it. */
async function palette(reply: (args: string[]) => unknown, over: Record<string, unknown> = {}) {
  const [{ createRoot }, { Palette }] = await Promise.all([import("react-dom/client"), import("../src/Palette")]);
  Object.assign(w, { __TAURI_INTERNALS__: { convertFileSrc: (p: string) => p, invoke: async (_: string, { args }: { args: string[] }) => reply(args) } });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const none = () => {};
  const items = [{ id: "book", title: "A long book", type: "article", status: "reading", skills: [], captured_at: "2026-11-01T00:00:00Z" }] as unknown as Item[];
  await act(async () => root.render(<Palette actions={[]} recent={[]} items={items} retrySources={async () => {}} skills={[]} skill={null} onSkill={none} onSkillNote={none} onOpen={none} onCreated={none} onClose={none} {...over} />));
  const type = async (text: string) => {
    const input = at.querySelector<HTMLInputElement>("[cmdk-input]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(() => new Promise<void>((r) => setTimeout(r, 250)));
  };
  return { at, type, close: async () => { await act(async () => root.unmount()); at.remove(); } };
}

test("a source's match count opens at once, reads its other matches once, and a second press folds it though they come late", async () => {
  const hit = (ref: string) => ({ kind: "annotation", ref, item: "book", title: "card: passage", snippet: `on [spacing] ${ref}` }) as unknown as SearchHit;
  const asked: ReturnType<typeof Promise.withResolvers<SearchHit[]>>[] = [];
  const { at, type, close } = await palette((args) => {
    if (args[0] !== "search") return [];
    if (!args.some((a) => a.startsWith("--only="))) return [{ ...hit("one"), matches: 3 }];
    asked.push(Promise.withResolvers());
    return asked.at(-1)!.promise;
  });
  try {
    await type("spacing");
    const count = () => at.querySelector<HTMLButtonElement>(".palette-more")!;
    const press = () => act(async () => count().click());
    const rows = () => at.querySelectorAll("[cmdk-item] .palette-hit").length;
    await press();
    expect([count().getAttribute("aria-expanded"), count().getAttribute("aria-busy")]).toEqual(["true", "true"]);
    await press();
    expect([count().getAttribute("aria-expanded"), count().getAttribute("aria-busy")]).toEqual(["false", null]);
    await act(async () => asked[0]!.resolve([hit("one"), hit("two"), hit("three")]));
    expect([count().getAttribute("aria-expanded"), rows(), asked.length]).toEqual(["false", 1, 1]);
    await press();
    expect([rows(), asked.length]).toEqual([3, 1]);
  } finally {
    await close();
  }
});

test("matches that could not be read fold the source again and say so", async () => {
  const { at, type, close } = await palette((args) => {
    if (args[0] !== "search") return [];
    if (args.some((a) => a.startsWith("--only="))) throw new Error("The library is busy.");
    return [{ kind: "annotation", ref: "one", item: "book", title: "card: passage", snippet: "on [spacing]", matches: 3 }];
  });
  try {
    await type("spacing");
    await act(async () => at.querySelector<HTMLButtonElement>(".palette-more")!.click());
    expect(at.querySelector(".palette-more")!.getAttribute("aria-expanded")).toBe("false");
    expect(at.textContent).toContain("The library is busy.");
  } finally {
    await close();
  }
});

test("a skill made in Search opens its page only while Search is still up", async () => {
  for (const cancelled of [false, true]) {
    const saved = Promise.withResolvers<object>();
    const made: unknown[][] = [];
    let closed = 0;
    const { at, type, close } = await palette((args) => (args[0] === "skills" ? saved.promise : []), { onCreated: (...a: unknown[]) => made.push(a), onClose: () => closed++ });
    const option = (words: string) => act(async () => [...at.querySelectorAll<HTMLElement>("[cmdk-item]")].find((r) => r.textContent!.includes(words))!.click());
    await type("New skill");
    await option("New skill");
    await type("Mapping");
    await option("Create skill");
    if (cancelled) await close();
    await act(async () => saved.resolve({ id: "mapping", name: "Mapping" }));
    // Closing again would close a Search opened since.
    expect([made, closed]).toEqual([[[{ id: "mapping", name: "Mapping" }, !cancelled]], cancelled ? 0 : 1]);
    if (!cancelled) await close();
  }
});
