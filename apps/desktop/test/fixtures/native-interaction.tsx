import { mock, spyOn } from "bun:test";
import { strict as assert } from "node:assert";
import { Window } from "happy-dom";
import { act, useRef } from "react";
import type { QuestionList } from "../../src/ore";
import { quiet } from "./stub";

const w = new Window({ width: 390, height: 844 });
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Node", "Element", "Range", "NodeFilter", "MutationObserver", "ResizeObserver", "getComputedStyle", "navigator", "CustomEvent", "requestAnimationFrame", "cancelAnimationFrame", "dispatchEvent", "addEventListener", "removeEventListener"]) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v;
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: process.argv[2] !== "overlap" }) });
const { createRoot } = await import("react-dom/client");
const { MoreButton } = await import("../../src/Menu");
const host = document.body.appendChild(document.createElement("div"));
const root = createRoot(host);

function touchAt(el: HTMLElement, type: string, ...touches: [number, number][]) {
  const event = Object.assign(new w.Event(type, { bubbles: true, cancelable: true }), {
    touches: touches.map(([clientX, clientY]) => ({ clientX, clientY })),
  });
  act(() => { el.dispatchEvent(event as unknown as Event); });
}

async function actionSheet() {
  await act(async () => root.render(<MoreButton label="Filter" actions={[
    { id: "all", label: "All", run() {} },
    { id: "kind", label: "Kind", run() {}, sub: [{ id: "pdf", label: "PDF", checked: false, run() {} }] },
  ]} />));
  const trigger = host.querySelector("button")!;
  await act(async () => trigger.click());
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!;
  await new Promise<void>(done => requestAnimationFrame(() => done()));
  const kind = () => [...sheet.querySelectorAll("button")].find(b => b.textContent === "Kind")!;
  const escape = () => act(() => { document.activeElement!.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event); });
  kind().focus();
  act(() => kind().click());
  assert.ok(document.activeElement === kind(), "entering a submenu focuses its Back button");
  assert.equal(sheet.getAttribute("aria-label"), "Kind");
  assert.equal(kind().getAttribute("aria-label"), "Back to Filter");
  escape();
  assert.ok(document.activeElement === kind(), "Escape returns to the row that opened this step");
  Object.defineProperty(sheet, "offsetHeight", { value: 300 });
  let x = 150;
  const touch = (type: string, ...ys: number[]) => touchAt(sheet, type, ...ys.map((y): [number, number] => [x, y]));
  touch("touchstart", 600);
  x = 360;
  touch("touchmove", 620);
  touch("touchmove", 700);
  touch("touchend");
  assert.ok(sheet.isConnected, "a sideways swipe that drifts down must not dismiss the sheet");
  touch("touchstart", 600);
  touch("touchmove", 560);
  touch("touchmove", 700);
  touch("touchend");
  assert.ok(sheet.isConnected, "a list keeps its scroll even when the user reverses direction");
  for (const interrupt of ["cancel", "second", "reverse"]) {
    touch("touchstart", 600);
    touch("touchmove", 710);
    assert.ok(sheet.style.transform, "sheet follows the finger");
    if (interrupt === "second") touch("touchstart", 710, 720);
    if (interrupt === "reverse") touch("touchmove", 602);
    touch(interrupt === "cancel" ? "touchcancel" : "touchend");
    assert.ok(sheet.isConnected, interrupt + " closed the sheet");
    assert.equal(sheet.style.transform, "", interrupt + " stranded the sheet below its starting point");
  }
  touch("touchstart", 600);
  touch("touchmove", 710);
  touch("touchend");
  assert.ok(!sheet.isConnected, "a deliberate swipe still closes the sheet");
  assert.ok(document.activeElement === trigger, "dismissing a sheet opened from the page gives its trigger focus");
}

