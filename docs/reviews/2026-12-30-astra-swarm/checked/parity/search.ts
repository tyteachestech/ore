// bun codex-out/check-parity/search.ts labels | limit
// In-memory FTS tables as in apps/desktop/test/phone-search.test.ts.
import { strict as assert } from "node:assert";
import { Database as Mac } from "bun:sqlite";
import { Database as Phone, ready } from "../../apps/desktop/src/phone/sqlite";
import { LibraryIndex } from "../../packages/core/src/db";
import { bySource, textHits } from "../../apps/desktop/src/Palette";
const path = (s:string) => new URL("../../"+s, import.meta.url);
await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", path("apps/desktop/").pathname));
const schema = (await Bun.file(path("packages/core/src/db.ts")).text()).match(/const SCHEMA = `([^\x60]+)`/)![1]!;
const palette = await Bun.file(path("apps/desktop/src/Palette.tsx")).text();
const args = palette.match(/ore<SearchHit\[\]>\("search", opt\("query", query\), (.*)\)\.then\(/)![1]!;
const flags = new Function("PHONE", "titled", "opt", "return [" + args + "]");
const mode = Bun.argv[2];
assert(["labels", "limit","spread"].includes(mode));
const query = mode === "labels" ? "card" : "retrieval";
function probe(phone: boolean){
  const db = phone ? new Phone(":memory:") : new Mac(":memory:");
  db.exec(schema);
  const index = new LibraryIndex(db as Mac, {root: path("codex-out/libs/check-parity").pathname});
  // Annotation titles per db.ts:563. The second source has one genuine hit in a personal note.
  const insert = (k:string, ref:string, item:string, title:string, body:string) =>
    db.run("insert into fts values (?,?,?,?,?,?)", [k,ref,item,title,body,""]);
  const n = mode === "limit" ? 499 : mode === "spread" ? 27 : 1;
  const lines = Array.from({length:n}, (_,i)=>mode !== "labels" ? "Retrieval practice "+i : "Test yourself tomorrow.");
  // Spread the same global cutoff over 18 texts. All 19 books fit in the Mac's 20 grouped results.
  for(let j=0;j<(mode==="spread"?18:1);j++){
    const id = mode==="spread"?"a"+j:"a";
    insert("item",id,id,"Handbook "+j, lines.join(" "));
    for(const [i,line] of lines.entries()) insert("annotation",id+":"+String(i).padStart(4,"0"),id,"card: Handbook "+j,line);
  }
  insert("item","b","b","Essay","Separate experiments");
  insert("notes","b","b","My notes: Essay",query+" in my own words");
  // Neither title matches. Palette asks for these flags. The CLI defaults to 20.
  const f = flags(phone,{current:[]},()=>{throw Error("unexpected option")});
  const limit = f.includes("--limit") ? Number(f[f.indexOf("--limit")+1]) : 20;
  const rows = index.search(query,limit,false,undefined,undefined,{fold:f.includes("--fold")});
  const groups = bySource(textHits(rows,[],query).map(h=>({...h,key:h.ref})));
  const ids = groups.map(g=>g[0]!.item).sort();
  console.log(phone?"iPhone":"Mac",f,"row count",rows.length,"source IDs",ids,"first snippet",rows[0]?.snippet);
  if(phone && mode==='labels'){
    const fold=index.search(query,20,false,undefined,undefined,{fold:true});
    console.log("Blindly enable --fold on FTS4, real note B still present?",fold.some(r=>r.item==="b"),fold.map(r=>r.item));
  }
  return ids;
}
const mac = probe(false);
const phone = probe(true);
assert.deepEqual(mac,mode === "labels" ? ["b"] : mode==="spread"?[...Array.from({length:18},(_,i)=>"a"+i),"b"].sort():["a","b"]);
assert.deepEqual(phone,mac,"In the text should include the sources whose passages match");
