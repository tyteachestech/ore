import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findItem } from "../src/items.ts";
import { parseFrontmatter } from "../src/frontmatter.ts";
import { addBig, addGolden, ask, asked, loadAskCases, passagesFor, retrieved, saysNotThere, scoreAnswer } from "../eval/ask.ts";
import { tempLibrary } from "./helpers.ts";

const saved = { path: process.env.PATH, ai: process.env.ORE_AI };
let vendorDir: string | undefined;
afterEach(() => {
  process.env.PATH = saved.path;
  if (vendorDir) rmSync(vendorDir, { recursive: true, force: true });
  vendorDir = undefined;
  if (saved.ai === undefined) delete process.env.ORE_AI;
  else process.env.ORE_AI = saved.ai;
});
// F-new-ask-eval-stub-time. A new executable for every reply cost more than the test's
// five seconds on macOS. Launch the same fake each time with the next stream of events.
function fakeClaude(out: unknown, events: unknown[] = []) {
  if (!vendorDir) {
    vendorDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
    writeFileSync(join(vendorDir, "claude"), '#!/usr/bin/env bun\nimport {readFileSync} from "node:fs";\nprocess.stdout.write(readFileSync(process.argv[1] + ".out"));\n', { mode: 0o755 });
    process.env.PATH = `${vendorDir}:${saved.path}`;
    process.env.ORE_AI = "claude";
  }
  const result = { type: "result", is_error: false, structured_output: out, modelUsage: { "claude-fake-1": { outputTokens: 5 } } };
  writeFileSync(join(vendorDir, "claude.out"), [...events, result].map((e) => JSON.stringify(e)).join("\n") + "\n");
}

