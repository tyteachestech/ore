// Select two unfiled articles, file them under Learning, then Archive on the empty list.
// No CLI, library files or React. Run both screens' actual pick calculations and the shared
// list actions, recording only optimistic writes to memory.
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { passes, NO_SKILL, type Filter } from "../../apps/desktop/src/filters";
import { linesOf } from "../../apps/desktop/src/lines";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [mac, mobile] = await Promise.all(["App.tsx", "phone/PhoneApp.tsx"].map(read));
const selectMac = mac.split("const many = useMemo(() => {")[1]!.split("}, [lines, picked]);")[0]!;
const selectPhone = mobile.match(/const many = (picking .*);/)![1]!;
const buttons = mobile.slice(mobile.indexOf("const manyActions = "), mobile.indexOf("/** The picked sources still there")).replace(/<SkillIcon [^>]+\/>/g, "null");
const build = new Bun.Transpiler({ loader: "ts" }).transformSync(buttons + "\nreturn manyActions;");
const skills = [{ id: "learn", name: "Learning" }];
const filters: Filter[] = [{ field: "skill", values: [NO_SKILL] }];
const rows = ["a","b"].map(id => ({ id, skills: [], title: id, type: "article", status: "inbox", captured_at: "2026-12-01T00:00:00Z" })) as any[];
const issues: string[] = [];
for (const tab of ["loose", "sources"]) {
  let picking: string[] | null = rows.map(r => r.id), items = rows.slice(), archived: any[] = [];
  const sources = sourceActions({
    skills,
    items: (f: Function) => items = f(items),
    archived: (f: Function) => archived = f(archived),
    change: async (change: any) => { change.show(true); return true; },
    ore: () => { throw Error("No library access"); },
  } as any);
  const actions = new Function("skills", "sources", "setPicking", "count", "skill", "manyImportanceActions", build)(
    skills, sources, (p: any) => picking = p, String, null, () => []
  );
  const visible = () => items.filter(i => passes(i, filters));
  const many = () => new Function("tab", "skill", "items", "archived", "picking", "shownItems", "loose", "return " + selectPhone)(
    tab, null, items, archived, picking, visible(), visible()
  );
  const control = () => new Function("lines", "picked", selectMac)(linesOf(visible(), "toread", filters), rows.map(r => r.id));
  if (many().length !== 2 || control().length !== 2) throw Error("Could not pick the two rows");
  actions(many()).find((a: any) => a.id === "skills").sub[0].run();
  if (visible().length !== 0 || control().length !== 0) throw Error("Expected an empty No skill view after filing");
  const archive = actions(many()).find((a: any) => a.id === "archive");
  console.log({tab, visible: visible().length, macPicked: control().length, phonePicked: many().length, nextAction: archive?.label});
  archive?.run();
  if (archived.length) issues.push(tab + " archived invisible sources " + archived.map(i => i.id));
}
if (issues.length) throw Error(issues.join(" / "));
