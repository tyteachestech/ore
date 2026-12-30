// Replay the two palettes' callbacks with a recorded Undo history. Never execute an Undo.
import { skillMade } from "../../apps/desktop/src/Skills";
import { rankGroup } from "../../apps/desktop/src/Palette";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [app, phone, palette] = await Promise.all(["App.tsx", "phone/PhoneApp.tsx", "Palette.tsx"].map(read));
const props = (text: string) => text.split("<Palette")[1]!.split("\n        />")[0]!;
const callback = (code: string, vars: Record<string, unknown>) => new Function(...Object.keys(vars), "return (" + code + ")")(...Object.values(vars));
const skill = { id: "botany", name: "Botany", collection: "Greenhouse" };
const query = skill.collection;
const rows = palette.match(/group\("Collections", (query && onCollection[\s\S]+?\] : \[\])\),/)?.[1]
  ?? palette.split('group("Collections", ')[1]!.split("),\n      // Matches")[0]!;
const visible = rows.replaceAll(": Row[]", "").replace(/label: .*?(?=, (?:run|extra): )/g, "label: null").replace(/extra: .*?(?=, run: )/g, "extra: null");
const onMade = (text: string) => {
  const data = props(text);
  const history = ["Pinned a source"];
  let opened = "";
  const noop = () => {};
  const notify = (message: string, _kind: unknown, undo?: Function) => { if (undo) history.push(message); };
  const env = { skillMade, notify, reloadSkills: noop, refresh: noop, setSkill: (id: string) => opened = id, openSkill: (id: string) => opened = id };
  const helper = app.split("const madeSkill = ")[1]!.split(";\n")[0]!.replace(": Skill", "");
  const madeSkill = callback(helper, env);
  const success = data.match(/onCreated=\{([\s\S]*?)\}\n\s+onClose=/)![1]!;
  callback(success, { ...env, madeSkill })(skill);
  const onCollection = data.includes("onCollection=") ? noop : undefined;
  const found = rankGroup("Collections", callback(visible, { query, onCollection, collections: [query] }), query);
  return { opened, newestUndo: history.at(-1), matches: found.rows.map(r => r.value) };
};
const mac = onMade(app), iphone = onMade(phone);
console.log({ mac, iphone });
if (mac.newestUndo !== "Created skill Botany" || !mac.matches.includes("collection Greenhouse") || iphone.opened !== skill.id) throw Error("Adapter or control path changed");
const issues = [
  mac.newestUndo !== iphone.newestUndo && "iPhone Search creation skips Undo",
  !iphone.matches.includes("collection Greenhouse") && "iPhone Search drops the exact collection hit",
].filter(Boolean);
if (issues.length) throw Error(issues.join(" / "));
