import { describe, expect, test } from "bun:test";
import { addHighlight, findAnnotation } from "../src/annotations.ts";
import { pendingHighlights } from "../src/ai/enrich.ts";
import { addSnippet, addText } from "../src/ingest/index.ts";
import { findItem, setItemArchived } from "../src/items.ts";
import { answerQuestion, listQuestions, matchQuestion } from "../src/questions.ts";
import { ANSWER_CHANGED } from "../src/marks.ts";
import { tempLibrary } from "./helpers.ts";
import { setSystemTime } from "bun:test";
import { reviseAnnotation } from "../src/annotations.ts";

const ARTICLE = "# Spacing\n\nThe best gap is about a tenth of the time until the test.\n";

test("a long typed question stays distinct from a highlighted passage", async () => {
  const lib = await tempLibrary();
  const text = "Past exam: If consumer preferences are U(x,y)=min{x,y}, why does purchasing only good x fail to raise utility?";
  const { item, annotation: typed } = await addSnippet(lib, { text, intent: "question" });
  expect(item.meta.title).toBe("Past exam: If consumer preferences are U(x,y)=min{x,y}, why does purchasing…");
  const partial = addHighlight(item, { exact: "why does purchasing only good x fail to raise utility?", intent: "question" });
  const source = await addText(lib, `# ${text}\n\n${text}\n`);
  const passage = addHighlight(source, { exact: text, intent: "question" });

  const questions = new Map(listQuestions(lib).map((q) => [q.id, q]));
  expect(questions.get(typed.id)).toMatchObject({ exact: text, typed: true });
  expect(questions.get(partial.id)).toMatchObject({ typed: false });
  expect(questions.get(passage.id)).toMatchObject({ typed: false });
});

test("answers written in one millisecond can each be edited and removed by their timestamp", async () => {
  const lib = await tempLibrary();
  const { annotation: q } = await addSnippet(lib, { text: "Why space practice?", intent: "question" });
  let answers;
  try {
    setSystemTime(new Date("2026-11-28T12:00:00Z"));
    await answerQuestion(lib, q.id, { text: "First explanation" });
    await answerQuestion(lib, q.id, { text: "Second explanation" });
    ({ question: { answers } } = await answerQuestion(lib, q.id, { text: "Third explanation" }));
  } finally {
    setSystemTime();
  }
  const second = answers![1]!.ts;
  const edited = await answerQuestion(lib, q.id, { edit: second, text: "Second corrected" });
  expect(edited.question.answers!.map((a) => a.text)).toEqual(["First explanation", "Second corrected", "Third explanation"]);
  expect(new Set(answers!.map((a) => a.ts)).size).toBe(3);
  const removed = await answerQuestion(lib, q.id, { remove: second });
  expect(removed.question.answers!.map((a) => a.text)).toEqual(["First explanation", "Third explanation"]);
});

test("new answer timestamps avoid occupied slots without rewriting legacy contributions", async () => {
  const lib = await tempLibrary();
  const { item, annotation: q } = await addSnippet(lib, { text: "Why space practice?", intent: "question" });
  const old = [
    { ts: "2026-11-28T12:00:00.000Z", text: "First" },
    { ts: "2026-11-28T12:00:00.000Z", text: "Old duplicate" },
    { ts: "2026-11-28T12:00:00.001Z", text: "Next slot" },
    { ts: "hand-edited timestamp", text: "Older accepted data" },
  ];
  reviseAnnotation(item, q, { answers: old });
  try {
    setSystemTime(new Date("2026-11-28T12:00:00Z"));
    const { question } = await answerQuestion(lib, q.id, { text: "New answer" });
    expect(question.answers!.slice(0, 4)).toEqual(old);
    expect(question.answers![4]!.ts).toBe("2026-11-28T12:00:00.002Z");
  } finally {
    setSystemTime();
  }
});