async function sections() {
  const { ReadingSections } = await import("../../src/Outline");
  const doc = document.createElement("div");
  doc.innerHTML = Array.from({ length: 30 }, (_, i) => `<h2>Part ${i}</h2>`).join("");
  await act(async () => root.render(<ReadingSections scroll={{ current: doc }} ready doc={doc} />));
  await act(async () => host.querySelector("button")!.click());
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const list = sheet.querySelector<HTMLElement>(".pick-list")!;
  Object.defineProperty(sheet, "offsetHeight", { value: 380 });
  Object.defineProperties(list, { offsetHeight: { value: 320 }, clientHeight: { value: 320 }, scrollHeight: { value: 1320 } });
  for (const ending of ["touchcancel", "touchend"]) {
    touchAt(list, "touchstart", [150, 650]);
    touchAt(list, "touchmove", [150, 450]);
    assert.equal(list.style.maxHeight, "520px");
    touchAt(list, ending);
    assert.equal(list.style.overflowY, "");
    if (ending === "touchcancel") assert.equal(list.style.maxHeight, "");
  }
  const expanded = list.style.maxHeight;
  assert.ok(expanded);
  list.scrollTop = 150;
  touchAt(list, "touchstart", [150, 400]);
  touchAt(list, "touchmove", [150, 660]);
  touchAt(list, "touchend");
  assert.ok(sheet.isConnected && list.style.maxHeight === expanded, "pulling a scrolled list leaves the sheet alone");
}

async function pullSearch() {
  const { usePullToSearch } = await import("../../src/phone/pull-search");
  let opens = 0;
  function List() {
    const main = useRef<HTMLDivElement>(null), cue = useRef<HTMLDivElement>(null);
    usePullToSearch(main, cue, () => opens++);
    return <div ref={main}><div ref={cue} /></div>;
  }
  await act(async () => root.render(<List />));
  const main = host.querySelector("div")!;
  for (const mode of ["move", "release", "background", "normal"]) {
    touchAt(main, "touchstart", [50, 20]);
    touchAt(main, "touchmove", [50, 130]);
    if (mode === "move") touchAt(main, "touchmove", [50, 145], [40, 40]);
    if (mode === "background") document.dispatchEvent(new w.Event("visibilitychange") as unknown as Event);
    if (mode === "release") touchAt(main, "touchend", [40, 40]);
    else touchAt(main, "touchend");
    assert.equal(opens, mode === "normal" ? 1 : 0, mode);
    assert.equal(main.querySelector("div")!.style.getPropertyValue("--pull"), "0");
  }
}

async function deferredSwipe() {
  const { Lite } = await import("../../src/Lite");
  const { WithMenu } = await import("../../src/Menu");
  const { useRowSwipe } = await import("../../src/phone/row-swipe");
  const actions: string[] = [];
  function Row() {
    const ref = useRef<HTMLButtonElement>(null);
    useRowSwipe(ref, { on: () => true, act: side => actions.push(side) });
    return <WithMenu actions={() => []}><li><button ref={ref}>Reading</button></li></WithMenu>;
  }
  for (const lite of [true, false]) {
    await act(async () => root.render(<Lite.Provider value={lite}><ul><Row /></ul></Lite.Provider>));
    assert.equal(host.querySelector("li")!.hasAttribute("data-menu-row"), !lite);
  }
  const button = host.querySelector("button")!;
  Object.defineProperty(button, "offsetWidth", { value: 360 });
  touchAt(button, "touchstart", [300, 60]);
  touchAt(button, "touchmove", [60, 60]);
  touchAt(button, "touchend");
  assert.deepEqual(actions, ["left"]);
}

async function rowSwipe() {
  const { useRowSwipe } = await import("../../src/phone/row-swipe");
  const picked: string[] = [], ticks: string[] = [];
  let marked!: () => void;
  const twice = new Promise<void>(resolve => { marked = resolve; });
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (cmd: string, args: { style: string }) => {
    ticks.push(cmd + ":" + args.style);
    if (ticks.length === 2) marked();
  } } });
  function Row() {
    const ref = useRef<HTMLButtonElement>(null);
    const { side } = useRowSwipe(ref, { on: () => true, act: side => picked.push(side) });
    return <button ref={ref}>{side ?? "Source"}</button>;
  }
  await act(async () => root.render(<Row />));
  const row = host.querySelector("button")!;
  Object.defineProperty(row, "offsetWidth", { value: 360 });
  const touch = (type: string, x?: number) => x === undefined ? touchAt(row, type) : touchAt(row, type, [x, 80]);
  touch("touchstart", 300);
  touch("touchmove", 260);
  touch("touchcancel");
  if (process.argv[2] === "overlap") {
    // Grab it again during spring back, then again after committing the swipe.
    for (const from of [300, 60]) {
      touch("touchstart", from);
      touch("touchmove", 120);
      const dragged = row.style.transform;
      await act(async () => { await Bun.sleep(230); });
      assert.ok(dragged && row.style.transform === dragged, "the old transition cleared the new drag");
      assert.equal(row.textContent, from === 300 ? "left" : "right");
      touch(from === 300 ? "touchend" : "touchcancel");
    }
    assert.deepEqual(picked, ["left"], "the first completed swipe still acted once");
    return;
  }
  assert.equal(row.textContent, "Source", "a cancelled drag resets at once");
  touch("touchstart", 300);
  touch("touchmove", 140);
  touch("touchmove", 100);
  touch("touchmove", 230); // Retreat inside the mark before crossing it again.
  touch("touchmove", 120);
  touch("touchmove", 70);
  assert.equal(row.textContent, "left");
  touch("touchend");
  assert.deepEqual(picked, ["left"]);
  assert.equal(row.style.transform, "");
  await twice;
  assert.deepEqual(ticks, ["plugin:haptics|impact_feedback:light", "plugin:haptics|impact_feedback:light"]);
}

