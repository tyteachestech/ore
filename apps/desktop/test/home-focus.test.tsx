import { renderToStaticMarkup } from "react-dom/server";
import { Check } from "../src/icons";
import { expect, test } from "bun:test";
import { withRoot } from "./fixtures/root";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { act, useState } from "react";
import { dropAhead } from "../src/ahead";
import { comingBackHome, Home } from "../src/Home";
import { rememberToday, ReviewPick } from "../src/ReviewPick";
import { questionToSettle } from "../src/home-path";
import { ore } from "../src/ore";
import type { Item, Question, Skill, Today } from "../src/ore";

const caughtUp = () => ({
  goal_minutes: 10, goal_ms: 600_000, active_ms: 0, counts: true, due: 0, skills: [], week: [], unreadable: [],
} as unknown as Today);

// Before any test that reads his questions and plans: here they never arrive.
test("a new library shows no ticked review step while his questions and plans are still being read", () => withRoot(async (w, slot, root) => {
  rememberToday({ ...caughtUp(), exercises: 0 } as Today);
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (args[0] === "today" ? { ...caughtUp(), exercises: 0 } : new Promise(() => {})) } });
  const item = { id: "first", title: "Story spine", status: "inbox", type: "article", words: 300, skills: [] } as unknown as Item;
  await act(async () => root.render(<TooltipProvider><Home notify={(() => {}) as never} items={[item]} skills={[]} reload={0} onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} /></TooltipProvider>));
  expect(slot.querySelector("[data-step='review']")).toBeNull();
}));

// First in the file: a later one starts from the questions the last one read.
test("this morning's path outlives a launch where the sources land last, and questions that can't be read leave the reading", () => withRoot(async (w, slot, root) => {
  const item = { id: "source", title: "Story spine", status: "reading", type: "article", words: 300, skills: [] } as unknown as Item;
  const today = caughtUp();
  rememberToday(today);
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "questions" || args[0] === "tries") throw new Error("can't be read");
    return today;
  } } });
  const render = (items: Item[], ready: boolean) => act(async () => root.render(<TooltipProvider>
    <Home notify={(() => {}) as never} items={items} itemsReady={ready} skills={[]} reload={0} onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} />
  </TooltipProvider>));
  await render([item], true);
  expect(slot.querySelector(".home-read .home-title")?.textContent).toBe(item.title);
  const kept = localStorage.getItem("ore.path");
  expect(JSON.parse(kept!).read).toBe(item.id);
  await act(async () => root.render(null));
  await render([], false);
  expect(localStorage.getItem("ore.path")).toBe(kept);
}));

test("Home returns focus to a clicked source and falls back after skills load", () => withRoot(async (w, slot, root) => {
  const item = { id: "source", title: "Retrieval practice", status: "reading", type: "article", words: 300, skills: [] } as unknown as Item;
  let today = {
    goal_minutes: 10, goal_ms: 600_000, active_ms: 0, counts: true, due: 1,
    skills: [{ skill: "missing", due: 1 }], week: [], unreadable: [],
  } as unknown as Today;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => today } });
  function Screen({ skillsLoading }: { skillsLoading: boolean }) {
    const [open, setOpen] = useState(false);
    return open ? <button onClick={() => { comingBackHome(); setOpen(false); }}>Back</button> : (
      <Home notify={(() => {}) as never} items={[item]} skills={[]} skillsLoading={skillsLoading} reload={0}
        onReview={() => {}} onOpenSource={() => setOpen(true)} onOpenSkill={() => {}} />
    );
  }
  const render = (skillsLoading: boolean) => act(async () => root.render(<TooltipProvider><Screen skillsLoading={skillsLoading} /></TooltipProvider>));
  rememberToday(today);
  await render(true);
  expect(document.activeElement).toBe(document.body);
  await render(false);
  expect(document.activeElement?.textContent).toBe(item.title);
  today = { ...today, skills: [] };
  await act(async () => { slot.querySelector<HTMLButtonElement>(".home-read .home-open")!.click(); });
  await act(async () => { slot.querySelector<HTMLButtonElement>("button")!.click(); });
  expect(document.activeElement?.textContent).toBe(item.title);
}));

const skill = (id: string, name: string, more = {}) => ({ id, name, ...more }) as Skill;
const ask = (id: string, item: string, more = {}) => ({ id, item, text: `Question ${id}`, ts: "2026-12-01T00:00:00Z", status: "open", answers: [], matches: [], ...more }) as unknown as Question;

