import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { PLAN_CHANGED } from "../../../packages/core/src/marks";
import type { Skill } from "../src/ore";

// The actual plan, command bridge, and window history. A write and the list read
// it starts can each finish after another edit or after the skill has reopened.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "HTMLTextAreaElement", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame",
  "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const previous = globals.map(k => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true,
    value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => previous[i] ? Object.defineProperty(g, k, previous[i]!) : delete g[k]);
});
const { createRoot } = await import("react-dom/client");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");
const { useToast } = await import("../src/Toast");
const { TryLine, tryLabel, useTries } = await import("../src/Forge");
const { TriesView } = await import("../src/skill/TriesView");

async function editor(over: object = {}) {
  const id = crypto.randomUUID();
  const skill = { id: "learning", name: "Learning" } as Skill;
  let plan = { id, item: "book", note: "Original", status: "open", active: true, point: true, rev: 1, ...over };
  const writes: string[] = [];
  const asked: string[] = [];
  const pending = new Map<string, Promise<void>>();
  const hold = (cmd: "try" | "tries") => {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    expect(pending.has(cmd)).toBe(false);
    pending.set(cmd, promise);
    return async (fail = false) => act(async () => {
      expect(pending.get(cmd)).not.toBe(promise);
      if (fail) reject("Disk full");
      else resolve();
    });
  };
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    const cmd = args[0]!;
    const next = pending.get(cmd);
    pending.delete(cmd);
    if (cmd === "tries") {
      const snapshot = plan;
      await next;
      return { tries: [snapshot], warning: null };
    }
    if (cmd === "try") {
      const note = args.find(a => a.startsWith("--plan="))!.slice(7);
      const other = args.slice(2).find(a => !/^--(plan|if-fields)=/.test(a));
      if (other) throw `unknown option ${other}`;
      const expected = args.find(a => a.startsWith("--if-fields="))?.slice("--if-fields=".length);
      await next;
      if (expected) {
        const before = JSON.parse(expected);
        if (before.plan !== plan.note || (before.status && before.status !== plan.status)) throw PLAN_CHANGED;
      }
      writes.push(note);
      return plan = { ...plan, rev: plan.rev + 1, note };
    }
    if (cmd === "questions") return { questions: [], warning: null };
    if (cmd === "tried") return asked.push(args.slice(1).join(" ")), { id, line: { text: "Pick one word to swap in." } };
    return [];
  } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let toasts!: ReturnType<typeof useToast>;
  function Page() {
    const tries = useTries(skill.id, toasts.notify, id);
    return tries.open && <TriesView notify={(() => {}) as never} skill={skill} tries={tries} sub={`try:${id}`} onSub={() => {}} onNotYet={() => {}} onPassage={() => {}} onReview={() => {}} />;
  }
  function Host({ turn }: { turn: number }) {
    toasts = useToast();
    return <TooltipProvider><Page key={turn} />{toasts.view}</TooltipProvider>;
  }
  let turn = 0;
  const open = () => act(async () => root.render(<Host turn={++turn} />));
  await open();
  const field = () => host.querySelectorAll<HTMLTextAreaElement>(".plan-line textarea")[1]!;
  const type = (value: string) => act(async () => {
    field().focus();
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  const save = async (value: string) => {
    await type(value);
    await act(async () => { field().dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never); });
  };
  const close = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { id, host, asked, open, close, hold, writes, type, save, field,
    synced(over: object) { plan = { ...plan, rev: plan.rev + 1, ...over }; },
    elsewhere(note: string) { plan = { ...plan, rev: plan.rev + 1, note }; },
    undo: () => act(async () => toasts.undo()), redo: () => act(async () => toasts.redo()) };
}

// F2025
for (const action of ["undo", "redo"] as const) test(`a superseded plan ${action} leaves the other window's edit and retires the step`, async () => {
  const e = await editor();
  try {
    await e.save("First");
    await e.save("Second");
    if (action === "redo") await e.undo();
    const before = [...e.writes];
    e.elsewhere("New plan");
    await e[action]();
    expect(e.writes).toEqual(before);
    expect(e.field().value).toBe("New plan");
    // If the old step stayed on top it could apply again after another edit.
    e.elsewhere("First");
    await e[action]();
    expect(e.writes).toEqual(action === "undo" ? [...before, "Original"] : before);
  } finally { await e.close(); }
});

