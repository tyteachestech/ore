// Filter Sources to No skill, select A and B, file both, then select C and archive the selection.
// Use the two screens' adapters and the real list operations on in-memory rows only.
import { strict as assert } from "node:assert";
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { passes, NO_SKILL } from "../../apps/desktop/src/filters";
import { linesOf } from "../../apps/desktop/src/lines";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name + ".tsx", import.meta.url)).text();
const [mac, phone] = await Promise.all([read("App"), read("phone/PhoneApp")]);
const extract = (src: string, from: string, to: string) => {
  const start = src.indexOf(from), end = src.indexOf(to, start + 1);
  assert(start >= 0 && end > start, from);
  return src.slice(start, end);
};
const asFn = (args: string[], ts: string) => new Function(...args, new Bun.Transpiler({loader:"ts"}).transformSync(ts));
const phoneSelection = asFn(["items","picking","tab","skill","shownItems"], extract(phone, "const many = picking", ";") + "; return many;");
const macSelection = asFn(["lines","picked"], extract(mac,"const many = useMemo(() => {","}, [lines, picked]);") + "}, [lines, picked]); return many; function useMemo(f) { return f() }");
const fileRun = extract(phone, "run: stay(() => sources.fileMany", " }").slice("run: ".length);
const archiveRun = extract(phone, "run: act(() => sources.archiveMany", " }").slice("run: ".length);
const buildActions = asFn(["sources","sel","k","setPicking"], extract(phone, "const act = (run: () => Promise<boolean>)", "const moved = skill") +
  "; const all = sel.every((i) => i.skills.includes(k.id)); return {file:" + fileRun + ", archive:" + archiveRun + "};");
const filters = [{field:"skill" as const, values:[NO_SKILL]}];
const k = {id:"stats",name:"Statistics"};
let items: any[] = ["a","b","c"].map(id => ({id, title:id, skills:[], status:"reading", captured_at:"2026-12-27"}));
let archived: any[] = [];
let picking: string[] | null = ["a","b"];
const sources = sourceActions({
  skills:[k], items: f => items = f(items), archived: f => archived = f(archived),
  change: async c => { c.show?.(true); return true; },
  ore: async () => {throw Error("Unexpected IO")}, reloadSkills: () => {}
} as any);
const shown = () => items.filter(i => passes(i,filters));
const selected = () => phoneSelection(items, picking, "sources", null, shown());
const bar = () => buildActions(sources, selected(), k, (ids:string[] | null) => picking = ids);
bar().file();
assert.deepEqual(shown().map(i => i.id), ["c"], "Only C is left in No skill");
console.log("After filing", {visible:shown().map(i=>i.id), stillPicked:selected().map(i=>i.id)});
picking = [...(picking ?? []), "c"];
const expected = macSelection(linesOf(shown(), "toread", filters), picking).map(i=>i.id);
assert.deepEqual(expected, ["c"]);
bar().archive();
const actual = archived.map(i => i.id);
console.log("Archived", {iPhone:actual, mac:expected});
assert.deepEqual(actual, expected, "Filing A and B removed them from No skill. Selecting C must not also archive A and B.");
