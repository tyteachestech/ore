// bun codex-out/check-parity/aspen-note-find.ts
// Follow a source-note Search hit through the same Reader branch used by both devices.
import reader from "../../apps/desktop/src/Reader.tsx" with { type: "text" };
import css from "../../apps/desktop/src/styles.css" with { type: "text" };
import { landing, type SearchHit } from "../../apps/desktop/src/ore";
import { findRanges } from "../../apps/desktop/src/Find";
const note = "Check the copper rim.\n\nAnneal the copper again.";
const jumpTo = landing({ kind:"notes", ref:"one", title:"A note", item:"one", snippet:"Check the [copper] rim." } as SearchHit,"copper");
if (jumpTo !== "note:copper") throw new Error("Expected a source note Search result");
const get = (r: RegExp) => {
  const m = reader.match(r);
  if (!m) throw new Error("Reader changed at "+r);
  return m[1]!;
};
const open = get(/else (if \(p\.jumpTo\?\.startsWith\("note:"\)\) \{[\s\S]*?\n    \})/);
const shown = get(/(const sideTab: SideTab = [\s\S]*?const panelShown = [^;]+;)/);
const pane = get(/<div className=\{\x60reader-pane[^>]*?inert=\{([^}]+)\}/);
const bar = get(/\{(find\.open && !closedBook) && \(\s*<FindBar/);
const scope = get(/<FindBar[\s\S]*?scope=\{([^}]+)\}/);
const isChild = reader.indexOf("<FindBar") > reader.indexOf("className={`reader-pane") &&
  reader.indexOf("<FindBar") < reader.indexOf('<div className="reader-scroll" ref={scrollRef}');
const code = [
  "let find = {open:false,focus:0}; const setFind = f => find = f(find);",
  "const onceFound = (_,q,go) => { if (findRanges(note,q).length) go() };",
  "const p = {jumpTo, onShowSide: t => { p.sideTab = t; p.notesOpen = true; }};",
  "const closedBook = false, pdf = null, deck = null;",
  "(() => {"+open+"})();",shown,
  "return {open:"+bar+", scope: "+scope+", matches:findRanges(note,find.query).length, panelShown, inert:"+pane+"};"
].join("\n");
const check = new Function("PHONE","jumpTo","findRanges","note",new Bun.Transpiler({loader:"tsx"}).transformSync(code));
for (const phone of [false,true]) {
  const r = check(phone,jumpTo,findRanges,note);
  const hidden = isChild && r.inert;
  console.log(phone ? "iPhone" : "Mac", { ...r, findBarInSourcePane:isChild, hidden, offscreen:phone && r.panelShown && isChild && css.includes(".phone .reader.noting { --page: -100%; }") });
  if (r.matches!==2 || !r.open || r.scope!=="note") throw new Error("Expected two note matches");
  if (hidden) throw new Error("Find in note has two matches, but its Next and Close controls are inside the inert source pane");
}