for (const completed of [false, true]) test(completed
  ? "Save plan in a rehearsal refuses a try completed on the other device"
  : "Save plan at the end of a rehearsal checks only the line he changed: the mole's reply meanwhile is no change to the plan (month rehearsal)", async () => {
  const e = await editor({ when: "Tuesday", uses: [{ ts: "2026-12-21", reflection: "It ran long." }] });
  const press = (text: string) => act(async () => [...e.host.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
  const type = (nth: number, text: string) => act(async () => {
    const at = e.host.querySelectorAll("textarea")[nth]!;
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(at, text);
    at.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  try {
    await press("Rehearse");
    for (const answer of ["The ask", "It fits", "The number", "Only the ask"]) (await type(0, answer), await press("Next"));
    e.synced({ uses: [{ ts: "2026-12-21", reflection: "It ran long.", line: { text: "Cut the middle." } }] });
    await type(1, "End with one ask");
    if (completed) {
      e.synced({ status: "done", reflection: "It went well." });
      await press("Save plan");
      expect(e.writes).toEqual([]);
      expect(e.host.querySelector(".desk-log .did")?.textContent).toContain("Original");
      return;
    }
    e.elsewhere("Start with the ask");
    await press("Save plan");
    expect([e.writes, e.host.querySelector(".rehearsal [role=alert] dd")?.textContent]).toEqual([[], "Start with the ask"]);
    await press("Keep my edits");
    await press("Save plan");
    expect(e.writes).toEqual(["End with one ask"]);
    expect(e.host.querySelector(".rehearsal")).toBeNull();
  } finally { await e.close(); }
});

// F2026
test("queued plan saves cannot replace an intervening edit after the first save fails", async () => {
  const e = await editor();
  try {
    const first = e.hold("try");
    await e.save("First");
    await e.save("Second");
    e.elsewhere("New plan");
    await first(true);
    expect(e.writes).toEqual([]);
    expect(e.field().value).toBe("Second");
    await e.undo();
    expect(e.writes).toEqual([]);
    await e.open();
    expect(e.field().value).toBe("New plan");
  } finally { await e.close(); }
});

// F2007
for (const next of ["Second", "Original"]) test(`Undo during a plan refresh restores the last successful edit before ${next}`, async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    await e.save(next);
    await e.undo();
    expect(e.writes).toEqual(["First", next, "First"]);
    await read();
    expect(e.field().value).toBe("First");
    await e.redo();
    expect(e.writes.at(-1)).toBe(next);
  } finally { await e.close(); }
});

// F2008
test("a failed second save keeps the next plan draft through the first refresh", async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    const fail = e.hold("try");
    await e.save("Second");
    await fail(true);
    await e.type("Third");
    await read();
    expect(e.writes).toEqual(["First"]);
    expect(e.field().value).toBe("Third");
    await e.open();
    expect(e.field().value).toBe("Third");
    await e.save("Third");
    await e.undo();
    expect(e.writes).toEqual(["First", "Third", "First"]);
  } finally { await e.close(); }
});

// F2009
test("continuing a draft on a reopened plan survives the old editor's write and the new editor's read", async () => {
  const e = await editor();
  try {
    const write = e.hold("try");
    await e.save("First");
    await e.open();
    await e.type("Another");
    const read = e.hold("tries");
    await write();
    await e.type("Another word");
    await read();
    expect(e.writes).toEqual(["First"]);
    expect(e.field().value).toBe("Another word");
    expect(document.activeElement).toBe(e.field());
    await e.open();
    expect(e.field().value).toBe("Another word");
  } finally { await e.close(); }
});

test("a failed list refresh leaves the saved edit available to Undo", async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    await read(true);
    await e.save("Second");
    await e.undo();
    expect(e.writes).toEqual(["First", "Second", "First"]);
    expect(e.field().value).toBe("First");
  } finally { await e.close(); }
});

