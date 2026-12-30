// Run both "Start review" search actions with today's counts already available.
import assert from "node:assert/strict";
import { NO_SKILL } from "../../packages/core/src/no-skill";
const src = (f: string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx", import.meta.url)).text();
const app = await src("App"), phone = await src("phone/PhoneApp"), picker = await src("ReviewPick");
const ts = new Bun.Transpiler({loader:"ts"});
const rules = picker.slice(picker.indexOf("export const pickerSkills"), picker.indexOf("/** Whether the skill list")).replaceAll("export const ", "const ");
const ask = app.match(/const askReview = useCallback\([\s\S]*?\n  \}, \[skills, skillsLoading, startReview\]\);/)![0];
function follow(s: string, n: number) {
  const action = s.match(/\{ id: "review", label: "Start review".*? \},\n/)![0].trim().slice(0,-1);
  const events: string[] = [];
  const run = new Function("NO_SKILL", "n", "events", ts.transformSync(`
    const skills = [{id:"physics"},{id:"biology"}].slice(0,n);
    const today = {due:n, skills:skills.map(s=>({skill:s.id, due:1}))};
    const read = true, skillsLoading = false, lastToday = () => today;
    const useCallback = cb => cb, label = () => "", keys = {};
    const ore = () => ({then() {}}); // fresh read pending, already have today's numbers
    const startReview = pick => events.push(pick === null ? "all" : pick);
    const setReviewing = r => startReview(r.pick);
    const setAsking = t => events.push("What to review");
    ${rules}
    ${ask}
    const row = ${action};
    row.run();
  `));
  run(NO_SKILL,n,events);
  return events;
}
for (const n of [1,2]) {
  const mac = follow(app,n), ios = follow(phone,n);
  console.log({dueSkills:n, mac, ios});
  assert.deepEqual(mac,[n===1 ? "all" : "What to review"]);
  assert.deepEqual(ios,mac,"The same Start review search action must offer the same choice [D80]");
}