test("The path ends on the newest plan he is trying, and leads to it; nothing open, nothing shown", () => withRoot(async (w, slot, root) => {
  const item = { id: "source", title: "Story spine", status: "done", type: "article", skills: ["writing", "video"] } as unknown as Item;
  const skills = [skill("video", "Video"), skill("writing", "Writing"), skill("old", "Old", { archived: true })];
  const today = caughtUp();
  rememberToday(today);
  const plan = { id: "new", activeSkill: "writing", active: true, item: item.id, status: "open", note: "Lead with the mistake", ts: "2026-12-02" };
  let tries: unknown[] = [{ ...plan, id: "older", activeSkill: "video", note: "Another plan", ts: "2020-01-01" }, plan, { ...plan, id: "gone", activeSkill: "old", note: "Archived", ts: "2026-12-03" }];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
    args[0] === "tries" ? tries : args[0] === "questions" ? [] : today } });
  let opened: unknown[] = [];
  const render = (key: string) => act(async () => root.render(<TooltipProvider>
    <Home notify={(() => {}) as never} key={key} items={[item]} skills={skills} reload={0} onReview={() => {}} onOpenSource={() => {}}
      onOpenSkill={(...args) => { opened = args; }} />
  </TooltipProvider>));
  await render("a");
  const rows = [...slot.querySelectorAll(".home-thing")];
  expect(rows.map((r) => r.querySelector(".home-title")!.textContent)).toEqual(["Lead with the mistake"]);
  await act(async () => rows[0]!.querySelector<HTMLButtonElement>(".home-open")!.click());
  expect(opened).toEqual(["writing", "try:new"]);
  await act(async () => root.render(null));
  comingBackHome();
  await render("b");
  expect(document.activeElement?.textContent).toContain(plan.note);
  tries = [];
  await render("c");
  expect(slot.querySelector(".home-thing")).toBeNull();
}));

test("the open question on Home is the one nearest an answer in a skill that matters; age only breaks close calls", () => {
  const items = [{ id: "a", skills: ["main"] }, { id: "b", skills: ["side"] }, { id: "c", skills: ["parked"] }] as unknown as Item[];
  const skills = [skill("main", "Main", { priority: "P1" }), skill("side", "Side", { priority: "P3" }), skill("parked", "Parked", { archived: true })];
  const now = Date.parse("2026-12-29T00:00:00Z");
  const pick = (...qs: Question[]) => questionToSettle(qs, items, skills, now)?.q.id;
  expect(pick(ask("side", "b", { ts: "2024-01-01T00:00:00Z" }), ask("main", "a", { ts: "2026-12-28T00:00:00Z" }))).toBe("main");
  expect(pick(ask("bare", "a"), ask("pieces", "a", { answers: ["x"] }))).toBe("pieces");
  expect(pick(ask("new", "a", { ts: "2026-12-27T00:00:00Z" }), ask("old", "a"))).toBe("old");
  expect(pick(ask("done", "a", { status: "done" }), ask("archived", "c"), ask("no source", "z"))).toBeUndefined();
});

test("Today asks the question the session opens with, and starting hands Review that very exercise", () => withRoot(async (w, slot, root) => {
  const today = { ...caughtUp(), due: 2, skills: [{ skill: "writing", due: 2 }] } as unknown as Today;
  rememberToday(today);
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
    args[0] === "due" ? { today, queue: [{ id: "x1", skills: ["writing"] }], first: { id: "x1", question: "Why start with the mistake?" } } : args[0] === "today" ? today : [] } });
  let started: unknown[] = [];
  await act(async () => root.render(<TooltipProvider>
    <Home notify={(() => {}) as never} items={[]} skills={[skill("writing", "Writing")]} reload={0} onReview={(...args) => { started = args; }} onOpenSource={() => {}} onOpenSkill={() => {}} />
  </TooltipProvider>));
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(slot.querySelector(".home-ask")!.textContent).toBe("Why start with the mistake?");
  await act(async () => slot.querySelector<HTMLButtonElement>(".home-go")!.click());
  expect(started.slice(1)).toEqual([false, "x1", false]);
  // A press on the question itself goes straight to it: no check-in before it.
  await act(async () => slot.querySelector<HTMLButtonElement>(".home-ask")!.click());
  expect(started.slice(1)).toEqual([false, "x1", true]);
  dropAhead();
}));

test("Today says what happens next when nothing can be reviewed", () => withRoot(async (w, slot, root) => {
  const base = caughtUp();
  let today = base;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (args[0] === "today" ? today : []) } });
  async function check(state: Partial<Today>, expected: string) {
    today = { ...base, ...state };
    rememberToday(today);
    await act(async () => root.render(<TooltipProvider>
      <Home notify={(() => {}) as never} key={expected} items={[]} skills={[]} reload={0} onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} />
    </TooltipProvider>));
    expect(slot.textContent).toContain(expected);
  }
  await check({ due: 1 }, "Start review");
  await check({ exercises: 2, new_waiting: 2, new_per_day: 10 }, "2 new exercises start tomorrow");
  await check({ exercises: 2 }, "Read something new");
}));

