// Run at the repository root with Bun. No browser, UI, real native calls, or real timers.
// Use the two top-level startup statements from the phone module, and the actual poll
// function, theme listeners and @tauri-apps/api/core. No other screen is mounted.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import { followAppearance } from "../../../apps/desktop/src/phone/appearance";

const read = (f:string) => readFileSync("apps/desktop/"+f,"utf8");
assert.match(read("src/main.tsx"),/^import \{ PhoneApp, PLACE \} from "\.\/phone\/PhoneApp";/m);
const original = read("src/phone/PhoneApp.tsx");
const calls = original.split("\n").filter(l => /^followAppearance\(\);$|^addEventListener\("pointerdown",/.test(l));
assert.equal(calls.length,2);
const after = calls.map(l => "if (PHONE) " + l);
const macRust = [...new Bun.Glob("**/*.rs").scanSync({cwd:"apps/desktop/src-tauri/src"})].map(f=>read("src-tauri/src/"+f)).join("\n");
const phoneRust = readFileSync("apps/phone/src-tauri/src/lib.rs","utf8");
for(const cmd of ["system_dark","bold_text","light_bars"]){
  assert(!macRust.includes(cmd));
  assert(phoneRust.includes(cmd));
}
const realSetInterval=globalThis.setInterval, realClearInterval=globalThis.clearInterval;
const sample=(variant:string, lines:string[], phone:boolean, tauri:boolean)=>{
  let ticks=0, pointer=0;
  const handlers = new Set<() => void>();
  const invocations:string[]=[];
  const visible = new Set<() => void>();
  const cleanups: (()=>void)[]=[];
  Object.assign(globalThis,{
    isTauri:tauri, window:{__TAURI_INTERNALS__:{invoke:(name:string)=>{
      invocations.push(name);
      return Promise.reject(new Error("mock native response"));
    }}},document:{
      visibilityState:"visible",
      addEventListener:(name:string,fn:()=>void)=>{assert.equal(name,"visibilitychange");visible.add(fn)},
      removeEventListener:(_:string,fn:()=>void)=>{visible.delete(fn)},
    },
    setInterval:(fn:()=>void,ms:number)=>{assert.equal(ms,2000);handlers.add(fn);return fn},
    clearInterval:(fn:()=>void)=>{handlers.delete(fn)},
  });
  const run=new Function("PHONE","followAppearance","addEventListener",lines.join("\n"));
  run(phone,()=>{cleanups.push(followAppearance())},(event:string)=>{assert.equal(event,"pointerdown");pointer++});
  const startup=invocations.slice();
  for(let i=0;i<300;i++)for(const fn of handlers){fn();ticks++}
  const row = {variant,phone,tauri,startup,intervals:handlers.size,visibilityListeners:visible.size,firstTouchListeners:pointer,ticks,
    tenMinutesAfterStartup:invocations.length-startup.length,system_dark:invocations.filter(x=>x==="system_dark").length,
    total:invocations.length};
  for(const stop of cleanups) stop();
  assert.equal(visible.size,0);assert.equal(handlers.size,0);
  Object.assign(globalThis,{setInterval:realSetInterval,clearInterval:realClearInterval});
  return row;
};
for(let i=0;i<3;i++){
  const before=sample("before",calls,false,true);
  const fixed=sample("patched",after,false,true);
  const ios=sample("phone control",after,true,true);
  const web=sample("web control",calls,false,false);
  console.log(JSON.stringify({run:i+1,before,fixed,ios,web}));
  assert.deepEqual(before.startup,["system_dark","bold_text","light_bars"]);
  assert.equal(before.total,303);assert.equal(fixed.total,0);
  assert.equal(ios.total,before.total);
  assert.equal(web.total,0);
}
