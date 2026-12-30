// Search > New collection > Atlas > Mapping. Hold the new skills read after the save.
import {strict as assert} from "node:assert";
import {skillMade} from "../../apps/desktop/src/Skills";
const read = (path:string) => Bun.file(new URL("../../apps/desktop/src/" + path + ".tsx", import.meta.url)).text();
const [mac, phone] = await Promise.all([read("App"), read("phone/PhoneApp")]);
const made = {id:"mapping",name:"Mapping",collection:"Atlas"} as any;
function run(platform:string, source:string) {
  let skills:any[] = [], skill:string|null = null;
  const undo = ["Edit existing note"];
  const setSkill = (next:string|null) => skill=next;
  const editSkills = (f:any) => skills=f(skills);
  const refresh = () => new Promise(()=>{});
  const notify = (name:string, _kind:string, back?:unknown, forward?:unknown) => {
    if (typeof back === "function" && typeof forward === "function") undo.push(name);
  };
  const madeSkill = (s:any) => skillMade(s,notify,refresh);
  const handler = source.slice(source.indexOf("<Palette")).split("onCreated={")[1]!.split("}\n          onClose=")[0]!;
  assert(handler.startsWith("(s) => ") && handler.length < 200);
  const callback = new Function("reloadSkills","madeSkill","openSkill","refresh","setSkill","editSkills","notify","skillMade","return " + handler);
  callback(refresh,madeSkill,setSkill,refresh,setSkill,editSkills,notify,skillMade)(made);
  if (platform === "phone") {
    const guard = source.split("\n").filter(l=>/const skillOf = skills.find|const skillGone = |useEffect\(\(\) => void \(skillGone /.test(l)).join("\n");
    assert(guard.includes("setSkill(null)"));
    new Function("skills","skill","skillsKnown","useEffect","setSkill",guard)(skills,skill,true,(f:any)=>f(),setSkill);
  }
  return {skill,undo};
}
const desktop = run("mac",mac), iPhone = run("phone",phone);
console.log({desktop,iPhone});
assert.equal(desktop.undo.at(-1),"Created skill Mapping");
assert.deepEqual(iPhone,desktop,"A skill made through Search opens and is the next Undo, even before the library reloads");
