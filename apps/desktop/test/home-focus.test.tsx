import { expect, test } from "bun:test";
import { quiet } from "./fixtures/stub";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { Window } from "happy-dom";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { dropAhead } from "../src/ahead";
import { comingBackHome, Home } from "../src/Home";
import { lastToday, rememberToday, ReviewPick } from "../src/ReviewPick";
import type { Item, Skill, Today } from "../src/ore";

async function withHome(check: (w: Window, slot: HTMLDivElement, root: ReturnType<typeof createRoot>) => Promise<void>) {
  const w = new Window();
  const globals = [
    "window", "document", "Event", "CustomEvent", "HTMLElement", "Element", "Node", "navigator", "localStorage", "CSS", "ResizeObserver", "MutationObserver",
    "getComputedStyle", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame",
    "matchMedia", "IS_REACT_ACT_ENVIRONMENT",
  ] as const;
  const g = globalThis as Record<string, unknown>;
  const previous = globals.map((key) => Object.getOwnPropertyDescriptor(g, key));
  for (const key of globals) {
    const value = (w as unknown as Record<string, unknown>)[key];
    Object.defineProperty(g, key, {
      configurable: true, writable: true,
      value: key === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof value === "function" && /^[a-z]/.test(key) ? value.bind(w) : value,
    });
  }
  const remembered = lastToday();
  const slot = document.createElement("div");
  document.body.append(slot);
  const root = createRoot(slot);
  try {
    await check(w, slot, root);
  } finally {
    await act(async () => root.unmount());
    if (remembered) rememberToday(remembered);
    await w.happyDOM.close();
    globals.forEach((key, i) => {
      if (previous[i]) Object.defineProperty(g, key, previous[i]!);
      else delete g[key];
    });
  }
}

test("Home returns focus to a clicked source and falls back after skills load", () => withHome(async (w, slot, root) => {
  const item = { id: "source", title: "Retrieval practice", status: "reading", type: "article", words: 300, skills: [] } as unknown as Item;
  let today = {
    goal_minutes: 10, goal_ms: 600_000, active_ms: 0, counts: true, due: 1,
    skills: [{ skill: "missing", due: 1 }], week: [], unreadable: [],
  } as unknown as Today;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => today } });
  function Screen({ skillsLoading }: { skillsLoading: boolean }) {
    const [open, setOpen] = useState(false);
    return open ? <button onClick={() => { comingBackHome(); setOpen(false); }}>Back</button> : (
      <Home items={[item]} recent={[item.id]} skills={[]} skillsLoading={skillsLoading} reload={0}
        onReview={() => {}} onOpenSource={() => setOpen(true)} onOpenSkill={() => {}} onSettings={() => {}} notify={quiet} />
    );
  }
  const render = (skillsLoading: boolean) => act(async () => root.render(<TooltipProvider><Screen skillsLoading={skillsLoading} /></TooltipProvider>));
  rememberToday(today);
  await render(true);
  expect(document.activeElement).toBe(document.body);
  await render(false);
  expect(document.activeElement?.textContent).toBe("Plan when you review");
  today = { ...today, skills: [] };
  await act(async () => { slot.querySelector<HTMLButtonElement>(".home-read .home-open")!.click(); });
  await act(async () => { slot.querySelector<HTMLButtonElement>("button")!.click(); });
  expect(document.activeElement?.textContent).toBe(item.title);
}));

const caughtUp = () => ({
  goal_minutes: 10, goal_ms: 600_000, active_ms: 0, counts: true, due: 0, skills: [], week: [], unreadable: [],
} as unknown as Today);