describe("questions → answers and sources (D75)", () => {
  test("contributions build up from several sources; a contribution links its source", async () => {
    const lib = await tempLibrary();
    const { annotation: q } = await addSnippet(lib, { text: "How long should the gap be?", intent: "question", skills: ["learning"] });
    const a = await addText(lib, ARTICLE, { skills: ["learning"] });
    const b = await addText(lib, "# Gaps\n\nLonger gaps cost a little, shorter ones a lot.\n", { skills: ["learning"] });
    await answerQuestion(lib, q.id, { text: "About 10% of the delay.", item: a.meta.id, quote: "a tenth of the time" });
    const { question } = await answerQuestion(lib, q.id, { text: "Err long.", item: b.meta.id });
    expect(question.status).toBe("open");
    const [view] = listQuestions(lib, { skill: "learning" });
    expect(view!.answers.map((c) => [c.text, c.item_title])).toEqual([["About 10% of the delay.", "Spacing"], ["Err long.", "Gaps"]]);
    expect(view!.answers[0]!.quote).toBe("a tenth of the time");

    const ts = view!.answers[1]!.ts;
    await answerQuestion(lib, q.id, { remove: ts });
    expect(findAnnotation(lib, q.id).annotation.answers).toHaveLength(1);
  });

  test("an answer contribution resolves its archived source (F906)", async () => {
    const lib = await tempLibrary();
    const { annotation: q } = await addSnippet(lib, { text: "How long should the gap be?", intent: "question", skills: ["learning"] });
    const source = await addText(lib, ARTICLE, { skills: ["learning"] });
    await matchQuestion(lib, source.meta.id, q.id);
    await answerQuestion(lib, q.id, { text: "About a tenth of the delay.", item: source.meta.id, done: true });
    await setItemArchived(lib, source.meta.id, true);

    const [view] = listQuestions(lib, { skill: "learning" });
    expect(view!.answers[0]).toMatchObject({ item: source.meta.id, item_title: "Spacing" });
    expect(view!.matches).toEqual([]);
  });

  test("a contribution can be rewritten in place: same place, same source, new words", async () => {
    const lib = await tempLibrary();
    const { annotation: q } = await addSnippet(lib, { text: "How long should the gap be?", intent: "question" });
    const a = await addText(lib, ARTICLE);
    await answerQuestion(lib, q.id, { text: "About 10%.", item: a.meta.id });
    await answerQuestion(lib, q.id, { text: "Err long." });
    const ts = findAnnotation(lib, q.id).annotation.answers![0]!.ts;
    const { question } = await answerQuestion(lib, q.id, { edit: ts, text: "About a tenth of the delay." });
    expect(question.answers!.map((c) => [c.text, c.item])).toEqual([["About a tenth of the delay.", a.meta.id], ["Err long.", undefined]]);
    expect(question.answers![0]!.ts).toBe(ts);
    await expect(answerQuestion(lib, q.id, { edit: ts })).rejects.toThrow(/--text/);
    await expect(answerQuestion(lib, q.id, { edit: "nope", text: "x" })).rejects.toThrow(/no contribution/);
  });

  test("Answered closes it; Answered + card also asks enrich for a card from his answer", async () => {
    const lib = await tempLibrary();
    const { item, annotation: q } = await addSnippet(lib, { text: "Why space practice?", intent: "question" });
    await expect(answerQuestion(lib, q.id, { card: true })).rejects.toThrow(/write one first/);
    expect(pendingHighlights(findItem(lib, item.meta.id), [])).toHaveLength(0);
    const { question } = await answerQuestion(lib, q.id, { text: "Forgetting a little makes recall stronger.", card: true });
    expect(question).toMatchObject({ status: "done", card: true });
    expect(pendingHighlights(findItem(lib, item.meta.id), []).map((a) => a.id)).toEqual([q.id]);
    await expect(answerQuestion(lib, q.id, {})).rejects.toThrow(/nothing to do/);
  });

  test("open questions come first, then the newest asked; answering one moves it below the open ones", async () => {
    const lib = await tempLibrary();
    const ask = async (text: string) => (await addSnippet(lib, { text, intent: "question" })).annotation.id;
    const ids = [await ask("Why space practice?"), await ask("Why mix topics?"), await ask("Why test yourself?"), await ask("Why sleep on it?")];
    const listed = () => listQuestions(lib).map((q) => ids.indexOf(q.id));
    expect(listed()).toEqual([3, 2, 1, 0]);
    await answerQuestion(lib, ids[3]!, { done: true });
    await answerQuestion(lib, ids[1]!, { done: true });
    expect(listed()).toEqual([2, 0, 3, 1]);
  });

  test("a source lists questions of its skills, asked in it, or matched to it; Not answered here drops a match", async () => {
    const lib = await tempLibrary();
    const { annotation: mine } = await addSnippet(lib, { text: "How long should the gap be?", intent: "question", skills: ["learning"] });
    const { annotation: far } = await addSnippet(lib, { text: "Do agents need memory?", intent: "question", skills: ["ai"] });
    const { annotation: unrelated } = await addSnippet(lib, { text: "What is a good hook?", intent: "question", skills: ["storytelling-writing"] });
    const src = await addText(lib, ARTICLE, { skills: ["learning"] });
    await matchQuestion(lib, src.meta.id, far.id, { quote: "a tenth of the time", start: 20 });
    const here = listQuestions(lib, { item: src.meta.id });
    expect(Object.fromEntries(here.map((q) => [q.id, q.here]))).toEqual({ [mine.id]: "skill", [far.id]: "match" });
    expect(here.find((q) => q.id === far.id)!.matches).toEqual([{ item: src.meta.id, title: "Spacing", quote: "a tenth of the time", start: 20 }]);
    expect(here.some((q) => q.id === unrelated.id)).toBe(false);

    await matchQuestion(lib, src.meta.id, far.id, { drop: true });
    expect(listQuestions(lib, { item: src.meta.id }).map((q) => q.id)).toEqual([mine.id]);
    expect(findItem(lib, src.meta.id).meta.question_matches).toBeUndefined();
  });
});

test("a piece of an answer changed elsewhere since is neither rewritten nor removed, and one put back keeps its time", async () => {
  const lib = await tempLibrary();
  const { annotation: q } = await addSnippet(lib, { text: "Why space practice?", intent: "question" });
  const ts = (await answerQuestion(lib, q.id, { text: "First words" })).question.answers![0]!.ts;
  await answerQuestion(lib, q.id, { edit: ts, text: "Second words", ifText: "First words" });
  await answerQuestion(lib, q.id, { edit: ts, text: "Corrected on the iPhone" });
  await expect(answerQuestion(lib, q.id, { edit: ts, text: "First words", ifText: "Second words" })).rejects.toThrow(ANSWER_CHANGED);
  await expect(answerQuestion(lib, q.id, { remove: ts, ifText: "Second words" })).rejects.toThrow(ANSWER_CHANGED);
  await answerQuestion(lib, q.id, { remove: ts, ifText: "Corrected on the iPhone" });
  await expect(answerQuestion(lib, q.id, { remove: ts, ifText: "Corrected on the iPhone" })).rejects.toThrow(ANSWER_CHANGED);
  const put = { text: "Corrected on the iPhone", at: ts };
  expect((await answerQuestion(lib, q.id, put)).question.answers!.map((a) => a.ts)).toEqual([ts]);
  const twice = (await answerQuestion(lib, q.id, put)).question.answers!.map((a) => a.ts);
  expect(new Set(twice).size).toBe(2); // a time already taken is never shared
  await expect(answerQuestion(lib, q.id, { text: "x", at: "soon" })).rejects.toThrow("--at");
});