for (const reject of [false, true]) test(`a queued plan save keeps the next draft and Undo after the previous write ${reject ? "fails" : "lands"}`, async () => {
  const e = await editor();
  try {
    const first = e.hold("try");
    await e.save("First");
    const second = e.hold("try");
    await e.save("Second");
    await e.type("Third");
    await first(reject);
    expect(e.field().value).toBe("Third");
    await second(!reject);
    expect(e.field().value).toBe("Third");
    await e.open();
    expect(e.field().value).toBe("Third");
    await e.save("Third");
    await e.undo();
    const saved = reject ? "Second" : "First";
    expect(e.writes).toEqual([saved, "Third", saved]);
    await e.undo();
    expect(e.writes.at(-1)).toBe("Original");
  } finally { await e.close(); }
});

test("a try with no plan yet reads as his own note on the passage, not the passage alone", async () => {
  const t = { exact: "Older adults should not take iron.", passage_note: "Ask dad whether his multivitamin has iron", status: "open" } as never;
  const { renderToStaticMarkup } = await import("react-dom/server");
  expect(renderToStaticMarkup(<TryLine t={t} />)).toBe("Ask dad whether his multivitamin has iron");
  expect(tryLabel(t)).toBe("Ask dad whether his multivitamin has iron");
  // A Key point's note is about the point, as the AI reads it.
  expect(tryLabel({ ...(t as object), marks: ["card", "apply"], passage_note: "What iron does" } as never)).toBe("Older adults should not take iron.");
});

test("a try says what he wrote and when, wherever it is named: with a plan too, his note on the passage stays (month rehearsal)", async () => {
  const a = { id: "t", item: "s", exact: "Lynch asked the stakeholders.", start: 0, status: "open", rev: 1, marks: ["apply"] };
  const t = { ...a, passage_note: "Ask two people what they need", note: "Friday, when I start the deck" } as never;
  const said = "Friday, when I start the deck · Ask two people what they need";
  expect(tryLabel(t)).toBe(said);
  const { CollectedPanel } = await import("../src/Collected");
  const { Rehearsal } = await import("../src/Rehearsal");
  await (await editor()).close(); // its answers to the app's calls
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  try {
    // Collected: the passage, with those words under it, as any highlight's note.
    const raw = { ...a, note: "Ask two people what they need", plan: "Friday, when I start the deck" };
    await act(async () => root.render(<TooltipProvider><CollectedPanel anns={[raw] as never} adding={null} addAsk={0} focusAdd={{ current: false }} body="Lynch asked the stakeholders." questions={{ item: "s", skills: [], quote: null, notify: () => () => {} } as never} kind={null} fit="all" onAdding={() => {}} onEdit={() => {}} onAdd={() => {}} onJump={() => {}} onAsk={() => {}} onKind={() => {}} /></TooltipProvider>));
    expect([at.querySelector(".cp-text")?.textContent, at.querySelector(".cp-note")?.textContent]).toEqual(["Lynch asked the stakeholders.", said]);
    // Rehearse checks his answer against it, beside the passage.
    await act(async () => root.render(<TooltipProvider><Rehearsal skill={{ name: "Design" } as never} t={t} onPlan={async () => true} onClose={() => {}} /></TooltipProvider>));
    const box = at.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(box, "Ask first");
      box.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
    });
    await act(async () => [...at.querySelectorAll("button")].find((b) => b.textContent === "Next")!.click());
    expect(at.querySelector(".rehearsal-cue")?.textContent).toBe(`${said}\n\nLynch asked the stakeholders.`);
  } finally {
    await act(async () => root.unmount());
    at.remove();
  }
  // With a When of its own the plan says what; a Key point's note is about the point.
  expect(tryLabel({ ...(t as object), when: "Friday", note: "Ask them first" } as never)).toBe("Ask them first");
  expect(tryLabel({ ...(t as object), marks: ["card", "apply"] } as never)).toBe("Friday, when I start the deck");
});