// Month 7: a first day opened on a green tick, "All caught up.", before any exercise existed.
test("the path starts at the reading until he has an exercise", () => withRoot(async (w, slot, root) => {
  const item = { id: "first", title: "Story spine", status: "reading", type: "article", words: 300, skills: [] } as unknown as Item;
  let today = { ...caughtUp(), exercises: 0 } as Today;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (args[0] === "today" ? today : []) } });
  const steps = async (key: string) => {
    rememberToday(today);
    await act(async () => root.render(<TooltipProvider><Home notify={(() => {}) as never} key={key} items={[item]} skills={[]} reload={0} onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} /></TooltipProvider>));
    return [...slot.querySelectorAll<HTMLElement>("[data-step]")].map((s) => s.dataset.step);
  };
  expect(await steps("a")).toEqual(["read"]);
  // Nothing to read either: it says what to do, and ticks nothing.
  item.status = "done";
  localStorage.removeItem("ore.path");
  expect(await steps("none")).toEqual(["review"]);
  expect(slot.querySelector(".home-path")!.textContent).toContain("Read something new.");
  const tick = /d="([^"]+)"/.exec(renderToStaticMarkup(<Check />))![1];
  expect(slot.querySelector(".home-node path")?.getAttribute("d")).toBeTruthy();
  expect(slot.querySelector(".home-node path")?.getAttribute("d")).not.toBe(tick);
  item.status = "reading";
  localStorage.removeItem("ore.path");
  today = { ...today, exercises: 3 };
  expect(await steps("b")).toEqual(["review", "read"]);
}));

// Month 7, all three learners: the iPhone's Today stays under the page a use or an answer is written on.
test("a step closes on a Home that stayed open under the page where he did it", () => withRoot(async (w, slot, root) => {
  const now = new Date().toISOString();
  const item = { id: "source", title: "Story spine", status: "done", type: "article", skills: ["writing"] } as unknown as Item;
  const today = { ...caughtUp(), exercises: 3 } as Today;
  rememberToday(today);
  let plan = { id: "p", activeSkill: "writing", active: true, item: item.id, status: "open", note: "Lead with the mistake", ts: "2026-12-02", uses: [] as unknown[] };
  let q = ask("q", item.id, { exact: "Why?", typed: true });
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "tried") return (plan = { ...plan, uses: [{ ts: now, plan: plan.note }] });
    if (args[0] === "answer") return (q = { ...q, answers: [{ ts: now, text: "So" }] as never });
    return args[0] === "tries" ? [plan] : args[0] === "questions" ? [q] : today;
  } } });
  await act(async () => root.render(<TooltipProvider><Home notify={(() => {}) as never} items={[item]} skills={[skill("writing", "Writing")]} reload={0} onReview={() => {}} onOpenSource={() => {}} onOpenSkill={() => {}} /></TooltipProvider>));
  const done = () => [...slot.querySelectorAll<HTMLElement>(".home-thing")].map((s) => `${s.dataset.step} ${"done" in s.dataset}`);
  expect(done()).toEqual(["ask false", "plan false"]);
  await act(async () => void (await ore("tried", "p", "--again")));
  expect(done()).toEqual(["ask false", "plan true"]);
  await act(async () => void (await ore("answer", "q", "--text=So")));
  expect(done()).toEqual(["ask true", "plan true"]);
}));

// F2329
test("a skill that fresh numbers bring to What to review comes ticked, unless he has chosen", () => withRoot(async (w, slot, root) => {
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => [] } });
  const skills = ["a", "b", "c"].map((id) => ({ id, name: id, color: "gray" })) as unknown as Skill[];
  const show = (...due: string[]) => act(async () => root.render(
    <TooltipProvider><ReviewPick today={{ skills: due.map((skill) => ({ skill, due: 1 })), no_skill_due: 0 } as unknown as Today} skills={skills} onStart={() => {}} onClose={() => {}} /></TooltipProvider>));
  const ticks = () => [...document.querySelectorAll(".pick-row")].map((r) => r.getAttribute("aria-checked")).join();
  await show("a", "b");
  await show("a", "b", "c");
  expect(ticks()).toBe("true,true,true");
  await show("a", "b");
  await act(async () => document.querySelector<HTMLElement>(".pick-row")!.click());
  await show("a", "b", "c");
  expect(ticks()).toBe("false,true,false");
  await new Promise((r) => setTimeout(r, 0));
  dropAhead();
}));
