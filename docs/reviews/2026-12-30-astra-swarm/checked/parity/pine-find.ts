// bun codex-out/check-parity/pine-find.ts
// Trace a real source-note search hit through Reader's jump handler, its panel
// predicates and its JSX. No DOM or library. onceFound fires when the note arrives.
import { strict as assert } from "node:assert";
import { landing } from "../../apps/desktop/src/ore";
const src = new URL("../../apps/desktop/src/", import.meta.url);
const read = (file: string) => Bun.file(new URL(file, src)).text();
const r = await read("Reader.tsx");
const phone = await read("phone/PhoneApp.tsx");
const css = await read("styles.css");
const findBar = await read("Find.tsx");
const t = new Bun.Transpiler({ loader: "ts" });
const between = (text: string, a: string, b: string) => {
  const i = text.indexOf(a), j = text.indexOf(b, i);
  assert(i >= 0 && j > i, "source changed around " + a);
  return text.slice(i, j);
};
const hit = landing({ kind: "notes", item: "lesson", snippet: "[Recall] and more [recall]" } as any, "recall");
assert.equal(hit, "note:recall");
assert.match(phone, /onOpen=\{\(id, at\) => open\(id, at, "search"\)\}/);
assert.match(phone, /onShowSide=\{\(t\) => \(setSide\(t\), setNoting\(true\)\)\}/);
const handle = between(r, 'if (p.jumpTo?.startsWith("note:"))', '\n  }, [ready, p.jumpTo]');
const panels = between(r, "const notesShown = p.notesOpen", "\n  /** Whether the source");
const pane = between(r, '<div className={`reader-pane', "      {/* On the phone the recall");
const inert = pane.match(/^[^\n]*? inert=\{([^}]+)\}/)?.[1];
assert(inert);
assert.match(css, /\.phone \.reader\.noting \{ --page: -100%;/);
assert.match(css, /\.phone \.reader\.noting > \.reader-pane,[^}]*transform: translateX/);
assert.match(findBar, /aria-label="Next match"/);
assert.match(findBar, /aria-label="Close find"/);
const inPane = pane.includes("<FindBar") && !findBar.includes("createPortal(");
const inspect = new Function("PHONE", "jumpTo", "inPane", `
  let sideTab = "note", find = { open: false, focus: 0 };
  const p = { jumpTo, notesOpen: false, onShowSide(t) { sideTab = t; this.notesOpen = true; } };
  const closedBook = false, setFind = f => find = f(find);
  const onceFound = (root, q, go) => go();
  ${t.transformSync("(() => {" + handle + "})();")}
  ${t.transformSync(panels)}
  return { PHONE, noteShown: notesShown, query: find.query, barOpen: find.open,
    controlsInert: inPane && (${inert}) };
`);
const mac = inspect(false, hit, inPane);
const iphone = inspect(true, hit, inPane);
console.log({ mac, iphone });
for (const result of [mac, iphone]) {
  assert(result.noteShown && result.barOpen && result.query === "recall");
  assert.equal(result.controlsInert, false, "Next, Previous and Close find must be reachable on the open note");
}
