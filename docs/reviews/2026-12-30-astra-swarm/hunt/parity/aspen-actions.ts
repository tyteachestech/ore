// bun codex-out/parity/aspen-actions.ts [pin|retry|episode|slides]
// Like apps/desktop/test/course-position.test.tsx, run Reader's own functions without a window.
import reader from "../../apps/desktop/src/Reader.tsx" with { type: "text" };
import menu from "../../apps/desktop/src/Menu.tsx" with { type: "text" };
import slides from "../../apps/desktop/src/OriginalSlides.tsx" with { type: "text" };
import { callsAi } from "../../apps/desktop/src/ai-commands";
const between = (s: string, from: string, to: string) => {
  const a = s.indexOf(from), b = s.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error("Reader changed at " + from);
  return s.slice(a, b);
};
const code = [
  between(menu, "const group = (list: MenuAction[])", "\n};") + "\n};",
  between(reader, "function phoneSourceActions(", "\n}") + "\n}",
  between(reader, "const pin = () => {", "const pinRef"),
  between(reader, "const pdf = doc?.source_file", "const sideTab: SideTab"),
  between(reader, "const readingFor = !!doc", "\n  if (error)"),
  "const empty = " + between(reader, '{doc.owed?.length ? (doc.owed_error', "\n            </p>").slice(1,-1) + ";",
  between(slides, "function Deck(", "\n}") + "\n}",
  "return { shownActions, empty, Deck };",
].join("\n");
const fn = new Bun.Transpiler({ loader:"tsx", tsconfig:{compilerOptions:{jsx:"react"}} }).transformSync(code);
const noop = () => {};
const env = {
  React: { createElement: (_:unknown, _props:unknown, text:string) => text }, Stack: noop, keys:{}, label:noop, openFind:noop, cardHere:noop,
  usePresentation:()=>({status:"error"}), useSlide:()=>({total:0}), useState:()=>[null,noop], useEffect:noop,
  audio: null, asTranscript:true, video:true, listen:null, questionsShown:false, panelShown:false, notesShown:false,
  popup:null, focus:null, closedBook:false, filling:null, setDoc:noop, anns:[],
};
const build = new Function("doc","p","PHONE",...Object.keys(env),fn);
const source = { id:"one", type:"article", title:"Lecture", url:"https://example.org/episode", body:"[00:00] A line.", skills:[], status:"reading", reimport:true };
const errors = [];
function both(doc: object, slide = false) {
  return [false,true].map(PHONE => {
    let picked = false;
    const p = { skills:[], actionsRef:{}, onPin: (original: unknown) => { picked = original === doc; } };
    const { shownActions, empty, Deck } = build(doc,p,PHONE,...Object.values({...env, asTranscript:!slide, video:!slide}));
    const pin = shownActions.find((a: any) => a.id === "pin");
    pin?.run();
    return { device: PHONE ? "iPhone":"Mac", pin: pin?.label, picked, retry:shownActions.some((a:any) => a.id==="reimport"),
      episode: shownActions.some((a:any) => a.id==="page-text"), empty,
      original:shownActions.some((a:any) => a.id==="original"), slide: shownActions.some((a:any) => a.id==="original-page"),
      failure: slide ? Deck({slide:1, failed:true}):undefined };
  });
}
const test = Bun.argv[2];
if (!test || test==="pin") {
  for (const pinned_at of [undefined,"2026-12-20T01:00:00Z"]) {
    const [mac, phone] = both({...source, pinned_at});
    console.log("Pin", { mac: mac.pin, iPhone: phone.pin ?? "missing" });
    if (!mac.picked || !phone.picked || phone.pin!==mac.pin) errors.push("Source actions is missing "+mac.pin+" on iPhone");
  }
}
if (!test || test==="retry") {
  const [mac, phone] = both({...source, type:"youtube", body:"", owed:["transcript"], owed_error:"The connection timed out."});
  for (const row of [mac,phone]) {
    console.log(row.device, row.empty, "Reimport available:",row.retry);
    if (!row.retry && /reimport/i.test(row.empty) && !/Mac/.test(row.empty)) errors.push(row.device+" advises an unavailable retry without naming where to do it");
  }
}
if (!test || test==="episode") {
  const [mac, phone] = both({...source, page_text:true});
  console.log("Saved episode page", {mac:mac.episode, iPhone:phone.episode, AI: callsAi(["page-text",source.id])});
  if (mac.episode && !phone.episode && !callsAi(["page-text",source.id])) errors.push("No Add the page’s text on iPhone for an episode with its page saved");
}
if (!test || test==="slides") {
  for (const row of both({...source, url:undefined, source_file:"source.pptx", body:"A slide."},true)) {
    console.log(row.device, row.failure, "Original slide:",row.slide,"Open original:",row.original);
    if (row.slide && !row.original && /open the original from/i.test(row.failure)) errors.push(row.device+" suggests a missing Open original for an unreadable local slide deck");
  }
}
if (errors.length) throw new Error(errors.join("\n"));
