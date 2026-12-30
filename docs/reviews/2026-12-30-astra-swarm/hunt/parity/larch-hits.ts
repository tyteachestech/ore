// Compare the Mac and phone against the same in-memory index. As in phone-search.test.ts,
// load the phone's real FTS4 adapter and the core's schema. No library or files are written.
import { LibraryIndex } from "../../packages/core/src/db";
import { Database, ready } from "../../apps/desktop/src/phone/sqlite";
import { Database as Mac } from "bun:sqlite";
import { ranked } from "../../apps/desktop/src/match";
import { searchFieldsOf } from "../../apps/desktop/src/ore";
import { bySource, textHits } from "../../apps/desktop/src/Palette";

const src = new URL("../../apps/desktop/src/", import.meta.url);
const read = (name: string) => Bun.file(new URL(name, src)).text();
const [app, phone, palette, core] = await Promise.all(["App.tsx", "phone/PhoneApp.tsx", "Palette.tsx", "../../../packages/core/src/db.ts"].map(read));
await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", src.pathname));
const mac = new Mac(":memory:"), ios = new Database("larch-in-memory");
const indexes = [mac, ios].map((db) => {
  db.exec(core!.match(/const SCHEMA = `([\s\S]*?)`;/)![1]!);
  const add = (kind: string, ref: string, id: string, title: string, text: string) => db.run(
    "insert into fts (kind, ref, item, title, body, chars) values (?, ?, ?, ?, ?, '')",
    [kind, ref, id, title, text],
  );
  add("item", "Z", "Z", "Field guide", "Mistletoe grows high in the canopy.");
  add("annotation", "Z1", "Z", "card: Field guide", "A thrush disperses seeds.");
  add("notes", "Z", "Z", "My notes: Field guide", "Parasites often need copper.");
  add("item", "A", "A", "Metallurgy", "Copper conducts heat.");
  for (let i = 0; i < 500; i++) add("annotation", "A" + i, "A", "card: Metallurgy", "Copper sample " + i);
  return new LibraryIndex(db as LibraryIndex["db"], { root: "larch-in-memory" });
});
const [macIndex, phoneIndex] = indexes;
const skills = [{ id: "botany", name: "Botany" }];
const mine = [{ id: "Z", title: "Field guide", skills: ["botany"], type: "article", status: "reading" }];
const fields = searchFieldsOf(mine as any, skills);
const evalExpr = (expr: string, env: Record<string, unknown>) =>
  new Function(...Object.keys(env), "return (" + expr + ")")(...Object.values(env));
const issues: string[] = [];
if (!app!.includes('opt("query", q), "--sources", "--within"')) throw Error("Mac search request changed");
for (const q of ["mistletoe", "thrush", "parasites"]) {
  const byTitle = ranked(mine as any, q, fields);
  const apple = macIndex!.search(q, Infinity, true, ["Z"]);
  const local = phoneIndex!.search(q, Infinity, true, ["Z"]);
  if (!apple[0]?.snippet || !local[0]?.snippet || byTitle.length) throw Error("Invalid control for " + q);
  const hits = { q, snip: new Map(apple.map(h => [h.item, h.snippet])) };
  const byText = evalExpr(app!.match(/const byText = useMemo\(\s*\(\) => (.*),\n/)![1]!, { q, hits, tabRows: mine, titled: new Set(byTitle) });
  const macRows = evalExpr(app!.match(/const rows = useMemo\(\s*\(\) => (.*),\n/)![1]!, { q, byTitle, byText });
  const phoneRows = evalExpr(phone!.match(/const found: Line\[\] = (.*);/)![1]!, { mine, q, skills, ranked, searchFieldsOf });
  console.log("Reading", { q, mac: macRows.map(r => r.id), iphoneIndex: local[0].snippet, iphoneRows: phoneRows.map(r => r.item.id) });
  if (macRows[0]?.id !== "Z") throw Error("Mac control missing");
  if (phoneRows[0]?.item.id !== "Z") issues.push("missing skill search hit for " + q);
}
// In Global Search, the more recent source Z has the query only in its note.
const args = palette!.match(/ore<SearchHit\[\]>\("search", opt\("query", query\), (.*)\)\.then\(/)![1]!;
for (const [PHONE, index] of [[false, macIndex], [true, phoneIndex]] as const) {
  const flags = evalExpr("[" + args + "]", { PHONE, titled: { current: [] } });
  const limit = flags.includes("--limit") ? +flags[flags.indexOf("--limit") + 1] : 20;
  const hits = index!.search("copper", limit, false, undefined, undefined, { fold: flags.includes("--fold") })
    .map(h => ({ key: h.ref, item: h.item!, matches: h.matches }));
  const recent = PHONE ? hits.sort((a, b) => Number(b.item === "Z") - Number(a.item === "Z")) : hits;
  const groups = bySource(textHits(recent, [], "copper")).map(g => [g[0]!.item, g[0]!.matches ?? g.length]);
  console.log("Global", { PHONE, flags, returned: hits.length, groups });
  if (!groups.some(([id]) => id === "Z")) {
    if (!PHONE) throw Error("Mac control missing");
    issues.push("iPhone cut a whole source from two matches and undercounted the other");
  }
}
mac.close();
if (issues.length) throw Error(issues.join(" / "));
