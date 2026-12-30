// bun codex-out/newbugs/fir/ordinary-add.ts [base]
// Hold only feed discovery, while preview has already identified the article.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, relative } from "node:path";
const base = process.argv[2] === "base";
process.env.ORE_LIBRARY = import.meta.dir;
process.env.ORE_NO_ENRICH = "1";
const loaded:string[] = [];
if (base) Bun.plugin({
  name: "base-add",
  setup(b) {
    b.onLoad({filter: /\/apps\/desktop\/src\/(phone\/AddLink|Add)\.tsx$/}, ({path}) => {
      const file = relative(process.cwd(), path);
      loaded.push(file);
      return { contents: execFileSync("git", ["show", "4e4f32f9b:"+file], {encoding:"utf8"}), loader:"tsx" };
    });
  }
});
const pkg = (n:string) => import(Bun.resolveSync(n, join(process.cwd(),"apps/desktop")));
const { Window } = await pkg("happy-dom");
const { act, createElement } = await pkg("react");
const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "HTMLTextAreaElement", "navigator", "IS_REACT_ACT_ENVIRONMENT", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await pkg("react-dom/client");
const { AddLink } = await import("../../../apps/desktop/src/phone/AddLink");
const counts:number[] = [];
for (const utm of ["letter", "feed"]) {
  const url = "https://example.org/article?utm_source="+utm;
  const lookup = Promise.withResolvers<{url:string}>();
  const commands:string[] = [];
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  const inbox = () => commands.filter(c => c === "inbox --add "+url).length;
  w.__TAURI_INTERNALS__ = { invoke: async (_, {args}) => {
    commands.push(args.join(" "));
    if (args[0] === "peek") return { title:"An article about birds", type:"article", words:450 };
    if (args[1] === "find") return lookup.promise;
    if (args[0] === "inbox") return {};
    throw Error(args.join(" "));
  }};
  try {
    await act(async () => root.render(createElement(AddLink, {notify:()=>{},onClose:()=>{},onAdded:()=>{}})));
    const field = slot.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,"value")!.set!.call(field, url);
      field.dispatchEvent(new Event("input",{ bubbles:true }));
    });
    await act(() => Bun.sleep(550));
    const preview = slot.querySelector(".add-link-peek")!.textContent;
    assert.match(preview!, /An article about birds/);
    const submit = slot.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    assert.equal(submit.textContent, "Add");
    await act(async () => submit.click());
    counts.push(inbox());
    console.log({base,loaded,url,preview,commands:[...commands],writesBeforeRelease:inbox()});
    await act(async () => lookup.resolve({url:"https://example.org/feed.xml"}));
    console.log({writesAfterRelease:inbox()});
    assert.equal(inbox(), 1);
  } finally {
    await act(async () => root.unmount());
    slot.remove();
  }
}
await w.happyDOM.close();
if (base) assert(loaded.some(s=>s.endsWith("/phone/AddLink.tsx")));
assert.deepEqual(counts,[1,1],"D227 requires both confirmed article links to be queued before feed discovery returns");
