// Both SQLite adapters, in memory. Same schema bootstrap as apps/desktop/test/phone-search.test.ts.
import {strict as assert} from "node:assert";
import {Database as Mac} from "bun:sqlite";
import {LibraryIndex} from "../../packages/core/src/db";
import {marksOf} from "../../packages/core/src/marks";
import {Database as Phone, ready} from "../../apps/desktop/src/phone/sqlite";
import {bySource, textHits} from "../../apps/desktop/src/Palette";
const src = new URL("../../apps/desktop/src/", import.meta.url);
await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", src.pathname));
const code = await Bun.file(new URL("../../packages/core/src/db.ts", import.meta.url)).text();
const palette = await Bun.file(new URL("Palette.tsx", src)).text();
const flags = palette.match(/ore<SearchHit\[\]>\("search", opt\("query", query\), \.\.\.\((PHONE \? \[.*?\] : \[.*?\])\)/)?.[1];
assert(flags, "Read actual Palette flags");
function exercise(phone: boolean) {
  const db = phone ? new Phone("parity-search") : new Mac(":memory:");
  const index = new LibraryIndex(db as any, {root:import.meta.dir});
  for (const re of [/create table meta[^;]*;/,/create virtual table fts using fts5\([^)]*\);/,/create table sources\([^;]*;/,/create table cards\([^;]*;/]) db.exec(code.match(re)![0]);
  const add = (kind:string, ref:string, item:string, title:string, body:string) => db.run("insert into fts(kind,ref,item,title,body,chars) values(?,?,?,?,?,?)",[kind,ref,item,title,body,""]);
  for (const [id,title,text] of [["a","Forests","Seedlings need light."],["z","Deserts","Sandstone cliffs."]]) {
    db.run("insert into sources(path,id,indexed,archived,preview) values (?,?,1,0,0)", [id,id]);
    add("item",id,id,title,text);
  }
  const label = marksOf({intent:"keep"}).join(",") || "keep";
  add("annotation","h","a",label + ": Forests","Seedlings need light.");
  add("notes","a","a","My notes: Forests","Measure light intensity.");
  const args = new Function("PHONE","return " + flags)(phone);
  const search = (q:string) => {
    const hits = index.search(q, args.includes("--limit") ? Number(args[args.indexOf("--limit")+1]) : 20, false, undefined, undefined, {fold:args.includes("--fold")});
    return bySource(textHits(hits.map(h=>({...h, item:h.item!, key:h.ref})), [], q)).map(g=>g[0]!.item);
  };
  const keep = search("keep"), notes = search("notes"), actual = search("intensity");
  // One source has many matching exercises, then a different source has one matching note.
  for (let n=0;n<500;n++) add("card","c"+n,"a","How much water does plant " + n + " need?","A litre.");
  add("notes","z","z","My notes: Deserts","Look for water erosion.");
  return {keep, notes, actual, water:search("water").sort()};
}
const mac = exercise(false), iPhone = exercise(true);
console.log({mac,iPhone});
assert.deepEqual(mac,{keep:[],notes:[],actual:["a"],water:["a","z"]});
assert.deepEqual(iPhone,mac,"Search should match the learner’s words and keep both matching sources");