test("a try from a passage with a formula shows it drawn, and says it in words, on every screen that lists one (month rehearsal, book M42)", async () => {
  const t = { exact: "What values of $${x}$$ will make $${y}$$ a maximum, if $${y=\\dfrac{x^{2}}{x+1}}$$?", status: "open" } as never;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const html = renderToStaticMarkup(<TryLine t={t} />);
  expect(html.match(/class="katex"/g)).toHaveLength(3);
  // KaTeX keeps its TeX in an annotation no one sees.
  expect(html.replace(/<annotation[\s\S]*?<\/annotation>/g, "")).not.toMatch(/\$|\\dfrac|\{/);
  expect(tryLabel(t)).toStartWith("What values of x will make y a maximum");
  expect(tryLabel(t)).not.toMatch(/[\\$]/);
  // The said form is never put on screen: Home, Did you try it?, the skill page and Forge all draw it.
  const src = new URL("../src/", import.meta.url).pathname;
  for (const f of new Bun.Glob("**/*.tsx").scanSync(src)) expect((await Bun.file(src + f).text()).includes(">{tryLabel("), f).toBe(false);
});

test("asked again about a try he wrote up, he sees what he wrote and can end it with It's mine", async () => {
  const { Did } = await import("../src/Forge");
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const saved: unknown[][] = [];
  const show = (uses: { ts: string; plan?: string; reflection?: string }[]) =>
    act(async () => root.render(<TooltipProvider><Did key={uses.length} t={{ id: "t", status: "open", uses } as never} skip="Not yet" onward="Start review" onSave={async (...a) => (saved.push(a), true)} onClose={() => {}} /></TooltipProvider>));
  const mine = () => [...at.querySelectorAll("button")].find((b) => b.textContent === "Part of how I work");
  const used = [{ ts: "2026-12-01", reflection: "Asked my sister first; it went well." }, { ts: "2026-12-05" }];
  await show(used);
  expect(at.textContent).toContain("Asked my sister first; it went well.");
  await act(async () => mine()!.click());
  expect(saved).toEqual([["", true, undefined]]);
  // The first time it is asked there is nothing to show.
  await show([]);
  expect(at.querySelector(".try-last")).toBeNull();
  expect(mine()).toBeDefined();
  await act(async () => root.unmount());
  at.remove();
});

test("the debrief asks what happened, then what he'll do next time; the answer is the next plan, the mole answers it there, and he goes on without waiting", async () => {
  const { askMole, Did, drafts, nexts, writeUse } = await import("../src/Forge");
  const calls: string[][] = [];
  let say!: (r: unknown) => void;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (calls.push(args), args.includes("--line") ? new Promise((r) => (say = r)) : {}) } });
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const t = { id: "debrief", status: "open", note: "Open with the ask", when: "I pitch" } as never;
  const draw = (t: never) => act(async () => root.render(<TooltipProvider><Did t={t} skip="Not yet" onward="Start review" onClose={() => void closed++} onSave={save} /></TooltipProvider>));
  const save = async (text: string, mine: boolean, next?: string) => {
    if (fails) return false;
    use = writeUse(t, text, mine, next);
    await use.run();
    if (!mine) askMole("debrief");
    return true;
  };
  let fails = true, closed = 0, use!: ReturnType<typeof writeUse>;
  const box = (n: number) => at.querySelectorAll("textarea")[n]!;
  const type = (n: number, text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(box(n), text);
    box(n).dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  const enter = (n: number) => act(async () => { box(n).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never); });
  try {
    await draw(t);
    await type(0, "They cut in before the number.");
    await enter(0);
    expect([document.activeElement === box(1), calls]).toEqual([true, []]); // the second question, not a save
    await type(1, "Say the number first");
    await enter(1);
    expect([box(0).value, box(1).value]).toEqual(["They cut in before the number.", "Say the number first"]); // a failed save keeps both
    fails = false;
    await enter(1);
    expect(calls).toEqual([["tried", "debrief", "--text=They cut in before the number.", "--next=Say the number first", "--if-plan=Open with the ask"], ["tried", "debrief", "--line"]]);
    expect(at.querySelector(".try-last")?.textContent).toBe("Next time Say the number first");
    expect(at.querySelector(".try-mole")?.getAttribute("aria-label")).toBe("The mole is thinking");
    expect(document.activeElement?.textContent).toBe("Start review"); // ready before he answers
    await act(async () => say({ line: { text: "Then stop, and let them answer." } }));
    expect(at.querySelector(".try-mole")?.textContent).toBe("Then stop, and let them answer.");
    expect(closed).toBe(0);
    // ⌘Z puts both answers back to change, also once the list has the new plan; ⇧⌘Z saves them again.
    await draw({ ...(t as object), note: "Say the number first" } as never);
    await act(async () => use.undo());
    expect([box(0).value, box(1).value, document.activeElement === box(0)]).toEqual(["They cut in before the number.", "Say the number first", true]);
    expect([drafts.get("debrief"), nexts.get("debrief")]).toEqual(["They cut in before the number.", "Say the number first"]);
    await act(async () => use.run());
    expect([at.querySelector(".try-last")?.textContent, nexts.get("debrief")]).toEqual(["Next time Say the number first", undefined]);
    // Changed after ⌘Z, the plan shown is the new one.
    await act(async () => use.undo());
    await type(1, "Say it twice");
    await act(async () => use.run()); // ⇧⌘Z of the old answers leaves the ones he is typing
    expect([box(1)?.value, nexts.get("debrief")]).toEqual(["Say it twice", "Say it twice"]);
    await enter(1);
    expect(at.querySelector(".try-last")?.textContent).toBe("Next time Say it twice");
    await act(async () => (document.activeElement as HTMLElement).click());
    expect(closed).toBe(1);
    // It's mine has no next plan: those words wait for "Try it again".
    await act(async () => use.undo());
    await act(async () => [...at.querySelectorAll("button")].find((b) => b.textContent === "Part of how I work")!.click());
    expect([closed, nexts.get("debrief"), drafts.get("debrief")]).toEqual([2, "Say it twice", undefined]);
  } finally {
    await act(async () => root.unmount());
    at.remove();
  }
});

