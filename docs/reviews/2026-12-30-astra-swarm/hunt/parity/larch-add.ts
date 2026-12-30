// As in key-dispatch.test.ts, send WebKit's confirmation keys to the real handlers.
// No DOM, writes, network or native composition simulation.
import { phoneEntries, phoneReason } from "../../apps/desktop/src/phone/AddLink";
import { refusal } from "../../packages/core/src/ingest/check";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [desktop, mobile] = await Promise.all(["Add.tsx", "phone/AddLink.tsx"].map(read));
const run = (expr: string, env: Record<string, unknown>) =>
  new Function(...Object.keys(env), "return (" + expr + ")")(...Object.values(env));
const calls: string[] = [];
const env = { go: () => calls.push("add"), onClose: () => calls.push("close"),
  add: () => calls.push("add"), dismiss: () => calls.push("close") };
const mac = run(desktop!.match(/onKeyDown=\{(\(e\) => \{[\s\S]*?\n          \})\}/)![1]!, env);
const [form, field] = [...mobile!.matchAll(/onKeyDown=\{(\(e\) => [^\n]+?)\}/g)].map(m => run(m[1]!, env));
const send = (platform: string, key: string, keyCode: number, isComposing = false) => {
  calls.length = 0;
  const e = { nativeEvent: { isComposing, keyCode }, key, keyCode, shiftKey: false,
    preventDefault() {}, stopPropagation() {} };
  if (platform === "Mac") mac(e);
  else { field(e); form(e); }
  return calls.join(",");
};
const issues: string[] = [];
for (const platform of ["Mac", "iPhone"]) {
  if (send(platform, "Enter", 13) !== "add" || send(platform, "Escape", 27) !== "close")
    throw Error("Normal controls changed");
  for (const [code, composing] of [[229, false], [13, true]] as const) {
    for (const key of ["Enter", "Escape"]) {
      const keyCode = key === "Escape" && composing ? 27 : code;
      const fired = send(platform, key, keyCode, composing);
      console.log({ platform, key, keyCode, composing, fired });
      if (fired) issues.push(platform + " " + key + " during composition: " + fired);
    }
  }
}
// A fresh phone without Sync: the paste fallback works. Does the refusal explain it?
const raw = refusal("Just a moment...", "Checking your browser", "example.org")!;
if (!desktop!.includes("text={peek.refused}") || !raw.includes("paste its text")) throw Error("Mac refusal changed");
const retryMessage = run(mobile!.match(/export const retryMessage = (.*);/)![1]!.replace(": string", ""), { localOnly: () => true });
const shown = run(mobile!.match(/className="add-link-peek">\{(.*)\}<\/p>/)![1]!, { peek: { refused: raw }, retryMessage, phoneReason });
const pasted = phoneEntries("A passage copied from a page that I can open.", null)[0]?.kind;
console.log({ raw, shown, pasted });
if (pasted !== "text") throw Error("Expected D350 paste to be available");
if (!/paste|copy|try |open |use /i.test(shown)) issues.push("D96: a local iPhone refuses the page without any next step");
if (issues.length) throw Error(issues.join(" / "));
