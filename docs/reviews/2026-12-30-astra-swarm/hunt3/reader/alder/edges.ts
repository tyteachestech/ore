// Simulate two rapid edge moves before annotate returns. Only the command sink is fake.
// Use the production list, serialized writes, promise holds, and Undo stack.
import {highlights} from "../../../apps/desktop/src/highlights";
import {History} from "../../../apps/desktop/src/history";
import assert from "node:assert/strict";
globalThis.requestAnimationFrame ??= fn=>setTimeout(()=>fn(performance.now()),0);
const first="alpha", second="alpha beta", third="alpha beta gamma";
let failures=0;
for(const rejectFirst of [false,true]) for(const rejectSecond of [false,true]) {
  const seen:string[]=[];
  let persisted=first;
  let undoDone:()=>void;
  const finished=new Promise<void>(r=>undoDone=r);
  const history = new History(undefined,()=>undoDone());
  const model = highlights({
    run:async (...args:string[])=>{
      assert.equal(args[0],"annotate");
      const exact = args.find(a=>a.startsWith("--exact="))!.slice(8);
      seen.push(exact);
      if ((seen.length===1&&rejectFirst) || (seen.length===2&&rejectSecond)) throw Error("refused");
      persisted=exact;
      return {id:"h",exact};
    },
    show:()=>{},landed:()=>{},label:i=>i,page:()=>({off:()=>{},on:()=>{}}),unsaved:new Map(),
    notify:(message,kind,undo,redo)=>{
      const step={message,undo:undo!,redo};
      history.push(step);
      return Object.assign(()=>history.forget(step),{undo:()=>history.take(step),hold:p=>history.hold(step,p)});
    },
  });
  model.read([{id:"h",item:"item",rev:1,exact:first,start:0,end:first.length,prefix:"",suffix:" beta gamma",note:"unchanged",intent:"keep",status:"open"}],false);
  const drag = exact => model.resize("h",model.find("h")!,{start:0,exact});
  const settled=await Promise.allSettled([drag(second),drag(third)]);
  const shown=model.find("h")?.exact;
  const saved=persisted;
  const didUndo=!!history.undo();
  if(didUndo)await finished;
  const afterUndo=model.find("h")?.exact;
  const expectedAfterUndo=!rejectFirst&&!rejectSecond?second:first;
  const bad=shown!==saved || persisted!==expectedAfterUndo || afterUndo!==expectedAfterUndo;
  failures+=Number(bad);
  console.log({settled:settled.map(s=>s.status),shown,saved,didUndo,afterUndo,persisted,expectedAfterUndo,seen,bad});
}
assert.equal(failures,0,"a rejected edge must never be displayed or written by Undo");
