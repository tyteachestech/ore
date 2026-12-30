// Two scratch devices. No sockets, no app, no real library. Pass stale, reply, or checks.
import { emptyState, sync, recoverNote, WRONG_KEY, LIBRARY_GONE, Away, type Entry, type Remote, type Device, type Old } from "../../packages/core/src/sync/client.ts";
import { restorable, restore } from "../../packages/core/src/sync/restore.ts";
import { keysFrom, newLibraryKey } from "../../packages/core/src/sync/crypto.ts";
import { strict as assert } from "node:assert";
process.env.ORE_NO_ENRICH = "1";
let seed = 1230;
const roll = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n);
const mode = process.argv[2] || "checks", runs = 12;
const enc = new TextEncoder(), dec = new TextDecoder();
function server() {
  let seq = 0;
  const heads = new Map<string, Entry>(), blobs = new Map<string, Uint8Array>(), old: Old[] = [];
  const remote: Remote = {
    async changes(since) { return {seq, log: "sim", entries:[...heads.values()].filter(e => e.seq > since).sort((a,b)=>a.seq-b.seq)}; },
    async versions() { return old.slice(); },
    async blob(name) { const data = blobs.get(name); assert(data); return data; },
    async put(id, base, bytes, size) {
      const was = heads.get(id);
      if ((was?.version ?? 0) !== base) return {ok:false,current:was!};
      const blob = bytes ? "v" + (seq + 1) : null;
      if (bytes && blob) blobs.set(blob, bytes);
      if (was?.blob) old.unshift({id, version:was.version, blob:was.blob, replaced:seq+1, size:was.size});
      const entry = {id, blob, size, version:base+1, seq:++seq};
      heads.set(id, entry);
      return {ok:true,entry};
    },
  };
  return {remote, heads, blobs};
}
let failures = 0;
for (let run=0; run<runs; run++) {
  const {remote, heads, blobs} = server(), keys = await keysFrom(newLibraryKey());
  const path = (roll(2) ? "skills/" : "items/2026/") + "lesson-" + roll(1000) + "/notes.md";
  const original = "We learn by recalling " + roll(10000);
  function unit() {
    const data = new Map<string, Uint8Array>(), away = new Set<string>();
    const d: Device = {keys,remote,state:emptyState(), files:{
      list:async()=>[...data.keys()],
      read:async p=>{if (away.has(p)) throw new Away(p); return data.get(p)??null;},
      write:async (p,b)=>{data.set(p,b);}, remove:async p=>{data.delete(p);},
      keep:async()=>{throw new Error("unexpected conflict copy");},
    }};
    return {d,data,away, read:()=>data.has(path)?dec.decode(data.get(path)):null, save:(s:string)=>data.set(path,enc.encode(s))};
  }
  const mac=unit(), phone=unit();
  mac.data.set("skills.yaml",enc.encode("skills: []\n"));
  mac.save(original);
  await sync(mac.d); await sync(phone.d);
  if (mode==="stale") {
    // The Mac has missed the latest upload. Ask to restore the listed version before the next sync.
    const deleted = run%2===0;
    if (deleted) phone.data.delete(path); else phone.save("replacement");
    await sync(phone.d);
    const [v] = await restorable(mac.d);
    assert(v?.path===path);
    const reported = await restore(mac.d,v.blob);
    assert.equal(mac.read(),original);
    await sync(mac.d); await sync(phone.d);
    if(mac.read()!==original||phone.read()!==original) failures++;
    if (run<2) console.log({deleted, listedAsDeleted:v.deleted,reported,expected:original,mac:mac.read(),phone:phone.read()});
  } else if (mode==="reply") {
    const edit = original + "\nFirst insight " + roll(10000);
    const expected = edit + "\nSecond insight " + roll(10000);
    const writer = roll(2) ? mac : phone;
    writer.save(edit);
    const line:Remote={...remote,async put(...args){
      const res=await remote.put(...args);
      assert(res.ok);
      throw new Error("reply lost after committed PUT");
    }};
    await assert.rejects(sync({...writer.d, remote:line}),/reply lost/);
    writer.d.state=structuredClone(writer.d.state);
    writer.save(expected);
    for(const unit of [writer,mac,phone,mac,phone]) await sync(unit.d);
    assert.equal(mac.read(),phone.read());
    if(mac.read()!==expected) failures++;
    if (run<2) console.log({expected,mac:mac.read(),phone:phone.read()});
  } else if (mode==="checks") {
    const sealed = [...blobs.values()].map(b=>dec.decode(b)).join("") + JSON.stringify([...heads.values()]);
    assert(!sealed.includes(path) && !sealed.includes(original));
    const wrong = unit();
    await assert.rejects(sync({...wrong.d,keys:await keysFrom(newLibraryKey())}), e => e.message===WRONG_KEY);
    assert.equal(wrong.data.size,0);
    const macText = "Mac " + roll(500), phoneText = "Phone " + roll(500);
    mac.save(macText); phone.save(phoneText);
    await sync(mac.d);
    const result=await sync(phone.d);
    assert.deepEqual(result.conflicts,[path]);
    const conflict=phone.d.state.notes!.find(v=>v.conflict)!;
    assert.equal(await recoverNote({...phone.d,state:structuredClone(phone.d.state)}, conflict.blob),macText);
    mac.away.add(path);
    assert((await sync(mac.d)).pending);
    mac.away.clear();
    await sync(mac.d);
    assert.equal(mac.read(),phoneText);
    phone.data.clear();
    await assert.rejects(sync(phone.d), e=>e.message===LIBRARY_GONE);
    await sync(mac.d);
    assert.equal(mac.read(),phoneText);
  } else throw new Error("unknown mode");
}
console.log({mode,runs,failures});
assert.equal(failures,0);
