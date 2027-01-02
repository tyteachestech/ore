import { afterEach, expect, jest, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Notify } from "../src/util";

// The end of a session on its own: the day's minutes, the days ahead, what became solid and the mole's one line, in that
// order, and all of it there at once under Reduce Motion.
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "navigator"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
const g = globalThis as Record<string, unknown>;
g.IS_REACT_ACT_ENVIRONMENT = true;
let reduce = false;
let inSight = true;
g.IntersectionObserver = class {
  constructor(private seen: (es: { isIntersecting: boolean }[]) => void) {}
  observe() { this.seen([{ isIntersecting: inSight }]); }
  disconnect() {}
};
g.ResizeObserver = class { observe() {} disconnect() {} };
g.matchMedia = () => ({ matches: reduce, addEventListener() {}, removeEventListener() {} });
g.requestAnimationFrame = (fn: (t: number) => void) => setTimeout(() => fn(performance.now()), 16);
g.cancelAnimationFrame = (id: number) => clearTimeout(id);
(w.Element.prototype as unknown as Record<string, unknown>).animate = () => ({ cancel() {} });
const { createRoot } = await import("react-dom/client");
const { EndScreen } = await import("../src/EndScreen");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");

const quiet = (() => ({ undo() {}, hold() {} })) as unknown as Notify;
const today = (met: boolean, active_ms: number) => ({ goal_minutes: 10, goal_ms: 600_000, active_ms, met, counts: true, caught_up: false, new_waiting: 0, skills: [] });
const end = (cut: string[], before = today(false, 0), now = today(true, 600_000)) => ({ session: { id: "s", reviews: 5, kept: 5, rescued: 0, cut }, today: now, before }) as never;
const skills = [{ id: "ai", name: "AI", color: "purple", icon: "ai" }, { id: "writing", name: "Writing", color: "blue" }] as never;
const text = (body: HTMLElement, s: string) => body.querySelector(s)?.textContent;
const days = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
// A test that fails before it unmounts must not leave its screen (and its timers) running under the next file's
// tests: that made a note test fail whenever one here did (F91).
const open = new Set<() => Promise<void>>();
afterEach(async () => {
  jest.useRealTimers();
  reduce = false;
  for (const done of [...open]) await done();
});
async function mount(e: never, roll = 0, quick = false, onDone: () => void = () => {}, onOpenSource?: (...a: unknown[]) => void) {
  const body = document.createElement("div");
  body.className = "review-body";
  document.body.appendChild(body);
  const root = createRoot(body);
  // One roll for every end screen here, so the mole's pun is the first of its kind (only while it mounts: ids elsewhere need real ones).
  const random = Math.random;
  Math.random = () => roll;
  try {
    await act(async () => root.render(<TooltipProvider><EndScreen end={e} notify={quiet} skills={skills} quick={quick} onDone={onDone} onAgain={() => {}} onDig={() => {}} onOpenSource={onOpenSource} /></TooltipProvider>));
  } finally {
    Math.random = random;
  }
  const q = (s: string) => body.querySelectorAll(s).length;
  const done = async () => { if (open.delete(done)) await act(async () => (root.unmount(), body.remove())); };
  open.add(done);
  return { q, body, done };
}
test("the end looks ahead: the minutes run up to today's, each exercise lands on the day it comes back, then the mole speaks", async () => {
  jest.useFakeTimers();
  const e = end(["ai", "ai"], today(false, 120_000)) as unknown as { session: Record<string, unknown> };
  Object.assign(e.session, { kept: 2, missed_count: 1, ahead: [{ due: days(1), skill: "ai" }, { due: days(9), skill: "ai" }, { due: days(30), skill: "gone" }] });
  const s = await mount(e as never);
  expect(s.q(".end-day[data-closed]")).toBe(1);
  expect(text(s.body, ".end-day h2 > [aria-hidden]")).toBe("2 of 10 min");
  expect(text(s.body, ".end-day h2 .sr-only")).toBe("10 of 10 min");
  expect(text(s.body, ".end-recall")).toBe("Remembered 2 of 3. This is when each one comes back.");
  expect([s.q(".ahead[data-go]"), s.q(".ahead .day-dot"), s.q(".gem-cutting[data-cutting]"), s.q(".end-mole[data-waits]")]).toEqual([0, 3, 0, 1]);
  await act(async () => void jest.advanceTimersByTime(400));
  expect([s.q(".ahead[data-go]"), s.q(".end-mole[data-waits]")]).toEqual([1, 1]);
  await act(async () => void jest.advanceTimersByTime(500));
  expect(s.q(".end-mole[data-waits]")).toBe(0);
  for (let i = 0; i < 200 && s.q(".end-mole[data-waits], .gem-cutting[data-cutting]"); i++) await act(async () => void jest.advanceTimersByTime(20));
  expect([s.q(".end-mole[data-waits]"), s.q(".gem-cutting[data-cutting]"), s.q(".end-won .gem")]).toEqual([0, 0, 0]);
});

