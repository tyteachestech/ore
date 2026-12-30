// VITE_PHONE=1 bun codex-out/check-parity/cedar-skill.ts [contents|try|remove]
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { mock } from "bun:test";
const requireApp = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
const { Window } = requireApp("happy-dom");
const w = new Window({ width: 390, height: 844 });
w.document.write("<!doctype html><html><body></body></html>");
for (const name of "window document localStorage navigator CSS Event MouseEvent CustomEvent KeyboardEvent PointerEvent HTMLElement Element HTMLButtonElement HTMLInputElement HTMLTextAreaElement Node NodeFilter Range MutationObserver ResizeObserver IntersectionObserver getComputedStyle requestAnimationFrame cancelAnimationFrame matchMedia addEventListener removeEventListener dispatchEvent innerHeight innerWidth".split(" ")) {
  const v = w[name];
  if (v !== undefined) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: /^[a-z]/.test(name) && typeof v === "function" ? v.bind(w) : v });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
process.env.VITE_PHONE = "1";
const { act, createElement: h } = requireApp("react");
const { createRoot } = requireApp("react-dom/client");
const mode = process.argv[2] ?? "contents";
const skill = { id: "s", name: "Sketching", priority: "P1" };
const t = { id: "plan", item: "s", point: true, exact: "", note: "Draw a tree", when: "At dawn", rev: 1, status: "open", ts: "2026-12-24T15:00:00Z" };
const calls: string[] = [];
let recovered = false;
const { callsAi } = await import("../../apps/desktop/src/ai-commands");
const run = async (args: string[]) => {
  calls.push(args.join(" "));
  if (callsAi(args)) throw new Error("AI runs on your Mac for now.");
  switch (args[0]) {
    case "ls": return { items: [], unavailable: [] };
    case "skills": return [skill];
    case "questions": return { questions: [], warning: null };
    case "tries":
      if ((mode === "try" || mode === "recover") && !recovered) throw new Error("Cannot open the plan file");
      return { tries: [t], warning: null };
    case "goal": return { ask_plans: false };
    default: return [];
  }
};
mock.module("../../apps/desktop/src/phone/core.ts", () => ({
  run, rereadLocal: async () => { recovered = true; }, shareOpen: async () => null, fill: async () => {}, shareSkills: async () => {}, pull: async () => false,
}));
const note = "## Alpha\nA\n\n> ## Aside\n\n## **Beta**\nB";
mock.module("../../apps/desktop/src/Notes.tsx", () => ({
  useNotes: () => ({ text: note }),
  NoteBody: () => h("div",{className:"note-editor"},h("h2",null,"Alpha"), h("blockquote",null,h("h2",null,"Aside")), h("h2",null,h("strong",null,"Beta"))),
  LinkedFrom: () => null, settleNote: async () => true, clickBelow: () => () => {},
}));
const { PHONE } = await import("../../apps/desktop/src/ore");
assert(PHONE);
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const { SkillPage } = await import("../../apps/desktop/src/SkillPage");
const { headingsOf } = await import("../../apps/desktop/src/skill/Margin");
const { noteParts } = await import("../../packages/core/src/note-parts");
const { TriesView } = await import("../../apps/desktop/src/skill/TriesView");
const noop = () => {};
const bar = document.body.appendChild(document.createElement("div"));
const host = document.body.appendChild(document.createElement("div"));
host.className = "phone-page";
const root = createRoot(host);
const render = async (element) => {await act(async () => root.render(h(HintProvider,null,element)));};
const click = async (b) => {
  assert(b);
  await act(async () => b.click());
};
const sub = mode === "contents" ? "note" : "try:plan";
const props = { skill, search:{value:"",set:noop,keys:noop}, targets:[], blocked:false, onOpen:noop, onQuestion:noop, onReview:noop, onOpenSource:noop, onAdded:noop, onAddSource:noop, onSkillChanged:noop, importance:[], onBringBack:noop, notify:noop, onFound:noop, sub, onSub:noop, phone:{bar,covered:!!sub} };
let landed: string | null = null;
w.HTMLElement.prototype.scrollIntoView = function () { if (this.matches("h2")) landed = this.textContent; };
try {
  if (mode === "try" || mode === "recover") {
    // Mac always renders the TriesView component on this route. Check that it supplies the recovery control.
    await render(h(TriesView,{skill,sub,onSub:noop,onPassage:noop,onNotYet:noop,onReview:noop,tries:{ts:null,error:"Cannot open the plan file",retry:noop}}));
    const retry = () => [...host.querySelectorAll("button")].some(b => b.textContent === "Try again");
    const mac = retry();
    assert(mac);
    const routes = [];
    function FromToday(){
      const [where,setWhere] = requireApp("react").useState(sub);
      return h(SkillPage,{...props,sub:where,onSub:(id)=>{routes.push(id); setWhere(id);}});
    }
    await render(h(FromToday,{}));
    assert(calls.some(c=>c.startsWith("tries ")));
    const phone = retry();
    console.log({mac,phone,note:!!host.querySelector(".phone-skill-note"),words:host.textContent});
    if (mode === "recover") {
      await click(host.querySelector(".sh-try .sh-first"));
      assert(retry());
      await click([...host.querySelectorAll("button")].find(b=>b.textContent === "Try again"));
      console.log({routes,recovered,reads:calls.filter(s=>s.startsWith("tries ")).length,plan:host.textContent});
      assert.deepEqual(routes,["forge"]);
      assert(host.textContent.includes("Draw a tree") && recovered);
    } else assert.equal(phone,mac,"Opening a try while its file is unreadable should offer Try again on iPhone");
  } else if (mode === "remove") {
    let removed = 0;
    await render(h(TriesView,{one:true,skill,sub,onSub:noop,onPassage:noop,onNotYet:noop,onReview:noop,tries:{ts:[t],open:t,remove:async () => {removed++;return true;}}}));
    await click(host.querySelector('[aria-label="Try actions"]'));
    const del = [...document.querySelectorAll(".action-sheet .pick-row")].find(b=>b.textContent?.trim()==="Remove");
    await click(del);
    const confirmation = !!document.querySelector(".action-sheet .sheet-back");
    console.log({removed,confirmation});
    assert.deepEqual({removed,confirmation},{removed:0,confirmation:true},"Removing a plan with no passage must ask first on iPhone [D398]");
  } else {
    await render(h(SkillPage,props));
    const mac = headingsOf(host,noteParts(note)).map(h=>h?.textContent);
    assert.deepEqual(mac,["Alpha","Beta"]);
    await click(bar.querySelector('[aria-label="Contents"]'));
    const rows = [...document.querySelectorAll(".phone-parts .skill-part")];
    assert.equal(rows.length,2);
    const picked = rows[1].textContent;
    assert.match(picked,/Beta/);
    await click(rows[1]);
    console.log({mac,picked,landed});
    assert.equal(landed,mac[1],"Picking Beta should skip the heading in the quotation");
  }
} finally {
  await act(async () => root.unmount());
  await w.happyDOM.close();
}
