// bun codex-out/check-waste/jasper/diagram.ts
// Real diagramView lifecycle, editor/board and draw/model. Controlled read completion.
// Stand in for the SVG renderer, measuring calls to it, not rendering time or heap bytes.
import assert from "node:assert/strict";
import {board, sizeOf} from "../../../apps/desktop/src/editor/board";
import {shape, DEFAULT_STYLE, toScene} from "../../../apps/desktop/src/draw/model";
const {Window}=await import(Bun.resolveSync("happy-dom",process.cwd()+"/apps/desktop"));
const w=new Window(), document=w.document;
Object.assign(globalThis,{document,window:w,HTMLElement:w.HTMLElement,Element:w.Element,Node:w.Node,ResizeObserver:w.ResizeObserver,MutationObserver:w.MutationObserver,CustomEvent:w.CustomEvent,requestAnimationFrame:w.requestAnimationFrame.bind(w),cancelAnimationFrame:w.cancelAnimationFrame.bind(w),getComputedStyle:w.getComputedStyle.bind(w)});
const code=await Bun.file("apps/desktop/src/editor/NoteEditor.tsx").text();
const ts=new Bun.Transpiler({loader:"ts"});
const src=code.slice(code.indexOf("const POCKET ="),code.indexOf("/** A toggle shows its caret"))
  .replace("export const DIAGRAM_OPEN", "const DIAGRAM_OPEN")
  .replace("export type DiagramOpened", "type DiagramOpened")
  .replace('typeof import("../Diagram")', 'any')
  .replaceAll('import("../Diagram")','moduleStub()');
assert(src.includes("lastRead.set(key, d);") && src.includes("lastRead.delete(key);"));
const trial=src.replace("lastRead.set(key, d);","if (gone) return null; lastRead.set(key, d);");
const scene=(i:number)=> {
  const elements=Array.from({length:12},(_,j)=>({...shape("rectangle",{x:j*200,y:i,w:80,h:50}, DEFAULT_STYLE),id:"s"+i+"-"+j}));
  return {rev:"r"+i,scene:toScene(elements,null)};
};
const tick=()=>Bun.sleep(0);
async function measure(PHONE:boolean, body:string) {
  let calls=0;
  const reads:((r:any)=>void)[]=[];
  const moduleStub=async()=>({
    FIT_ICON:"",
    preview:(s:any)=>{calls++;return "<svg><title>"+s.elements[0].id+"</title></svg>"},
    previewAt:(s:any)=>{calls++;return {svg:"<svg><title>"+s.elements[0].id+"</title></svg>"}},
    outlineOf:()=>"",
  });
  const env={board,sizeOf,PHONE,window:w,document,ResizeObserver:w.ResizeObserver,MutationObserver:w.MutationObserver,
    CustomEvent:w.CustomEvent,SAVED:"ore:diagram-saved",moduleStub,errorText:String,
    ore:()=>new Promise(r=>reads.push(r))};
  const {lastRead,diagramView,DIAGRAM_OPEN}=new Function(...Object.keys(env),
    ts.transformSync(body+"\nreturn {lastRead,diagramView,DIAGRAM_OPEN};"))(...Object.values(env));
  const show=(dir:string,desk=false)=>{
    const live={current:{p:{dir,noteArgs:[dir]}}};
    const host=document.createElement("div");
    if(desk)host.className=PHONE?"skill-page pocket":"skill-page desk";
    document.body.append(host);
    const v=diagramView(live,"note-map",{attrs:{}},{dom:host},()=>0);
    host.append(v.dom);
    return {dom:v.dom, answer:reads.shift()!, close:()=>{v.destroy();host.remove()}};
  };
  // 100 separate source-note views are destroyed before their respective reply.
  for(let i=0;i<100;i++){
    const old=show("source-"+i);
    old.close();
    old.answer(scene(i));
    await Promise.resolve();await Promise.resolve();
  }
  await tick();
  const retained=lastRead.size, closedPreviewCalls=calls;
  const elements=[...lastRead.values()].reduce((n,d:any)=>n+d.scene.elements.length,0);
  // Control: a live view draws once and cleans its own slot on close.
  const live=show("control");
  live.answer(scene(200));
  await tick();
  assert.equal(calls,closedPreviewCalls+1);assert.equal(lastRead.size,retained+1);
  live.close();assert.equal(lastRead.size,retained);
  // Navigate away and back to one skill note. Deliver its new read before the old one,
  // then compare the preview with what a real click hands to the drawing view.
  const old=show("skills/physics",true);
  old.close();
  old.answer(scene(201));
  await tick();
  const fresh=show("skills/physics",true);
  let opened="";
  w.addEventListener(DIAGRAM_OPEN,(e:any)=>{opened=e.detail.scene.elements[0].id},{once:true});
  fresh.dom.click();
  const early=opened;
  fresh.answer(scene(202));
  await tick();
  const visible=fresh.dom.querySelector("title")?.textContent;
  fresh.close();
  assert.equal(visible,"s202-0");
  return {retained,elements,closedPreviewCalls,early,visible,opened};
}
try{
  for(const phone of [false,true]){
    const before=await measure(phone,src), after=await measure(phone,trial);
    console.log({phone,before,after});
    assert.equal(before.retained,100);assert.equal(before.closedPreviewCalls,100);
    assert.equal(after.retained+after.closedPreviewCalls,0);
    assert.equal(before.opened,"s201-0");
    assert.equal(after.opened,after.visible);
  }
}finally{await w.happyDOM.close()}