test("under Reduce Motion the whole ending stands at once, Done holding the keys", async () => {
  reduce = true;
  const e = end(["ai"]) as unknown as { session: Record<string, unknown> };
  e.session.ahead = [{ due: days(1), skill: "ai" }];
  const s = await mount(e as never);
  expect(s.q(".end-day[data-closed]")).toBe(0);
  expect(text(s.body, ".end-day h2 > [aria-hidden]")).toBe("10 of 10 min");
  expect([s.q(".ahead[data-go]"), s.q(".end-mole[data-waits]"), s.q(".gem-cutting[data-cutting]")]).toEqual([1, 0, 0]);
  expect(text(s.body, ".end-says .says-line")).toBe("Goal met. You rock.");
  expect(document.activeElement?.className).toContain("quiz-go");
});

const trying = (over = {}) => ({ id: "t1", ts: days(-9), status: "open", intent: "apply", note: "Ask what they need", when: "When I open a call", activeSkill: "writing", ...over });
const saying = (tries: unknown[], dig?: unknown) => ({ ...(end([]) as object), tries, dig }) as never;
const inBox = (s: { body: HTMLElement }) => s.body.querySelector<HTMLTextAreaElement>(".end-plan textarea")!;

test("the end asks for the plan he is on from memory, shows the real one beside what he said, and asks once in a few days", async () => {
  reduce = true;
  g.localStorage = undefined;
  const { markPlanAsked } = await import("../src/try-asked");
  const s = await mount(saying([trying()], { skill: "ai", goal: "Explain it" }));
  expect(text(s.body, ".end-plan-ask")).toContain("When I open a call, what’s your plan?");
  expect(s.body.textContent).not.toContain("Ask what they need"); // from memory
  expect(s.q(".review-dig")).toBe(0); // one ask at a time
  expect(document.activeElement).toBe(inBox(s) as never);
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(inBox(s), "Ask first");
    inBox(s).dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  await act(async () => void inBox(s).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never));
  expect([...s.body.querySelectorAll(".end-plan dd")].map((d) => d.textContent)).toEqual(["Ask first", "Ask what they need"]);
  expect(document.activeElement?.className).toContain("quiz-go");
  await s.done();
  const again = await mount(saying([trying()]));
  expect([again.q(".end-plan"), document.activeElement?.className.includes("quiz-go")]).toEqual([0, true]);
  await again.done();
  markPlanAsked("t2");
  expect((await mount(saying([trying({ id: "t2" })]))).q(".end-plan")).toBe(0);
});

test("a plan he never scrolled to is asked for again at the next end", async () => {
  inSight = false;
  try { expect((await mount(saying([trying({ id: "below" })]))).q(".end-plan")).toBe(1); } finally { inSight = true; }
  expect((await mount(saying([trying({ id: "below" })]))).q(".end-plan")).toBe(1);
  expect((await mount(saying([trying({ id: "below" })]))).q(".end-plan")).toBe(0);
});

