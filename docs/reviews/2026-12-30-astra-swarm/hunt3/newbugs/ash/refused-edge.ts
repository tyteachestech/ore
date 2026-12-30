// Run Reader's dropEdge from both commits. Stub only the DOM/range and failed command.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { highlights } from "../../../apps/desktop/src/highlights";
import { History } from "../../../apps/desktop/src/history";
import { opt } from "../../../apps/desktop/src/ore";
async function probe(rev:string,n:number,undone:number) {
  const h=new History();
  const idle=async()=>{};
  for (let i=1;i<=n;i++) h.push({message:"Action "+i,undo:idle,redo:idle});
  for (let i=0;i<undone;i++) h.undo();
  await Bun.sleep(0);
  let errors=0;
  const notify=(message:string,kind:string,undo?:()=>Promise<void>,redo?:()=>Promise<void>)=>{
    const step={message,undo:undo!,redo};
    if(undo) h.push(step);
    if(kind==="error") errors++;
    return Object.assign(()=>h.forget(step),{hold:(promise:Promise<unknown>)=>h.hold(step,promise),undo:()=>h.take(step)});
  };
  const hl=highlights({notify,show(){},landed(){},unsaved:new Map(),label:x=>x,
    page:()=>({off(){},on(){}}),run:async()=>{throw new Error("No space left on device");}});
  hl.read([{id:"a",rev:1,exact:"one two",start:0,end:7,status:"open",intent:"keep",prefix:"",suffix:""} as any],false);
  const src=execFileSync("git",["show",rev+":apps/desktop/src/Reader.tsx"],{encoding:"utf8"});
  const code=src.slice(src.indexOf("  async function dropEdge("),src.indexOf("  /** The highlight that kept a Feed post"));
  const js=new Bun.Transpiler({loader:"ts"}).transformSync(code);
  const pass=(x:any)=>x;
  const stub={Range:{},idx:{current:{}},fresh:{current:null},src:{},doc:{body:"one two"},p:{notify},
    hl,opt,annOf:hl.find,annotate:hl.annotate,realId:hl.realId,idOf:hl.idOf,sameId:hl.same,
    isAnn:(x:any,id:string)=>x.id===id,setAnns:hl.set,sourceQuote:()=>({start:0,exact:"one"}),
    unfoldAcross:pass,pastStamp:pass,wholeMath:pass,moveBetween:()=>pass,openPopup:pass,
    ranges:{current:new Map()},setRepaint:pass,setPopup:pass,placeError:String};
  const drop=new Function(...Object.keys(stub),js+"\nreturn dropEdge;")(...Object.values(stub));
  await drop("a",{compareBoundaryPoints:()=>1},{});
  assert.equal(errors,1);
  assert.equal(hl.find("a")?.exact,"one two");
  let remaining=0;
  const redo=h.redoName;
  while(h.undo()) remaining++;
  console.log({rev,n,undone,redo,remaining});
  return [redo,remaining];
}
for(const [n,undone] of [[2,1],[50,0]]) {
  const expected=await probe("4e4f32f9b",n,undone);
  const actual=await probe("HEAD",n,undone);
  if (JSON.stringify(expected)!==JSON.stringify(actual)) process.exitCode=1;
}