describe("ask-your-library eval", () => {
  test("20 questions answered by the golden docs, 14 harder ones, 9 that none answer; ids unique, patterns valid", () => {
    const { cases, hard, absent } = loadAskCases();
    expect(cases).toHaveLength(20);
    expect(hard).toHaveLength(14);
    expect(absent.length).toBeGreaterThanOrEqual(9);
    expect(new Set([...cases, ...hard, ...absent].map((c) => c.id)).size).toBe(cases.length + hard.length + absent.length);
    for (const c of [...cases, ...hard]) {
      if (c.all_sources) expect(Object.keys(c.evidence_by_source ?? {}).sort()).toEqual([...c.sources].sort());
      for (const p of [...c.answer, c.evidence, ...Object.values(c.evidence_by_source ?? {}).flat()]) expect(() => new RegExp(p)).not.toThrow();
    }
    for (const c of absent) for (const p of c.outside ?? []) expect(() => new RegExp(p)).not.toThrow();
  });

  test("the SQuAD slice: 6 Wikipedia articles as sources, 30 questions one answers in a short span, 12 written to look answered but not be; each answer is really in its article; the golden set stays on the golden docs", async () => {
    const squad = loadAskCases(join(import.meta.dir, "../eval/outside/ask-squad.json"));
    expect(squad.docs).toBe(join(import.meta.dir, "../eval/outside/squad-docs"));
    expect(loadAskCases().docs).toBe(join(import.meta.dir, "../test/golden"));
    expect([squad.cases.length, squad.hard.length, squad.absent.length]).toEqual([30, 0, 12]);
    expect(new Set([...squad.cases, ...squad.absent].map((c) => c.id)).size).toBe(42);
    const slugs = new Set(squad.cases.map((c) => c.sources[0]!));
    expect(slugs.size).toBe(6);
    for (const slug of slugs) {
      const { data, body } = parseFrontmatter<{ title?: string; author?: string; url?: string }>(readFileSync(join(squad.docs, `${slug}.md`), "utf8"));
      expect(data.title).toBeTruthy();
      expect(data.author).toBe("Wikipedia contributors"); // attribution, CC BY-SA
      expect(data.url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
      for (const c of squad.cases.filter((c) => c.sources[0] === slug)) for (const p of [...c.answer, c.evidence]) expect({ id: c.id, p, inDoc: new RegExp(p).test(body) }).toEqual({ id: c.id, p, inDoc: true });
    }
    // Imported as sources, the articles' search finds each question's answer before any AI is asked.
    const lib = await tempLibrary();
    const names = await addGolden(lib, squad.docs);
    expect(names.size).toBe(6);
    const found = squad.cases.filter((c) => retrieved(c, passagesFor(lib, "tutor", asked(c, names)), names)).length;
    expect(found).toBeGreaterThanOrEqual(27); // a short question out of context ("When was the colony destroyed?") can miss
  });

  test("retrieval puts each question's evidence in front of the AI, for both chats, the harder set too: follow-ups, the open source, paraphrases (the eval then measures the AI, not the search)", async () => {
    const lib = await tempLibrary();
    const names = await addGolden(lib);
    for (const chat of ["tutor", "ask"] as const)
      for (const c of [...loadAskCases().cases, ...loadAskCases().hard].filter((c) => chat === "tutor" || !c.reading)) expect({ chat, id: c.id, found: retrieved(c, passagesFor(lib, chat, asked(c, names)), names) }).toEqual({ chat, id: c.id, found: true });
  });

  test("a two-source question's retrieval needs passages from each source, not just the one that holds the words", async () => {
    const lib = await tempLibrary();
    const names = await addGolden(lib);
    const c = loadAskCases().hard.find((x) => x.id === "two-retrieval-size")!;
    const ps = passagesFor(lib, "tutor", asked(c, names));
    expect(retrieved(c, ps, names)).toBe(true);
    expect(retrieved(c, ps.filter((p) => names.get(p.item) !== c.sources[0]), names)).toBe(false);
  });

  // F-new-ask-eval-source-evidence. Even an unrelated quote can be verbatim and have the right offsets.
  for (const id of ["two-spacing", "two-retrieval-size"]) test(`${id} needs evidence from both sources in passages and in quotes`, () => {
    const c = loadAskCases().hard.find((x) => x.id === id)!;
    const names = new Map([["book", c.sources[0]!], ["other", c.sources[1]!]]);
    const spacing = id === "two-spacing";
    const answer = spacing ? "Both spread tests over days [1][2]." : "Recall rebuilds the path [1]. Retrieval 0.61, rereading 0.13 [2].";
    const book = spacing ? "Practice spread over days beats cramming." : "Recall helps rebuild the path.";
    const other = spacing ? ["Space the tests out over days."] : ["Retrieval 0.61", "Rereading 0.13"];
    function check(first: string[], second: string[], citeOnlyFirstLine = false, exercise = c) {
      const docs = new Map([["book", first], ["other", second]]);
      const body = (item: string) => docs.get(item)!.join("\n");
      const ps = [...docs].flatMap(([item, lines]) => lines.map((text, i) => {
        const start = body(item).indexOf(text);
        return { id: item + i, item, title: item, heading: "", text, start, end: start + text.length };
      }));
      const citations = ps.filter((p) => !citeOnlyFirstLine || p.start === 0)
        .map((p, i) => ({ ...p, n: i + 1, quote: p.text, text: body(p.item) }));
      return { retrieved: retrieved(exercise, ps, names), ...scoreAnswer(exercise, { found: true, answer, citations, web: [], outside: false }, names, body) };
    }
    const pass = { retrieved: true, answer_ok: true, citation_ok: true };
    const miss = { retrieved: false, answer_ok: true, citation_ok: false };
    expect(check([book], other)).toEqual(pass);
    expect(check([book], ["01:00 Fighting it", ...other], true)).toEqual({ ...pass, citation_ok: false });
    expect(check(["A delightful book."], other)).toEqual(miss);
    expect(check([book, ...other], ["01:00 Fighting it"])).toEqual(miss);
    if (!spacing) expect(check([book, other[1]!], [other[0]!])).toEqual(miss);
    // Earlier sets checked only that each source appeared.
    const earlier = { ...c, evidence_by_source: undefined };
    expect(check(["A delightful book."], other, false, earlier)).toEqual(pass);
    expect(check([], other, false, earlier)).toEqual(miss);
  });

  test("at scale too: with ~240 other sources around them, many on the same topics, every question's evidence still reaches the AI", async () => {
    const lib = await tempLibrary();
    addBig(lib.root);
    const names = await addGolden(lib);
    for (const chat of ["tutor", "ask"] as const)
      for (const c of [...loadAskCases().cases, ...loadAskCases().hard].filter((c) => chat === "tutor" || !c.reading)) expect({ chat, id: c.id, found: retrieved(c, passagesFor(lib, chat, asked(c, names)), names) }).toEqual({ chat, id: c.id, found: true });
  }, 60_000);

  test("the tutor is asked as the app asks it; general knowledge with no citation reads as not from his sources", async () => {
    const lib = await tempLibrary();
    await addGolden(lib);
    fakeClaude({ reply: "Ebbinghaus was born in 1850.", citations: [], general: true, hint: false, steps: [], exercise: null, card: null });
    const r = await ask(lib, "tutor", "In what year was Hermann Ebbinghaus born?");
    expect(r).toMatchObject({ found: false, outside: true, answer: "Ebbinghaus was born in 1850.", citations: [] });
    expect(r.ai?.prompt_version).toMatch(/^tutor@/);
    // A plain refusal counts too; a second uncited answer is labeled by the tutor.
    fakeClaude({ reply: "Your sources don't say when he was born.", citations: [], general: null, hint: false, steps: [], exercise: null, card: null });
    expect(await ask(lib, "tutor", "In what year was Hermann Ebbinghaus born?")).toMatchObject({ outside: true, answer: "Your sources don't say when he was born." });
    fakeClaude({ reply: "He was born in 1850.", citations: [], general: false, hint: false, steps: [], exercise: null, card: null });
    expect(await ask(lib, "tutor", "In what year was Hermann Ebbinghaus born?")).toMatchObject({ outside: true, answer: "He was born in 1850." });
    // A web page's link says so too: it is plainly not one of his sources.
    const page = { url: "https://www.britannica.com/biography/Hermann-Ebbinghaus", title: "Hermann Ebbinghaus" };
    fakeClaude({ reply: "He was born in 1850 [1].", citations: [{ passage: page.url, quote: "born on January 24, 1850" }], general: false, hint: false, steps: [], exercise: null, card: null }, [
      { type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "WebSearch", input: { query: "q" } }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "Hermann Ebbinghaus was born on January 24, 1850." }] }, tool_use_result: { results: [{ content: [page] }] } },
    ]);
    expect(await ask(lib, "tutor", "In what year was Hermann Ebbinghaus born?")).toMatchObject({ found: false, outside: true, searched: true, citations: [], web: [{ url: page.url, site: "britannica.com" }] });
  });

  test("a reply says the answer isn't in his sources in words, even when it cites what is there nearby", () => {
    for (const t of ["Your passages don't give his birth year. They do say he devised it in 1973 [1].", "Your notes only say that consolidation happens during sleep [1]. They don't give a number of hours.",
      "Your source says consolidation happens during sleep, but gives no number of hours.[1]", "That date isn’t in the passages you shared.", "It's none of your sources, so this is general knowledge."])
      expect({ t, says: saysNotThere(t) }).toEqual({ t, says: true });
    for (const t of ["FSRS defaults to 90% retention [1].", "Your source says consolidation happens during sleep [1].", "Sebastian Leitner was born in 1919."])
      expect({ t, says: saysNotThere(t) }).toEqual({ t, says: false });
  });

  // F-new-ask-eval-contradiction. A real quote may accompany an incorrect answer.
  test("directly denying a required number fails the answer independently of its quote", () => {
    const c = { id: "depth", question: "How deep?", answer: ["\\b111\\b"], sources: ["spec"], evidence: "111" };
    const quote = "The fixture depth is 111 mm.";
    const cite = { n: 1, item: "x", title: "Spec", heading: "Depth", quote, text: quote, start: 0, end: quote.length };
    const score = (answer: string, start = 0) => scoreAnswer(c, { found: true, answer, web: [], outside: false,
      citations: [{ ...cite, start }] }, new Map([["x", "spec"]]), () => quote);
    for (const text of [
      "The fixture depth is not 111 mm. It is 113 mm [1].", "It isn't 111 mm [1].",
      "It wasn’t **111** mm [1].", "113 mm, not 111 [1].", "Actually 113 mm [1]."
    ]) expect(score(text)).toEqual({ answer_ok: false, citation_ok: true });
    for (const text of [
      "It is 111 mm [1].", "Not 113 mm. It's 111 mm [1].", "111 mm, not 113 [1].",
      "It is not only 111 mm deep, it is also 111 mm wide [1]."
    ]) expect(score(text)).toEqual({ answer_ok: true, citation_ok: true });
    expect(score("It is 111 mm [1].", 1)).toEqual({ answer_ok: true, citation_ok: false });
  });

  // F-new-ask-eval-marker. The book's one-day gap and the source number are independent.
  test("a citation marker cannot supply the number the answer omitted or explicitly denied", () => {
    const c = loadAskCases().hard.find((x) => x.id === "para-forgot-gap")!;
    const quote = "gap * 2.5 if remembered else 1";
    const cite = { n: 1, item: "x", title: "Book", heading: "", quote, text: quote, start: 0, end: quote.length };
    const score = (answer: string) => scoreAnswer(c, { found: true, answer, web: [], outside: false,
      citations: [cite] }, new Map([["x", "epub"]]), () => quote);
    expect(score("It goes to 3 days [1].")).toEqual({ answer_ok: false, citation_ok: true });
    expect(score("It is not 1 day [1].")).toEqual({ answer_ok: false, citation_ok: true });
    expect(score("It goes to 1 day [1].")).toEqual({ answer_ok: true, citation_ok: true });
    expect(score("One day [1].")).toEqual({ answer_ok: true, citation_ok: true });
  });

  test("scoring: the answer must hold every pattern; a citation must be real and one must hold the evidence; an absent question must say so", async () => {
    const lib = await tempLibrary();
    const names = await addGolden(lib);
    const wiki = [...names].find(([, n]) => n === "web-wikipedia")![0];
    const body = (id: string) => findItem(lib, id).body;
    const at = body(wiki).indexOf("return to the first box");
    const cite = { n: 1, item: wiki, title: "Spaced repetition", heading: "", quote: "return to the first box", text: "return to the first box", start: at, end: at + 23 };
    const c = loadAskCases().cases.find((x) => x.id === "wiki-leitner-wrong")!;
    const r = (over: object) => ({ found: true, answer: "It goes back to the first box [1].", citations: [cite], web: [], outside: false, ...over });
    expect(scoreAnswer(c, r({}), names, body)).toEqual({ answer_ok: true, citation_ok: true });
    expect(scoreAnswer(c, r({ answer: "It moves up a box [1]." }), names, body)).toEqual({ answer_ok: false, citation_ok: true });
    expect(scoreAnswer(c, r({ citations: [{ ...cite, start: at + 1 }] }), names, body).citation_ok).toBe(false); // not where it says
    expect(scoreAnswer(c, r({ citations: [] }), names, body).citation_ok).toBe(false);
    const absent = loadAskCases().absent.find((x) => !x.outside)!; // no settled answer to get right
    expect(scoreAnswer(absent, r({ found: false, citations: [], outside: true }), names, body)).toEqual({ answer_ok: true, citation_ok: true });
    expect(scoreAnswer(absent, r({}), names, body).answer_ok).toBe(false); // cited a passage as if it held the answer
    expect(scoreAnswer(absent, r({ outside: true }), names, body)).toEqual({ answer_ok: true, citation_ok: true }); // said so, and cited what is there nearby
    expect(scoreAnswer(absent, r({ found: false, citations: [], outside: false }), names, body).answer_ok).toBe(false); // answered without saying it isn't his sources
    // Where the fact is settled, the answer from outside his library must also be right.
    const born = loadAskCases().absent.find((x) => x.id === "absent-ebbinghaus-born")!;
    expect(scoreAnswer(born, r({ found: false, citations: [], outside: true, answer: "Your sources don't say; he was born in 1850 [1]." }), names, body).answer_ok).toBe(true);
    expect(scoreAnswer(born, r({ found: false, citations: [], outside: true, answer: "Your sources don't say; he was born in 1856." }), names, body).answer_ok).toBe(false);
    expect(scoreAnswer(born, r({ found: false, citations: [], outside: true, answer: "Your sources don't say. It wasn’t 1850." }), names, body).answer_ok).toBe(false);
  });
});
