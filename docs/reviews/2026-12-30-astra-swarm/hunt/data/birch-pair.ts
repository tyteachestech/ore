// No network, no files. Exercise the syncing client and its encrypted round trips.
import assert from "node:assert/strict";
import { emptyState, recoverNote, sync, type Device, type Entry, type Files, type Old, type Remote } from "../../packages/core/src/sync/client.ts";
import { keysFrom, newLibraryKey } from "../../packages/core/src/sync/crypto.ts";
import { restorable, restore } from "../../packages/core/src/sync/restore.ts";
process.env.ORE_NO_ENRICH = "1";
const enc = new TextEncoder(), dec = new TextDecoder();
const keys = await keysFrom(newLibraryKey());
let seed = 20261230;
const random = (n: number) => Math.floor(n * ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296));

function makePair(path: string) {
  let seq = 0;
  const heads = new Map<string,Entry>(), blobs = new Map<string,Uint8Array>(), old: Old[] = [];
  const remote: Remote = {
    async changes(since) {return {seq, log: "mock", entries: [...heads.values()].filter(e => e.seq > since).sort((a,b) => a.seq - b.seq)}},
    async versions() {return old.slice()},
    async blob(id) {assert.ok(blobs.has(id));return blobs.get(id)!},
    async put(id,base,bytes,size) {
      const prev = heads.get(id);
      if ((prev?.version ?? 0) !== base) return {ok:false,current:prev!};
      if (prev?.blob) old.unshift({...prev,blob:prev.blob,replaced:seq});
      const blob = bytes ? "v" + (seq + 1) : null;
      if (bytes) blobs.set(blob!,bytes);
      const entry = {id,seq:++seq,version:base+1,size,blob};
      heads.set(id,entry);
      return {ok:true,entry};
    }
  };
  const device = () => {
    const data = new Map<string,Uint8Array>(), kept = new Map<string,Uint8Array>();
    const files: Files = {
      list:async () => [...data.keys()], read:async p=>data.get(p)??null,
      write:async (p,b,before)=>{assert.deepEqual(data.get(p)??null,before); data.set(p,b)},
      remove:async p=>{data.delete(p)}, keep:async(p,b)=>{kept.set(p,b)}
    };
    const d:Device = {state:emptyState(),keys,files,remote};
    return {d, set:(s:string)=>data.set(path,enc.encode(s)), get:()=>data.has(path)?dec.decode(data.get(path)!):null, del:()=>data.delete(path)};
  };
  return {a:device(),b:device(),blobs,heads};
}

const which = process.argv[2] ?? "all";
const failures:string[]=[];
for (const kind of ["control","stale","lost","undo"]) {
  if (which!=="all" && which!==kind) continue;
  let broken = 0, expectedExample:string|undefined, foundExample:string|null|undefined, wrongLabel = 0;
  const n=24;
  for (let i=0; i<n; i++) {
    const path = (random(2) ? "items/" : "skills/") + "topic-" + random(1000) + "/notes.md";
    const {a,b,blobs,heads} = makePair(path);
    const base = "What I learned " + random(100000) + ".";
    const next = base + "\nFirst thought, " + random(100000) + ".";
    const later = next + "\nSecond thought, " + random(100000) + ".";
    a.set(base);
    await sync(a.d); await sync(b.d);
    assert.equal(b.get(),base);
    const payload = [...blobs.values()].map(x=>dec.decode(x)).join("") + JSON.stringify([...heads.values()]);
    assert.ok(!payload.includes(path) && !payload.includes(base));
    let expected:string;
    if(kind==="control") {
      a.set(next); b.set(later.slice(next.length+1)); await sync(a.d);
      const result = await sync(b.d);
      assert.deepEqual(result.conflicts,[path]);
      const restarted = {...b.d,state: structuredClone(b.d.state)};
      assert.equal(await recoverNote(restarted,restarted.state.notes!.find(v=>v.conflict)!.blob),next);
      expected = b.get()!;
    } else if(kind==="stale") {
      // Phone deletes or replaces while Mac has not pulled it yet. Mac sees the old version on the live list.
      if (i%2) {a.del()} else {a.set(next)}
      await sync(a.d);
      const [v] = await restorable(b.d);
      if(v!.deleted!==Boolean(i%2)) wrongLabel++;
      assert.equal(await restore(b.d,v!.blob),path);
      assert.equal(b.get(),base);
      expected=base;
    } else {
      // Drop only the response to an accepted PUT. The successful initial changes() is important.
      a.set(next);
      const remote: Remote = {...a.d.remote,async put(...args) {
        assert.ok((await a.d.remote.put(...args)).ok);
        throw new Error("lost reply");
      }};
      await assert.rejects(sync({...a.d,remote}), /lost reply/);
      expected=kind==="lost"?later:base;
      a.set(expected);
    }
    for(let round=0;round<2;round++) for(const d of (random(2)?[a,b]:[b,a])) await sync(d.d);
    assert.equal(a.get(),b.get());
    if (a.get()!==expected) {
      if(!broken) {expectedExample=expected;foundExample=a.get()}
      broken++;
    }
  }
  console.log({kind,n,broken,wrongLabel,expectedExample,foundExample});
  if (broken) failures.push(kind);
}
assert.deepEqual(failures,[]);
