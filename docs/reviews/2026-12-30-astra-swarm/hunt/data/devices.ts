// Real Mac folder & status code, two scratch settings dirs. Mock fetch only. No network.
import {mkdtempSync,mkdirSync,renameSync,rmSync,writeFileSync,readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {syncNow,syncStatus,turnOn,turnOff,joinLibrary,showCode,beforeInit} from "../../packages/core/src/sync/mac.ts";
import {defaultSkillsYaml} from "../../packages/core/src/skills.ts";
import {getNotes,setNotes} from "../../packages/core/src/notes.ts";
import {LIBRARY_GONE,type Entry} from "../../packages/core/src/sync/client.ts";
process.env.ORE_CLOUD_URL="https://local.invalid"; process.env.ORE_NO_ENRICH="1";
const temp=mkdtempSync(join(import.meta.dir,"pair-"));
const fresh=(s:string)=>{
 const home=join(temp,s+"-settings"),root=join(temp,s+"-library"),session="mock-"+s;
 mkdirSync(home);mkdirSync(root);
 writeFileSync(join(root,"skills.yaml"),defaultSkillsYaml([{id:"study",name:"Study",priority:"P2"}]));
 writeFileSync(join(home,"cloud-session"),session);
 return {home,root,session};
};
let seed=23325;
const random=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
const a=fresh("left"),b=fresh("right");
const select=(d:typeof a)=>{process.env.ORE_SYNC_HOME=d.home;process.env.ORE_LIBRARY=d.root;return d};
let seq=0,calls=0,puts=0,drops=0,missed=false,wrong=0,leak=0;
const heads=new Map<string,Entry>(),blobs=new Map<string,Uint8Array>();
const run=(d:typeof a,hook?:()=>void)=>syncNow(select(d),(async(url:string,init:RequestInit)=>{
 calls++;
 if(new Headers(init.headers).get("authorization")!=="Bearer "+d.session)wrong++;
 if(missed){missed=false;drops++;throw Error("simulated offline")}
 const u=new URL(url), f=u.pathname.split("/").at(-1)!;
 if(f==="changes"){
   hook?.();
   return Response.json({log:"fixture",seq,entries:[...heads.values()].filter(x=>x.seq>Number(u.searchParams.get("since"))).sort((x,y)=>x.seq-y.seq)});
 }
 if(u.pathname.includes("/blobs/"))return new Response(blobs.get(f));
 assert(u.pathname.includes("/files/"));
 const prior=heads.get(f),base=Number(u.searchParams.get("base"));
 if((prior?.version??0)!==base)return Response.json({current:prior},{status:409});
 const blob=init.method==="DELETE"?null:"version"+(seq+1);
 if(blob){
   const bytes=init.body as Uint8Array;
   if(/notes\.md|Secret phrase/.test(url+new TextDecoder().decode(bytes)))leak++;
   blobs.set(blob,bytes);
 }
 const entry={id:f,blob,size:blob?blobs.get(blob)!.length:0,seq:++seq,version:base+1};
 heads.set(f,entry);puts++;return Response.json({entry});
}) as typeof fetch);
const ref={skill:"study"};
try{
 assert(!syncStatus(select(a).root).on);
 const code=await turnOn(a.root);await joinLibrary(code,select(b).root);
 for(const d of [a,b]){
  const state=syncStatus(select(d).root);assert(state.on && state.signedIn);assert.equal(showCode(d.root),code);
 }
 let s="Secret phrase one\nA fixed separator\nSecret phrase two";
 await setNotes(a,ref,s);await run(a);await run(b);
 for(let i=0;i<16;i++){
  const [first,last]=random(2)?[a,b]:[b,a];
  const x="Secret phrase "+random(9000),y="Secret phrase "+random(9000);
  await setNotes(a,ref,s.replace(/^.+/,x),s);
  await setNotes(b,ref,s.replace(/[^\n]+$/,y),s);
  if(random(2)){missed=true;await assert.rejects(run(first),/reach Ore Cloud/)}
  await run(first);await run(last);await run(first);
  s=x+"\nA fixed separator\n"+y;
  assert.equal(getNotes(a,ref).text,s);assert.equal(getNotes(b,ref).text,s);
  await turnOff(select(first).root);assert(!syncStatus(first.root).on);assert.equal(await turnOn(first.root),code);
 }
 const before=puts;
 for(let i=0;i<6;i++){
   const d=random(2)?a:b;const f=join(d.root,"skills"),away=join(temp,"disconnected");
   await assert.rejects(run(d,()=>renameSync(f,away)),e=>e.message===LIBRARY_GONE);renameSync(away,f);
   renameSync(d.root,away);assert.throws(()=>beforeInit(d.root),/folder was moved/);renameSync(away,d.root);
   const session=join(d.home,"cloud-session");
   await assert.rejects(run(d,()=>writeFileSync(session,"signed-out")),/account changed/);writeFileSync(session,d.session);
   await run(d);assert.equal(getNotes(d,ref).text,s);
 }
 assert.equal(puts,before);assert.equal(wrong+leak,0);
 console.log({cleanMerges:16,pauseResume:16,drops,folderLoss:6,accountSwitch:6,unexpectedUploads:puts-before,calls,wrong,leak});
}finally{rmSync(temp,{recursive:true,force:true})}
