// Exercise the actual Palette conversion and both onSkillNote callbacks, without mounting either app.
import assert from "node:assert/strict";
import { noteParts } from "../../packages/core/src/note-parts";

const src = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name + ".tsx", import.meta.url)).text();
const palette = await src("Palette");
const query = "pressure";
const note = "# Introduction\nUnits.\n\n## At altitude\nAir pressure falls.";
const hit = { kind: "skill-notes", ref: "physics", title: "Physics", snippet: noteParts(note)[1]!.lines[0] };
assert(hit.snippet.includes(query));
const convert = palette.slice(palette.indexOf("const toHits ="), palette.indexOf("useEffect(", palette.indexOf("const toHits =")));
const choose = palette.match(/run: (h\.skill \? [^\n]+),\n/)![1]!;
const ts = new Bun.Transpiler({ loader: "ts" });
const select = new Function("hit", "query", "onSkillNote", "skillById", ts.transformSync(`
  ${convert}
  const h = toHits([hit])[0];
  (${choose})();
`));

async function follow(file: string) {
  const app = await src(file);
  const cb = app.match(/onSkillNote=\{([\s\S]*?)\}\s*onOpen=/)![1]!;
  const route: { skill?: string; words?: string } = {};
  const open = (id: string) => route.skill = id;
  const saveWords = (words: string) => route.words = words;
  const callback = new Function("openSkill", "setSkill", "setSkillFind", "return (" + cb + ")")(open, open, saveWords);
  select(hit, query, callback, new Map());
  console.log(file, route, "findInNote prop", /findInNote=/.test(app));
  return route;
}
const mac = await follow("App");
const phone = await follow("phone/PhoneApp");
assert.deepEqual(mac, { skill: hit.ref, words: query });
assert.deepEqual(phone, mac, "A skill note match should bring the matched words to the skill page");
