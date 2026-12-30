// Run the real Tries menu entries against a fake writer, including the iPhone sheet's dispatch.
import { strict as assert } from "node:assert";
import { marksOf } from "../../packages/core/src/marks";
const src = (file: string) => Bun.file(new URL("../../apps/desktop/src/" + file + ".tsx", import.meta.url)).text();
const menu = await src("Menu");
const view = await src("skill/TriesView");
const question = await src("skill/QuestionsView");
const ask = menu.match(/export (const askFirst = .*;)/)![1];
const pick = menu.match(/const pick = \(a: MenuAction\) => \{[\s\S]*?\n  \};/)![0];
const cases = [...view.matchAll(/^\s*(.*id: "delete".*tries.remove.*),$/gm)].map(match => match[1]!);
assert.equal(cases.length, 2);
const reference = question.match(/^\s*(.*id: "delete".*edits.remove.*),$/m)![1]!;
const person = { id: "plan", intent: "apply" as const, point: true, note: "Call before leaving" };
assert.deepEqual(marksOf(person), ["apply"]);
const ts = new Bun.Transpiler({ loader: "ts" });
function choose(action: string, phone: boolean) {
  const trace: string[] = [];
  const run = new Function("PHONE", "t", "trace", ts.transformSync(`
    const q = t, x = t, picked = {}, close = () => {}, flushSync = f => f(), onSub = () => {};
    const tries = { remove: async () => { trace.push("remove"); return true } }, edits = tries;
    const setStepId = id => trace.push("confirm");
    ${ask}
    ${pick}
    const a = ${action};
    if (PHONE) pick(a);
    else a.run();
  `));
  run(phone, person, trace);
  return trace;
}
const mac = cases.map(a => choose(a, false));
const phone = cases.map(a => choose(a, true));
const phoneQuestion = choose(reference, true);
console.log({ mac, phone, phoneQuestion });
assert.deepEqual(mac, [["remove"], ["remove"]]);
assert.deepEqual(phoneQuestion, ["confirm"]);
assert.deepEqual(phone, [phoneQuestion, phoneQuestion], "Both Remove entries must ask before deleting a typed plan on iPhone [D398]");