async function localRetry(mode: string) {
  const fs = await import("../../src/phone/fs");
  let reads = 0, interrupted = false;
  let pause: Promise<void> | undefined;
  const path = mode === "feed" ? "feeds.yaml" : "items/2026/one/" + (mode === "questions" ? "annotations.mac.jsonl" : "notes.md");
  await fs.mountDisk("/lib", "/folder", async <T,>(cmd: string) => {
    if (cmd === "library_scan") {
      if (pause) await pause;
      if (interrupted) throw new Error("Unlock your iPhone.");
      return { files: [[path, 1, "same"]], waiting: [] } as T;
    }
    if (cmd === "library_read") return [++reads <= 3 ? null : "Available again"] as T;
    throw new Error(cmd);
  }, { local: true, syncing: false });
  for (let n = 0; n < 3; n++) await fs.rescan();
  assert.equal(reads, 3);
  mock.module("../../src/phone/core", () => ({
    rereadLocal: () => fs.rescan({ retryFailed: true }),
    run: async (args: string[]) => {
      if (mode !== "feed") {
        if (args[0] === "notes") return { text: "", dir: "/lib/skills/ai" };
        if (args[0] === "tries") return { tries: [], warning: null };
        if (args[0] !== "questions") return [];
        assert.ok(args.includes("--with-status"));
        const exact = args.includes("--skill=ai") ? fs.readFileSync("/lib/" + path, "utf8") : "Other skill";
        return {
          questions: [{
            id: "one", rev: 1, item: "source", item_title: "Source", ts: "2026-12-16T10:00:00Z",
            typed: true, intent: "question", exact, prefix: "", suffix: "", start: 0, end: exact.length,
            status: "open", answers: [], matches: [],
          }],
          warning: null,
        } satisfies QuestionList;
      }
      assert.deepEqual(args, args.includes("--cached") ? ["feed", "--cached"] : ["feed"]);
      const title = fs.readFileSync("/lib/feeds.yaml", "utf8");
      return { feeds: [{ url: "example", title: "News", skills: [] }], posts: [{ title, url: "post", feed: "example", feed_title: "News", read: false }] };
    },
  }));
  const skillPage = async (id: string) => {
    const { SkillPage } = await import("../../src/SkillPage");
    const { HintProvider } = await import("../../src/Hint");
    const noop = () => {};
    await act(async () => root.render(<HintProvider><SkillPage skill={{ id, name: id, priority: "P1" }}
      search={{ value: "", set: noop, keys: noop }} targets={[]} blocked={false} phone={{ bar: null }}
      onOpen={noop} onQuestion={noop} onReview={noop} onOpenSource={noop} onAdded={noop} onAddSource={noop}
      shelf={{ toread: [], finished: 0, archived: 0 }} onSkillChanged={noop} importance={[]} onBringBack={noop} notify={() => assert.fail()} onFound={noop} sub={null} onSub={noop}>
      Sources
    </SkillPage></HintProvider>));
    // On the iPhone the questions are a sheet from their name on the overview; it opens on the body.
    const open = host.querySelector<HTMLButtonElement>('.sh-name[data-to="Questions"]');
    if (open && !document.querySelector(".phone-sheet")) await act(async () => open.click());
  };
  if (mode === "feed") {
    const { PhoneFeed } = await import("../../src/phone/Feed");
    await act(async () => root.render(<PhoneFeed skills={[]} tick={0} notify={() => assert.fail()} onOpen={async () => {}} onFollow={() => assert.fail()} refresh={{ current: null }} />));
  } else await skillPage("ai");
  const again = () => document.body.querySelector<HTMLButtonElement>('[role="alert"] button')!;
  assert.equal(again().textContent, "Try again");
  interrupted = true;
  await act(async () => again().click());
  assert.match(document.body.textContent!, /Unlock your iPhone/);
  if (mode === "questions-note") {
    let release!: () => void;
    pause = new Promise<void>(done => { release = done; });
    await act(async () => again().click());
    await act(async () => { await Bun.sleep(350); });
    assert.match(document.body.querySelector('[data-tone="question"] [role="status"]')!.textContent!, /Loading questions/);
    await skillPage("other");
    await act(async () => release());
    assert.match(document.body.textContent!, /Other skill/);
    assert.equal(again(), null);
    await skillPage("ai");
  }
  interrupted = false;
  await act(async () => { again().click(); again().click(); });
  assert.match(document.body.textContent!, /Available again/);
  assert.equal(again(), null);
  assert.equal(reads, 4);
}