test("Home opens the newest active plan in its own Forge, even the day it was marked", () => withHome(async (w, slot, root) => {
  const item = { id: "source", title: "Story spine", status: "done", type: "article", skills: ["writing", "video"] } as unknown as Item;
  const skills = [{ id: "video", name: "Video" }, { id: "writing", name: "Writing" }] as Skill[];
  const today = caughtUp();
  rememberToday(today);
  const plan = { id: "new", activeSkill: "writing", active: true, item: item.id, status: "open", note: "Lead with the mistake", ts: new Date().toISOString() };
  const tries = [{ ...plan, id: "old", activeSkill: "video", note: "Another plan", ts: "2020-01-01" }, plan];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
    args.join(" ") === "tries --now" ? tries : today } });
  let opened: unknown[] = [];
  const render = () => act(async () => root.render(<TooltipProvider>
    <Home items={[item]} recent={[]} skills={skills} reload={0} onReview={() => {}} onOpenSource={() => {}}
      onOpenSkill={(...args) => { opened = args; }} onSettings={() => {}} notify={quiet} />
  </TooltipProvider>));
  await render();
  const body = slot.querySelector(".home-today")!;
  expect(body.textContent).toContain("Trying now");
  // The plan takes the place of what to do next, never of the day being done.
  expect(body.textContent).toContain("All caught up.");
  expect(body.textContent).not.toContain("Read something new");
  expect(body.textContent).not.toContain("Another plan");
  const button = [...body.querySelectorAll("button")].find((b) => b.textContent?.includes(plan.note))!;
  expect(button.textContent).toContain("Writing");
  await act(async () => button.click());
  expect(opened).toEqual(["writing", "try:new"]);
  await act(async () => root.render(null));
  comingBackHome();
  await render();
  expect(document.activeElement?.textContent).toContain(plan.note);
}));

test("Hide follows only this plan across visits. Undo and Show plan both restore it", () => withHome(async (w, slot, root) => {
  const skills = [{ id: "writing", name: "Writing" }] as Skill[];
  const item = { id: "source", title: "Story spine", status: "done", type: "article", skills: ["writing"] } as unknown as Item;
  const today = caughtUp();
  rememberToday(today);
  let id = "first";
  const calls: string[] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    calls.push(args.join(" "));
    return args[0] === "today" ? today : [{ id, activeSkill: "writing", active: true, status: "open", note: id }];
  } } });
  let undo: (() => Promise<unknown>) | undefined;
  const render = () => act(async () => root.render(<TooltipProvider>
    <Home key={id} items={[item]} recent={[]} skills={skills} reload={0} onReview={() => {}} onOpenSource={() => {}}
      onOpenSkill={() => {}} notify={(_message, _kind, back) => { undo = back; return quiet(""); }} />
  </TooltipProvider>));
  const button = (text: string) => [...slot.querySelectorAll("button")].find((b) => b.textContent === text);
  await render();
  expect(button("Hide")).toBeDefined();
  await act(async () => { button("Hide")!.focus(); button("Hide")!.click(); });
  expect(button("Show plan")).toBe(document.activeElement as HTMLButtonElement);
  expect(slot.textContent).not.toContain("first");
  id = "second";
  await render();
  expect(slot.textContent).toContain("second");
  id = "first";
  await render();
  expect(button("Show plan")).toBeDefined();
  await act(async () => { await undo!(); });
  expect(slot.textContent).toContain("first");
  await act(async () => button("Hide")!.click());
  await act(async () => button("Show plan")!.click());
  expect(slot.textContent).toContain("first");
  expect([...new Set(calls)].sort()).toEqual(["today", "tries --now"]);
}));

test("Home keeps review, waiting, goal and rest days ahead of a try, and leaves out unavailable skills", () => withHome(async (w, slot, root) => {
  const skills = [{ id: "retired", name: "Retired", archived: true }] as Skill[];
  const base = caughtUp();
  let today = base;
  let reads = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    if (args[0] === "today") return today;
    reads++;
    return ["retired", "missing"].map((activeSkill) => ({ id: activeSkill, ts: "2026-01-01", active: true, activeSkill, status: "open", note: "Unreachable" }));
  } } });
  async function check(state: Partial<Today>, expected: string) {
    today = { ...base, ...state };
    rememberToday(today);
    await act(async () => root.render(<TooltipProvider>
      <Home key={expected} items={[]} recent={[]} skills={skills} reload={0} onReview={() => {}} onOpenSource={() => {}}
        onOpenSkill={() => {}} onSettings={() => {}} notify={quiet} />
    </TooltipProvider>));
    expect(slot.textContent).toContain(expected);
    expect(slot.textContent).not.toContain("Trying now");
  }
  await check({ due: 1 }, "Start review");
  await check({ new_waiting: 2, new_per_day: 10 }, "2 new exercises start tomorrow");
  await check({ counts: false }, "Today is off");
  await check({ met: true, active_ms: 600_000 }, "Goal met");
  expect(reads).toBe(0);
  await check({}, "Read something new");
  expect(reads).toBe(1);
}));

// F2329
test("a skill that fresh numbers bring to What to review comes ticked, unless he has chosen", () => withHome(async (w, slot, root) => {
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
