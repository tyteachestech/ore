import { strict as assert } from "node:assert";
import { askedText } from "../../packages/core/src/marks";
const src = (f:string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx",import.meta.url)).text();
const question = (await src("Questions")).match(/export (const questionText = .*;)/)![1]!;
const note = askedText({intent:"question", note:"How do I prevent the first note slipping?"});
const qs = {qs:[{status:"open", note, matches:[{item:"reading"}]}, {status:"answered",note:"Already known",matches:[{item:"reading"}]}]};
const ts = new Bun.Transpiler({loader:"ts"});
async function collect(app:string, page:string){
  const caller = await src(app);
  const body = (await src(page)).match(/if \(!onMatches\) return;[\s\S]*?onMatches\(m\);/)![0];
  const props = caller.match(/<SkillPage\s[\s\S]*?\n\s+>\s*\{/)![0];
  const collect = new Function("qs","onMatches",ts.transformSync(`${question}\n${body}`));
  let rows = new Map<string,string[]>();
  collect(qs, props.includes("onMatches=") ? (x:typeof rows)=>{rows=x} : undefined);
  return rows.get("reading") ?? [];
}
const mac = await collect("App","skill/SkillDesk");
const phone = await collect("phone/PhoneApp","SkillPage");
console.log({mac,phone});
assert.deepEqual(mac,[note]);
assert.deepEqual(phone,mac,"A source’s Reading row should identify the open question it may answer [D130]");