test("a use written up on the iPhone gets the mole's line when its try is opened on the Mac, asked for once", async () => {
  const went = { ts: "2026-12-21", reflection: "I said 'so' about twenty times." };
  const e = await editor({ uses: [went] });
  try {
    expect(e.asked).toEqual([`${e.id} --line`]);
    expect(e.host.querySelector(".try-mole")?.textContent).toBe("Pick one word to swap in.");
    await e.open();
    expect(e.asked).toHaveLength(1);
    // The next use, synced in while Ore stays open, gets its own.
    e.synced({ uses: [{ ...went, line: { text: "Pick one word to swap in." } }, { ts: "2026-12-24", reflection: "Six times." }] });
    await e.open();
    expect(e.asked).toHaveLength(2);
  } finally { await e.close(); }
  for (const uses of [[{ ...went, line: { text: "Said already." } }], [{ ts: went.ts }]]) {
    const said = await editor({ uses });
    expect(said.asked).toEqual([]);
    await said.close();
  }
});

test("the moment of a use takes its skill's colour", async () => {
  const { showTryMoment, clearTryMoment, TryMoment } = await import("../src/TryMoment");
  const slot = document.createElement("div");
  const root = createRoot(slot);
  await act(async () => (showTryMoment({ id: "t", note: "Ask first", item: "book" } as never, "first", "blue"), root.render(<TryMoment />)));
  expect(slot.querySelector(".try-moment")?.getAttribute("data-color")).toBe("blue");
  await act(async () => (clearTryMoment("t"), root.unmount()));
});

test("a plan's moment says When away from its label, unless it opens with a time of its own", async () => {
  const { whenSaid } = await import("../src/Forge");
  expect(["he starts whining", "When I pitch", "on Tuesdays", "Ifeoma calls", " ", undefined].map(whenSaid)).toEqual(["When he starts whining", "When I pitch", "On Tuesdays", "When Ifeoma calls", undefined, undefined]);
});

