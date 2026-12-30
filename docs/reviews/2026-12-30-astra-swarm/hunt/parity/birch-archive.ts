// Relaunch after archiving one source from 2024 and then one from 2025.
import {strict as assert} from "node:assert";
import {oncePerId} from "../../packages/core/src/items";
import {mergeSourceRows} from "../../apps/desktop/src/source-rows";
const read = (path:string) => Bun.file(new URL("../../apps/desktop/src/" + path + ".tsx", import.meta.url)).text();
const [mac, phone] = await Promise.all([read("App"),read("phone/PhoneApp")]);
const folders = [
  {dir:"2024/A",meta:{id:"A",archived_at:"2026-12-20T00:00:00.000Z"}},
  {dir:"2025/B",meta:{id:"B",archived_at:"2026-12-29T00:00:00.000Z"}},
] as any[];
const catalog = oncePerId(folders).map(i=>i.meta);
const sort = mac.split('status === "archived"').at(-1)?.split("\n")[1]?.trim().slice(2);
const expression = phone.split('const childItems = ')[1]?.split(";")[0];
assert(sort?.includes("archivedInSkill") && sort.includes("sort"));
assert(expression && phone.includes('flat={child === "archive"}') && phone.includes('lines={items.map((item)'));
const asMac = new Function("archivedInSkill","return "+sort);
const asPhone = new Function("archived","child","loose","return "+expression);
function compare(rows:any[]) {
  const ids = (items:any[]) => items.map(i=>i.id);
  return {mac:ids(asMac(rows)),phone:ids(asPhone(rows,"archive",[]))};
}
const firstRead = compare(catalog);
const targetedRead = compare(mergeSourceRows(catalog.slice(0,1),catalog.slice(1),["B"],true));
console.log({firstRead,targetedRead});
assert.deepEqual(firstRead.mac,["B","A"]);
assert.deepEqual(firstRead.phone,firstRead.mac,"Archive should still show the last archived first after reopening");
assert.deepEqual(targetedRead.phone,targetedRead.mac);
