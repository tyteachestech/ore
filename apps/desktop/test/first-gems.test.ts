// A skill's first weeks (F2317, Tyler 2026-12-22): before any gem is cut, Home and the skill page show the gems
// nearly cut, not a 0. The learning-week rehearsal ended on "0" and "Level 0 · 5 gems to level 1" with five nearly cut.
import { expect, test } from "bun:test";
import { writeNewCard } from "../../../packages/core/src/cards";
import { addSnippet } from "../../../packages/core/src/ingest";
import { cardHistory, recordReview, undoReview } from "../../../packages/core/src/study";
import { skillStrength, today } from "../../../packages/core/src/today";
import { tempLibrary } from "../../../packages/core/test/helpers";
import { gemCount, gemHint, growingGems, levelRing, levelWords, nearlyCutToday } from "../src/Gem";
import { dueSkills } from "../src/ReviewPick";

const week1 = { solid: 0, ready: 5, ready_today: 2, level: 0, next_level_at: 5 };

test("before a gem is cut, the count is the gems nearly cut", () => {
  expect(gemCount(week1)).toEqual({ kind: "ready", n: 5 });
  expect(levelWords(week1)).toBe("5 nearly cut · 5 gems to level 1");
});

test("nothing near yet, or a gem cut: the cut count and the level, as before", () => {
  expect(gemCount({ ...week1, ready: 0 })).toEqual({ kind: "cut", n: 0 });
  expect(levelWords({ ...week1, ready: 0 })).toBe("Level 0 · 5 gems to level 1");
  expect(gemCount({ ...week1, solid: 1 })).toEqual({ kind: "cut", n: 1 });
  expect(levelWords({ ...week1, solid: 1 })).toBe("Level 0 · 4 gems to level 1");
  expect(levelWords({ solid: 9, ready: 3, level: 1, next_level_at: 20 })).toBe("Level 1 · 4 since level 1");
});

// F-new-gem-level-forecast. A level stays earned through misses (D63). The ring
// can finish today only when the actual number of solid exercises can reach it.
test("a forecast starts from the solid memories left after a miss, even below the level floor", () => {
  const k = { solid: 4, ready: 15, ready_today: 15, level: 1, next_level_at: 20 };
  expect(levelWords(k)).toBe("Level 1 · 16 gems to level 2");
  expect(levelRing(k)).toEqual({ share: 0, ghost: 14 / 15, finishes: false });
  expect(levelRing({ ...k, ready_today: 1 })).toEqual({ share: 0, ghost: 0, finishes: false });
  expect(levelRing({ ...k, ready_today: 16 })).toEqual({ share: 0, ghost: 1, finishes: true });
  expect(levelRing({ ...k, solid: 5 })).toEqual({ share: 0, ghost: 1, finishes: true });
  expect(levelRing(week1)).toEqual({ share: 0, ghost: 2 / 5, finishes: false });
});

// F-new-gem-recovery-count. The same one exercise is one Good from a cut
// twice. Only the first time should it appear in the nearly-cut group.
test("a loose gem stays loose until won back, even when it could be won back today", async () => {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "A J-cut starts with sound." });
  const { id } = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [],
    content_type: "fact", question: "Which cut?", answer: "J-cut", rubric: [] }).meta;
  let at = new Date("2026-01-02T20:00:00Z");
  const rate = async (rating: 1 | 3) => {
    const saved = await recordReview(lib, id, { rating, now: at });
    at = new Date(saved.due_next);
    return saved;
  };
  const nextCut = async () => {
    for (let i = 0; i < 12 && cardHistory(lib, id, at).gem.after[3].kind !== "cut"; i++) await rate(3);
    const s = skillStrength(lib, "learning", at);
    expect(s).toMatchObject({ growing: 1, ready: 1, ready_today: 1 });
    expect(levelRing(s).ghost).toBe(1 / 5);
    return s;
  };
  const pick = () => {
    const t = today(lib, at);
    return dueSkills(t, t.review_skills!).find(r => r.skill.id === "learning");
  };
  expect(gemCount(await nextCut())).toEqual({ kind: "ready", n: 1 });
  expect(pick()).toMatchObject({ near: 1, loose: 0 });
  await rate(3);
  await rate(1);
  expect(cardHistory(lib, id, at).gem.after[3].kind).toBe("dull");
  const loose = await nextCut();
  expect(cardHistory(lib, id, at).gem.kind).toBe("dull");
  expect(pick()).toMatchObject({ near: 0, loose: 1 });
  expect(gemCount(loose)).toEqual({ kind: "cut", n: 0 });
  expect(growingGems(loose)).toEqual({ ready: 0, rough: 0 });
  expect(gemHint(loose, "Level 0")).not.toContain("nearly cut");
  const early = skillStrength(lib, "learning", new Date(at.getTime() - 864e5));
  expect(early).toMatchObject({ ready: 1, ready_today: 0, ready_again: { all: 1, today: 0 } });
  expect(nearlyCutToday(early)).toBe(0);
  const won = await rate(3);
  expect(skillStrength(lib, "learning", at)).toMatchObject({ mended: 1, win_back: 0, growing: 0 });
  await undoReview(lib, id, won.ts);
  at = new Date(won.ts);
  expect(pick()).toMatchObject({ near: 0, loose: 1 });
});

test("the only gem due today can be either a first cut or a recovery", () => {
  const mixed = { ...week1, growing: 4, ready: 2, ready_today: 1, win_back: 2, ready_again: { all: 1, today: 1 } };
  expect(growingGems(mixed)).toEqual({ ready: 1, rough: 1 });
  expect(levelWords(mixed)).toBe("1 nearly cut · 5 gems to level 1");
  expect(gemHint(mixed, "Level 0")).not.toContain("due today");
  const first = { ...mixed, ready_again: { all: 1, today: 0 } };
  expect(gemHint(first, "Level 0")).toContain("1 due today");
  expect(levelRing(first)).toEqual(levelRing(mixed));
});
