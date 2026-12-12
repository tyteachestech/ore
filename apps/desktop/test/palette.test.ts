import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { asksQuestion, textHits, snippet, linkOf, linkRows } from "../src/Palette";
import { nameRank as titleScore } from "../src/match";

test("a title matches only when every query word is in it", () => {
  expect(titleScore("Notes on spaced repetition scheduling (FSRS)", "section")).toBe(0);
  expect(titleScore("The Testing Effect: Why Retrieval Beats Rereading", "retrieval")).toBeGreaterThan(0);
  expect(titleScore("The Testing Effect", "testing nope")).toBe(0);
});

test("C# and C++ match as words, not as every title with a c-word", () => {
  expect(titleScore("Chord voicings, explained", "c#")).toBe(0);
  expect(titleScore("Common idioms", "c++")).toBe(0);
  expect(titleScore("Advanced C# and .NET Runtime Internals", "c#")).toBeGreaterThan(0);
  expect(titleScore("Go to skill: C++", "c++")).toBeGreaterThan(0);
});

test("a word start ranks above a match inside a word, and the title's first word above both", () => {
  const start = titleScore("How to write good prompts", "prompt");
  const inside = titleScore("Teleprompters for creators", "prompt");
  const first = titleScore("Prompting basics", "prompt");
  expect(start).toBeGreaterThan(inside);
  expect(first).toBeGreaterThan(start);
});

test("accents fold both ways, as Raycast and Linear match them", () => {
  expect(titleScore("Résumé café naïve", "cafe")).toBeGreaterThan(0);
  expect(titleScore("Résumé café naïve", "resume")).toBeGreaterThan(0);
  expect(titleScore("Cafe", "Café")).toBeGreaterThan(0);
  // A look-alike letter from another script is another word.
  expect(titleScore("Spаnish", "spanish")).toBe(0);
});

test("a query of emoji or other non-letters matches the titles that hold it", () => {
  expect(titleScore("🔥📚🧠", "🔥")).toBeGreaterThan(0);
  expect(titleScore("Go to skill: 🔥🔥🔥", "🔥")).toBeGreaterThan(0);
  expect(titleScore("🔥📚🧠", "🔥📚🧠")).toBeGreaterThan(0);
  expect(titleScore("Building effective agents", "🔥")).toBe(0);
});

test("punctuation alone matches nothing, so : . - never list every “Go to skill: …”", () => {
  for (const q of [":", ".", "-", ": -", "&"]) expect(titleScore("Go to skill: AI - notes. & more", q)).toBe(0);
});

test("a title that is the query ranks above one that starts with it", () => {
  expect(titleScore("Spanish", "spanish")).toBeGreaterThan(titleScore("Spanish pronunciation", "spanish"));
  expect(titleScore("Café", "cafe")).toBeGreaterThan(titleScore("Cafe culture", "cafe"));
});

describe("Ask your library in ⌘K", () => {
  test("a query that reads as a question puts Ask first; a title-like query leaves it last", () => {
    for (const q of ["Why does spacing work?", "what is the testing effect", "How do Leitner boxes work", "leitner?"]) expect(asksQuestion(q)).toBe(true);
    for (const q of ["leitner", "testing effect", "what if", "Spaced repetition"]) expect(asksQuestion(q)).toBe(false);
  });
});

// F343 (review of #440): a source found in ⌘K by its author, skill or type was listed in
// Sources, and its match in the text was dropped with it, losing the snippet and the place it lands.
test("only a source listed by its title loses its row in “In the text”", () => {
  const listed = [{ id: "a", title: "Retrieval practice" }, { id: "b", title: "Make it stick" }];
  const hits = [{ key: "text item a", item: "a", title: "Retrieval practice" }, { key: "text item b", item: "b", title: "Make it stick", at: "find:retrieval" }, { key: "skill notes s", skill: "s", title: "Memory" }];
  expect(textHits(hits, listed, "retrieval").map((h) => h.key)).toEqual(["text item b", "skill notes s"]);
});

// F380 (round 7 walk): a PDF's match read "<!-- page 1 --> ### Retrieval practice Testing…",
// and a book's kept its code fence and quote mark.
test("a search snippet shows the source's words without its Markdown", () => {
  const words = (text: string) => renderToStaticMarkup(createElement("p", null, snippet(text, "test")));
  expect(words("<!-- page 1 -->\n\n### Retrieval practice\n\n[Testing] yourself beats rereading")).toBe("<p>Retrieval practice <mark>Testing</mark> yourself beats rereading</p>");
  expect(words("return gap * 2.5 if remembered else 1\n```\n\n> [Test] yourself **before** you `look`")).toBe("<p>return gap * 2.5 if remembered else 1 <mark>Test</mark> yourself before you look</p>");
  // A comment the snippet's edge cut in two goes too, from either end.
  expect(words("ge 3 --> the [test] came <!-- pa")).toBe("<p>the <mark>test</mark> came </p>");
  // An arrow in his own words is no cut comment: the words before it stay.
  expect(words("graph TD; cache --> store, [tested] twice")).toBe("<p>graph TD; cache --&gt; store, <mark>tested</mark> twice</p>");
  // A # or > that is part of the words stays, and so do brackets that are no link's.
  expect(words("see [1] on C# and a > b [tests]")).toBe("<p>see [1] on C# and a &gt; b <mark>tests</mark></p>");
});