test("an empty Enter on the plan is Done, and a held one is nothing", async () => {
  reduce = true;
  let left = 0;
  const s = await mount(saying([trying({ id: "t3" })]), 0, false, () => left++);
  const enter = (repeat: boolean) => act(async () => void inBox(s).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, repeat }) as never));
  await enter(true);
  expect(left).toBe(0);
  await enter(false);
  expect(left).toBe(1);
});

test("what he recalled is said as it was: all of it, one, none, and a day caught up short of its goal", async () => {
  reduce = true;
  const said = async (o: Record<string, unknown>, now = today(true, 600_000)) => {
    const e = end([], today(false, 0), now) as unknown as { session: Record<string, unknown> };
    Object.assign(e.session, { ahead: [{ due: days(1), skill: "ai" }, { due: days(2), skill: "ai" }], ...o });
    const s = await mount(e as never), t = text(s.body, ".end-recall");
    await s.done();
    return t;
  };
  expect(await said({ kept: 5 })).toBe("Remembered 5 of 5. This is when each one comes back.");
  expect(await said({ kept: 1, ahead: [{ due: days(1), skill: "ai" }] })).toBe("Remembered 1 of 1. This is when it comes back.");
  // Nothing recalled is never counted out loud (D62); the days ahead still say when.
  expect(await said({ kept: 0, missed_count: 2 })).toBe("This is when each one comes back.");
  expect(await said({ kept: 5 }, { ...today(true, 240_000), caught_up: true })).toBe("Remembered 5 of 5. You’re all caught up. This is when each one comes back.");
  // An app that ran before the CLI knew the days ahead shows none.
  expect(await said({ kept: 5, ahead: undefined })).toBe("Remembered 5 of 5.");
});

test("a minute not yet passed is under one, a day with no goal counts minutes alone, and past midnight they are the new day's", async () => {
  reduce = true;
  const title = async (now: object, o = {}) => {
    const s = await mount({ ...(end([], today(false, 0), now as never) as object), ...o } as never), t = text(s.body, ".end-day h2 .sr-only"), ring = s.q(".ring");
    await s.done();
    return [t, ring];
  };
  expect(await title(today(false, 20_000))).toEqual(["<1 of 10 min", 1]);
  expect(await title({ ...today(false, 180_000), goal_ms: 0 })).toEqual(["3 min", 0]);
  expect(await title(today(false, 180_000), { turned: true })).toEqual(["3 of 10 min today", 1]);
});

test("the quick quiz has no mole: it says a rare thing in plain words, and nothing on an ordinary day", async () => {
  reduce = true;
  const e = end([]) as unknown as { session: Record<string, unknown> };
  const plain = await mount(e as never, 0, true);
  expect([plain.q(".end-mole"), plain.q(".mole"), plain.q(".end-line")]).toEqual([0, 0, 0]);
  await plain.done();
  e.session.longest_days = 18;
  const s = await mount(e as never, 0, true);
  expect(text(s.body, ".end-line")).toBe("18 days gone and you still had it.");
});

test("the mole's room is held, unseen, until he speaks, with the exercise his line names under it", async () => {
  jest.useFakeTimers();
  const e = end([], today(true, 600_000)) as unknown as { session: Record<string, unknown> };
  Object.assign(e.session, { longest_days: 53, longest_question: "Why space it?" });
  const s = await mount(e as never);
  expect([s.q(".end-mole[data-waits]"), text(s.body, ".says-about")]).toEqual([1, "Why space it?"]);
  expect(s.q(".end-day[data-closed]")).toBe(0); // already met before this session
  const whole = text(s.body, ".end-says .says-line");
  expect(whole).toBe("53 days gone and you still had it.");
  for (let i = 0; i < 100 && s.q(".end-mole[data-waits]"); i++) await act(async () => void jest.advanceTimersByTime(20));
  expect(s.q(".end-mole[data-waits]")).toBe(0);
  expect(s.body.querySelector(".end-mole .mole")?.getAttribute("data-mood")).toBe("surprised");
  // Tyler, 2026-11-14: "remove the random ass icon in the text box".
  expect(s.body.querySelectorAll(".end-says svg").length).toBe(0);
});