test("Next time I'll keeps the When of a plan written in one line", async () => {
  const { cueOf, nextPlan } = await import("../src/Forge");
  const t = { note: "When he whines at the door, I'll ask for the lorry" } as never;
  expect(nextPlan(t, "crouch down first")).toBe("When he whines at the door, I'll crouch down first");
  expect(nextPlan(t, "I’ll crouch down first")).toBe("When he whines at the door, I'll crouch down first");
  expect(nextPlan(t, "When he is hungry, I'll feed him")).toBe("When he is hungry, I'll feed him");
  expect(nextPlan(t, "After dinner, I will call Sam")).toBe("After dinner, I will call Sam");
  expect(nextPlan({ note: "After dinner, I will call Sam" } as never, "text Sam")).toBe("After dinner, I will text Sam");
  expect(nextPlan(t, "crouch, and then I'll feed him")).toBe("When he whines at the door, I'll crouch, and then I'll feed him");
  expect(nextPlan(t, " ")).toBe("");
  // The end of a session asks by the same When.
  expect(cueOf(t)).toEqual({ when: "When he whines at the door", does: "ask for the lorry" });
  expect(cueOf({ note: "ask for the lorry", when: "he whines" } as never)).toEqual({ when: "When he whines", does: "ask for the lorry" });
  expect(cueOf({ note: "Ask for the lorry" } as never)).toEqual({ when: undefined, does: "Ask for the lorry" });
  // His moment can hold an I'll of its own.
  expect(nextPlan({ note: "When I think I'll be late, I'll text her" } as never, "ring her")).toBe("When I think I'll be late, I'll ring her");
  expect(nextPlan({ note: "When he whines I will ask for the lorry" } as never, "crouch")).toBe("When he whines I will crouch");
  expect(nextPlan({ note: "ask for the lorry", when: "he whines" } as never, "crouch")).toBe("crouch");
});

test("a next plan taken back and given again waits as a draft no longer, also where its When was filled in", async () => {
  const { amendUse, nextPlan, nexts } = await import("../src/Forge");
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => ({}) } });
  const t = { id: "again", status: "open", note: "When he whines, I'll ask", uses: [{ ts: "2026-12-30T10:00:00Z" }] } as never;
  const use = amendUse(t, "", false, nextPlan(t, "crouch"));
  await use.run();
  await use.undo();
  nexts.set("again", "crouch"); // what the open form puts back
  await use.run();
  expect(nexts.get("again")).toBeUndefined();
});

test("in Review, going on saves what he wrote about the use, once, and a save that fails keeps him and his words there", async () => {
  const { Did, drafts } = await import("../src/Forge");
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  const saved: unknown[][] = [];
  let closed = 0, ok = false;
  await act(async () => root.render(<TooltipProvider><Did keeps t={{ id: "go-on", status: "open", note: "Ask" } as never} skip="Start review" onward="Start review" onSave={async (...a) => (saved.push(a), ok)} onClose={() => void closed++} /></TooltipProvider>));
  const go = () => act(async () => [...at.querySelectorAll("button")].find((b) => b.textContent === "Start review")!.click());
  const box = at.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(box, "He stopped at once");
    box.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  await go();
  expect([saved, closed, drafts.get("go-on")]).toEqual([[["He stopped at once", false, undefined]], 0, "He stopped at once"]);
  ok = true;
  await go();
  expect([saved.length, closed, drafts.get("go-on")]).toEqual([2, 1, undefined]);
  await act(async () => root.unmount());
  at.remove();
});

test("in Review, going on still starts the review when a redo cleared the draft under words he sees", async () => {
  const { Did, drafts } = await import("../src/Forge");
  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  let closed = 0;
  drafts.set("redone", "The shoes got me out");
  await act(async () => root.render(<TooltipProvider><Did keeps t={{ id: "redone", status: "open", note: "Ask" } as never} skip="Start review" onward="Start review" onSave={async () => true} onClose={() => void closed++} /></TooltipProvider>));
  drafts.delete("redone");
  await act(async () => [...at.querySelectorAll("button")].find((b) => b.textContent === "Start review")!.click());
  expect(closed).toBe(1);
  await act(async () => root.unmount());
  at.remove();
});

