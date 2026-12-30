// bun codex-out/reader/delta/outline.ts
import { outlined } from "../../../apps/desktop/src/Outline";
const names: Record<string,(n:number)=>string>={
  English: n=>"Chapter "+n+". Memory",
  Japanese: n=>"第"+n+"章 記憶",
  Arabic: n=>"الفصل "+n+" الذاكرة",
  mixed: n=>[ "Chapter "+n+". Memory", "第"+n+"章 記憶", "الفصل "+n+" الذاكرة"][n%3]!,
};
for(const [name,title] of Object.entries(names)){
  const headings=Array.from({length:6},(_,i)=>[
    {level:2,title:'Part '+(i+1)},
    ...Array.from({length:6},(_,j)=>({level:3,title:title(6*i+j+1)})),
  ]).flat();
  const kept=outlined(headings);
  const chapters=kept.filter(h=>h.level===3).length;
  console.log({name,total:headings.length,kept:kept.length,chapters,missing:36-chapters});
  if(chapters!==36)process.exitCode=1;
}
