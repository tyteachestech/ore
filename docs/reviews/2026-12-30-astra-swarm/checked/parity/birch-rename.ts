// Run each menu's actual Rename callback with the row state setters instrumented.
// Source adapters follow apps/desktop/test/course-filters.test.ts, without mounting the app.
import { strict as assert } from "node:assert";
import { linesOf } from "../../apps/desktop/src/lines";
const read = (path: string) => Bun.file(new URL("../../apps/desktop/src/" + path, import.meta.url)).text();
const mac = await read("App.tsx");
const phone = await read("phone/PhoneApp.tsx");
const item = { id: "m1", skills: ["biology"], title: "Reading", type: "article", status: "inbox", captured_at: "2026-12-27T01:00:00Z" };
const [line] = linesOf([item] as any, "toread");
assert.equal(line?.kind, "item");
assert(phone.includes("next.map((l) => <ShelfCard"));
assert(phone.includes("linesOf(mine, \"toread\")"));
const rename = (src: string) => {
  const row = src.split("\n").find(line => line.trimStart().startsWith('{ id: "rename",'));
  assert(row?.includes("Rename…"), "Expected Rename in the source menu");
  return row!.split("run: ")[1]!.split(" },")[0]!;
};
const macAction = rename(mac.slice(mac.indexOf("const rowActions = (r: Item)")));
const phoneAction = rename(phone.slice(phone.indexOf("const row: RowActions =")));
const actions = (name: string) => {
  const component = phone.split("function " + name + "(")[1]!.split("\n}")[0]!;
  const binding = component.split("\n").find(line => line.includes("<WithMenu actions=") && line.includes("row.menu(item)"));
  assert(binding, "Expected a source menu on " + name);
  return binding!.split("actions={")[1]!.replace(/\}(?: hold)?>\s*$/, "");
};
function run(name: string) {
  let editing = false;
  const setRenaming = (value: boolean) => { editing = value; };
  const setRenamingRow = (id: string) => { editing = id === item.id; };
  const action = new Function("r", "setRenamingRow", "return (" + (name === "Mac" ? macAction : phoneAction) + ")")(item, setRenamingRow);
  if (name === "Mac") action();
  else {
    const row = { menu: () => [{ id: "rename", run: action }] };
    const menu = new Function("item", "row", "setRenaming", "return (" + actions(name) + ")")(item, row, setRenaming);
    menu().find((a: any) => a.id === "rename").run();
  }
  return editing;
}
const result = { mac: run("Mac"), iPhoneList: run("SwipeRow"), iPhoneUpNext: run("ShelfCard") };
console.log("Rename started editing", result);
assert.deepEqual(result, { mac: true, iPhoneList: true, iPhoneUpNext: true }, "Rename must open the editor on Up next, too");
