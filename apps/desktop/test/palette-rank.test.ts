import { describe, expect, test } from "bun:test";
import { nameRank, RANK } from "../src/match";
import { orderGroups, rankGroup, rowScore, sourceRank } from "../src/Palette";

/** ⌘K's ranking end to end, as Palette.tsx builds it: rows ranked in their group, groups in order of
 *  their best row, the order he sees. Actions carry the labels and keywords they have in App.tsx. */
const ACTIONS = [
  { value: "Tutor chat…", keywords: ["ask", "library", "question", "chat", "answer", "ai", "quiz"] },
  { value: "Settings", keywords: ["preferences", "goal", "width", "ai"] },
  { value: "Play Rain", keywords: ["sound", "music", "radio"] },
  { value: "Ambience…", keywords: ["sound", "music", "focus", "noise", "radio"] },
  { value: "Go to Feed", keywords: ["rss", "newsletter", "blog", "follow"] },
  { value: "Follow a feed…", keywords: ["rss", "newsletter", "blog", "subscribe", "channel"] },
  { value: "Search sources", keywords: ["search", "find"] },
  { value: "Start review" },
  { value: "New skill…", keywords: ["add skill", "create skill"] },
];
const SKILLS = ["Spanish", "AI", "Art", "Smart home", "Design", "C++", "Machine Learning", "学习方法", "Painting"];
/** Last touched first, as `byRecent` hands them over. */
const SOURCES = [
  { title: "Which Claude model should you build with?", skills: "AI" },
  { title: "AI Snake Oil: What Artificial Intelligence Can Do" },
  { title: "The AI Revolution: Our Immortality or Extinction", author: "Tim Urban" },
  { title: "Rain gardens for beginners" },
  { title: "Explaining things simply" },
  { title: "Spanish pronunciation" },
  { title: "Settings that matter in Anki" },
  { title: "The Art of War" },
  { title: "Design of Everyday Things" },
  { title: "Machine learning for humans" },
  { title: "Artificial Intelligence: A Guide for Thinking Humans" },
  { title: "Advanced C++ and the STL" },
  { title: "机器学习入门" },
  { title: "Teleprompters for creators" },
];

type R = { value: string; name?: string; keywords?: string[]; score?: number };
const seen = (query: string) =>
  orderGroups<R>([
    rankGroup("Skills", SKILLS.map((s) => ({ value: `Go to skill: ${s}`, name: s, keywords: ["Go to skill"] })), query),
    rankGroup("Sources", SOURCES.map((s) => ({ value: s.title, score: sourceRank(s.title, [s.title, s.author, s.skills], query) })), query, undefined, 8),
    rankGroup("Actions", ACTIONS, query),
  ]).flatMap((g) => g.rows.map((r) => r.name ?? r.value));

describe("⌘K order", () => {
  test("a skill's exact name leads, then names that start with it, then words, then aliases (Tyler, 2026-12-04: “ai”)", () => {
    expect(seen("ai")).toEqual([
      "AI",
      "AI Snake Oil: What Artificial Intelligence Can Do",
      "The AI Revolution: Our Immortality or Extinction",
      "Artificial Intelligence: A Guide for Thinking Humans",
      "Tutor chat…",
      "Settings",
      "Which Claude model should you build with?",
    ]);
  });

  test("two letters inside a word never match: “ai” is not in Play Rain, Rain gardens or Explaining", () => {
    for (const not of ["Play Rain", "Rain gardens for beginners", "Explaining things simply", "Painting"]) expect(seen("ai")).not.toContain(not);
  });

  test("an action named exactly leads over sources that hold the word", () => {
    expect(seen("settings")[0]).toBe("Settings");
    expect(seen("settings")).toContain("Settings that matter in Anki");
  });

  test("typing an action's name finds it even when a source starts with the same word", () => {
    const rain = seen("play rain");
    expect(rain[0]).toBe("Play Rain");
  });

  test("a word that only starts a later word ranks below a name that starts with it", () => {
    const art = seen("art");
    expect(art[0]).toBe("Art");
    expect(art.indexOf("The Art of War")).toBeLessThan(art.indexOf("Smart home"));
  });

  test("three letters or more still match inside a word, ranked below word starts", () => {
    expect(seen("prompt")).toEqual(["Teleprompters for creators"]);
    const art = seen("art");
    expect(art.indexOf("Artificial Intelligence: A Guide for Thinking Humans")).toBeLessThan(art.indexOf("Smart home"));
  });

  test("an acronym finds the name it spells, below names that hold the letters as a word", () => {
    expect(seen("ml")).toEqual(["Machine Learning", "Machine learning for humans"]);
  });

  test("C++ is a word, not every name with a c", () => {
    expect(seen("c++")).toEqual(["C++", "Advanced C++ and the STL"]);
  });

  test("Chinese and Japanese, written without spaces, match inside a name at any length", () => {
    expect(seen("学习")).toEqual(["学习方法", "机器学习入门"]);
  });

  test("an alias alone is enough to find an action, but never ranks it above a name that matches", () => {
    expect(seen("rss")).toEqual(["Go to Feed", "Follow a feed…"]);
    expect(seen("quiz")).toEqual(["Tutor chat…"]);
  });

  test("“skill” lists the skills by their “Go to skill”, below any name that holds the word", () => {
    const skill = seen("skill");
    expect(skill[0]).toBe("New skill…");
    expect(skill).toContain("Spanish");
  });

  test("an author or skill finds a source only below every name match", () => {
    const tim = seen("tim urban");
    expect(tim).toEqual(["The AI Revolution: Our Immortality or Extinction"]);
  });

  test("case, accents, spaces and trailing punctuation never change the order", () => {
    expect(seen("  AI ")).toEqual(seen("ai"));
    expect(seen("Ａi".normalize("NFKC"))).toEqual(seen("ai"));
    expect(seen("tutor chat")[0]).toBe("Tutor chat…");
  });

  test("words in any order still find the name, below the order it is written in", () => {
    expect(nameRank("Spanish pronunciation", "pronunciation spanish")).toBe(RANK.WORD_STARTS_WITH);
    expect(nameRank("Spanish pronunciation", "spanish pron")).toBe(RANK.STARTS_WITH);
  });
});

