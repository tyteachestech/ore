// Two quick drags on an existing highlight. Reader's actual store, write queue and History.
// Reject selected annotate calls, record the exact text the remaining writes would persist.
import {highlights} from "../../../apps/desktop/src/highlights";
import {History} from "../../../apps/desktop/src/history";
import type {Annotation} from "../../../apps/desktop/src/ore";
import assert from "node:assert/strict";
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
Object.assign(globalThis,{requestAnimationFrame:(f:Function)=>setTimeout(()=>f(performance.now()),0)});
async function trial(firstOK:boolean, secondOK:boolean) {
  const original='alpha', first='alpha beta', second='alpha beta gamma';
  let disk=original;
  const answers=[firstOK,secondOK,true], calls:string[]=[];
  let release!:()=>void;
  const gate=new Promise<void>(r=>release=r);
  const history=new History();
  const store=highlights({
    run:async<T,>(...args:string[])=>{
      assert.equal(args[0],'annotate');
      const words=args.find(a=>a.startsWith('--exact='))!.slice(8);
      calls.push(words); await gate;
      if(!answers.shift()) throw Error("write refused");
      disk=words;
      return {id:"a",exact:disk,start:0,end:disk.length} as T;
    },
    show(){},landed(){},label:i=>i,page:()=>({off(){},on(){}}),unsaved:new Map(),
    notify:(message,kind,undo,redo)=>{
       const step={message,undo:undo!,redo};
       history.push(step);
       return Object.assign(()=>history.forget(step),{undo:()=>history.take(step),hold:(w:Promise<unknown>)=>history.hold(step,w)});
    }
  });
  store.read([{id:"a",start:0,exact:disk,end:disk.length,rev:1,status:"open",intent:"keep",prefix:"",suffix:""} as Annotation],false);
  const one=store.resize("a",store.find("a")!,{start:0,exact:first},()=>{});
  await tick();
  assert.equal(store.find("a")!.exact,first);
  assert.equal(calls.length,1);
  const two=store.resize("a",store.find("a")!,{start:0,exact:second},()=>{});
  assert.equal(store.find("a")!.exact,second);
  release();
  const writes=await Promise.allSettled([one,two]);
  await tick();
  assert.deepEqual(writes.map(w=>w.status==='fulfilled'),[firstOK,secondOK]);
  if(secondOK){assert.equal(disk,second);assert.ok(history.undo());await tick();await store.allSaved();for(let i=0;i<9;i++)await tick();}
  const expected=firstOK?first:original, screen=store.find("a")!.exact;
  return {firstOK,secondOK,undo:secondOK,calls,expected,disk,screen,ok:expected===disk&&expected===screen};
}
const results=[];
for(const firstOK of [true,false]) for(const secondOK of [false,true]) results.push(await trial(firstOK,secondOK));
console.log(JSON.stringify(results,null,2));
assert.ok(results.every(r=>r.ok),"A refused edge must never become the visible rollback value or the next Undo write");