// Ten minutes shares the active try, the asked-today record and the window's Undo history with Review.
async function guided() {
  const { useSkillRecall } = await import("../src/skill/recall-run");
  const id = crypto.randomUUID();
  const plan: { id: string; uses?: { ts: string }[] } & Record<string, unknown> = { id, item: "book", note: "Ask first", status: "open", active: true, point: true };
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "tries") return { tries: [{ ...plan }], warning: null };
    if (args[0] === "settings") return { review: { ask_plans: true } };
    if (args[0] === "tried") return plan;
    return [];
  } } });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let recall!: ReturnType<typeof useSkillRecall>, history!: ReturnType<typeof useToast>;
  function Page() {
    history = useToast();
    const tries = useTries(id, history.notify);
    recall = useSkillRecall({
      skill: { id, name: "Learning" } as Skill, notes: { text: "Note" } as never,
      parts: ["Retrieval", "Counterexamples"].map(heading => ({ heading, depth: 2, lines: ["A line"] })),
      tries, blocked: false, notify: history.notify, host: { current: host }, toPart() {}, tenButton: () => null,
      onOpenSource() {}, onPassage() {}, onRehearse() {},
    });
    return <TooltipProvider>{recall.view}</TooltipProvider>;
  }
  let visit = 0;
  /** Leaves the skill page and comes back to it. */
  const reopen = () => act(async () => root.render(<Page key={++visit} />));
  await reopen();
  await act(async () => recall.onTen!());
  return { id, host, plan, reopen, get recall() { return recall; }, get history() { return history; },
    click: (selector: string) => act(async () => host.querySelector<HTMLButtonElement>(selector)!.click()),
    close: () => act(async () => { root.unmount(); host.remove(); }) };
}

test("Ten minutes drops a pending try when Review asks it during recall", async () => {
  const { markAsked } = await import("../src/try-asked");
  const g = await guided();
  try {
    expect(g.host.textContent).toContain("Your try");
    await act(async () => markAsked(g.id));
    expect(g.host.textContent).not.toContain("Your try");
    expect(g.host.querySelectorAll(".ten-seg")).toHaveLength(3);
    await g.click('[aria-label="Skip to Recap"]');
    expect(g.host.textContent).toContain("Ten minutes done");
  } finally { await g.close(); }
});

test("Ten minutes keeps Your try to come back to once it was opened in this run, until it is written up", async () => {
  const g = await guided();
  try {
    await g.click('[aria-label="Skip to Your try"]');
    await g.click('[aria-label="Skip to Recap"]');
    expect(g.host.querySelectorAll(".ten-seg")).toHaveLength(4);
    await g.click('[aria-label="Back to Your try"]');
    expect(g.host.textContent).toContain("Did it come up?");
    await g.click('[aria-label="Skip to Recap"]');
    await g.reopen();
    expect(g.host.querySelector('[aria-label="Back to Your try"]')).toBeTruthy();
    // Written up: going back would ask, and could count, the same use twice.
    g.plan.uses = [{ ts: new Date().toISOString() }];
    await g.reopen();
    expect(g.host.querySelectorAll(".ten-seg")).toHaveLength(3);
  } finally { await g.close(); }
});

test("choosing a note section replaces Ten minutes even while its page stays mounted", async () => {
  const g = await guided();
  try {
    expect(g.host.textContent).toContain("Retrieval");
    await act(async () => g.recall.start(1));
    expect(g.host.textContent).toContain("Counterexamples");
    expect(g.host.querySelector(".ten-strip")).toBeNull();
    await act(async () => g.recall.close());
    expect(g.recall.view).toBeNull();
  } finally { await g.close(); }
});

test("the recap follows Undo and Redo of its own use, even without a reflection", async () => {
  const g = await guided();
  try {
    await g.click('[aria-label="Skip to Your try"]');
    await g.click(".try-did-actions button");
    const recap = () => g.host.querySelector(".recap-did")?.textContent;
    expect(recap()).toContain("Logged a use");
    await act(async () => g.history.undo());
    expect(recap()).not.toContain("Logged a use");
    await act(async () => g.history.redo());
    expect(recap()).toContain("Logged a use");
    await act(async () => g.recall.onTen!());
    await g.click('[aria-label="Skip to Recap"]');
    await act(async () => g.history.undo());
    await act(async () => g.history.redo());
    expect(recap()).not.toContain("Logged a use");
  } finally { await g.close(); }
});