async function searchResults(early: boolean) {
  const react = await import("react");
  const { Profiler } = react;
  const { Palette } = await import("../../src/Palette");
  const hits = Array.from({ length: 189 }, (_, n) => ({ kind: "item", ref: String(n), title: `Report ${n}`, snippet: "Choosing [durability]" }));
  let answered!: () => void;
  const searched = new Promise<void>((resolve) => { answered = resolve; });
  mock.module("../../src/phone/core", () => ({ run: async () => { answered(); return hits; } }));
  Object.assign(globalThis, { Event: w.Event, KeyboardEvent: w.KeyboardEvent, CSS: w.CSS, localStorage: w.localStorage });
  const rows = () => host.querySelectorAll('[role="option"][data-value^="text "]');
  const none = () => {};
  const opened: string[] = [];
  // Hold LongList's background draw so End has to reach the last option from the first batch.
  const deferred = early ? spyOn(react, "startTransition").mockImplementation(() => {}) : undefined;
  let first = 0;
  const count = () => { if (!first) first = rows().length; };
  await act(async () => root.render(
    <Profiler id="search" onRender={count}>
      <Palette actions={[]} recent={[]} items={[]} retrySources={async () => {}} skills={[]} skill={null}
        onSkill={none} onSkillNote={none} onOpen={(id) => opened.push(id)} onCreated={none} onClose={none} />
    </Profiler>
  ));
  const field = host.querySelector<HTMLInputElement>("[cmdk-input]")!;
  const press = (key: string) => act(async () => {
    field.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }) as unknown as Event);
  });
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, "durability");
    field.dispatchEvent(new w.InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }) as unknown as Event);
  });
  await act(async () => { await searched; });
  assert.ok(first > 0 && first < hits.length, `first paint waited for ${first} rows`);
  if (deferred) {
    assert.equal(rows().length, first);
    deferred.mockRestore();
  } else assert.equal(rows().length, hits.length, "every option is available without scrolling");
  await press("End");
  assert.equal(rows().length, hits.length);
  assert.equal(rows()[hits.length - 1]!.getAttribute("aria-selected"), "true");
  if (!early) await press("ArrowUp");
  await press("Enter");
  assert.deepEqual(opened, [hits.at(early ? -1 : -2)!.ref]);
}

async function searchBack() {
  const { Palette } = await import("../../src/Palette");
  const { jest } = await import("bun:test");
  Object.assign(globalThis, { Event: w.Event, KeyboardEvent: w.KeyboardEvent, CSS: w.CSS, localStorage: w.localStorage });
  const items = ["old", "new"].map((id, i) => ({
    id, title: id, type: "article", skills: [], captured_at: `2026-01-0${i + 1}`,
  } as unknown as import("../../src/ore").Item));
  const left = { current: { q: "copper", unfolded: new Set(["old"]) } };
  const calls: [string[], string][] = [];
  const hit = { kind: "item", item: "old", ref: "old", title: "old", snippet: "A [copper] pot." };
  mock.module("../../src/phone/core", () => ({ run: async (args: string[], input: string) => {
    calls.push([args, input]);
    return args.includes("--only=old")
      ? [hit, { ...hit, kind: "notes", snippet: "A [copper] rim." }]
      : [{ ...hit, matches: 2 }, { ...hit, item: "new", ref: "new" }];
  } }));
  const none = () => {};
  jest.useFakeTimers();
  try {
    await act(async () => root.render(<Palette actions={[]} recent={[]} items={items} retrySources={async () => {}} skills={[]} skill={null}
      onSkill={none} onSkillNote={none} onOpen={none} onCreated={none} onClose={none} left={left} />));
    await act(async () => void jest.advanceTimersByTime(200));
    assert.ok(calls[0]?.[0].includes("--fold"), "Search must group before its limit");
    assert.equal(calls[0]?.[1], "new\nold");
    assert.equal(calls.length, 2);
    assert.equal(host.querySelectorAll(".palette-hit").length, 3);
    assert.match(host.querySelector(".under")!.textContent!, /rim/);
  } finally {
    jest.useRealTimers();
  }
}

