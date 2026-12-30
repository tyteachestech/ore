// Headless check of a held non-course source in Skills > Reading. No app, files or ore writes.
// Like desktop/test/course-filters.test.ts, exercise the screens' own inline adapters.
import { linesOf } from "../../apps/desktop/src/lines";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [mac, mobile, page, sheet, editor] = await Promise.all(["App.tsx", "phone/PhoneApp.tsx", "SkillPage.tsx", "phone/PhoneSheet.tsx", "Exercises.tsx"].map(read));
const get = (source: string, re: RegExp) => {
  const found = source.match(re);
  if (!found) throw Error("Adapter changed: " + re);
  return found[1]!;
};
const exec = (code: string, vars: Record<string, unknown>) => new Function(...Object.keys(vars), "return (" + code + ")")(...Object.values(vars));
const source = { id: "read", title: "Practice", skills: ["learn"], status: "inbox", type: "article", captured_at: "2026-12-01T00:00:00Z" };
const line = linesOf([source as any], "toread")[0];
if (line?.kind !== "item") throw Error("Expected a shelf item");
const item = line.item;
const row = mobile.slice(mobile.indexOf("const row: RowActions"), mobile.indexOf("const endReview ="));
let exercisesOf: unknown = null, rename = false;
const env = {
  setExercisesOf: (e: unknown) => exercisesOf = e,
  setRenaming: (v: boolean) => rename = v,
  skills: [], pinMoves: () => [], sourceImportanceActions: () => [],
  item, r: item, keys: {}, label: () => "", setRenamingRow: (id: string) => rename = id === item.id,
};
const menu = exec(get(row, /menu: (\(item\) => [\s\S]+?\n    \]),\n  };/).replace(/<SkillIcon [^>]+\/>/g, "null").replaceAll("item.url!", "item.url"), env);
const buttons = (name: string) => {
  const fn = mobile.split("function " + name + "(")[1]!.split("\n}")[0]!;
  return exec(get(fn, /<WithMenu actions=\{(\(\) => row\.menu\(item\).*?)\}(?: hold)?>/), { ...env, row: { menu } })();
};
const action = (rows: any[], id: string) => rows.find(a => a.id === id);
const macAction = (id: string) => exec(get(mac.split("const rowActions = (r:")[1]!, new RegExp('(\\{ id: "' + id + '", [^\\n]*\\}),')), env);
macAction("rename").run();
const macRename = rename;
rename = false;
action(buttons("SwipeRow"), "rename").run();
const phoneListRename = rename;
rename = false;
const held = buttons("ShelfCard");
action(held, "rename").run();
const shelfRename = rename;
const shelfSelect = !!action(held, "select");
const phoneListSelect = !!action(buttons("SwipeRow"), "select");
macAction("exercises").run();
const macEditor = exercisesOf?.item;
exercisesOf = null;
action(held, "exercises").run();
const phoneEditor = exercisesOf?.item;
// The Reading sheet is portalled to body. Its mount effect sets #root inert.
// Evaluate whether selecting Edit exercises unmounts that sheet before displaying the editor.
const covered = exec(get(mobile, /phone=\{\{ bar: skillBar, covered: (.+?) \}\}/), {
  openId: null, adding: null, course: null, reviewing: null, settings: false, skillSub: null, exercisesOf,
});
const onTop = exec(get(page, /const onTop = (.*);/), { phone: { covered }, sheet: "sources" });
const editorInRoot = mobile.includes("{exercisesOf && <Exercises") && !/createPortal|sheetLayer/.test(editor);
const rootInert = onTop === "sources" && sheet.includes("root.inert = true");
// A Done row can enter Select, whose toolbar is also in #root behind the same sheet.
const toolbarBlocked = mobile.includes("!adding && <PickBar") && sheet.includes("root.inert = true") && !get(mobile, /phone=\{\{ bar: skillBar, covered: (.+?) \}\}/).includes("picking");
const blocked = rootInert && editorInRoot;
console.log({ macRename, phoneListRename, shelfRename, phoneListSelect, shelfSelect, macEditor, phoneEditor, onTop, rootInert, blocked, toolbarBlocked });
if (!macRename || !phoneListRename || !phoneListSelect || macEditor !== item.id || phoneEditor !== item.id) throw Error("Control path changed");
const failures = [
  !shelfRename && "Up next Rename runs but never enters editing",
  !shelfSelect && "Up next lacks Select",
  blocked && "Edit exercises opens inside inert #root",
  toolbarBlocked && "The pick bar for Done or search hits is inside inert #root",
].filter(Boolean);
if (failures.length) throw Error(failures.join(" / "));
