// Real append-only source logs. Adapter follows cmd-items.ts:454-479 for the subset sent by highlights.ts.
import { addHighlight, annotationRevs, readAnnotations, reviseAnnotation } from "../../packages/core/src/annotations";
import { markText, marksOf } from "../../packages/core/src/marks";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";
import { mkdtempSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
globalThis.requestAnimationFrame = (f) => setTimeout(() => f(0), 0) as any;
process.env.ORE_DEVICE = "test";
let seed = 9771;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const results = new Map<string, any>();
const measure = (name:string, ok:boolean, detail:any) => {
  const rec = results.get(name) ?? {cases:0, mismatches:0};
  rec.cases++;
  if (!ok) {rec.mismatches++; rec.example ??= detail}
  results.set(name,rec);
};
for (let i=0;i<128;i++) {
  const dir = mkdtempSync(import.meta.dir+"/reader-");
  try {
    const item:any = {dir,body:"Study this text.",meta:{id:"source"}};
    const fresh = () => readAnnotations(item)[0]!;
    const current = () => annotationRevs(dir).at(-1)!;
    const {id} = addHighlight(item,{intent:"keep",exact:"Study this",note:"before"});
    const commands:string[] = [], messages:string[] = [];
    let reject:number[]=[];
    const history = new History((_,e)=>{throw e});
    const h=highlights({
      async run(cmd, ref,...a) {
        assert.equal(cmd,"annotate"); assert.equal(ref,id);
        const call=commands.push(a.join(" "));
        await Bun.sleep(1+Math.floor(rand()*4));
        if (reject.includes(call)) throw Error("write refused");
        const row=current(), patch:any={};
        const get=(k:string)=>a.includes("--"+k)?a[a.indexOf("--"+k)+1]:a.find(x=>x.startsWith("--"+k+"="))?.slice(k.length+3);
        const field=get("field") as any;
        if (get("status")) patch.status=get("status");
        if (get("marks")!==undefined) patch.marks=get("marks")!.split(",").filter(Boolean);
        if (get("mark")) patch.marks=get("enabled")==="true"?[...marksOf(row),get("mark")]:marksOf(row).filter(m=>m!==get("mark"));
        let merged=false;
        if (get("note")!==undefined) {
          const note=get("note")!.trim(), stored=markText(row,field).trim();
          merged=get("note-was")!==undefined&&!!stored&&stored!==get("note-was")!.trim()&&stored!==note;
          patch.note=(merged?[stored,note].filter(Boolean).join("\n\n"):note)||undefined;
        }
        const updated=reviseAnnotation(item,row,patch,field);
        return (merged?{...updated,merged}:updated) as any;
      },
      notify(message,kind,undo,redo) {
        messages.push(message);
        const step:any={message,undo,redo};
        if(undo) history.push(step);
        return Object.assign(()=>history.forget(step),{hold:(p:any)=>history.hold(step,p)}) as any;
      },
      landed(){},label:x=>x,show(){},unsaved:new Map(),page:()=>({on(){},off(){}})
    });
    h.read([fresh()],false);
    if (i%2===0) {
      reviseAnnotation(item,current(),{note:"other window"},"keep");
      const mine=h.setNote(id,"my edit");
      const early=rand()<0.5;
      if (early) await Promise.resolve(); else await mine;
      const removed=h.remove(id);
      await Promise.all([removed,mine]);
      assert.equal(current().note,"other window\n\nmy edit");
      assert.equal(current().status,"deleted");
      assert.equal(history.undoName,"Highlight removed");
      await new Promise<void>((resolve,reject)=>{
        history.onChange=()=>{};
        (history as any).onLanded=()=>resolve();
        (history as any).onFail=(_:any,e:any)=>reject(e);
        history.undo();
      });
      measure(early?"remove during merge, then Undo":"remove after merge, then Undo",
        h.find(id)?.note===fresh().note&&fresh().note==="other window\n\nmy edit",
        {commands,messages,screen:h.find(id)?.note,disk:fresh().note});
    } else {
      const mark=rand()<.5?"apply":"question";
      const before=h.reading(), old=[fresh()];
      reject=[1,2].filter(()=>rand()<.7);
      const first=h.setIntent(id,mark,true);
      await Promise.resolve();
      const second=h.setIntent(id,mark,false);
      if(rand()<.5) h.read(old,true,before);
      await Promise.all([first,second]);
      await h.allSaved();
      const screen=marksOf(h.find(id)!), disk=marksOf(fresh());
      measure("toggle twice, failed saves "+reject.join(","), screen.join()==disk.join(), {commands,screen,disk,undo:history.undoName});
    }
  } finally {rmSync(dir,{recursive:true,force:true})}
}
console.log(JSON.stringify(Object.fromEntries(results),null,2));
assert.equal([...results.values()].reduce((n,v)=>n+v.mismatches,0),0,"saved text or marks differ");