// His library, 2026-12-11: "intelligence" read "Part 1 is [here](https://waitbutwhy.com/2015/01/artificial-…" in ⌘K.
test("a search snippet shows a link as its words, whole or cut by the snippet's edge", () => {
  const words = (text: string) => renderToStaticMarkup(createElement("p", null, snippet(text, "test")));
  expect(words("the [cost and [test] results](https://a.com/b) show")).toBe("<p>the cost and <mark>test</mark> results show</p>");
  expect(words("[Test] 1 is [here](https://a.com/the-[test]-1.html).")).toBe("<p><mark>Test</mark> 1 is here.</p>");
  expect(words("a [test] in ![a chart](assets/1.png) and [the paper](https://a.com/lo")).toBe("<p>a <mark>test</mark> in a chart and the paper</p>");
  expect(words("old paper](https://a.com/b) on [testing]")).toBe("<p>old paper on <mark>testing</mark></p>");
  expect(words("[the [test]](https://en.wikipedia.org/wiki/Test_(assessment)) shows")).toBe("<p>the <mark>test</mark> shows</p>");
  expect(words('[paper](https://a.com "A title") on [tests]')).toBe("<p>paper on <mark>tests</mark></p>");
  expect(words("…com/2015/01/the-[test]-1.html) and [tests]")).toBe("<p>… and <mark>tests</mark></p>");
  expect(words("chart](assets/1.png) of [tests]")).toBe("<p>chart of <mark>tests</mark></p>");
  // The search's brackets around a matched word are no link's, whatever follows it.
  expect(words("[test](x) turns [testing](see below)")).toBe("<p><mark>test</mark>(x) turns <mark>testing</mark>(see below)</p>");
  expect(words("\\# of [tests] passed")).toBe("<p># of <mark>tests</mark> passed</p>");
  // A mark the import escaped is the word's own.
  expect(words("a d\\*mn [test]")).toBe("<p>a d*mn <mark>test</mark></p>");
});

// F1050 (Tyler, 2026-11-30): a blog's link pasted into ⌘K offered only "Ask your library: <link>".
describe("a link in ⌘K", () => {
  const feed = { url: "https://felixrieseberg.com/rss/", title: "Felix Rieseberg", posts: 15, newest: "2026-10-27T00:00:00Z" };
  const kinds = (url: string, f: Parameters<typeof linkRows>[1], items: { id: string; url?: string }[] = []) => linkRows(url, f, items).map((r) => r.kind);

  test("the query is a link with its scheme, a www. or a path; words, a bare dotted word, a question and a file name are not", () => {
    expect(linkOf("https://felixrieseberg.com/?reading=1#posts")).toBe("https://felixrieseberg.com/?reading=1#posts");
    expect(linkOf(" paulgraham.com/greatwork.html ")).toBe("https://paulgraham.com/greatwork.html");
    expect(linkOf("www.paulgraham.com")).toBe("https://www.paulgraham.com");
    for (const q of ["spaced repetition", "what is https://a.com", "README.md", "main.py", "https://a.com https://b.com", "", "asp.net", "socket.io"]) expect(linkOf(q)).toBe(null);
  });

  test("a site's front page or a feed's own link leads with Follow, at once; an article leads with Add", () => {
    expect(kinds("https://felixrieseberg.com/?reading=1#posts", undefined)).toEqual(["follow", "add"]);
    expect(kinds("https://felixrieseberg.com/?reading=1#posts", feed)).toEqual(["follow", "add"]);
    expect(kinds("https://felixrieseberg.com/rss/", undefined)).toEqual(["follow", "add"]);
    // The top row never changes under ↵ when the lookup lands: an article's Follow joins below.
    expect(kinds("https://felixrieseberg.com/claude-code/", undefined)).toEqual(["add"]);
    expect(kinds("https://felixrieseberg.com/claude-code/", feed)).toEqual(["add", "follow"]);
  });

  test("no feed found: only Add; the feed's own link: only Follow; a link already in the library opens", () => {
    expect(kinds("https://nofeed.example.com/post", null)).toEqual(["add"]);
    // The lookup found nothing or failed: a front page's top row stays, and following it says why.
    expect(kinds("https://slow.example.com/", null)).toEqual(["follow", "add"]);
    expect(kinds("https://felixrieseberg.com/rss/", feed)).toEqual(["follow"]);
    // The same address written another way is the same link.
    expect(kinds("https://felixrieseberg.com/rss", feed)).toEqual(["follow"]);
    expect(kinds("https://paulgraham.com/greatwork.html", null, [{ id: "a1", url: "http://www.paulgraham.com/greatwork.html" }])).toEqual(["open"]);
    expect(kinds("https://www.youtube.com/@3blue1brown", undefined)).toEqual(["follow", "add"]);
    expect(kinds("https://www.youtube.com/watch?v=abc", undefined)).toEqual(["add"]);
    expect(linkRows("https://felixrieseberg.com/claude-code/", feed, [{ id: "a1", url: "https://felixrieseberg.com/claude-code/" }])).toEqual([{ kind: "open", id: "a1" }, { kind: "follow", feed }]);
  });
});
