// bun codex-out/newbugs/oak/ordinary-article.ts [--base] from the root.
// DOM harness mirrors apps/desktop/test/phone-add-link.test.tsx.
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
const rev = "4e4f32f9b", base = process.argv.includes("--base");
if (base) Bun.plugin({
  name: "base-phone-add",
  setup(b) {
    b.onLoad({filter: /\/apps\/desktop\/src\/phone\/AddLink\.tsx$/}, () => ({
      loader: "tsx",
      contents: execFileSync("git", ["show", rev + ":apps/desktop/src/phone/AddLink.tsx"], {encoding:"utf8"})
    }));
  }
});
const desktop = (id: string) => import(Bun.resolveSync(id, resolve("apps/desktop")));
const { Window } = await desktop("happy-dom");
const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "HTMLTextAreaElement", "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const story = "https://example.org/atom/basics";
const requests: string[] = [], writes: string[][] = [];
const hold = Promise.withResolvers<void>();
globalThis.fetch = async (input) => {
  const url = String(input);
  requests.push(new URL(url).pathname);
  if (url !== story) await hold.promise;
  return new Response("<html><title>The atom</title><p>Atoms are made of particles.</p></html>", {headers: {"content-type": "text/html"}});
};
const { createElement, act } = await desktop("react");
const { createRoot } = await desktop("react-dom/client");
const { AddLink } = await import("../../../apps/desktop/src/phone/AddLink.tsx");
const { findFeed } = await import("../../../packages/core/src/feeds.ts");
const slot = document.body.appendChild(document.createElement("div"));
const root = createRoot(slot);
Object.assign(w, {__TAURI_INTERNALS__: {invoke: async (_, {args}) => {
  if (args[0] === "peek") return {title:"The atom", words:90, type:"article"};
  if (args[0] === "feed" && args[1] === "find") return findFeed(args[2]);
  writes.push(args);
  return {};
}}});
try {
  assert.equal(AddLink.toString().includes("FEED_REFUSAL"), !base, "unexpected AddLink revision");
  await act(async () => root.render(createElement(AddLink, {notify: () => {}, onClose: () => {}, onAdded: () => {}})));
  const field = slot.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field, story);
    field.dispatchEvent(new Event("input", {bubbles:true}));
  });
  await act(async () => { await Bun.sleep(550); });
  const submit = slot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const preview = slot.querySelector(".add-link-peek")!.textContent!;
  assert.match(preview, /The atom/);
  assert.equal(submit.textContent, "Add");
  await act(async () => submit.click());
  const beforeRelease = writes.length;
  console.log({revision:base ? rev : "HEAD", preview, beforeRelease, requests:[...requests]});
  await act(async () => { hold.resolve(); await Bun.sleep(50); });
  console.log({afterRelease:writes, requests});
  assert.deepEqual(writes, [["inbox", "--add", story]]);
  assert.equal(beforeRelease, 1, "Saving a known article waited for unrelated feed URLs");
} finally {
  hold.resolve();
  await act(async () => root.unmount());
  await w.happyDOM.close();
}
