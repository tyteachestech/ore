// bun codex-out/check-parity/aspen-diagram.ts
// Render the two drawing areas with the source-note diagram read still unanswered.
import source from "../../apps/desktop/src/Diagram.tsx" with {type:"text"};
import note from "../../apps/desktop/src/editor/NoteEditor.tsx" with {type:"text"};
const compiler = new Bun.Transpiler({loader:"tsx",tsconfig:{compilerOptions:{jsx:"react"}}});
function view(phone:boolean) {
  const from = source.indexOf(phone ? "function DiagramView(" : "function DiagramEditor(");
  const component = source.slice(from,source.indexOf("\n}\n",from)+2);
  const start = component.indexOf(phone ? "<div ref={stage}" : '<div className="diagram-canvas">');
  const canvas = component.slice(start,component.indexOf("\n      </div>",start))+"\n      </div>";
  const vars = component.split("\n").filter((s:string)=>/const (\[(initial|svg|failed),|opening =|stage =|art =)/.test(s)).join("\n");
  const env = {
    React:{createElement:(type:unknown,attrs:unknown,...children:unknown[])=>({type,attrs,children})},
    useRef:(v:any)=>({current:v}),useState:(v:any)=>[v,()=>{}], useLate:(on:boolean,ms=5000)=>on && ms<=2000,
    name:"Map", PHONE:phone, Working:"Working"
  };
  const tree = new Function(...Object.keys(env),compiler.transformSync(vars+"\nreturn ("+canvas+");"))(...Object.values(env));
  console.log(phone?"iPhone":"Mac",JSON.stringify(tree));
  return tree.children.some(Boolean);
}
if (!note.includes("if (!desk() || !scene?.elements.length) return live.current.draw(name)") ||
    !note.includes("<DiagramView args={p.noteArgs} name={drawing.name} loaded={lastRead.get("))
  throw new Error("Recheck the source-note opening path");
const mac = view(false), phone = view(true);
if (mac && !phone) throw new Error("After two seconds the Mac says Opening and the iPhone diagram area is blank");
