// Follow the plan on Today into the skill screen with its first Tries read pending or rejected.
import assert from "node:assert/strict";
import { plannedText } from "../../packages/core/src/marks";
const src = (f: string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx", import.meta.url)).text();
const home = await src("Home"), mac = await src("skill/SkillDesk");
const app = await src("phone/PhoneApp"), page = await src("SkillPage");
const t = {id:"test-plan", intent:"apply" as const, note:"Draw the forces first", activeSkill:"physics"};
const jump = home.match(/const goPlan = .*;/)![0].replaceAll("plan!", "plan");
const onOpen = app.match(/onOpenSkill=\{([\s\S]*?\n\s*\})\}/)![1];
let sub: string | null = null;
const tap = new Function("skill", "plan", "setSkillSub", `
  const subOf = {}, setDirectPlan = () => {}, setSkill = () => {};
  const openSkill = ${onOpen}, path = { plan: { skill, t:plan } }, leaveTo = (id,cb) => cb();
  ${jump}
  goPlan();
`);
tap({id:t.activeSkill}, t, (s: string) => sub=s);
assert.equal(sub, "try:" + t.id);
const macView = new Function("sub","tab","return " + mac.match(/const view: View = (.*?), home =/)![1]);
const phoneSub = new Function("sub","tries","const onNote = sub === 'note'; return " + page.match(/const onSubPage = (.*);/)![1]);
const covered = new Function("skillSub", "const openId=false, adding=false, course=false, reviewing=false, settings=false; return " + app.match(/phone=\{\{ bar: skillBar, covered: ([^}]+)\}/)![1]);
const phoneSheet = new Function("phone","sheet","return " + page.match(/const onTop = (.*);/)![1]);
const stages = [{ts:null,error:null},{ts:null,error:"Read refused"},{ts:[t],error:null}];
const screens = stages.map(tries => ({
  mac:macView(sub, "note"),
  phone:phoneSub(sub, tries) ? "tries" : "overview",
  ifReadingTapped:phoneSheet({covered:covered(sub)},"sources")
}));
console.log(plannedText(t), sub, "pending / rejected / ready", screens);
assert.deepEqual(screens.map(x=>x.phone),screens.map(x=>x.mac), "A direct plan should stay in Tries for loading and retry, not show the overview with inaccessible tools");
