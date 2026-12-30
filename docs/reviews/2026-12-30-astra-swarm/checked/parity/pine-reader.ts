// bun codex-out/check-parity/pine-reader.ts pin
// bun codex-out/check-parity/pine-reader.ts transcript
// bun codex-out/check-parity/pine-reader.ts deck
import { strict as assert } from "node:assert";
import { inListOrder } from "../../apps/desktop/src/ore";

const src = new URL("../../apps/desktop/src/", import.meta.url);
const reader = await Bun.file(new URL("Reader.tsx", src)).text();
const menu = await Bun.file(new URL("Menu.tsx", src)).text();
const phone = await Bun.file(new URL("phone/PhoneApp.tsx", src)).text();
const between = (s: string, a: string, b: string) => {
  const i = s.indexOf(a), j = s.indexOf(b, i);
  assert(i >= 0 && j > i, "Source changed near " + a);
  return s.slice(i, j);
};
// Run the private source-action builders as written, dropping JSX for icons.
// Supply inactive editor state and no-op callbacks. No library access.
const t = new Bun.Transpiler({ loader: "ts" });
const code = [
  between(menu, "const group = (list: MenuAction[])", "/** A list of actions"),
  between(reader, "function phoneSourceActions(", "/** D179 on the iPhone"),
  between(reader, "const readingFor = !!doc", "\n  if (error)"),
].join("\n").replace(/<(?:Stack|SkillIcon)\b[^>]*\/>/g, "null");
const actions = new Function("doc", "PHONE", `
  const p = { actionsRef: {}, skills: [], onReview() {}, onExercises() {} };
  const focus = false, popup = null, closedBook = false, questionsShown = false,
    panelShown = false, notesShown = false, pdf = false, originalShown = false, audio = null,
    video = !!doc.owed, asTranscript = false, listen = false, keys = {}, anns = [];
  ${between(reader, "const deck = doc?.source_file", "const sideTab: SideTab")}
  const label = () => "", cardHere = () => {}, openFind = () => {}, pin = () => {};
  ${t.transformSync(code)}
  return shownActions;
`);
const row = { id: "book", title: "Physics", skills: [], status: "reading", body: "One chapter.", captured_at: "2026-01-01" };
const get = (d: object, mobile: boolean, id: string) => actions(d, mobile).find((a: any) => a.id === id)?.label;
if (Bun.argv[2] === "pin") {
  assert.match(phone, /onPin=\{\(item\) => void pin\(item\)\}/);
  assert.match(phone, /id: "pin", label: item\.pinned_at/);
  const pinned = { ...row, pinned_at: "2026-12-27" };
  const newer = { ...row, id: "newer", captured_at: "2026-12-20" };
  assert.equal(inListOrder([newer, pinned] as any)[0]!.id, "book");
  const labels = (mobile: boolean) => [row, pinned, { ...pinned, archived_at: "2026-12-28" }].map(d => get(d, mobile, "pin") ?? null);
  console.log({ mac: labels(false), iphone: labels(true) });
  assert.deepEqual(labels(false), ["Pin to top", "Unpin", null]);
  assert.deepEqual(labels(true), labels(false), "Pin and Unpin disappear from the iPhone source menu");
} else if (Bun.argv[2] === "transcript") {
  const owed = { ...row, type: "article", url: "https://example.org/episode", body: "", owed: ["transcript"], reimport: true, owed_error: "Download failed." };
  const empty = between(reader, "{doc.owed?.length ? (doc.owed_error", "\n            </p>").trim().slice(1,-1).replace(/<FillingLine .*?\/>/, "null");
  const message = new Function("doc", "PHONE", "const filling = null, video = true; return (" + empty + ");");
  for (const mobile of [false,true]) {
    const text = message(owed, mobile);
    const retry = get(owed, mobile, "reimport");
    console.log({ mobile, text, retry: retry ?? null });
    assert.match(text, /Download failed/);
    assert(!get(owed, mobile, "finish"));
    if (!mobile) assert.equal(retry, "Reimport");
    assert(retry || /Mac/.test(text), "Without Reimport, the recovery text must say where to retry");
  }
} else if (Bun.argv[2] === "deck") {
  const deck = { ...row, source_file: "/library/items/slides/source.pptx" };
  const slides = await Bun.file(new URL("OriginalSlides.tsx", src)).text();
  const failure = slides.match(/if \(failed \|\| status === "error"\) return <p className="loading">(.+?)<\/p>/)?.[1];
  assert(failure);
  const message = new Function("PHONE", "return " + (failure.startsWith("{") ? failure.slice(1,-1) : JSON.stringify(failure)));
  assert.equal(get(deck, true, "original-page"), "Original slide");
  for (const mobile of [false,true]) {
    const text = message(mobile);
    const open = get(deck, mobile, "original");
    console.log({ mobile, text, open: open ?? null });
    if (!mobile) assert.equal(open, "Open original");
    assert(open || !text.includes("⋯"), "The slide error points to a missing Open original command");
  }
} else throw Error("choose pin, transcript or deck");
