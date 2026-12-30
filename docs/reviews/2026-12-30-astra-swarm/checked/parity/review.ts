// Headless tests of ReviewSession and the useStats hook. No app, file library, native calls or browser.
// bun codex-out/check-parity/review.ts source | stats
import assert from "node:assert/strict";
import { mock } from "bun:test";
import { createRequire } from "node:module";
const read = (file: string) => Bun.file(new URL("../../apps/desktop/src/" + file + ".tsx", import.meta.url)).text();
const [mac, phone, page, review] = await Promise.all(["App","phone/PhoneApp","SkillPage","Review"].map(read));
const cut = (s:string,a:string,b:string) => {
  const first=s.indexOf(a), last=s.indexOf(b,first+a.length);
  assert(first>=0 && last>first,a);
  return s.slice(first,last);
};
const ts = new Bun.Transpiler({loader:"ts"});
function evaluate(s:string, env:Record<string,unknown>){
  return new Function(...Object.keys(env),ts.transformSync(s))(...Object.values(env));
}
const end = cut(phone,"const endReview = () =>", "// A full screen");
if (Bun.argv[2] === "source") {
  const { ReviewSession } = await import("../../apps/desktop/src/review-session");
  const { setPlayer } = await import("../../apps/desktop/src/sfx");
  setPlayer(()=>{});
  assert(review.includes("() => s.leave()") && review.includes("() => s.gone()"));
  assert(phone.includes("const over = reviewing &&") && phone.includes(") : readerOpen ?"));
  async function trace(isPhone:boolean) {
    let state:any = { pick: ["s"], run: 0 }, openId:string|null = null, forgotten=false;
    const ended:string[] = [];
    const s = new ReviewSession(false, async (...args:string[])=>{
      if (args[0]==="session" && args[1]==="end") ended.push(args[2]);
      if (args[0]==="due") return {queue:["A","B","C"].map(id=>({id,skills:["s"],state:"live"}))};
      return {id:"run"};
    });
    s.pick = state.pick;
    s.screen = { notify: () => () => {forgotten=true}, shown:()=>({id:s.queue![0]!.id,shown:"checked"}), onClose(){},unrated(){},press(){} } as any;
    const stop = s.begin();
    await Bun.sleep(0);
    assert(s.later());
    assert.deepEqual(s.queue?.map(x=>x.id),["B","C","A"]);
    const setReviewing = (f:any) => state = typeof f==="function"?f(state):f;
    const open=(id:string)=>openId=id;
    const env = {setReviewing, setTick(){}, planReminders(){}, open, openSource:open, setOpenId:open};
    const prop = (isPhone?phone:mac).split("<Review\n").at(-1)!.match(/onOpenSource=\{([\s\S]*?\n +\})\}/)![1]!;
    evaluate((isPhone ? end : "") + "("+prop+")('book','q:3:15');",env);
    assert.equal(openId,"book");
    if(!state){ stop();s.leave();s.gone(); } else s.aside(!!state.paused);
    if(isPhone) {
      evaluate(cut(phone,"const backFromSource = ","// What the share") + "backFromSource();",
        {...env,backTo:{current:[]},searched:{current:null},setSearching(){}});
    } else {
      const back = mac.match(/\? \{ title: "Review", go: (.*?) \}/)![1]!;
      evaluate("("+back+")();",env);
      evaluate(cut(mac,"if (reviewing?.paused &&", "\n  }, [openId, reviewing?.paused]"),{...env,reviewing:state, openId});
    }
    assert.equal(openId,null);
    const r = {resume:!!state && !state.paused, current:state?s.queue![0]!.id:null, ended:[...ended],forgotten};
    if(state){ stop();s.leave();s.gone(); }
    return r;
  }
  const desktop=await trace(false), mobile=await trace(true);
  console.log({desktop,mobile});
  assert.deepEqual(desktop,{resume:true,current:"B",ended:[],forgotten:false});
  assert.deepEqual(mobile,desktop,"Leaving the passage must return to B with Later preserved");
} else if (Bun.argv[2]==="stats") {
  // Render just the shared hook against a fake command transport and true store notifications.
  const require = createRequire(new URL("../../apps/desktop/package.json",import.meta.url));
  const {Window}=require("happy-dom");
  const win=new Window();
  Object.assign(globalThis,{ window:win,document:win.document, IS_REACT_ACT_ENVIRONMENT:true });
  const React=require("react"), {createRoot}=require("react-dom/client");
  const {act}=React;
  let n=1, reads=0;
  process.env.VITE_PHONE="1";
  mock.module("../../apps/desktop/src/phone/core.ts",()=>({run: async (a:string[])=>{
    if(a[0]==="review"){ n++; return {ts:"today"}; }
    assert.equal(a[0],"stats");
    reads++;
    return [{shown:{explained:n}}];
  }}));
  const {ore,opt,PHONE}=await import("../../apps/desktop/src/ore");
  assert(PHONE);
  const {store}=await import("../../apps/desktop/src/store");
  const {useLibraryChanges,wakeOpenScreens}=await import("../../apps/desktop/src/util");
  const useStats = evaluate(cut(page,"function useStats(","/** His goal for the skill")+"\nreturn useStats;",
      {ore,opt,store,useLibraryChanges,useEffect:React.useEffect,useState:React.useState,useRef:React.useRef});
  let displayed=0, tick=0;
  function Probe(){ displayed=useStats("s")?.shown.explained;return null; }
  const root=createRoot(document.createElement("div"));
  assert(phone.includes("key={skill}") && page.includes("const stats = useStats(skill.id)"));
  try {
    await act(async()=>root.render(React.createElement(Probe)));
    assert.equal(displayed,1);
    await act(async()=>{await ore("review","A","--rating=3");});
    await act(async()=>{
      evaluate(end+"endReview();",{setReviewing(){}, planReminders(){},setTick:(f:any)=>tick=f(tick),wakeOpenScreens});
      root.render(React.createElement(Probe));
    });
    const mobile={displayed,reads};
    assert.equal(tick,1);
    // Control: execute the Mac's exact open -> closed effect in the same environment.
    await act(async()=>evaluate(cut(mac,"if (wasReviewing.current &&","\n  }, [reviewing]"),
        {wasReviewing:{current:true},reviewing:null,wakeOpenScreens}));
    console.log({afterPhoneClose:mobile, afterMacCloseEffect:{displayed,reads}, saved:n});
    assert.equal(displayed,2);
    assert.equal(mobile.displayed,n,"Rating earned a proof but the still-open iPhone skill page did not reread it");
  } finally {await act(async()=>root.unmount());await win.happyDOM.close();}
} else throw Error("choose source or stats");
