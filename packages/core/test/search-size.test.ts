import { expect, test } from "bun:test";
import { createItem } from "../src/items.ts";
import { openIndex } from "../src/db.ts";
import { tempLibrary } from "./helpers.ts";

// FTS5's snippet() reads the whole row around every match: ⌘K over the stress library's 6 MB book took 31 s, the
// 6-hour transcript 0.6 s (F926). A long source's snippet is cut from its text instead.
test("search over a 3 MB source answers in a second, with a snippet around the words it found", async () => {
  const lib = await tempLibrary();
  const para = "Spacing your practice beats cramming because retrieval strengthens memory over the long run.\n\n";
  await createItem(lib, { type: "epub", title: "A very long book", body: `# A very long book\n\n${para.repeat(32_000)}` });
  await createItem(lib, { type: "article", title: "A short one", body: "# A short one\n\nRetrieval practice works.\n" });
  const index = openIndex(lib);
  const t0 = performance.now();
  const hits = index.search("retrieval practice");
  const ms = performance.now() - t0;
  index.close();
  const book = hits.find((h) => h.title === "A very long book")!;
  expect(book.snippet).toContain("[retrieval]");
  expect(book.snippet).toContain("[practice]");
  expect(book.snippet.length).toBeLessThan(200);
  expect(hits.find((h) => h.title === "A short one")!.snippet).toContain("[Retrieval] [practice]");
  expect(ms).toBeLessThan(1000);
}, 60_000);

test("a long source's snippet reads as FTS5's does: words around the first match, each match in brackets", async () => {
  const { snippetIn } = await import("../src/db.ts");
  expect(snippetIn("Intro.\n\nSpaced (retrieval) practice is the core idea of this whole chapter, and more words follow here", ["retrieval", "practice"]))
    .toBe("Intro.\nSpaced ([retrieval]) [practice] is the core idea of this whole chapter,…");
  // The break before a heading stays: without it the app can't tell its "##" from his own words, and ⌘K showed it.
  const book = `${"Practice spread over days lasts. ".repeat(9)}\n\n## Chapter 1\n\nPractice spread over months lasts longer.\n\n## Chapter 2\n`;
  expect(snippetIn(book, ["months"])).toBe("…1\nPractice spread over [months] lasts longer.\n## Chapter 2");
  expect(snippetIn(book, ["chapter"])).toBe("…over days lasts.\n## [Chapter] 1\nPractice spread over months lasts longer.…");
  expect(snippetIn("No match here", ["c++"])).toBe("");
  expect(snippetIn("Use C++ daily", ["c++"])).toBe("Use [C++] daily");
});

test("a long source's snippet finds a word with its accent off and a c++ as the whole word, as the search does", async () => {
  const { snippetIn } = await import("../src/db.ts");
  expect(snippetIn("Cramming and coffee at the Café, then C++ code", ["cafe"])).toBe("…and coffee at the [Café], then C++ code");
  expect(snippetIn("Cramming and coffee at the Café, then C++ code", ["c++"])).toBe("…at the Café, then [C++] code");
});

test("a long source's snippet is the place where the words asked for stand together, not the first word that starts like one", async () => {
  const { snippetIn } = await import("../src/db.ts");
  const book = `The sound of approaching footsteps, or the rustling of the wind. ${"A line between. ".repeat(20)}The words foot, feet, mouse, mice change their vowel.`;
  expect(snippetIn(book, ["foot", "feet"])).toContain("[foot], [feet], mouse");
  // A word that begins another he asked for doesn't stand in for it.
  expect(snippetIn(`The theme of the text. ${"A line between. ".repeat(20)}This is the theory of tides.`, ["the", "theory"])).toContain("[the] [theory] of tides");
});

// ⌘K lists some sources by title already: their matches took all 20 places and no other source showed (2026-12-11).
test("sources left out of a search give their places to the rest", async () => {
  const lib = await tempLibrary();
  const named = [];
  for (let i = 0; i < 3; i++) named.push(await createItem(lib, { type: "article", title: `Retrieval ${i}`, body: "Retrieval, retrieval.\n" }));
  const other = await createItem(lib, { type: "article", title: "On memory", body: "A long word about sleep, then retrieval once.\n" });
  const index = openIndex(lib);
  expect(index.search("retrieval", 3).map((h) => h.item)).not.toContain(other.meta.id);
  expect(index.search("retrieval", 3, false, undefined, named.map((n) => n.meta.id)).map((h) => h.item)).toEqual([other.meta.id]);
  index.close();
});

// "self-consistency" was asked as two words: a paper was found for "self-regulation" and opened there.
test("a hyphenated word is searched as one word, in a short source and a long one, by its start too", async () => {
  const lib = await tempLibrary();
  const text = "Working memory helps self-regulation. Consistency matters.\n\nWe also build a self-consistency baseline.\n";
  await createItem(lib, { type: "article", title: "Short", body: text });
  await createItem(lib, { type: "article", title: "Long", body: text + "\n" + "Filler words here.\n\n".repeat(6000) });
  await createItem(lib, { type: "article", title: "Apart", body: "Few-shot self-rationalization. Consistency.\n" });
  const index = openIndex(lib);
  for (const q of ["self-consistency", "self-consis", "self\u2011consistency"]) {
    const hits = index.search(q);
    expect(hits.map((h) => h.title).sort()).toEqual(["Long", "Short"]);
    for (const h of hits) expect(h.snippet.replace(/[[\]]/g, "")).toContain("a self-consistency baseline");
  }
  expect(index.search("few-shot baseline")).toEqual([]);
  expect(index.search("self-").length).toBe(3);
  index.close();
});

test("a word in the address of a picture or a link is no match, and what they say is", async () => {
  const lib = await tempLibrary();
  await createItem(lib, { type: "article", title: "Tantrums", body: "![A calm child](https://img.example/x(1)?src=IyL&size=huge_jpg)\n\nMost end with a hug, says [one study](https://hugs.example/hugging). See f(hug).\n" });
  const index = openIndex(lib);
  expect(index.search("hug")[0]!.snippet).toContain("end with a [hug], says");
  expect(index.search("huge")).toEqual([]);
  expect(index.search("hugging")).toEqual([]);
  expect(index.search("calm")).toHaveLength(1);
  expect(index.search("study")).toHaveLength(1);
  index.close();
});