async function readingSearch() {
  Object.assign(globalThis, { Event: w.Event, CSS: w.CSS, localStorage: w.localStorage, matchMedia: w.matchMedia.bind(w), innerWidth: 390, innerHeight: 844 });
  const item = { id: "z", title: "Field guide", type: "article", skills: ["botany"], status: "done", captured_at: "2026-01-01" };
  const items = [item, { ...item, id: "a", title: "Mistletoe" }, { ...item, id: "b", skills: ["other"] }];
  const calls: [string[], string][] = [];
  let late!: () => void;
  mock.module("../../src/phone/core", () => ({
    shareOpen: async () => null, shareSkills: () => {}, fill: async () => {},
    run: async (args: string[], input: string) => {
      if (args[0] === "ls") return { items, unavailable: [] };
      if (args[0] === "skills") return [{ id: "botany", name: "Botany", priority: "P1" }];
      if (args[0] !== "search") return [];
      calls.push([args, input]);
      const q = args[1]!.slice(8);
      if (q === "broken") throw new Error("Index unavailable");
      if (q === "slow") await new Promise<void>(done => { late = done; });
      if (q === "absent") return [];
      return [{ kind: q === "thrush" ? "annotation" : q === "parasites" ? "notes" : "item", item: "z", ref: "mark", snippet: `A [${q}] passage` }];
    },
  }));
  let search!: (q: string) => void;
  mock.module("../../src/SkillPage", () => ({ SkillPage: (p: { search: { set: typeof search }; children: React.ReactNode }) => {
    search = p.search.set;
    return p.children;
  } }));
  mock.module("../../src/Reader", () => ({ Reader: ({ jumpTo }: { jumpTo: string }) => <output>{jumpTo}</output> }));
  const { PhoneApp, PLACE } = await import("../../src/phone/PhoneApp");
  const { HintProvider } = await import("../../src/Hint");
  localStorage.setItem(PLACE, JSON.stringify({ tab: "skills", skill: "botany" }));
  await act(async () => root.render(<HintProvider><PhoneApp /></HintProvider>));
  const sheet = () => host.querySelector(".phone-skill .phone-sources")!;
  const ask = async (q: string) => {
    await act(async () => search(q));
    await act(async () => { await Bun.sleep(180); });
  };
  await ask("mistletoe");
  assert.deepEqual([...sheet().querySelectorAll(".phone-title > span")].map(s => s.textContent), ["Mistletoe", "Field guide"]);
  assert.deepEqual(calls[0], [["search", "--query=mistletoe", "--sources", "--within"], "z"]);
  await ask("slow");
  assert.doesNotMatch(sheet().textContent!, /No sources match/);
  await ask("thrush");
  await act(async () => late());
  assert.match(sheet().textContent!, /A thrush passage/);
  await ask("broken");
  assert.match(sheet().querySelector('[role="alert"]')!.textContent!, /Index unavailable/);
  assert.doesNotMatch(sheet().textContent!, /No sources match/);
  await ask("absent");
  assert.match(sheet().textContent!, /No sources match/);
  await ask("parasites");
  await act(async () => sheet().querySelector<HTMLButtonElement>("li button")!.click());
  assert.equal(host.querySelector("output")?.textContent, "note:parasites");
}