describe("nameRank tiers", () => {
  const cases: [string, string, number][] = [
    ["AI", "ai", RANK.EQUAL],
    ["Tutor chat…", "tutor chat", RANK.EQUAL],
    ["Self-help", "self help", RANK.EQUAL],
    ["Café", "cafe", RANK.EQUAL],
    ["AI Snake Oil", "ai", RANK.STARTS_WITH],
    ["AI Snake Oil", "ai sn", RANK.STARTS_WITH],
    ["Aims of education", "ai", RANK.STARTS_WITH],
    ["The AI Revolution", "ai", RANK.WORD_STARTS_WITH],
    ["The AI Revolution", "revolution ai", RANK.WORD_STARTS_WITH],
    ["Teleprompters", "prompt", RANK.CONTAINS],
    ["Machine Learning", "ml", RANK.ACRONYM],
    ["Play Rain", "ai", RANK.NONE],
    ["Explaining things", "ai", RANK.NONE],
    ["Notes on spaced repetition", "section", RANK.NONE],
    ["The Testing Effect", "testing nope", RANK.NONE],
    ["Anything", "", RANK.NONE],
    ["Go to skill: AI", ":", RANK.NONE],
    ["🔥📚", "🔥", RANK.STARTS_WITH],
    ["🔥", "🔥", RANK.EQUAL],
    ["机器学习", "学习", RANK.CONTAINS],
  ];
  for (const [name, query, rank] of cases) test(`“${query}” in “${name}”`, () => expect(nameRank(name, query)).toBe(rank));
});

test("an alias counts below every name match, and above a source found by its other fields", () => {
  expect(rowScore("Tutor chat…", ["ai"], "ai")).toBeLessThan(RANK.ACRONYM);
  expect(rowScore("Tutor chat…", ["ai"], "ai")).toBeGreaterThan(sourceRank("Which model?", ["Which model?", "AI"], "ai"));
  expect(rowScore("Play Rain", ["sound"], "ai")).toBe(0);
});

test("a source found by its author, skill or a typo ranks below every name match, and a refused short match stays out", () => {
  const author = sourceRank("The AI Revolution", ["The AI Revolution", "Tim Urban"], "urban");
  expect(author).toBeGreaterThan(0);
  expect(author).toBeLessThan(RANK.ACRONYM);
  expect(sourceRank("The Revolution", ["The Revolution"], "revoluton")).toBeGreaterThan(0);
  expect(sourceRank("Rain gardens", ["Rain gardens"], "ai")).toBe(0);
});

test("a source filed under AI is found by “ai” even when its title has the letters inside a word (code review)", () => {
  const filed = sourceRank("Training large models", ["Training large models", undefined, "AI"], "ai");
  expect(filed).toBeGreaterThan(0);
  expect(filed).toBeLessThan(RANK.ACRONYM);
  expect(sourceRank("Training large models", ["Training large models", "Jo Smith"], "ai urban")).toBe(0);
});

test("a word starts after an underscore, as in the lists' search: “ur” finds io_uring (code review)", () => {
  expect(nameRank("io_uring explained", "ur")).toBe(RANK.WORD_STARTS_WITH);
  expect(sourceRank("io_uring explained", ["io_uring explained"], "ur")).toBe(RANK.WORD_STARTS_WITH);
});
