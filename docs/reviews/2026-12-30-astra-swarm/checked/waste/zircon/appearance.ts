// bun codex-out/check-waste/zircon/appearance.ts [--red]
// No app, DOM implementation, native calls or wall-clock timers. Exercise only
// PhoneApp's module-scope startup with the real Tauri JS wrapper and Ore helpers.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { followAppearance as follow } from "../../../apps/desktop/src/phone/appearance";
import { motionMs } from "../../../apps/desktop/src/glide";

const read = (p: string) => readFileSync("apps/desktop/" + p, "utf8");
const release = readFileSync(import.meta.dir + "/../mac-content.js","utf8");
assert.match(read("src/main.tsx"), /import .* from "\.\/phone\/PhoneApp"/);
const commands = read("src-tauri/src/main.rs").match(/generate_handler!\[([^\]]+)\]/)![1].split(/,\s*/);
for (const name of ["system_dark", "bold_text", "light_bars"]) {
  assert(!commands.includes(name), name + " unexpectedly supported on Mac");
  assert(release.includes(name), name + " not shipped in this Mac release");
}
assert.match(release, /system_dark.{0,500}setInterval.{0,120}2e3.{0,200}pointerdown/s);
const source = read("src/phone/PhoneApp.tsx");
const startup = source.slice(source.indexOf("followAppearance();"), source.indexOf("/** One slide on"));
assert.match(startup, /addEventListener\("pointerdown"/);
const patched = startup.replace("followAppearance();", "if (PHONE) followAppearance();")
                       .replace('addEventListener("pointerdown"', 'if (PHONE) addEventListener("pointerdown"');
const ts = new Bun.Transpiler({ loader: "ts" });
async function measure(code: string, phone: boolean) {
  const calls: string[] = [], intervals: (() => void)[] = [], listeners: string[] = [];
  let styleReads = 0, stop = () => {};
  const g = globalThis as any;
  const env = {
    isTauri: true,
    window: { __TAURI_INTERNALS__: { invoke: async (name: string) => {
      calls.push(name);
      if (!phone && !commands.includes(name)) throw Error("Unregistered on Mac");
      return true;
    } } },
    document: { visibilityState: "visible", documentElement: {style:{setProperty(){}}},
      addEventListener: (kind: string) => listeners.push(kind), removeEventListener() {} },
    setInterval: (fn: () => void, ms: number) => {
      assert.equal(ms, 2000);
      return intervals.push(fn);
    },
    clearInterval() {},
    addEventListener: (kind: string, fn: () => void) => {
      listeners.push(kind);
      if (kind === "pointerdown") fn();
    },
    getComputedStyle: () => {
      styleReads++;
      return { getPropertyValue: () => "" };
    },
  };
  const original = Object.getOwnPropertyDescriptors(g);
  try {
    Object.assign(g, env);
    const run = new Function("followAppearance", "motionMs", "PHONE", ts.transformSync(code));
    run(() => { stop = follow(); }, motionMs, phone);
    await Promise.resolve(); await Promise.resolve();
    const launch = calls.slice();
    for (let tick = 0; tick < 30; tick++) intervals.forEach(fn => fn());
    const visible = calls.length - launch.length;
    env.document.visibilityState = "hidden";
    for (let tick = 0; tick < 30; tick++) intervals.forEach(fn => fn());
    await Promise.resolve(); await Promise.resolve();
    return { launch, visible, hidden: calls.length - visible - launch.length, listeners, timers: intervals.length, styleReads };
  } finally {
    stop();
    for (const key of Object.keys(env)) original[key] ? Object.defineProperty(g, key, original[key]) : delete g[key];
  }
}
const before = await measure(startup, false);
const after = await measure(patched, false);
const phoneBefore = await measure(startup, true), phoneAfter = await measure(patched, true);
console.log(JSON.stringify({ before, after, phoneBefore, phoneAfter }));
assert.deepEqual(before.launch, ["system_dark", "bold_text", "light_bars"]);
assert.equal(before.visible, 30);
assert.equal(before.hidden, 0);
assert.equal(before.styleReads, 2);
assert.deepEqual(phoneAfter, phoneBefore);
assert.deepEqual(process.argv.includes("--red") ? before : after,
  { launch: [], visible: 0, hidden: 0, listeners: [], timers: 0, styleReads: 0 });
