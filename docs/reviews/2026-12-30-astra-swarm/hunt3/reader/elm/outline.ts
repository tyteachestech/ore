// bun codex-out/reader/elm/outline.ts
import { outlined } from "../../../apps/desktop/src/Outline";
import { sourceHeadings } from "../../../apps/desktop/src/source-headings";

const labels = {
  English: (i:number) => "Chapter "+i+" — Memory",
  Arabic: (i:number) => "الفصل "+i+" — الذاكرة",
  Japanese: (i:number) => "第"+i+"章 記憶",
};
let missing = 0;
for (const [language,title] of Object.entries(labels)) {
  const text = Array.from({length:5},(_,i)=> "## Part "+(i+1)+"\n\n"+
    Array.from({length:8},(_,j)=>{
      const chapter=8*i+j+1;
      return "<!-- chapter "+chapter+" -->\n\n### "+title(chapter)+"\n\nTry an example.";
    }).join("\n\n")).join("\n\n");
  const input=sourceHeadings(text);
  const output=outlined(input);
  const chapters=input.filter(h=>h.level===3).length;
  const shown=output.filter(h=>h.level===3).length;
  console.log({language,chapters,shown,headings:input.length,visible:output.length});
  if(chapters!==40)throw Error("Fixture chapter count");
  missing+=chapters-shown;
}
if(missing)throw Error(missing+" chapters unavailable in the Reader outline [F2721, D45]");
