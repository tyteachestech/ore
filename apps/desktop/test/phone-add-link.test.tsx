import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { quiet } from "./fixtures/stub";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "HTMLTextAreaElement", "navigator", "IS_REACT_ACT_ENVIRONMENT", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent"];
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
const { AddLink } = await import("../src/phone/AddLink");

async function type(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const rss = "https://example.org/feed.xml";
const article = "https://example.org/feed/story";

for (const [name, input, found, wait, action] of [
  ["a confirmed feed", rss, rss, true, "Follow"],
  ["a feed submitted before the preview", rss, rss, false, "Follow"],
  ["a podcast's page on Apple Podcasts", "https://podcasts.apple.com/us/podcast/the-show/id42", rss, true, "Follow"],
  ["an article that advertises a different feed", article, rss, true, "Add"],
  ["an offline link", rss, null, false, "Add"],
  ["a list of links", rss + "\n" + article, rss, false, "Add"],
] as const) {
  test(`phone Add routes ${name} to ${action} (PARITY-19)`, async () => {
    const slot = document.body.appendChild(document.createElement("div"));
    const root = createRoot(slot);
    const writes: string[][] = [];
    const followed: string[] = [];
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
      if (args[0] === "peek") return null;
      if (args[1] === "find") {
        if (!found) throw new Error("Offline");
        return { url: found, title: "Notes", posts: 5 };
      }
      writes.push(args);
      return { feed: { url: rss } };
    } } });
    await act(async () => root.render(<AddLink skill="reading" notify={quiet} onClose={() => {}} onAdded={() => {}} onFollowed={(_, url) => followed.push(url)} />));
    await type(slot.querySelector("textarea")!, input);
    const submit = slot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(false);
    if (wait) {
      await act(() => Bun.sleep(500));
      expect(submit.textContent).toBe(action);
    }
    await act(async () => submit.click());
    expect(writes).toEqual(action === "Follow" ? [["feed", "follow", input, "--skill", "reading"]]
      : input.split("\n").map((url) => ["inbox", "--add", url, "--skill", "reading"]));
    expect(followed).toEqual(action === "Follow" ? [rss] : []);
    await act(async () => root.unmount());
    slot.remove();
  });
}

test("phone Add saves a page already read as an article at once, though its address looks like a feed's", async () => {
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  const calls: string[][] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    calls.push(args);
    if (args[0] === "peek") return { title: "Atoms", type: "article", words: 900 };
    if (args[1] === "find") return new Promise(() => {}); // still asking the site
    return {};
  } } });
  await act(async () => root.render(<AddLink notify={quiet} onClose={() => {}} onAdded={() => {}} />));
  const url = "https://example.org/atom/basics";
  await type(slot.querySelector("textarea")!, url);
  await act(() => Bun.sleep(600));
  await act(async () => slot.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
  expect(calls.filter((c) => c[0] === "inbox")).toEqual([["inbox", "--add", url]]);
  await act(async () => root.unmount());
  slot.remove();
});

for (const follow of [false, true]) {
  test(`phone ${follow ? "Follow" : "Add"} leaves Enter and Escape to composition (PARITY-22)`, async () => {
    const slot = document.body.appendChild(document.createElement("div"));
    const root = createRoot(slot);
    const calls: string[] = [];
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
      calls.push(args[0]!);
      return { feed: { url: rss } };
    } } });
    try {
      await act(async () => root.render(<AddLink follow={follow} notify={quiet} onClose={() => calls.push("close")} onAdded={() => {}} />));
      const field = slot.querySelector("textarea")!;
      await type(field, "https://example.org/post");
      const press = async (key: string, keyCode: number, isComposing = false, shiftKey = false) => {
        const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
        Object.defineProperties(event, { keyCode: { value: keyCode }, isComposing: { value: isComposing } });
        await act(async () => void field.dispatchEvent(event));
        return event.defaultPrevented;
      };
      for (const key of ["Escape", "Enter"]) {
        expect(await press(key, key === "Escape" ? 27 : 13, true)).toBe(false);
        expect(await press(key, 229)).toBe(false);
      }
      expect(await press("Enter", 13, false, true)).toBe(false);
      expect(calls).toEqual([]);
      expect(await press("Enter", 13)).toBe(true);
      expect(calls).toEqual([follow ? "feed" : "inbox", "close"]);
      await press("Escape", 27);
      expect(calls.at(2)).toBe("close");
    } finally {
      await act(async () => root.unmount());
      slot.remove();
    }
  });
}

test("a refused page offers paste in both Add and Coming in, with Mac retry only when shared (PARITY-28)", async () => {
  const { refusal } = await import("../../../packages/core/src/ingest/check");
  const { WaitingLinks } = await import("../src/phone/AddLink");
  const { mountDisk } = await import("../src/phone/fs");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const refused = refusal("Just a moment...", "Checking your browser", "example.org")!;
  const waiting = (error: string) => renderToStaticMarkup(<WaitingLinks reading={false} onRemove={() => {}} onRetry={() => {}}
    links={[{ id: "1", url: "https://example.org", error, device: "iphone", added: "2026-12-01", skills: [] }]} />);
  const mount = (local: boolean) => mountDisk("/lib", "/folder", async () => { throw Error("Unexpected disk call"); },
    { local, syncing: false }, Promise.resolve({ files: [], startedAt: Date.now() }));
  await mount(true);
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => ({ refused }) } });
  try {
    await act(async () => root.render(<AddLink notify={quiet} onClose={() => {}} onAdded={() => {}} />));
    await type(slot.querySelector("textarea")!, "https://example.org");
    await act(() => Bun.sleep(400));
    for (const text of [slot.querySelector(".add-link-peek")!.textContent!, waiting(refused)]) {
      expect(text).toContain("bot check");
      expect(text).toMatch(/paste.*Add a source/i);
      expect(text).not.toMatch(/Browser tab|ore add|Mac/);
    }
    expect(waiting("This PDF is damaged.")).not.toMatch(/paste/i);
    await mount(false);
    expect(waiting(refused)).toMatch(/paste.*Your Mac will try it/);
  } finally {
    await act(async () => root.unmount());
    slot.remove();
  }
});

test("Go joins a pending feed preview and follows the exact link once (PARITY-19)", async () => {
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  const lookup = Promise.withResolvers<{ url: string }>();
  const calls: string[] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "peek") return null;
    calls.push(args[1]!);
    return args[1] === "find" ? lookup.promise : { feed: { url: rss } };
  } } });
  try {
    await act(async () => root.render(<AddLink notify={quiet} onClose={() => {}} onAdded={() => {}} />));
    await type(slot.querySelector("textarea")!, rss);
    await act(() => Bun.sleep(500));
    expect(calls).toEqual(["find"]);
    await act(async () => slot.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    await act(async () => lookup.resolve({ url: rss }));
    expect(calls).toEqual(["find", "follow"]);
  } finally {
    await act(async () => root.unmount());
    slot.remove();
  }
});
