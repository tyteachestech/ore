import { strict as assert } from "node:assert";
import { trackDrag, HOLD_MS } from "../../apps/desktop/src/phone/drag";
const source = (f:string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx",import.meta.url)).text();
const menu = await source("Menu");
const sheet = await source("Exercises");
const props = sheet.match(/<WithMenu ([^\n]+)>\s*<button className="exercise-row"/)![1]!;
const bind = menu.match(/const held = useHold\(.*\);/)![0];
const hook = menu.slice(menu.indexOf("function useHold("),menu.indexOf("/** An object's actions"));
const ts = new Bun.Transpiler({loader:"ts"});
const connect = new Function("trackDrag","hold","holdMenu",ts.transformSync(`
 const useRef = current => ({current}), useCallback = fn => fn;
 const PHONE = true, nativeMenu = () => false, getSelection = () => null;
 const document = { elementFromPoint: () => null };
 ${hook}
 ${bind}
 return held;
`));
const row = new EventTarget();
const supported = new EventTarget();
let events:string[] = [];
const observe = (el:EventTarget) => events.push(el === row ? "Exercises" : "control");
const connectRow = connect(trackDrag,/\bhold\b/.test(props), observe);
const connectControl = connect(trackDrag,true,observe);
connectRow(row);
connectControl(supported);
for (const el of [row,supported]) for(const [type, x] of [["touchstart",20],["touchmove",21]] as const) {
  el.dispatchEvent(Object.assign(new Event(type),{touches:[{clientX:x,clientY:30}]}));
}
await Bun.sleep(HOLD_MS + 30);
connectRow(null);
connectControl(null);
console.log({props,HOLD_MS, openedByHold:events});
assert(events.includes("control"));
assert(events.includes("Exercises"),"A 500 ms hold with 1 pt drift must give the iPhone exercise row the Mac's Retire menu [D145.4, D396]");
