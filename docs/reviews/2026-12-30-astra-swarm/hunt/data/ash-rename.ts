// Two local libraries running the shared client. The iPhone side uses a disk adapter too.
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import {join,dirname,basename} from "node:path";
import {strict as assert} from "node:assert";
import {sync, emptyState, type Remote, type Entry} from "../../packages/core/src/sync/client.ts";
import {keysFrom, newLibraryKey} from "../../packages/core/src/sync/crypto.ts";
import {folderFiles} from "../../packages/core/src/sync/folder.ts";
import {createItem, findItem} from "../../packages/core/src/items.ts";
import {setNotes,getNotes} from "../../packages/core/src/notes.ts";
import {addHighlight,readAnnotations} from "../../packages/core/src/annotations.ts";
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_DEVICE = "iphone";
const dir = mkdtempSync(join(import.meta.dir, "ash-rename-"));
process.env.ORE_LIBRARY = dir;
let failures = 0, seed = 1230;
const random = () => seed=(Math.imul(1664525,seed)+1013904223)>>>0;
try {
  for (let run=0; run<4; run++) {
    const keys = await keysFrom(newLibraryKey());
    let seq = 0;
    const entries = new Map<string,Entry>(), blobs=new Map<string,Uint8Array>();
    const remote: Remote = {
      async changes(since) { return {seq,log:"one",entries:[...entries.values()].filter(e=>e.seq>since).sort((a,b)=>a.seq-b.seq)}; },
      async blob(name) { const b=blobs.get(name); assert(b); return b; },
      async put(id,base,bytes,size) {
        const was = entries.get(id);
        if ((was?.version??0)!==base) return {ok:false,current:was!};
        const blob = bytes?"b"+(seq+1):null;
        if (blob && bytes) blobs.set(blob,bytes);
        const entry = {id,version:base+1,seq:++seq,blob,size};
        entries.set(id,entry);
        return {ok:true,entry};
      },
    };
    const mac = {root:join(dir,"mac"+run),state:emptyState()};
    const phone = {root:join(dir,"phone"+run),state:emptyState()};
    for(const unit of [mac,phone]) {
      mkdirSync(unit.root);
      writeFileSync(join(unit.root,"skills.yaml"),"skills: []\n");
    }
    const warnings:string[]=[];
    async function step(unit: typeof mac) {
      const known = Object.values(unit.state.files).filter(v=>v.hash!==null).map(v=>v.path);
      const r = await sync({keys,remote,files:folderFiles(unit,known),state:unit.state});
      warnings.push(...r.conflicts,...(r.replaced??[]));
      assert(!r.pending && !r.refused);
    }
    const source = await createItem(mac,{type:"markdown",title:"Recall",body:"Bring one idea to mind before you reread."});
    const id=source.meta.id;
    await step(mac); await step(phone);
    const draft = "My example number " + random()%500;
    const renameTo = join(dirname(source.dir),"renamed-"+random()%1000);
    renameSync(source.dir, renameTo);
    await setNotes(phone,id,draft);
    const mark=addHighlight(findItem(phone,id),{exact:"one idea",intent:"keep"});
    const visible = (unit:typeof mac) => ({
      note:getNotes(unit,id).text,
      mark:readAnnotations(findItem(unit,id)).some(a=>a.id===mark.id),
    });
    assert.deepEqual(visible(phone),{note:draft,mark:true});
    const first = run%2===0 ? mac : phone;
    for (const unit of [first,mac,phone,mac,phone]) await step(unit);
    const seen = [visible(mac),visible(phone)];
    console.log({first:first===mac?"Mac":"phone",draft,seen,warnings,oldFolder:readdirSync(source.dir),newFolder:readdirSync(renameTo),newName:basename(renameTo)});
    if(seen.some(v=>v.note!==draft||!v.mark) && !warnings.length) failures++;
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}
assert.equal(failures,0,"A Finder rename left fresh notes and highlights invisible on both devices");