test("what the mole says at a session's end (D243): one line, the rarest true thing or his verdict, and only what the numbers say", async () => {
  const { endMood, endSays, PUNS } = await import("../src/end-says");
  const base = { closed: false, short: false, ups: [] };
  const session = (o: Record<string, unknown>) => ({ id: "s", reviews: 8, kept: 5, rescued: 0, ...o }) as never;
  const line = (o: Partial<Parameters<typeof endSays>[0]>) => endSays({ ...base, session: session({}), ...o })?.text;
  expect(line({})).toBe("Gneiss work.");
  expect(line({ closed: true })).toBe("Goal met. You rock.");
  expect(line({ short: true })).toBe("Seam’s empty. Good place to stop.");
  expect(line({ closed: true, short: true })).toBe(PUNS.closed[0]!);
  // No guilt for a session of misses, whatever else is true (D62).
  const missed = "Schist happens. Every miss comes back sooner.";
  expect(line({ closed: true, session: session({ kept: 0 }) })).toBe(missed);
  expect(line({ session: session({ kept: 0, longest_days: 9 }), ups: [{ name: "AI" }] })).toBe(missed);
  expect(PUNS.missed.every((t) => t.includes("Every miss comes back sooner"))).toBe(true);
  // The rare things lead, rarest first; a long gap and memories pulled back take turns by the roll.
  const then_now = { card: "c", question: "q", then_ts: new Date(Date.now() - 29 * 864e5).toISOString(), then: "a", now: "b" };
  expect(line({ session: session({ longest_days: 9, then_now }) })).toBe("4 weeks later, you remembered it.");
  expect(line({ session: session({ longest_days: 9, rescued: 2 }) })).toBe("9 days gone and you still had it.");
  expect(line({ roll: 0.5, session: session({ longest_days: 9, rescued: 2 }) })).toBe("2 pulled back just before you’d have lost them.");
  // A hard day says so over those two; a new level still leads.
  expect(line({ session: session({ kept: 2, missed_count: 6, longest_days: 9 }) })).toBe(missed);
  // A gap under a week, and rescues that were most of the session, go unsaid.
  expect(line({ session: session({ longest_days: 3, rescued: 6 }) })).toBe("Gneiss work.");
  // The verdict is a pun, one of a few of its kind by the roll.
  expect([line({ roll: 0.5 }), line({ roll: 0.99, closed: true })]).toEqual(["Ore-some.", "Goal met. Mine blown."]);
  // The quick quiz has no mole: plain words, and nothing to say on an ordinary day.
  expect(line({ plain: true, session: session({ kept: 0 }) })).toBe("Every miss comes back sooner. That’s how they stick.");
  expect(line({ plain: true })).toBeUndefined();
  // His pose is for the line he says, sized to how rare it is (D258): the hop is a new level's alone.
  const pose = (o: object, still?: boolean) => { const all = { ...base, session: session({}), ...o }; return endMood(endSays(all), { ...all, still }); };
  expect(pose({ ups: [{ name: "AI" }] })).toBe("nod");
  expect(pose({ session: session({ then_now }) })).toBe("curious");
  expect(pose({ session: session({ rescued: 2 }) })).toBe("proud");
  expect(pose({ session: session({ longest_days: 41 }) })).toBe("surprised");
  expect(pose({ session: session({ kept: 0 }) })).toBe("nod");
  expect(pose({ session: session({ cut: ["ai"] }) })).toBe("nod");
  expect(pose({ closed: true })).toBe("happy");
  expect(pose({})).toBe("nod");
  // Reduce Motion holds one pose for as long as the screen is up: a resting one, never a start or a frown.
  expect([pose({ session: session({ longest_days: 41 }) }, true), pose({ session: session({ kept: 0 }) }, true)]).toEqual(["happy", "idle"]);
});