async function noteFind() {
  Object.assign(globalThis, {
    Event: w.Event, CSS: w.CSS, localStorage: w.localStorage, matchMedia: w.matchMedia.bind(w),
    innerWidth: 390, innerHeight: 844, getSelection: w.getSelection.bind(w), Text: w.Text,
    Highlight: class extends Set { constructor(...ranges: Range[]) { super(ranges); } },
  });
  Object.assign(CSS, { highlights: new Map() });
  const doc = { id: "a", title: "Metals", type: "article", skills: [], status: "reading", captured_at: "2026-01-01", body: "Copper is malleable." };
  mock.module("../../src/phone/core", () => ({ run: async ([cmd]: string[]) => cmd === "show" ? doc : cmd === "notes" ? { text: "", dir: "/lib" } : [] }));
  const notes = await import("../../src/Notes");
  mock.module("../../src/Notes", () => ({ ...notes, SourceNoteBody: () => <p>Copper or zinc? Copper.</p> }));
  const { Reader } = await import("../../src/Reader");
  const { HintProvider } = await import("../../src/Hint");
  const none = () => {};
  let leave!: () => void;
  const { useState } = await import("react");
  function Source({ jump }: { jump: string }) {
    const [noting, setNoting] = useState(false);
    leave = () => setNoting(false);
    return <HintProvider><Reader id="a" skills={[]} jumpTo={jump} finishing={false} setFinishing={none}
      notesOpen={noting} sideTab="note" onShowSide={() => setNoting(true)} onCloseSide={leave} onToggleSide={none}
      renameSource={0} actionsRef={{ current: [] }} onArchive={none} onOpenLesson={none}
      blocked={false} targets={[]} onOpenLink={none} onBack={none} onChanged={none} onSkillsChanged={none} onDone={none}
      notify={quiet} /></HintProvider>;
  }
  const draw = (q: string) => act(async () => root.render(<Source jump={`note:${q}`} />));
  const click = (name: string) => act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click());
  await draw("copper");
  assert.equal(host.querySelector(".find-count")?.textContent, "1/2");
  assert.ok(host.querySelector(".mynotes:not([inert]) .find-bar"), "Find must be in the active note");
  assert.equal(host.querySelectorAll(".find-bar").length, 1);
  await click("Next match");
  assert.equal(host.querySelector(".find-count")?.textContent, "2/2");
  await click("Close find");
  assert.ok(document.activeElement === host.querySelector(".mynotes-text"));
  await draw("zinc");
  assert.equal(host.querySelector(".find-count")?.textContent, "1/1");
  await act(async () => leave());
  assert.equal(host.querySelector(".find-bar"), null);
  // The text wasn't ready before Back. Let the next frame find it in the now hidden note.
  await draw("silver");
  await act(async () => leave());
  host.querySelector(".mynotes-text p")!.textContent = "Silver";
  await act(async () => new Promise<void>(done => requestAnimationFrame(() => done())));
  assert.equal(host.querySelector(".find-bar"), null);
  await click("Find in source");
  assert.equal(host.querySelector<HTMLInputElement>(".reader-pane .find-bar input")!.value, "");
}

async function tab() {
  const { Trap } = await import("../../src/Trap");
  await act(async () => root.render(
    <Trap>
      <div tabIndex={-1} role="dialog">
        <button tabIndex={-1}>Other tab</button>
        <button>Current tab</button>
        <button>Save</button>
        <div inert><button>Offscreen</button></div>
      </div>
    </Trap>
  ));
  const buttons = host.querySelectorAll("button");
  // Happy DOM has no layout. A roving tab and inert content both still have bounds.
  for (const button of buttons) Object.defineProperty(button, "getClientRects", { value: () => [button.getBoundingClientRect()] });
  for (const back of [false, true]) {
    const from = buttons[back ? 1 : 2]!;
    from.focus();
    from.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Tab", altKey: true, shiftKey: back, bubbles: true }) as unknown as Event);
    from.blur(); // WebKit stepped off the panel.
    await new Promise<void>(done => setTimeout(done));
    assert.equal(document.activeElement?.textContent, back ? "Save" : "Current tab");
  }
}

try {
  if (["feed", "questions", "questions-note"].includes(process.argv[2]!)) await localRetry(process.argv[2]!);
  else if (process.argv[2] === "pull") await pullSearch();
  else if (process.argv[2] === "deferred") await deferredSwipe();
  else if (process.argv[2] === "search-results") {
    await searchResults(false);
    await act(async () => root.render(null));
    await searchResults(true);
  }
  else if (process.argv[2] === "search-back") await searchBack();
  else if (process.argv[2] === "reading-search") await readingSearch();
  else if (process.argv[2] === "note-find") await noteFind();
  else if (process.argv[2] === "tab") await tab();
  else if (process.argv[2] === "sections") await sections();
  else if (process.argv[2] === "row" || process.argv[2] === "overlap") await rowSwipe();
  else await actionSheet();
} finally {
  await act(async () => root.unmount());
  await w.happyDOM.abort();
}
