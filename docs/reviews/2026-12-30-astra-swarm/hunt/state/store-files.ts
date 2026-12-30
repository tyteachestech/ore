// Seeded turn order and failures. Real library and source actions. Only dispatch and the view are adapters.
import { initLibrary } from "../../packages/core/src/init";
import { createItem, renameItem, readItemDir } from "../../packages/core/src/items";
import { fileItemSkills } from "../../packages/core/src/skills";
import { createStore } from "../../apps/desktop/src/store";
import { sourceLists } from "../../apps/desktop/src/source-rows";
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { History } from "../../apps/desktop/src/history";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
let seed=4907;
const roll=(n:number)=>((seed=seed*48271%2147483647) % n);
const tick=()=>new Promise<void>(r=>setImmediate(r));
const delay=async(n=roll(6))=>{while(n-->0) await tick()};
const root = mkdtempSync(import.meta.dir+"/store-");
process.env.ORE_LIBRARY=root;
const skills=["x","y"].map(id=>({id,name:id.toUpperCase(),priority:"P2"} as const));
try {
  mkdirSync(root+"/.git");
  const lib=await initLibrary(root,skills);
  const {dir,meta:{id}}=await createItem(lib,{type:"snippet",title:"Original",body:"Words.",skills:["x"]});
  const read=()=>structuredClone(readItemDir(dir).meta);
  // The same source is reused. Let its capture time precede opening this screen.
  await Bun.sleep(4);
  async function trial(filing:boolean, i:number) {
    if(read().title!=="Original") await renameItem(lib,id,"Original");
    if(read().skills.join()!=="x") await fileItemSkills(lib,id,["x"]);
    const store=createStore(), calls:string[][]=[];
    const outcomes=filing?[false,true]:[!!roll(2),!!roll(2)];
    let rows:any[]=[], release!:()=>void, releaseOld!:()=>void;
    const gate=new Promise<void>(r=>release=r), slowRead=new Promise<void>(r=>releaseOld=r);
    let blockNext=false, pendingReads=0;
    const dispatch=async(...args:string[])=>{
      const [cmd,,field,v,extra]=args;
      if(cmd==="ls" || cmd==="show"){
        const snap=read();
        pendingReads++;
        if(blockNext) {blockNext=false;await slowRead}
        await delay();
        pendingReads--;
        return cmd==="show"?snap:args.includes("--ids")?[snap]:{items:[snap],unavailable:[]};
      }
      assert.equal(cmd,"edit");
      const index=calls.push(args.slice(2))-1;
      if(index===0) await gate;
      await delay();
      if(outcomes[index]===false) throw Error("write refused");
      if(field==="--title") return renameItem(lib,id,v);
      assert.equal(field,"--skills");
      return fileItemSkills(lib,id,v.split(",").filter(Boolean),extra?JSON.parse(extra.slice("--cards=".length)):undefined);
    };
    const ore:any=(...a:string[])=>a[0]==="edit"?store.writing(["sources/"+id],dispatch(...a)):dispatch(...a);
    let landed!:()=>void;
    const undone=new Promise<void>(r=>landed=r);
    const history=new History((_,e)=>{throw e},()=>landed());
    const notify:any=(message:any,kind:any,undo:any,redo:any)=>{
      if(!undo) return ()=>{};
      const step={message,undo,redo};
      history.push(step);
      return Object.assign(()=>history.forget(step),{hold:(p:any)=>history.hold(step,p)});
    };
    const list=sourceLists({ore,store,items:v=>{rows=typeof v==="function"?v(rows):v},archived(){},error:e=>{if(e) throw Error(e)}});
    const a=sourceActions({ore,skills,items:f=>{rows=f(rows)},archived(){},reloadSkills(){},change:c=>list.listChange(notify,c)});
    await list.refresh();
    const when=roll(3);
    let old:Promise<void>|undefined;
    function snapshot(){blockNext=true;old=list.refresh(roll(2)?[id]:undefined)}
    if(when===0) snapshot();
    const one=filing?a.fileUnder(rows[0],skills[0]!):a.retitle(id,rows[0].title,"First");
    await delay();
    if(when===1) snapshot();
    const two=filing?a.fileUnder(rows[0],skills[1]!):a.retitle(id,rows[0].title,"Second");
    if(when===2) snapshot();
    await delay();
    release();
    assert.deepEqual(await Promise.all([one,two]),outcomes);
    await store.landed(["sources"]);
    releaseOld();
    await old;
    await delay(10);
    assert.equal(pendingReads,0);
    const pair=()=>[rows[0],read()].map(r=>filing?r.skills.join(","):r.title);
    const before=pair();
    if(outcomes.some(Boolean)) {assert(history.undo());await undone;await store.landed(["sources"]);await delay(10)}
    assert.equal(pendingReads,0);
    const after=pair();
    const correct=filing?"x,y":outcomes[1]?"Second":outcomes[0]?"First":"Original";
    const restored=filing?"x":outcomes.every(Boolean)?"First":"Original";
    return {i,when,outcomes,calls,before,correct,after,restored,bad:before.some(x=>x!==correct)||after.some(x=>x!==restored)};
  }
  const store=createStore();
  let release!:()=>void, follow=0;
  store.follow("sources",()=>follow++);
  const pending=store.writing(["sources/"+id],new Promise<void>(r=>release=r));
  await store.landed(["sources"],4);
  assert.equal(follow,0);
  release();await pending;await tick();assert.equal(follow,1);
  console.log("Timed-out wait allowed read, then follower called once after settlement.");
  let errors=0;
  for(const filing of [false,true]){
    const samples=[];
    for(let i=0;i<(filing?12:80);i++) samples.push(await trial(filing,i));
    const bad=samples.filter(s=>s.bad);
    console.log(filing?"Filing":"Rename",bad.length+"/"+samples.length,"wrong",JSON.stringify(bad[0]??{}));
    errors+=bad.length;
  }
  assert.equal(errors,0,"wrong saved fields or Undo");
} finally {rmSync(root,{recursive:true,force:true})}