test("then and now keeps the milestone and hides both answers until asked (D248)", async () => {
  jest.useFakeTimers();
  const e = end([], today(true, 600_000)) as unknown as { session: Record<string, unknown> };
  const then_ts = new Date(Date.now() - 29 * 864e5).toISOString();
  Object.assign(e.session, { depth_days: 41, then_now: { card: "c", question: "Why does testing beat rereading?", then_ts, then: "no idea", now: "Retrieval strengthens the memory itself" } });
  const s = await mount(e as never);
  const box = s.body.querySelector(".then-now")!;
  expect(box.querySelector(".then-now-q")!.textContent).toBe("Why does testing beat rereading?");
  expect(box.textContent).not.toContain("no idea");
  expect(box.textContent).not.toContain("Retrieval strengthens");
  const toggle = box.querySelector("button")!;
  expect(toggle.textContent).toBe("Compare answers");
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.textContent).toBe("Hide answers");
  expect([...box.querySelectorAll("dt, dd")].map((x) => x.textContent)).toEqual(["4 weeks ago", "no idea", "Today", "Retrieval strengthens the memory itself"]);
  await act(async () => toggle.click());
  expect(box.querySelector("dl")).toBeNull();
  expect(s.body.querySelector(".end-says .says-line")!.textContent).toBe("4 weeks later, you remembered it.");
  jest.useRealTimers();
  await s.done();
  // Most sessions have none, and then nothing stands there.
  const none = await mount(end([], today(true, 600_000)) as never);
  expect(none.q(".then-now")).toBe(0);
  await none.done();
});

test("D252: a caught-up session still names the new exercises held until tomorrow ", async () => {
  reduce = true;
  const e = end([], today(true, 600_000), { ...today(true, 600_000), caught_up: true, new_waiting: 7 }) as unknown as { session: Record<string, unknown> };
  const s = await mount(e as never);
  expect(s.body.querySelector(".quiz-faint")?.textContent).toContain("7");
  expect(s.body.querySelector(".quiz-faint")?.textContent).toMatch(/new|tomorrow/i);
  await s.done();
});

test("the end screen has no try line, even with a try open", async () => {
  reduce = true;
  const e = end([]) as unknown as Record<string, unknown>;
  e.next = { id: "t", item: "i", note: "Write an if-then plan for Thursday's recording", exact: "x", item_title: "If-then plans" };
  const s = await mount(e as never);
  expect(s.q(".review-try")).toBe(0);
  expect(s.body.textContent).not.toContain("if-then plan");
  await s.done();
  reduce = false;
});

