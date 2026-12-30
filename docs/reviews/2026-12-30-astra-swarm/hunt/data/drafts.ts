import assert from "node:assert/strict";
import {reviewDrafts} from "../../apps/desktop/src/review-drafts.ts";
import {flushKept} from "../../apps/desktop/src/util.ts";
const storage=new Map<string,string>();
let fail=0,seed=103,n=0;
Object.assign(globalThis,{window:{setTimeout},addEventListener:()=>{},localStorage:{
  getItem:(k:string)=>storage.get(k)??null,
  setItem:(k:string,v:string)=>{if(fail-->0)throw Error("interrupted");storage.set(k,v);}
}});
const saved=reviewDrafts();
for(let i=0;i<50;i++){
 const c={id:"x"+i,question:"Why? "+i};
 const msg="I would check "+seed;
 saved.open(c);saved.keep(c,msg,2);
 fail=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>31;n+=fail;
 await flushKept();assert.equal(reviewDrafts().open(c)?.text,msg);
}
console.log({recovered:50,firstWriteFailed:n});
