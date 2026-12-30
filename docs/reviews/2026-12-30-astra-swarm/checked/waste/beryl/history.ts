// Exact review class, app History, synthetic successful receipts. 3000 due = mock/stress-limits.ts backlog.
// Inspect what the real Undo closure reaches through its existing this.mounted read, after the screen releases the session.
import { strict as assert } from "node:assert";
import { History } from "../../../apps/desktop/src/history";
import { setPlayer } from "../../../apps/desktop/src/sfx";
setPlayer(()=>{});
const src=import.meta.dir+"/../../../apps/desktop/src";
const raw=(await Bun.file(src+"/review-session.ts").text()).replaceAll('from "./','from "../../../apps/desktop/src/').replaceAll('from "../../../packages/','from "../../../packages/');
const observed=raw.replace("(this.mounted && this.undoRated(ts))", "(globalThis.inspectSession(this), this.mounted && this.undoRated(ts))");
assert.notEqual(observed,raw);
const tick=()=>new Promise<void>(r=>setImmediate(r));
for(const fix of [false,true]) {
  const path=import.meta.dir+(fix?"/history-after.ts":"/history-before.ts");
  const changed=observed.replace("this.laterSteps.clear();","this.laterSteps.clear(); this.undos = [];")
    .replace("this.undos = [...this.undos,","if (this.mounted) this.undos = [...this.undos,");
  await Bun.write(path,fix?changed:observed);
  const {ReviewSession}=await import(path);
  const history=new History();
  let serial=0, logged=0;
  const ratings:string[][]=[];
  const run=async(...args:string[])=>{
    if(args[0]==="session")return {id:"example"};
    if(args[0]==="due")return {queue:Array.from({length:3000},(_,i)=>({id:"e"+i, state:"live", skills:["reading"], relearn:false, due:"2026-10-01T00:00:00Z", retrievability:0.8}))};
    if(args[0]==="review"){ ratings.push(args);return {ts:"ts"+(++serial)}; }
    throw Error(args.join(" "));
  };
  const snapshots=(s:any)=>({snapshots:s.undos.length, queueSlots:s.undos.reduce((n:number,r:any)=>n+r.queue.length,0), shown:s.undos.filter((r:any)=>r.answered).length});
  const inspect:any[]=[];
  globalThis.inspectSession=(s:any)=>{assert.equal(s.mounted,false);inspect.push(snapshots(s));};
  async function visit(){
    const s=new ReviewSession(false,run);
    let card:any;
    s.screen={
      notify:(message,kind,undo,redo)=>{
        if(kind==="error") throw Error(message);
        const step={message,undo,redo};
        history.push(step);
        return Object.assign(()=>history.forget(step), {undo:()=>history.take(step), hold:()=>{}});
      },
      onClose(){}, onLogged(){logged++}, press(){}, unrated(){},
      shown:()=>({id:card.id, shown:{card,phase:"checked",answer:"mine"},answered:true}),
    };
    const stop=s.begin();
    await tick();
    for(let i=0;i<50;i++){
      assert.equal(s.queue[0].id,"e"+i);
      card={id:s.queue[0].id,item:"book",state:"live",kind:"card",question:"What is "+i+"?",answer:"mine",rubric:[]};
      await s.rate({card,rating:3,answer:"mine",grade:null,inHead:false,noteSeen:true});
    }
    const active=snapshots(s);
    await s.finish(false);
    stop();
    s.leave();
    s.gone();
    return active;
  }
  const beforeClose=await visit();
  for(let i=0;i<50;i++) { assert(history.undo());await tick(); }
  assert(!history.canUndo);
  for(let i=0;i<50;i++) { assert(history.redo());await tick(); }
  assert(!history.canRedo);
  assert.equal(inspect.length,50);
  for(let i=0;i<50;i++){
    assert.equal(ratings[50+i][1],"e"+(49-i));
    assert(ratings[50+i].includes("--undo=ts"+(50-i)));
    assert.deepEqual(ratings[100+i], ratings[i].filter(a=>!a.startsWith("--session=")));
  }
  assert.equal(logged,100);
  console.log({fix,beforeClose,afterClose:inspect[0],undos:inspect.length,afterCloseNotifications:logged});
  if(fix) assert.equal(inspect[0].queueSlots,0);
}