test("what he missed today: a quiet count beside Done opens each missed question with its answer, and Back returns", async () => {
  reduce = true;
  const none = await mount(end([]));
  expect(none.q(".end-missed-open")).toBe(0);
  await none.done();
  const e = end([]) as unknown as { session: { missed: { card: string; question: string; answer: string; item?: string; source?: string; at?: string }[] } };
  const opened: unknown[][] = [];
  e.session.missed = [{ card: "c1", question: "What beats restudy?", answer: "Retrieval practice", item: "i1", source: "Make It Stick", at: "a1" }, { card: "c2", question: "Which word links the beats?", answer: "Because" }];
  const s = await mount(e as never, 0, false, () => {}, (...a) => void opened.push(a));
  const link = s.body.querySelector<HTMLButtonElement>(".end-missed-open")!;
  expect(link.textContent).toBe("2 missed");
  expect(s.q(".end-missed")).toBe(0);
  await act(async () => link.click());
  expect([...s.body.querySelectorAll(".end-missed li")].map((li) => li.textContent)).toEqual(["What beats restudy?Retrieval practiceMake It Stick", "Which word links the beats?Because"]);
  // The source's own title is the link, and it opens at the passage; a source that is gone has none.
  const links = [...s.body.querySelectorAll<HTMLButtonElement>(".end-missed-from")];
  expect(links.map((b) => b.textContent)).toEqual(["Make It Stick"]);
  await act(async () => links[0]!.click());
  expect(opened).toEqual([["i1", "a1", "c1"]]);
  // The list takes the screen: the day's screen waits behind it, and Done is still there.
  expect(s.q(".review-end[data-missed]")).toBe(1);
  expect(s.q(".quiz-go")).toBe(1);
  await act(async () => [...s.body.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Back")!.click());
  expect(s.q(".end-missed")).toBe(0);
  expect(s.q(".review-end[data-missed]")).toBe(0);
  expect(document.activeElement?.className).toContain("end-missed-open");
  await s.done();
});

test("the skill shows optional use only once earned", async () => {
  const { ShownCounts } = await import("../src/Shown");
  const body = document.createElement("div");
  document.body.append(body);
  const root = createRoot(body);
  const value = { explained: 3, applied: 1, used: 0, habit: 0, history: [] };
  try {
    await act(async () => root.render(<TooltipProvider><ShownCounts value={value} /></TooltipProvider>));
    expect(body.textContent).toBe("Explained 3Applied 1");
    await act(async () => root.render(<TooltipProvider><ShownCounts value={{ ...value, used: 1, habit: 1 }} /></TooltipProvider>));
    expect(body.textContent).toBe("Explained 3Applied 1Used 1Part of how I work 1");
  } finally {
    await act(async () => root.unmount());
    body.remove();
  }
});

test("the end header announces a partial minute once, through the heading alone", async () => {
  const s = await mount(end([], today(false, 0), today(false, 29_000)));
  expect(text(s.body, ".end-day h2 .sr-only")).toBe("<1 of 10 min");
  expect(s.q('.end-day .ring[aria-hidden="true"]')).toBe(1);
  expect(s.q(".end-day .ring[aria-label]")).toBe(0);
});

test("Reduce Motion lands the rating dot on its day immediately and lifts it after a failed save", async () => {
  reduce = true;
  const { RateLine } = await import("../src/DayLine");
  const host = document.createElement("div");
  const root = createRoot(host);
  const next = { 1: days(1), 2: days(3), 3: days(7), 4: days(10) };
  const draw = (landed?: number) => act(async () => root.render(
    <RateLine next={next} at={3} landed={landed} onAim={() => {}} onPick={() => {}}>{() => null}</RateLine>
  ));
  const dot = () => ["cx", "cy", "r"].map(k => Number(host.querySelector(".day-dot")!.getAttribute(k)));
  try {
    await draw();
    const idle = dot();
    await draw(1);
    expect(dot()).toEqual([0, 50, 3]);
    await draw();
    expect(dot()).toEqual(idle);
    expect(idle.slice(1)).toEqual([40, 5]);
  } finally { await act(async () => root.unmount()); }
});

test("a try with no When is asked for its moment, not recalled: Save plans it, and an empty ↵ is still Done", async () => {
  reduce = true;
  g.localStorage = undefined;
  const asked: string[][] = [];
  (w as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = { invoke: async (_: string, { args }: { args: string[] }) => (asked.push(args), { id: "idea", rev: 2, note: "Draw it first", when: args.find((a) => a.startsWith("--when="))?.slice(7) }) };
  let left = 0;
  const s = await mount(saying([trying({ id: "idea", note: "Draw it first", when: undefined })]), 0, false, () => left++);
  expect(text(s.body, ".end-plan-ask")?.trim()).toBe("Draw it first");
  expect(document.activeElement).toBe(inBox(s) as never);
  await act(async () => void inBox(s).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never));
  expect([left, asked.length]).toEqual([1, 0]);
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(inBox(s), "I open a blank page");
    inBox(s).dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  await act(async () => (s.body.querySelector<HTMLButtonElement>(".end-plan button")!.click(), await Bun.sleep(5)));
  expect(asked).toEqual([["try", "idea", "--when=I open a blank page", expect.stringContaining("--if-fields=")]]);
  expect(text(s.body, ".end-plan-when")).toBe("When I open a blank page");
  expect(document.activeElement?.className).toContain("quiz-go");
});