async function checkIn(uses: { ts: string; reflection?: string }[], save = Promise.resolve()) {
  const previousEvent = g.CustomEvent;
  g.CustomEvent = w.CustomEvent; // Radix dispatches its focus events on this window.
  const { ReviewCheckIn } = await import("../src/ReviewCheckIn");
  const { TryMoment, clearTryMoment } = await import("../src/TryMoment");
  const plan = { id: crypto.randomUUID(), note: "Pause before answering", point: true, ts: "2020-01-01", status: "open", uses };
  localStorage.removeItem("ore.try-checkin");
  let writes = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "settings") return { review: { ask_plans: true } };
    if (args[0] === "tries") return [plan];
    if (args[0] === "tried") {
      await save;
      writes++;
      plan.uses.push({ ts: new Date().toISOString() });
      return plan;
    }
    return [];
  } } });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function Page() {
    const { notify } = useToast();
    return <TooltipProvider><ReviewCheckIn pick={null} skills={[]} notify={notify} onClose={() => {}}>First exercise</ReviewCheckIn><TryMoment /></TooltipProvider>;
  }
  await act(async () => root.render(<Page />));
  return { host, get writes() { return writes; },
    click: (label: string) => act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click()),
    close: () => act(async () => { root.unmount(); clearTryMoment(plan.id); host.remove(); g.CustomEvent = previousEvent; }) };
}

test("Review shows the last nonblank reflection once before Yes and once while reflecting", async () => {
  const q = await checkIn([{ ts: "2020-02-01", reflection: "They had time to think." }, { ts: "2020-03-01", reflection: "  " }]);
  try {
    const prior = () => [...q.host.querySelectorAll(".try-last")].map(p => p.textContent);
    expect(q.host.textContent).toContain("Did it come up?");
    expect(prior()).toEqual(["Last time They had time to think."]);
    expect(q.writes).toBe(0);
    await q.click("Yes, I used it");
    expect(q.writes).toBe(1);
    expect(prior()).toEqual(["Last time They had time to think."]);
  } finally { await q.close(); }
});

test("a first use saved after leaving the check-in stays saved without a gem over the exercise", async () => {
  const held = Promise.withResolvers<void>();
  const q = await checkIn([], held.promise);
  try {
    expect(q.host.querySelector(".try-last")).toBeNull();
    await q.click("Yes, I used it");
    await q.click("Not yet");
    expect(q.host.textContent).toBe("First exercise");
    await act(async () => held.resolve());
    expect(q.writes).toBe(1);
    expect(q.host.querySelector(".try-moment")?.textContent).toBeUndefined();
  } finally { await q.close(); }
});

test("a first use saved on the check-in earns its gem until Start review", async () => {
  const q = await checkIn([]);
  try {
    await q.click("Yes, I used it");
    expect(q.host.querySelector(".try-moment")?.textContent).toContain("Your first real use");
    await q.click("Start review");
    expect(q.host.textContent).toBe("First exercise");
  } finally { await q.close(); }
});

test("a plan line under another of the same try (a session's end over the skill page) still saves once that one is gone", async () => {
  const { PlanField, planSettled } = await import("../src/Forge");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const saved: string[] = [];
  const line = (k: string) => <PlanField key={k} label="When" hint="" value="" draftKey="two when" onSave={async (v) => (saved.push(v), true)} />;
  const show = (...on: string[]) => act(async () => root.render(<>{on.map(line)}</>));
  try {
    await show("under");
    await show("under", "over");
    await show("under");
    const box = host.querySelector("textarea")!;
    await act(async () => {
      box.focus();
      Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(box, "I sit down");
      box.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
    });
    await act(async () => void (await planSettled({ id: "two", rev: 1 } as never)));
    expect(saved).toEqual(["I sit down"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
