// What he typed in the Add box stays his when an add fails: a Browser tab that wouldn't come in, a failure after he
// closed the box, and skills picked once the add was under way. AddBox runs headless; `onAdd` is the test's.
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Entry } from "../src/paste";
import { quiet } from "./fixtures/stub";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent"];
const prior = globals.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
g.IS_REACT_ACT_ENVIRONMENT = true;
const site = { title: "American Federation of Teachers", url: "https://www.aft.org/feed", entries: 0 };
Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, a?: { args?: string[] }) => (a?.args?.[0] === "feed" ? site : null) } });
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => (prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]));
});
const { createRoot } = await import("react-dom/client");
const { AddBox } = await import("../src/Add");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");

type Result = { failure: string | null; failed: Entry[]; cancelled: boolean };
const skills = [{ id: "learning", name: "Learning" }, { id: "ai", name: "AI" }] as Parameters<typeof AddBox>[0]["skills"];

/** An Add box whose add waits until the test says how it went. */
async function addBox(onCreate: Parameters<typeof AddBox>[0]["onCreate"] = async () => undefined) {
  const adds: { list: Entry[]; skills: string[]; done: (r: Result) => void }[] = [];
  let shown = true;
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const render = () => act(async () => root.render(<TooltipProvider>{shown && (
    <AddBox skill={null} skills={skills} have={[]} onOpen={() => {}} notify={quiet}
      onCreate={onCreate} onFollow={async () => null} onPickFiles={async () => []}
      onAdd={(list, picked) => new Promise((done) => adds.push({ list, skills: picked, done }))}
      onClose={() => { shown = false; void render(); }}
    />
  )}</TooltipProvider>));
  await render();
  const field = () => document.querySelector<HTMLTextAreaElement>(".add-input");
  const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".add-box button")].find((b) => b.textContent?.includes(name))!;
  return {
    adds, field, button,
    async type(text: string, f: HTMLInputElement | HTMLTextAreaElement = field()!) {
      await act(async () => {
        Object.getOwnPropertyDescriptor((f.tagName === "INPUT" ? w.HTMLInputElement : w.HTMLTextAreaElement).prototype, "value")!.set!.call(f, text);
        f.dispatchEvent(new w.Event("input", { bubbles: true }) as unknown as Event);
      });
    },
    press: (key: string, on: Element = field()!) => act(async () => void on.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }) as unknown as Event)),
    click: (b: HTMLButtonElement) => act(async () => b.click()),
    end: (r: Partial<Result>, n = -1) => act(async () => adds.at(n)!.done({ failure: null, failed: [], cancelled: false, ...r })),
    async reopen() {
      shown = true;
      await render();
    },
    close: () => act(async () => root.unmount()),
  };
}

test("a Browser tab that fails to come in leaves what he typed in the box, and the field has the keys again", async () => {
  const t = await addBox();
  try {
    await t.type("https://example.com/notes");
    await t.click(t.button("Browser tab"));
    expect(t.adds[0]!.list).toEqual([{ kind: "tab" }]);
    await t.end({ failure: "Couldn't read the tab.", failed: [{ kind: "tab" }] });
    expect(t.field()!.value).toBe("https://example.com/notes");
    expect(document.activeElement).toBe(t.field());
  } finally {
    await t.close();
  }
});

test("an add that fails after he closed the box is back in it at the next open", async () => {
  const t = await addBox();
  try {
    await t.type("https://example.com/a");
    await t.press("Enter");
    await t.press("Escape");
    expect(t.field()).toBeNull();
    await t.end({ failure: "Couldn't reach example.com.", failed: [{ kind: "link", url: "https://example.com/a" }] });
    await t.reopen();
    expect(t.field()!.value).toBe("https://example.com/a");
  } finally {
    await t.close();
  }
});

test("a Browser tab he cancels leaves what he typed in the box", async () => {
  const t = await addBox();
  try {
    await t.type("A note of mine");
    await t.click(t.button("Browser tab"));
    await t.end({ failed: [{ kind: "tab" }], cancelled: true });
    expect(t.field()!.value).toBe("A note of mine");
  } finally {
    await t.close();
  }
});

