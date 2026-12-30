import { strict as assert } from "node:assert";
import { HOLD_MS } from "../../apps/desktop/src/phone/drag";
const source = (f:string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx",import.meta.url)).text();
const menu = await source("Menu");
const review = await source("Review");
const sheet = await source("Exercises");
const ask = menu.match(/export (const askFirst = .*;)/)![1]!;
const inSheet = sheet.slice(sheet.indexOf("const actions = (c: Card)"),sheet.indexOf("const onKeyDown = "));
const inReview = review.match(/entry\.state === "draft"\s*\? askFirst\([^\n]+\n\s*: \{ id: "retire".*?\},/s)![0].slice(0,-1);
const ts = new Bun.Transpiler({loader:"ts"});
const dispatch = new Function("PHONE","state","fromReview",ts.transformSync(`
  const entry = { state };
  const events = [];
  const retire = () => events.push("retired");
  ${ask}
  ${inSheet}
  const selected = fromReview ? (${inReview}) : actions(entry).find(a => a.id === "retire-card");
  if (selected.sub) events.push("confirm");
  else selected.run();
  return { label:selected.label, events };
`));
const draft = dispatch(true,"draft",false), active = dispatch(true,"live",false);
const reference = dispatch(true,"draft",true);
console.log({standardRowHoldMs:HOLD_MS, draft, active, reference});
assert.deepEqual(active.events,["retired"]);
assert.deepEqual(reference.events,["confirm"]);
assert.deepEqual(draft,reference,"D398 requires the same delete confirmation for a draft in Edit exercises as in Review");
