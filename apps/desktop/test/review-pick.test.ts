import { expect, setSystemTime, test } from "bun:test";
import { localDay } from "../../../packages/core/src/ids";
import { NO_SKILL } from "../../../packages/core/src/no-skill";
import type { Skill, Today } from "../src/ore";
import { dueSkills, knowsDue, pickerSkills, pickLeft, stillDue } from "../src/ReviewPick";

test("the picker prefers the queue’s labels over last launch, then honors an arriving archive or deletion", () => {
  const today = {
    skills: [{ skill: "a", due: 1 }, { skill: "b", due: 4 }],
    review_skills: [{ id: "a", name: "Writing", priority: "P1" }, { id: "b", name: "Reading", priority: "P3" }],
  } as Today;
  const saved: Skill[] = [{ id: "a", name: "Old name", priority: "P3" }];
  const current = pickerSkills(today, saved, true);
  expect(knowsDue(today, current)).toBe(true);
  expect(dueSkills(today, current).map((r) => r.skill.name)).toEqual(["Writing", "Reading"]);
  const newer: Skill[] = [{ ...saved[0]!, archived: true }, { id: "b", name: "Editing", priority: "P3" }];
  expect(dueSkills(today, pickerSkills(today, newer, false)).map((r) => r.skill.name)).toEqual(["Editing"]);
  expect(pickerSkills(today, [], false)).toEqual([]);
});

test("what to review lists only skills with cards due, most due first (D80)", () => {
  const skills = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] as Skill[];
  const today = { skills: [{ skill: "a", due: 1 }, { skill: "b", due: 0 }, { skill: "c", due: 4 }, { skill: "gone", due: 9 }] } as Today;
  expect(dueSkills(today, skills).map((r) => [r.skill.id, r.due])).toEqual([["c", 4], ["a", 1]]);
});

test("what to review puts Focus skills first, then Normal, then Light, and never lists an archived one (D173)", () => {
  const skills = [{ id: "light", name: "L", priority: "P3" }, { id: "focus", name: "F", priority: "P1" }, { id: "old", name: "O" }, { id: "gone", name: "G", priority: "P1", archived: true }] as Skill[];
  const today = { skills: [{ skill: "light", due: 9 }, { skill: "focus", due: 1 }, { skill: "old", due: 3 }, { skill: "gone", due: 5 }] } as Today;
  expect(dueSkills(today, skills).map((r) => r.skill.id)).toEqual(["focus", "old", "light"]);
});

test("a row says how many exercises are due", () => {
  const skills = [{ id: "a", name: "A" }, { id: "b", name: "B" }] as Skill[];
  const today = { skills: [{ skill: "a", due: 3, ready_today: 2, win_back: 1 }, { skill: "b", due: 5, ready_today: 0, win_back: 0 }], no_skill_due: 1 } as Today;
  expect(dueSkills(today, skills).map((r) => [r.skill.name, r.due])).toEqual([["B", 5], ["A", 3], ["No skill", 1]]);
});

// F931
test("Home opens on the last numbers it read: the same day as they were, a later day of the week with no minutes yet", async () => {
  const kept = new Map<string, string>();
  const g = globalThis as { localStorage?: unknown };
  const before = g.localStorage;
  g.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  let n = 0;
  /** The app opened again: nothing in memory, only what was kept. */
  const launch = async () => (await import(`../src/ReviewPick?launch=${++n}`)) as typeof import("../src/ReviewPick");
  const at = (day: string) => setSystemTime(new Date(`${day}T10:00:00`));
  try {
    at("2026-12-23"); // a Wednesday
    expect((await launch()).lastToday()).toBeNull();
    const week = ["21", "22", "23", "24", "25", "26", "27"].map((d) => ({ date: `2026-12-${d}`, status: "open", active_ms: 0 }));
    const today = { due: 9, active_ms: 300_000, met: true, away: true, caught_up: false, week, skills: [] } as unknown as Today;
    (await launch()).rememberToday(today);
    expect((await launch()).lastToday()).toEqual(today);
    at("2026-12-24");
    expect((await launch()).lastToday()).toEqual({ ...today, counts: true, active_ms: 0, met: false, away: false });
    // One skill due then may be two by now: Start review asks, until fresh numbers say there is no choice.
    const app = await launch();
    app.lastToday();
    expect(app.asksWhat(today, [])).toBe(true);
    expect(app.asksWhat({ ...today, due: 0 }, [])).toBe(false); // nothing to ask about
    app.rememberToday(today);
    expect(app.asksWhat(today, [])).toBe(false);
    at("2026-12-23");
    (await launch()).rememberToday({ ...today, week: week.map((d) => ({ ...d, status: d.date === "2026-12-26" ? "off" : "open" })), counts: true } as Today);
    at("2026-12-26"); // a Saturday, with weekdays only
    expect((await launch()).lastToday()?.counts).toBe(false);
    at("2026-12-28"); // a new week: its days are not the ones kept
    expect((await launch()).lastToday()).toBeNull();
    at("2026-12-23");
    (await launch()).rememberToday({ ...today, due: 0, caught_up: true });
    expect((await launch()).lastToday()?.caught_up).toBe(true);
    at("2026-12-24"); // more may be due by now
    expect((await launch()).lastToday()).toBeNull();
    at("2026-12-23");
    kept.set("ore.today", JSON.stringify({ day: "2026-12-23", today: { ...today, skills: [{ skill: "learning", solid: 3 }] } }));
    expect((await launch()).lastToday()).toBeNull(); // an old cache cannot supply the new measures
    kept.set("ore.today", "{half");
    expect((await launch()).lastToday()).toBeNull();
  } finally {
    setSystemTime();
    g.localStorage = before;
  }
});

test("Home starts on the skills he picked that still have something due, and on all once they are done", () => {
  expect(stillDue(["a", "b"], ["b", "c"])).toEqual(["b"]);
  expect(stillDue(["a"], ["b", "c"])).toBeNull();
  expect(stillDue(null, ["b"])).toBeNull();
});

test("a skill he finished leaves the pick, and No skill stays in it", () => {
  const g = globalThis as { localStorage?: unknown };
  const before = g.localStorage;
  const skills = [{ id: "writing", name: "W" }, { id: "design", name: "D" }] as Skill[];
  const now = (writing: number, none: number) => ({ skills: [{ skill: "writing", due: writing }, { skill: "design", due: 3 }], no_skill_due: none }) as Today;
  const pick = (ids: string[]) => { g.localStorage = { getItem: () => JSON.stringify({ day: localDay(new Date()), skills: ids }), setItem() {}, removeItem() {} }; };
  try {
    pick(["writing"]);
    expect(pickLeft(now(2, 0), skills)).toEqual(["writing"]);
    expect(pickLeft(now(0, 0), skills)).toBeNull(); // done with it: Start review is not an empty session
    pick([NO_SKILL]);
    expect(pickLeft(now(2, 4), skills)).toEqual([NO_SKILL]);
    expect(pickLeft(null, skills)).toBeNull();
  } finally {
    g.localStorage = before;
  }
});