test("an add he cancels after closing the box is back in it at the next open", async () => {
  const t = await addBox();
  try {
    await t.type("https://example.com/a");
    await t.press("Enter");
    await t.press("Escape");
    await t.end({ failed: [{ kind: "link", url: "https://example.com/a" }], cancelled: true });
    await t.reopen();
    expect(t.field()!.value).toBe("https://example.com/a");
    await t.type("");
    await t.press("Escape");
  } finally {
    await t.close();
  }
});

const refused = (url: string) => ({ failure: "Couldn't reach example.com.", failed: [{ kind: "link", url }] as Entry[] });

test("adds that fail after he closed the box come back one at a time, after what he left there since", async () => {
  const t = await addBox();
  try {
    for (const url of ["https://example.com/a", "https://example.com/b"]) {
      await t.type(url);
      await t.press("Enter");
      await t.press("Escape");
      await t.reopen();
    }
    await t.type("A newer note");
    await t.end(refused("https://example.com/a"), 0);
    await t.press("Escape");
    await t.end(refused("https://example.com/b"), 1);
    for (const next of ["A newer note", "https://example.com/a", "https://example.com/b", ""]) {
      await t.reopen();
      expect(t.field()!.value).toBe(next);
      await t.type("");
      await t.press("Escape");
    }
  } finally {
    await t.close();
  }
});

test("while an add runs, its skills can't be changed", async () => {
  const t = await addBox();
  try {
    await t.type("https://example.com/a");
    await t.press("Enter");
    expect(document.querySelector<HTMLButtonElement>('button[aria-label^="Skills for"]')!.disabled).toBe(true);
    await t.end({ failure: "Couldn't reach example.com.", failed: [{ kind: "link", url: "https://example.com/a" }] });
    expect(document.querySelector<HTMLButtonElement>('button[aria-label^="Skills for"]')!.disabled).toBe(false);
  } finally {
    await t.close();
  }
});

test("a link to a PDF is named in the box, and its site's feed is not offered in its place (month rehearsal, mind M21)", async () => {
  const t = await addBox();
  const foot = () => document.querySelector(".add-box .panel-foot")!.textContent!;
  try {
    await t.type("https://www.aft.org/news");
    await act(() => Bun.sleep(600));
    expect(foot()).toContain("American Federation of Teachers");
    await t.type("https://www.aft.org/sites/default/files/Rosenshine%20Principles.pdf?v=2");
    await act(() => Bun.sleep(600));
    expect(foot()).toContain("Link · Rosenshine Principles.pdf");
    expect(foot()).not.toMatch(/Follow|American Federation/);
  } finally {
    await t.close();
  }
});

test("a skill made in the box and ↵ again at once: the add waits for the skill and goes in it", async () => {
  let made!: (k: (typeof skills)[number]) => void;
  const names: string[] = [];
  const t = await addBox((name) => (names.push(name), new Promise((done) => (made = done))));
  try {
    await t.type("A lesson plan of mine");
    await t.click(document.querySelector<HTMLButtonElement>('button[aria-label^="Skills for"]')!);
    const find = document.querySelector<HTMLInputElement>(".skill-picker input")!;
    await t.type("Teaching English", find);
    await t.press("Enter", find);
    await act(async () => new Promise((done) => setTimeout(done, 0))); // the closed picker gives the field its keys back on a timer
    await t.press("Enter", document.activeElement!); // wherever his keys are now
    await act(async () => made({ ...skills[0]!, id: "teaching-english", name: "Teaching English" }));
    expect(names).toEqual(["Teaching English"]);
    expect(t.adds.map((a) => a.skills)).toEqual([["teaching-english"]]);
    // Closed meanwhile, and the add failed: what is back in the box is in that skill too.
    await t.press("Escape");
    await t.end({ failure: "The site is down.", failed: t.adds[0]!.list });
    await t.reopen();
    await t.press("Enter");
    expect(t.adds.at(-1)!.skills).toEqual(["teaching-english"]);
    await t.end({});
  } finally {
    await t.close();
  }
});
