// Run from project root. Same Reader/store modules on Mac and iPhone. Simulated "show", "opened", "ls" and Review receipts.
// No Tauri, browser, library, server or real timers.
import { readerSource } from "../../../apps/desktop/src/reader-source";
import { strict as assert } from "node:assert";
const src = "../../../apps/desktop/src";
const raw = await Bun.file(import.meta.dir + "/" + src + "/store.ts").text();
const edited = raw.replace('"./reads"', '"../../../apps/desktop/src/reads"')
  .replace('const followers =', 'let checked = 0; const followers =')
  .replace('if (hears(key, k))', 'if ((checked++, hears(key, k)))')
  .replace('return {\n    /** Counts a write', 'return { stats: () => ({checked, entries: followers.size, empty: [...followers.values()].filter(s=>s.size===0).length}),\n    /** Counts a write');
const noop = () => {};
for (const fix of [false, true]) {
  const path = import.meta.dir + (fix ? "/store-after.ts" : "/store-before.ts");
  await Bun.write(path, fix ? edited.replace('set.delete(reread);', 'set.delete(reread); if (!set.size && followers.get(key) === set) followers.delete(key);') : edited);
  const store = (await import(path)).createStore();
  let list = 0, rows = 0, reviews = 0, opens = 0, shows = 0;
  store.follow("sources", () => list++);
  const run = (cmd: string, id: string, key: string) => {
    if (cmd === "opened") { opens++; return store.writing(["sources/"+id], Promise.resolve()); }
    if (cmd === "ls") { rows++; return Promise.resolve([{id:key,title:key,skills:[]}]); }
    if (cmd === "show") { shows++; return Promise.resolve({id, title:id, body:"Test", skills:[], captured_at:new Date().toISOString()}); }
    throw Error(cmd);
  };
  for (let i = 0; i < 100; ++i) {
    const r = readerSource({store, run:run as any, drafts:new Map(), recheck:async()=>{}, highlights:{reading:()=>0, read:noop, setNote: async()=>{}}, show:noop, error:noop, giveUp:noop, first:noop});
    const close = r.open("test-"+i, {warn:noop, changed:noop, reload:noop});
    await new Promise<void>(r=>setImmediate(r));
    close();
  }
  const afterReaders = store.stats();
  store.follow("reviews", () => reviews++);
  // As in oreWith and the command's touches(["review",...]), 50 successful review writes.
  for(let i=0;i<50;i++) await store.writing(["reviews"], Promise.resolve());
  const end = store.stats();
  const times=[];
  for(let j=0;j<11;j++){
    const start=performance.now();
    for(let n=0;n<500;n++)await store.writing(["reviews"],Promise.resolve());
    times.push((performance.now()-start)/500);
  }
  console.log(JSON.stringify({fix,msPerWrite:times.sort((a,b)=>a-b)[5]}))
  const received = {list, rows, reviews, opens, shows};
  assert.deepEqual(received,{list:100, rows:100, reviews:5550, opens:100, shows:100});
  console.log({fix,afterReaders, reviewComparisons:end.checked-afterReaders.checked,end,received});
  if(fix) assert.equal(end.empty,0);
}
