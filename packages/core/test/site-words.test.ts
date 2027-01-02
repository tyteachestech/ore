import { describe, expect, test } from "bun:test";
import { cleanAuthor, cleanDate, movedAway } from "../src/ingest/check.ts";
import { addressDate, creditLine, dataAuthors, datedByline, ownRecord, proposalFacts, rawRaised, siteWords, stopsAtJoin } from "../src/ingest/site-words.ts";
import { htmlToDoc } from "../src/ingest/web.ts";

const P = "I have kept a list of what I tried for a year, and I read it again when I start something new. I’ve changed my mind about most of it, and I think that is the point.";
const prose = Array.from({ length: 6 }, (_, i) => `<p>${P} Part ${i + 1} of it is shorter than I meant.</p>`).join("");
const page = (title: string, { head = "", over = "", under = "", foot = "", body = prose } = {}) =>
  `<html><head><title>${title}</title>${head}</head><body><header>${over}</header><main><article><h1>${title.replace(/ [-–—|·].*/, "")}</h1>${under}${body}</article></main><footer>${foot}</footer></body></html>`;

describe("whose page it is, when it names no author", () => {
  const cases: [string, string, string | undefined, Parameters<typeof page>[1]?][] = [
    ["https://adareyes.com/advice", "Advice · Ada Reyes", "Ada Reyes"],
    ["https://blog.adareyes.com/success", "Success", "Ada Reyes", { head: '<meta property="og:site_name" content="Ada Reyes">' }],
    ["https://reyes.github.io/2015/05/21/nets/", "Nets", "Ada Reyes", { over: '<a href="/">Ada Reyes blog</a>' }],
    ["https://quarry.example/2015/theory", "A theory – Quarry by Ada Reyes", "Ada Reyes"],
    ["https://quarry.example/2012/01/23/pay/", "Ask for more pay", "Ada Reyes", { foot: "© Ada Reyes (Quarry Software, LLC) 2006 - 2026." }],
    ["https://www.paulgraham.com/greatwork.html", "How to do it", "Paul Graham"],
    // A firm, a paper, a site's tagline: none is a person.
    ["https://quarryhealth.org/stress", "Stress - Quarry Health", undefined, { head: '<meta property="og:site_name" content="Quarry Health">' }],
    ["https://quarry.example/x", "A guide | Better Stone", undefined],
    ["https://quarry.example/y", "A guide", undefined, { foot: "© 2026 Quarry Inc. All rights reserved." }],
  ];
  for (const [url, title, author, more] of cases)
    test(`${url} is ${author ?? "no one's"}`, async () => expect((await htmlToDoc(page(title, more), url)).author).toBe(author));
  test("a byline on the page wins over the site's owner", async () => {
    const d = await htmlToDoc(page("Guest post - Ada Reyes", { head: '<meta name="author" content="Tomas Lind">' }), "https://adareyes.com/guest");
    expect(d.author).toBe("Tomas Lind");
  });
});

test("the day in a post's address is its date, and a number that is no day isn't", () => {
  const at = (path: string) => addressDate(`https://blog.example${path}`);
  expect(at("/2024/Dec/31/llms-in-2024/")).toBe("2024-12-31");
  expect(at("/2012/01/23/salary/")).toBe("2012-01-23");
  expect(at("/posts/2015-08-27-nets/")).toBe("2015-08-27");
  expect(at("/2017/03/film/")).toBe("2017-03");
  for (const none of ["/2024/review/", "/2024/13/01/x/", "/2015/02/30/x/", "/item/20240101", "/2999/01/01/x", "/p/1999"]) expect(at(none)).toBeUndefined();
});

test("a date set over the title, or under a title set a level down, is the page's", async () => {
  const over = await htmlToDoc(`<html><head><title>Notes | Quarry</title></head><body><main><article><div><p>November 6, 2023</p><a href="/news">News</a></div><div><h1>Notes</h1></div>${prose}</article></main></body></html>`, "https://quarry.example/notes");
  expect(over.published).toBe("2023-11-06");
  const down = await htmlToDoc(`<html><head><title>How to use it</title></head><body><header><a href="/"><h1>Ada Reyes</h1></a></header><div><h2>How to use it</h2><p>June 5th, 2021 — 11 min read</p></div><main>${prose}</main></body></html>`, "https://quarry.example/use");
  expect(down.published).toBe("2021-06-05");
});

test("a page's own BibTeX names every author; another work's names none", () => {
  const md = (title: string) => "Cite this:\n\n```\n@article{lind2024,\n  author = {Lind, Tomas and Reyes, Ada and Sato, Ken},\n  title = {" + title + "},\n  date = {2024-06-08},\n}\n```\n";
  expect(ownRecord(md("What {W}e learned"), "What we learned")).toEqual({ author: "Tomas Lind et al.", year: "2024-06-08" });
  expect(ownRecord(md("Another paper"), "What we learned")).toBeUndefined();
});

describe("the site's words around an article", () => {
  const url = "https://blog.example/post";
  const text = Array.from({ length: 8 }, (_, i) => `${P} (${i})`);
  const clean = (blocks: string[], published?: string) => siteWords(blocks.join("\n\n"), url, published).trim().split("\n\n");

  test("its list of other posts goes, from its heading on", () => {
    const more = ["More Articles from our Blog", "## [One](https://blog.example/1)", "- ![](https://cdn.example/a.png)", "20", "## [Two](https://blog.example/2)", "December 7, 2026"];
    expect(clean([...text, ...more])).toEqual(text);
    // His own reading list leads elsewhere, or says something of each work.
    for (const own of [["## Related reading", "- [One](https://a.example/1)\n- [Two](https://b.example/2)"], ["## Read more", `- [One](https://blog.example/1): ${P}\n- [Two](https://blog.example/2): ${P}`]])
      expect(clean([...text, ...own])).toEqual([...text, ...own]);
  });
  test("tip jars, edit links and the day it was last changed go from its ends only", () => {
    const tip = "[Pay what you like](https://ko-fi.com/ada)", edit = "[Edit this page](https://github.com/ada/blog/x.md)";
    expect(clean([tip, ...text, tip, "---", edit])).toEqual(text);
    expect(clean([...text, "### Last updated on", "November 20th, 2026"])).toEqual(text);
    expect(clean([...text.slice(0, 4), tip, ...text.slice(4)])).toContain(tip);
  });
  test("“Contents” with no list under it goes, and one with its list stays", () => {
    expect(clean(["## Table of Contents", ...text])).toEqual(text);
    expect(clean(["Contents", "- [One](https://a.example/one)\n- [Two](https://a.example/two)", ...text])[0]).toBe("Contents");
  });
  test("its date as the first line goes when the source has it", () => {
    expect(clean(["July 2023", ...text], "2023-07")).toEqual(text);
    expect(clean(["July 2023", ...text], "2020-01-02")[0]).toBe("July 2023");
  });
  test("a pull quote set again between every two parts is there once, and a refrain of his stays", () => {
    expect(clean([P, text[0]!, P, text[1]!, P, text[2]!])).toEqual([P, text[0]!, text[1]!, text[2]!]);
    expect(clean([P, P, P, text[0]!])).toHaveLength(4);
  });
  test("asterisks between two parts are a rule, and a link doesn't say that it opens in a new tab", () => {
    expect(clean([text[0]!, "\\*\\*\\*", "See [the demo (opens in new tab)](https://a.example/).", "[x](https://a.example/)(opens in a new window)"])).toEqual([text[0]!, "---", "See [the demo](https://a.example/).", "[x](https://a.example/)"]);
  });
  test("code is left as it is", () => {
    const code = "```\nContents\n\n\\*\\*\\*\n\nedit (opens in new tab)\n```";
    expect(clean([code, ...text])[0]).toBe(code.split("\n\n")[0]!);
    expect(siteWords(code, url).trim()).toBe(code);
  });
});

test("a paid article's first lines are refused with the next step, not saved as the whole", async () => {
  const html = `<html><head><title>A find</title><script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":false}</script></head><body><article><h1>A find</h1><p>${P}</p><h2>Access options</h2></article></body></html>`;
  await expect(htmlToDoc(html, "https://journal.example/a")).rejects.toThrow("only shows the start of this article to visitors");
  // A subscriber's page holds all of it.
  expect((await htmlToDoc(html.replace(`<p>${P}</p>`, prose.repeat(2)), "https://journal.example/a")).markdown).toContain("Part 6");
});

describe("what a page's site puts round it, found on 240 live pages", () => {
  const html = (body: string, head = "<title>Gauges</title>") => `<!doctype html><html><head>${head}</head><body><article><h1>Gauges</h1>${body}</article></body></html>`;
  const prose = Array.from({ length: 6 }, (_, i) => `<p>Paragraph ${i + 1} says how a river gauge is read, when the water is high, and who wrote the number down that day.</p>`).join("");
  const read = (body: string, url = "https://rivers.example/gauges/reading", head?: string) => htmlToDoc(html(body, head), url);

  test("a lesson on W3Schools or Hugging Face is its text, not the menu of every lesson", async () => {
    const menu = `<div class="w3-sidebar" id="sidenav">${Array.from({ length: 80 }, (_, i) => `<a href="/sql/${i}">SQL Lesson ${i}</a>`).join(" ")}</div>`;
    const page = `<!doctype html><html><head><title>SQL Joins</title></head><body>${menu}<div id="main"><h1>SQL Joins</h1>${prose}</div></body></html>`;
    const sql = await htmlToDoc(page, "https://www.w3schools.com/sql/sql_join.asp");
    expect(sql.markdown).toContain("Paragraph 6");
    expect(sql.markdown).not.toContain("SQL Lesson");
    const hf = await htmlToDoc(page.replace('id="main"', 'class="prose-doc"').replace(' class="w3-sidebar"', ""), "https://huggingface.co/learn/agents-course/unit1/introduction");
    expect(hf.markdown).not.toContain("SQL Lesson");
  });
  test("a talk in Y Combinator's library comes in with its transcript", async () => {
    const article = { title: "How to get ideas", content: "A partner shares advice.", transcript: Array.from({ length: 12 }, (_, i) => `Part ${i} of the talk goes on about finding a problem worth solving, and why <b> is only a letter here, for a good while.`).join("\n\n"), authors: [{ name: "Jared Friedman" }], created_at: "2022-11-17T16:17:33.000Z" };
    const d = await htmlToDoc(`<html><head><title>x : YC</title></head><body><div data-page="${JSON.stringify({ props: { article } }).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></div></body></html>`, "https://www.ycombinator.com/library/8g-how-to-get-ideas");
    expect([d.title, d.author, d.published?.slice(0, 10)]).toEqual(["How to get ideas", "Jared Friedman", "2022-11-17"]);
    expect(d.markdown).toContain("Part 11 of the talk");
  });
  test("an article sent as HTML in the page's script is the article (an older DigitalOcean tutorial)", async () => {
    const text = `<h2>Creating a branch</h2>${prose.repeat(3)}`;
    const size = new TextEncoder().encode(text).length.toString(16);
    const push = (s: string) => `<script>self.__next_f.push(${JSON.stringify([1, s]).replace(/</g, "\\u003c")})</script>`;
    const d = await htmlToDoc(`<html><head><title>How To Use Git Branches | DigitalOcean</title></head><body><p>Get paid to write technical tutorials.</p>${push(`5c:T${size},${text}`)}${push('5b:["$","div",null,{"slug":"how-to-use-git-branches","title":"How To Use Git Branches","content":"$5c"}]\n')}</body></html>`, "https://www.digitalocean.com/community/tutorials/how-to-use-git-branches");
    expect(d.markdown).toContain("## Creating a branch");
    expect(d.markdown).not.toContain("Get paid");
  });
  test("a TypeScript sample is its code, the compiler's words as a comment", async () => {
    const sample = `<pre class="shiki twoslash lsp"><div class="language-id">ts</div><div class="code-container"><code><div class="line">let n: string = 4;</div><span class="error"><span>Type 'number' is not assignable.</span><span class="code">2322</span></span><span class="error-behind">Type 'number' is not assignable.</span></code><a class="playground-link" href="#">Try</a></div></pre>`;
    expect((await read(prose + sample)).markdown).toContain("```ts\nlet n: string = 4;\n// Error: Type 'number' is not assignable.\n```");
  });
  test("names linked to their own pages in a line of thanks stay in it", async () => {
    const d = await read(`${prose}<p>Special thanks to <a href="https://rivers.example/author/jay/">Jay Rughani</a> and <a href="https://rivers.example/author/sonal/">Sonal Chokshi</a> for their help with this piece.</p>`);
    expect(d.markdown).toContain("[Jay Rughani](https://rivers.example/author/jay/)");
    expect(d.markdown).toContain("[Sonal Chokshi]");
  });
  test("a note's own number, a joiner no one sees, dots and a like count go", () => {
    const md = "First paragraph here.\n\n19\n\n.\n\nSecond one.\n\nThird⁠ one.\n\nFourth one.\n\n[^1]: 1\n\nSee the paper.";
    expect(siteWords(md, "https://a.example/b")).toBe("First paragraph here.\n\nSecond one.\n\nThird one.\n\nFourth one.\n\n[^1]: See the paper.\n");
  });
  test("steps numbered on lines of their own are a list", () => {
    expect(siteWords("Five steps:\n\n1\n\n**Find** words.\n\n2\n\n**Write** a page.\n\nDone.", "https://a.example/b")).toContain("1. **Find** words.\n\n2. **Write** a page.");
  });
  test("what a site asks at the end goes", () => {
    const end = "\n\n[Edit this page on GitHub](https://github.com/a/b) [View as Markdown](https://a.example/b.md)\n\nprevious next";
    expect(siteWords(`One.\n\nTwo.\n\nThree.\n\nFour.${end}`, "https://a.example/b")).toBe("One.\n\nTwo.\n\nThree.\n\nFour.\n");
    expect(siteWords("One.\n\nTwo.\n\nThree.\n\nFour.\n\nWas this article helpful?", "https://a.example/b")).toBe("One.\n\nTwo.\n\nThree.\n\nFour.\n");
  });
  test("two line breaks between paragraphs are paragraphs", () => {
    expect(siteWords("One.  \n  \nTwo.  \n \u00a0 \nThree.", "https://a.example/b")).toBe("One.\n\nTwo.\n\nThree.\n");
  });
  test("who a page credits or is signed by", () => {
    expect(creditLine("An overview.\n\nLesson by [Grant Sanderson](https://x.example)\n\nText.", "https://www.3blue1brown.com/lessons/a")).toBe("Grant Sanderson");
    expect(creditLine("This article was contributed by Ulrich Drepper\n\nText.", "https://lwn.net/Articles/1/")).toBe("Ulrich Drepper");
    expect(creditLine("Text.\n\n—Julian Shapiro", "https://www.julian.com/blog/a")).toBe("Julian Shapiro");
    expect(creditLine("Text.\n\nRegards,\n\nPatrick McKenzie", "https://training.example/a")).toBe("Patrick McKenzie");
    expect(creditLine("Text.\n\n—Marcus Aurelius", "https://quotes.example/a")).toBeUndefined();
    expect(creditLine("Text.\n\nRed Hat", "https://a.example/a")).toBeUndefined();
    expect(datedByline("Dr Piotr Wozniak, February, 1999 (updated)\n\nText.")).toBe("Piotr Wozniak");
    expect(datedByline("New York, March 2020\n\nText.")).toBeUndefined();
  });
  test("the writers a page names only in its data", () => {
    expect(dataAuthors('"authors":[{"name":"K. Anders Ericsson","bio":"x"},{"name":"Edward T. Cokely","bio":"y"}]', "https://hbr.org/2007/07/a")).toBe("K. Anders Ericsson and Edward T. Cokely");
    expect(dataAuthors("&quot;blogAuthor&quot;:&quot;Phil Wittig,Rita Kozlov&quot;", "https://blog.cloudflare.com/a/")).toBe("Phil Wittig and Rita Kozlov");
    expect(dataAuthors('"authors":[{"name":"K. Anders Ericsson"}]', "https://a.example/")).toBeUndefined();
  });
  test("a byline's day, the word By, a button and a footer are no name", () => {
    expect(cleanAuthor("Andrew Gerrand 5 January 2011")).toBe("Andrew Gerrand");
    expect(cleanAuthor("By Jason Kurtz")).toBe("Jason Kurtz");
    expect(cleanAuthor("Buy the Books")).toBeUndefined();
    expect(cleanAuthor("PermissionsAccessibilityDigital Accessibility")).toBeUndefined();
  });
  test("a Python proposal's facts are the source's", () => {
    const md = "Author:\n\nGuido van Rossum \\<guido at python.org>, Barry Warsaw \\<barry at python.org>\n\nCreated:\n\n05-Jul-2001\n\n---\n\n## Introduction\n\nText.";
    expect(proposalFacts(md, "https://peps.python.org/pep-0008/")).toEqual({ author: "Guido van Rossum and Barry Warsaw", published: "2001-07-05", rest: "## Introduction\n\nText." });
    expect(proposalFacts(md, "https://a.example/")).toBeUndefined();
  });
  test("a page whose tab shows its site's name is named by its heading", async () => {
    const home = '<a href="/">CS231n Deep Learning</a>';
    const page = `<!doctype html><html><head><title>CS231n Deep Learning</title></head><body>${home}<article><p>Table of Contents:</p><h2>Convolutional Neural Networks</h2>${prose}</article></body></html>`;
    const d = await htmlToDoc(page, "https://cs231n.github.io/convolutional-networks/");
    expect(d.title).toBe("Convolutional Neural Networks");
    expect(d.markdown.startsWith("Paragraph 1")).toBe(true);
  });
});

describe("papers, standards and books, found on live pages", () => {
  const page = (body: string, head = "") => `<!doctype html><html><head><title>Gauges</title>${head}</head><body><article><h1>Gauges</h1>${body}${prose}</article></body></html>`;
  test("a gist is its owner's, a speech its speaker's, an RFC all its authors'", async () => {
    expect((await htmlToDoc(page("", '<meta name="author" content="262588213843476">'), "https://gist.github.com/karpathy/d4dee566")).author).toBe("karpathy");
    const speech = await htmlToDoc(page('<p class="article__time">August 23, 2024</p><p class="speaker">Chair Jerome H. Powell</p>'), "https://www.federalreserve.gov/newsevents/speech/powell20240823a.htm");
    expect([speech.author, speech.published]).toEqual(["Jerome H. Powell", "2024-08-23"]);
    const rfc = await htmlToDoc(page('<table class="ears"><tr><td>RFC 9110</td></tr></table>', '<meta name="author" content="Roy T. Fielding"><meta name="author" content="Mark Nottingham">'), "https://www.rfc-editor.org/rfc/rfc9110.html");
    expect(rfc.author).toBe("Roy T. Fielding and Mark Nottingham");
    expect(rfc.markdown).not.toContain("RFC 9110");
  });
  test("a note's text held in its link stays out of the sentence", async () => {
    const d = await htmlToDoc(page(`<p>Only 0.19 between fit and joy.<sup><a href="#fn-2" title="We come back to it (in Chapter 10).&lt;/p&gt; &lt;p&gt;Hoff &quot;Interest fit&quot;">2</a></sup> So it goes on.</p>`), "https://80000hours.org/career-guide/job-satisfaction/");
    expect(d.markdown).not.toContain("Chapter 10");
    expect(d.markdown).not.toContain("&lt;");
    const notes = await htmlToDoc(page('<p>We liked it at the time.<a id="fn-ref-5" href="#fn-5">5</a> So it goes on.</p>').replace("</article>", '<h2>Notes</h2><ol><li id="fn-5">A meta-analysis of 58 studies. <a href="#fn-ref-5">↩</a></li></ol></article>'), "https://80000hours.org/a/");
    expect(notes.markdown).toMatch(/at the time\.\[\^\d+\] So/);
  });
  test("a page's own list of its parts goes, a list of chapters elsewhere stays", () => {
    const rest = "\n\nOne.\n\nTwo.\n\nThree.";
    expect(siteWords(`Intro.\n\nTable of Contents\n\n- [1 What](#what)\n- [2 How](#how)${rest}`, "https://a.example/b")).toBe(`Intro.${rest}\n`);
    expect(siteWords(`Intro.\n\n## Contents\n\n- [1 What](https://a.example/what)\n- [2 How](https://a.example/how)${rest}`, "https://a.example/b")).toContain("[1 What]");
  });
  test("a way back to the text, a licence over a paper and a zero-width line go", () => {
    expect(siteWords("Provided proper attribution is provided, Google hereby grants permission to reproduce the tables.\n\nOne. [Return to text](#a)\n\nTwo.\n\nThree.\n\n\u200d", "https://a.example/b")).toBe("One.\n\nTwo.\n\nThree.\n");
  });
});

describe("learning sites, found on 100 more live pages", () => {
  const ld = (...nodes: object[]) => `<script type="application/ld+json">${JSON.stringify({ "@graph": nodes })}</script>`;
  const doc = (title: string, more: Parameters<typeof page>[1], url = "https://quarry.example/learn/ropes") => htmlToDoc(page(title, more), url);
  test("who wrote it, where the page's data points at them, gives each one's firm, or lists them under the title", async () => {
    const by = async (...n: object[]) => (await doc("Ropes", { head: ld(...n) })).author;
    expect(await by({ "@type": "Article", author: { "@id": "#ada" } }, { "@type": "Person", "@id": "#ada", name: "Ada Reyes" })).toBe("Ada Reyes");
    expect(await by({ "@type": "BlogPosting", author: { "@type": "Person", name: "Ada Reyes (Quarry), Tomas Lind (Boats, Inc), Mei Tan (Quarry)" } })).toBe("Ada Reyes et al.");
    expect((await doc("Ropes", { under: "<header><dl class='title-meta'><div><dt>Author</dt><dd>Ada Reyes and Tomas Lind</dd></div></dl></header>" })).author).toBe("Ada Reyes and Tomas Lind");
  });
  test("a blog named as its own author gives way to whoever the page says keeps it", async () => {
    const head = '<meta property="og:site_name" content="Calm Ropes"><meta name="author" content="Calm Ropes">';
    const d = await doc("Ropes", { head, under: "<h6>By Ada Reyes</h6>" });
    expect([d.author, d.markdown.includes("By Ada")]).toEqual(["Ada Reyes", false]);
    expect((await doc("Ropes", { head: head + ld({ "@type": ["Person", "Organization"], name: "A.B. Reyes | @reyes" }) })).author).toBe("A.B. Reyes");
    expect((await doc("Ropes", { head })).author).toBe("Calm Ropes");
  });
  test("a space set in italics keeps the words beside it apart", async () =>
    expect((await doc("Ropes", { body: `<p>They’re trained<em> </em>on ropes.</p>${prose}` })).markdown).toContain("trained on ropes"));
  test("a theme's notes, each in a box, are notes", async () => {
    const note = (n: number) => `<div class="footnote"><strong id="footnote-${n}">${n}.</strong><div class="footnote-content"><p>Aside ${n} about a rope.</p></div></div>`;
    const { markdown } = await doc("Ropes", { body: `<p>The first rope<sup><a href="#footnote-1">1</a></sup> held, the next<sup><a href="#footnote-2">2</a></sup> did not.</p>${prose}<div class="footnotes">${note(1)}${note(2)}</div>` });
    expect(markdown).toContain("first rope[^1] held, the next[^2]");
    expect(markdown).toMatch(/^\[\^2\]: Aside 2 about a rope\.$/m);
  });
  test("spam in another alphabet after a hacked post's end goes, and a post in that language stays", async () => {
    const spam = '<p>明るいブロンドヘアのウィッグは、色味や毛量の選び方次第で顔から浮いて見えやすく、初めてだとセットに悩みがちです。<a href="https://shop.example">衣装</a></p>';
    expect((await doc("Ropes", { body: prose + prose + spam + spam })).markdown).not.toContain("ブロンド");
    expect((await doc("Ropes", { body: spam.repeat(12) })).markdown).toContain("ブロンド");
  });
  test("a page whose title is an address is named by its script or its address", async () => {
    expect((await doc("https://old.example/ropes.html", { head: '<script>var blog_title = "Ropes from scratch";</script>' }, "https://quarry.example/ropes.html")).title).toBe("Ropes from scratch");
  });
  test("counts of shares, minutes to read, points typed with a dot, and marked notes", () => {
    const ps = [1, 2, 3, 4, 5].map((n) => `${P} ${n}`).join("\n\n");
    const out = (md: string, author?: string) => siteWords(md, "https://quarry.example/a", undefined, author);
    expect(out(`17.6k\n\nSHARES\n\n6 minute read\n\nAda Reyes\n\n${ps}`, "Ada Reyes")).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n• Pull it\n\n• Knot it\n\nThen rest.`)).toContain("- Pull it\n- Knot it\n\nThen rest.");
    expect(out(`${ps}\n\nA rope<sup>†</sup> holds.\n\n<sup>†</sup>To learn more, see a book on ropes.\n\n${P} End.`)).toMatch(/A rope\[\^1\] holds\.[\s\S]*End\.\n\n\[\^1\]: To learn more/);
    expect(out(`- \n- One\n- Two\n\n${ps}`)).toStartWith("- One\n- Two");
  });
  test("a page deep in a site that now leads to the front of a part of it is refused", () => {
    expect(movedAway("https://cft.quarry.edu/guides/metacognition/", "https://www.quarry.edu/tav/")).toBe(true);
    expect(movedAway("https://quarry.edu/guides/metacognition/", "https://www.quarry.edu/metacognition/")).toBe(false);
    expect(movedAway("https://quarry.edu/go/metacognition", "https://www.boats.org/tav/")).toBe(false);
  });
});

describe("manuals, magazines and essays, found on a third hundred live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a", author?: string) => siteWords(md, url, undefined, author);
  test("raised references that stayed as HTML are links with their numbers", () => {
    expect(rawRaised("beating GANs<sup>&#91;</sup>[**<sup>6</sup>**](https://a.example/#r)<sup>&#93;</sup> on")).toBe("beating GANs[\\[6\\]](https://a.example/#r) on");
    expect(rawRaised('grow.<sup>20,<a href="https://a.example/x_(1).pdf" title="x">21</a></sup> So')).toBe("grow.\\[20\\][\\[21\\]](https://a.example/x_%281%29.pdf) So");
    expect(rawRaised("from 45<sup><em>∘</em></sup> to")).toBe("from 45° to");
    expect(rawRaised("QK<sup>T</sup>")).toBe("QK<sup>T</sup>");
  });
  test("a post that stops at a request to join is refused, and one that only offers a newsletter isn't", async () => {
    const at = (last: string) => htmlToDoc(page("Ropes", { body: prose + last }), "https://quarry.example/a");
    for (const last of ["<p>This article continues in our Members Area</p><p>Join for 700 guides.</p>", '<p><a href="/subscribe">Upgrade to paid</a> to unlock this piece and learn about:</p><ul><li>Knots</li></ul>', "<p>Create a free account to continue reading</p>"])
      await expect(at(last)).rejects.toThrow("only shows the start of this article");
    expect((await at("<p>Subscribe to our newsletter for more ropes.</p>")).markdown).toContain("Part 6");
    expect(stopsAtJoin(`${ps}\n\nCreate a free account to continue reading\n\n${P} ${P}`)).toBe(false);
  });
  test("adverts, a player's greeting, a notebook's buttons and what stands under the end go", () => {
    expect(out(`Advertisement\n\nGetting your Trinity Audio player ready…\n\n[![Sale](a.png)](https://x.example/?utm_source=b&utm_medium=desktop_popup)\n\n| [Run in Google Colab](https://c.example) | [View source](https://g.example) |\n| --- | --- |\n\n${ps}\n\n[#ropes](https://a.example/t/1) [#knots](https://a.example/t/2)\n\nURL: https://a.example/ropes\n\n© 2027 Quarry`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n[One](#one)\n\n[Two](#two)\n\n[Three](#three)`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n699, 1472, 1473, 3068, 3069, 3070`)).toBe(`${ps}\n`);
  });
  test("numbers typed “1.)” are a list, and the line under a title isn't said twice", () => {
    expect(out(`1.) Pull it.\n\n2.) Knot it.\n\n${ps}`)).toStartWith("1. Pull it.\n\n2. Knot it.");
    expect(out(`A line on ropes.\n\nA line on ropes.\n\n${ps}`)).toBe(`A line on ropes.\n\n${ps}\n`);
  });
  test("a manual's name and a site's owner stay out of the title, and an essay's numbered parts are its outline", async () => {
    const title = async (t: string, url: string) => (await htmlToDoc(page("x", {}).replace("<title>x<", `<title>${t}<`).replace("<h1>x</h1>", ""), url)).title;
    expect(await title("Quickstart — Ropes and Knots documentation", "https://ropes.example/docs/quickstart.html")).toBe("Quickstart");
    expect(await title("Ada Reyes — Machines of Rope", "https://adareyes.com/machines-of-rope")).toBe("Machines of Rope");
    const { markdown } = await htmlToDoc(page("Essay", { body: ["I", "II", "III"].map((n) => `<p><b>${n}.</b></p>${prose.replaceAll("Part", `${n}, part`)}`).join("") }), "https://quarry.example/essay");
    expect(markdown.match(/^## .*/gm)).toEqual(["## I.", "## II.", "## III."]);
  });
  test("“Posted by” and a job, “By” on its own line, an encyclopedia's writer, a date at the end", async () => {
    expect(cleanAuthor("Posted by Ada Reyes, Software Engineer, Ropes")).toBe("Ada Reyes");
    expect(creditLine("A line.\n\nBy\n\n[Ada Reyes](https://a.example/ada)\n\nText", "https://a.example")).toBe("Ada Reyes");
    const d = await htmlToDoc(page("Ropes", { body: `${prose}<p>Originally published October 30, 2018.</p><h3>Author Information</h3><p>Ada Reyes<br>Email: <a href="mailto:a@quarry.example">a@quarry.example</a></p>` }), "https://quarry.example/ropes");
    expect([d.author, d.published]).toEqual(["Ada Reyes", "2018-10-30"]);
    expect(cleanDate("October 2024")).toBe("2024-10");
  });
});

describe("recipes, classics, manuals and courses, found on a fourth hundred live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a", author?: string) => siteWords(md, url, undefined, author);
  const doc = (body: string, url = "https://quarry.example/ropes", title = "Ropes") => htmlToDoc(page(title, { body }), url);
  test("an end tag that closes nothing open leaves the rest of the article inside it", async () => {
    const { markdown } = await doc(`<div class="post"><div>${prose}<p><span><div class="box"><div></span><i>The dog pulls.</i><span></div></div></span></p><h2>After the box</h2>${prose}</div></div>`);
    expect(markdown).toContain("## After the box");
    expect(markdown.match(/Part 6/g)).toHaveLength(2);
  });
  test("notes beside a program, in two columns, are notes and code in turn", async () => {
    const row = (docs: string, code: string) => `<tr><td class="docs">${docs && `<p>${docs}</p>`}</td><td class="code"><pre>${code}</pre></td></tr>`;
    const { markdown } = await doc(`${prose}<table>${row("A <em>rope</em> is a thread.", "package main")}${row("", "func pull() {}")}${row("Now pull it.", "pull()")}</table>`);
    expect(markdown).toContain("A *rope* is a thread.\n\n```\npackage main\n\nfunc pull() {}\n```\n\nNow pull it.\n\n```\npull()\n```");
  });
  test("an address hidden from programs is the address, and a name in large and small letters is one word", async () => {
    const hide = (m: string) => "42" + [...m].map((c) => (c.charCodeAt(0) ^ 0x42).toString(16).padStart(2, "0")).join("");
    const { markdown } = await doc(`<p><b><font size="6">A</font><font size="5"><font color="red">da</font> </font><font size="6">R</font><font size="5">eyes</font></b></p>${prose}<p>Write to <a href="/cdn-cgi/l/email-protection#${hide("ada@quarry.example")}">[email&#160;protected]</a>.</p>`);
    expect(markdown).toContain("[ada@quarry.example](mailto:ada@quarry.example)");
    expect(markdown).toContain("**Ada Reyes**");
  });
  test("a page that is one long quotation is its text, and a quotation in a page stays one", () => {
    const quoted = `> ${[...Array(60)].map((_, n) => `${P} ${n}`).join("  \n>   \n> ")}`;
    expect(out(`Ropes\n\n${quoted}`)).not.toContain(">");
    expect(out(`${ps}\n\n> ${P}`)).toContain("> ");
  });
  test("the trail, turning of pages, subjects, doors and dead buttons around a text go, and its pictures stay", () => {
    const nav = "| [Prev](https://a.example/1) | [Table of Contents](https://a.example/) | [Next](https://a.example/3) |\n| --- | --- | --- |";
    for (const first of [nav, "Skip to Main Content", "[Home](https://a.example/): [Ropes](https://a.example/r): [Knots](https://a.example/r/k): Chapter 1", "[Economics](https://a.example/category/economics/)", "[Create an account](https://a.example/signup?x=1)", "[Download PDF](#)", "[1\\. Start](https://a.example/1)\n\n[2\\. Pull](https://a.example/2) [3\\. Knot](https://a.example/3) [4\\. Rest](https://a.example/4)", "[One](#one)\n\n[Two](#two)\n\n[Three](#three)\n\n[Four](#four)"])
      expect(out(`${first}\n\n${ps}`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n${nav}`)).toBe(`${ps}\n`);
    const picture = "![A rope](assets/rope.png)", facts = "| Rope | [Hemp](https://a.example/hemp) |\n| --- | --- |";
    expect(out(`${picture}\n\n${facts}\n\n${ps}`)).toBe(`${picture}\n\n${facts}\n\n${ps}\n`);
  });
  test("a recipe's amounts stand apart from their units, and a program loses its first empty lines", () => {
    expect(out(`**Total Time**40 minutes\n\n1½cups flour\n\n750g rope\n\n\`\`\`\n\n$ pull\n\`\`\`\n\n${ps}`)).toStartWith("**Total Time** 40 minutes\n\n1½ cups flour\n\n750g rope\n\n\`\`\`\n$ pull\n\`\`\`");
  });
  test("notes set above the text stand under it, once", () => {
    const note = "Beginning with the verb to pull.";
    expect(out(`[^1]: ${note}\n\nA rope[^1] holds.\n\n${ps}\n\n**Notes**\n\n\\[1\\] ${note}`)).toBe(`A rope[^1] holds.\n\n${ps}\n\n[^1]: ${note}\n`);
  });
  test("titles: a blog's name before the post's, an archive's, a library's guide, one in quotation marks, one only the address knows", async () => {
    const title = async (t: string, url: string, body = prose) => (await htmlToDoc(page("x", { body }).replace("<title>x<", `<title>${t}<`).replace("<h1>x</h1>", ""), url)).title;
    expect(await title("Reyes on Ropes: Pull in the Kingdom", "https://reyes.example/2006/03/pull.html", `<a href="/">Reyes on Ropes</a>${prose}`)).toBe("Pull in the Kingdom");
    expect(await title("The Quarry Project : Ropes No. 10", "https://quarry.example/ropes10.asp")).toBe("Ropes No. 10");
    expect(await title("Research Guides: Rope Papers: Nos. 1-10", "https://guides.quarry.example/rope-papers/1-10")).toBe("Nos. 1-10");
    expect(await title("“The Use of Ropes”", "https://quarry.example/use.html")).toBe("The Use of Ropes");
    expect(await title("Clean Ropes Blog", "https://quarry.example/2012/08/13/the-clean-knot.html", `<h1>The Clean Knot</h1>${prose}`)).toBe("The Clean Knot");
  });
  test("names without their accounts and degrees", () => {
    expect(["Ada Reyes @reyes", "Ada Reyes, BSc", "Ada Reyes, M.Ed.", "Ada Reyes, View my complete profile"].map(cleanAuthor)).toEqual(Array(4).fill("Ada Reyes"));
  });
  test("a word broken by hand is one word, and a shop's picture has a width that opens", async () => {
    const { markdown } = await doc(`<p>Be open-\u00ad minded about ropes.</p>${prose}<p><img src="https://quarry.example/rope_{width}x.png" alt="Rope"></p>${prose}`);
    expect(markdown).toContain("open-minded");
    expect(markdown).toContain("rope_1080x.png");
  });
});

describe("poems, plays and dictionaries, found on a fifth hundred live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a") => siteWords(md, url);
  const doc = (body: string, url: string, title = "Ropes") => htmlToDoc(page(title, { body }).replace(`<h1>${title}</h1>`, ""), url);
  test("a poem is its poet's, without the site's buttons", async () => {
    const d = await doc(`<ul class="poem-actions"><li><a href="/print"><img alt="View print mode" src="p.svg"></a></li></ul><div data-byline-author><a data-byline-author-name href="/poet/ada">Ada Reyes</a><div data-byline-author-info>1874 –</div></div>${prose}`, "https://poets.org/poem/ropes");
    expect([d.author, d.markdown.includes("print mode"), d.markdown.includes("1874")]).toEqual(["Ada Reyes", false, false]);
  });
  test("a play's lines have no numbers in them, and a speaker's name is set apart", async () => {
    const line = (who: string, n: number, words: string) => `<span class="fdt-speaker-container">${who}</span> <span class="fdt-ftln-number">${n}</span> <span class="fdt-line-number">5</span><span class="fdt-alignment-spacing">&nbsp;</span>${words.replaceAll(" ", "&nbsp;")}<br>`;
    const { markdown, author } = await doc(`<h2>Act 1</h2><div>${line("ADA", 1703, "He does confess he feels himself distracted,")}${line("BO", 1704, "But from what cause he will by no means speak.")}</div>${prose}`, "https://www.folger.edu/explore/shakespeares-works/ropes/read/1/1/");
    expect(markdown).toContain("**ADA** He does confess he feels himself distracted,");
    expect(markdown).not.toMatch(/170\d/);
    expect(author).toBe("William Shakespeare");
  });
  test("a word in a dictionary is titled by the word, and a title's marks are marks", async () => {
    const d = await doc(`<h4>spacing effect</h4><p>Updated on 04/19/2018</p>${prose}`, "https://dictionary.quarry.example/spacing-effect", "Quarry Dictionary of Ropes");
    expect(d.title).toBe("Spacing effect");
    expect(d.markdown).not.toContain("Updated on");
    expect((await doc(prose, "https://quarry.example/a", "Rope: Bayes&amp;rsquo; Theorem")).title).toBe("Rope: Bayes’ Theorem");
  });
  test("headings with no words, a heading over nothing, and a panel's menu go", () => {
    expect(out(`#\n\n${ps}\n\n## Article sources`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n×\n\nCHAPTER\n\n- Ropes\n- Knots`)).toBe(`${ps}\n`);
  });
  test("“Staff” is no one, “Posted on” is no day, and a day a script writes is read", async () => {
    expect([cleanAuthor("Staff"), cleanDate("Posted on June 25, 2007")]).toEqual([undefined, "June 25, 2007"]);
    expect((await doc(`<span class="posthaven-formatted-date" data-unix-time="1548363667"></span>${prose}`, "https://quarry.example/how")).published).toBe("2019-01-24");
  });
});

describe("manuals, encyclopedias and essays, found on 180 more live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a", author?: string) => siteWords(md, url, undefined, author);
  const doc = (body: string, url = "https://quarry.example/a", title = "Ropes", more: Parameters<typeof page>[1] = {}) => htmlToDoc(page(title, { ...more, body }), url);
  const tabs = (names: string[], codes: string[]) => `<div class="code-group"><div data-component-part="code-group-tab-bar"><div role="tablist">${names.map((n) => `<button role="tab">${n}</button>`).join("")}</div></div><div class="flex overflow-hidden">${codes.map((c, i) => `<div role="tabpanel" class="data-hidden:hidden"><div data-component-part="code-block-root"><div data-component-part="code-group-tab-content"><pre language="python"><code language="python"><span class="line">${c}</span></code></pre></div></div></div>`).join("")}</div></div>`;
  test("a manual's code comes in, once where its tabs say one thing in several languages", async () => {
    const { markdown } = await doc(`${prose}${tabs(["Google", "OpenAI"], ["tie(google)", "tie(openai)"])}${prose}${tabs(["Request", "Response"], ["ask()", "answer()"])}${prose}`);
    expect(markdown).toContain("```python\ntie(google)\n```");
    expect(markdown).not.toContain("openai");
    expect(markdown).toMatch(/Request(?:\*\*)?\s+```python\nask\(\)[\s\S]*Response(?:\*\*)?\s+```python\nanswer\(\)/);
  });
  test("a manual's cards are a list, not headings with no links", async () => {
    const card = (name: string, text: string) => `<div class="card"><div class="w-full"><h2 data-component-part="card-title">${name}</h2><div data-component-part="card-content"><span>${text}</span></div></div></div>`;
    const { markdown } = await doc(`${prose}<div class="columns">${card("Build a knot", "Start here")}${card("Test a knot", "Pull it")}</div>${prose}`);
    expect(markdown).toContain("- **Build a knot**: Start here\n- **Test a knot**: Pull it");
    expect(markdown).not.toContain("# Build a knot");
  });
  test("a demo's sliders leave no words behind", async () => {
    const { markdown } = await doc(`${prose}<div><div><span>width:</span><input type="range"><span>40</span></div></div>${prose}`);
    expect(markdown).not.toContain("width:");
  });
  test("who wrote it: one linked name, a box under “Written by”, a month in the field, and a maker of a small site", async () => {
    expect((await doc(`<p>by <a rel="author" href="/sascha">Sascha</a></p>${prose}`)).author).toBe("Sascha");
    expect((await doc(`${prose}<div><p>Written by</p><p>Ada Reyes</p></div>`)).author).toBe("Ada Reyes");
    expect(cleanAuthor("Ada Reyes, January 2019")).toBe("Ada Reyes");
    expect((await doc(prose, "https://karpathy.ai/zero-to-hero.html")).author).toBe("Andrej Karpathy");
  });
  test("a book on Wikisource is its author's, and a gist isn't dated by its owner's last visit", async () => {
    const book = await doc(`<span id="ws-author">Ada Reyes</span><span id="ws-year">1787</span>${prose}`, "https://en.wikisource.org/wiki/Ropes");
    expect([book.author, book.published?.slice(0, 4)]).toEqual(["Ada Reyes", "1787"]);
    expect((await doc(`<div>Last active <relative-time datetime="2026-12-30T10:00:00Z">Dec 30, 2026</relative-time></div>${prose}`, "https://gist.github.com/ada/1")).published).toBeUndefined();
  });
  test("a research lab's post is its contributors', and an interview has the day it was recorded", async () => {
    expect((await doc(`<h3>Contributors</h3><p><a href="/a">Ada Reyes</a>, <a href="/b">Tomas Lind</a></p>${prose}`, "https://www.microsoft.com/en-us/research/blog/ropes/")).author).toMatch(/^Ada Reyes (?:&|and) Tomas Lind$/);
    expect((await doc(`<p>Recorded August 7th, 2024</p>${prose}`, "https://conversationswithtyler.com/episodes/ropes/")).published).toBe("2024-08-07");
  });
  test("what a site puts after the text goes", () => {
    for (const end of ["Share this article", "## Join 45,000 musicians & learners!\n\nBecome a better tier of knots,", "## About the Reviewer\n\nAda Reyes checks ropes.", "![Ada](https://x.example/authors/ada.png)\n\nAda ties ropes.", "How did you like this week’s letter?\n\n[Loved](https://a.example) | [Great](https://b.example) | [Meh](https://c.example)"])
      expect(out(`${ps}\n\n${end}`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n- A rope\n- A knot\n[Update on GitHub](https://github.com/x/y)`)).toBe(`${ps}\n\n- A rope\n- A knot\n`);
  });
  test("a site's whole menu under the text goes", () => {
    const menu = ["Products", "Pricing"].map((h) => `- ${h}\n${Array.from({ length: 40 }, (_, i) => `- [${h} ${i}](https://quarry.example/${h}/${i})`).join("\n")}`).join("\n\n");
    const long = Array.from({ length: 20 }, (_, i) => `${P} Part ${i + 1}.`).join("\n\n");
    expect(out(`${long}\n\n${menu}`)).toBe(`${long}\n`);
  });
  test("a course's lectures set as headings are a list", () => {
    expect(out(`${ps}\n\n${[1, 2, 3, 4, 5, 6].map((n) => `### Lecture ${n}`).join("\n\n")}\n\n${P}`)).toContain("- Lecture 1\n- Lecture 2");
  });
  test("a paper's authors and their mail stay under its title, not over its abstract", () => {
    expect(out(`Ada Reyes ¹ {ada}@quarry.example\n\n## Abstract\n\n${ps}`, "https://arxiv.org/html/2402.03300v3")).toStartWith("## Abstract");
  });
  test("pictures: a drawn first letter, one run into the text, a file's path for a name", () => {
    expect(out(`![W](w.png)HEN Ada tied the rope, ${P}\n\n${ps}`)).toStartWith("WHEN Ada");
    expect(out(`![A rope](r.png)She tied ${P}\n\n${ps}`)).toStartWith("![A rope](r.png)\n\nShe tied");
    expect(out(`${P}\n\n![../_images/quickstart-2.png](a.png)\n\n${ps}`)).toContain("\n![](a.png)\n");
  });
  test("raised marks and links read as marks and links, and a mark for HTML in a link's hover words is a mark", () => {
    expect(rawRaised('a claim<sup><a href="https://q.example/1">Squire 2003</a>, <a href="https://q.example/2">Reyes 2004</a></sup>')).toBe("a claim ([Squire 2003](https://q.example/1), [Reyes 2004](https://q.example/2))");
    expect(out(`Ada<sup>∗†</sup> ties. ${ps}`)).toStartWith("Ada∗† ties.");
    expect(out(`[Knots](https://q.example "Ropes &amp; knots") hold. ${ps}`)).toContain('"Ropes & knots"');
  });
  test("a formula between dollars with spaces is a formula on Google's courses", async () => {
    expect((await doc(`<devsite-mathjax config="TeX-AMS"></devsite-mathjax><p>The weight $ w_1 $ and the line:</p><p>$ y = b + w_1x_1 $</p>${prose}`)).markdown).toContain("$w_1$");
  });
  test("a card that is a link with the same link in it is one link", async () => {
    const { markdown } = await doc(`${prose}<p><a href="/knots"><b>Knots</b> and <a href="/knots">more</a></a></p>${prose}`);
    expect(markdown).not.toMatch(/\[\[|\]\]/);
  });
});

describe("blogs, recipes, health and art pages, found on 200 more live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a", title = "Ropes: a guide") => siteWords(md, url, undefined, undefined, title);
  const doc = (body: string, url = "https://quarry.example/a", title = "Ropes", more: Parameters<typeof page>[1] = {}) => htmlToDoc(page(title, { ...more, body }), url);
  test("what a site sets over the text goes: its way back up, its customers, its words to programs, the title again", () => {
    for (const top of [
      "[Home](https://quarry.example/)\n\n[Learn](https://quarry.example/blog/)\n\nKnots and ropes",
      "[Home](https://quarry.example/) » » [Knots](https://quarry.example/knots) »\n\n## Ropes: a guide",
      "## Ropes", "## 1.4.3 Ropes: a guide",
      "#### 85% of Fortune 100 companies choose Quarry\n\n- ![Amazon](a.png)\n- ![Dell](b.png)\n- ![Merck](c.png)",
      "###### Access the essential membership\n\n[Try for Free](https://quarry.example/signup/)\n\nGoogle Advert",
      "This documentation is available as Markdown for AI agents and LLMs. See the [full index](https://quarry.example/llms.txt).",
      "Ask AI about this page",
      "[← Read the story](https://quarry.example/story)",
      `Ada's site:\n\n${Array.from({ length: 12 }, (_, i) => `[Page ${i}](https://quarry.example/${i})`).join("  \n")}`,
      `[1](#one)\n\n[\n\nOne knot\n\n](#one)\n\n${["two", "three", "four", "five"].map((w, i) => `[${i + 2}](#${w})\n\n[Knot ${w}](#${w})`).join("\n\n")}`,
    ]) expect(out(`${top}\n\n${ps}`)).toBe(`${ps}\n`);
  });
  test("what a site sets under the text goes: requests to sign up, shops, links to its parts, its page numbers", () => {
    for (const end of [
      "## Get more\n\nJoin 325,000+ writers", "Practical tutorials. Over 60,000 subscribed. One-click unsubscribe.",
      "**Let Quarry make tying easier. All in one place. Sign up free today.**",
      "### Get your rope now\n\n[Buy for Mac](https://quarry.example/shop/) [Buy for Windows](https://quarry.example/shop/)",
      "[Create a knot template](https://quarry.example/create-account?from=a)",
      "Was this article helpful?\n\nYesNo\n\nNext you should read",
      `I need help with...\n\n${["Knots", "Ropes", "Cords", "Twine"].map((w) => `[${w}](https://quarry.example/${w})`).join("\n\n")}`,
      "Continue to:  \n[Knots](https://quarry.example/knots)  \n[Cords](https://quarry.example/cords)",
      `${["C#", "Go", "Java", "PHP", "Ruby"].map((w) => `[![Ropes in ${w}](a.svg)](https://quarry.example/${w} "Ropes in ${w}")`).join(" ")}`,
      "[![AI Tutor](a.png)](https://tutor.example/)",
      "1725,1726,1727,1728,3135,3136", "![Quarry Editorial](a.png) (ra, il, mrn)",
      "[Previous Cords](https://quarry.example/c) [Next Twine](https://quarry.example/t)",
      "About Dr. Ada Reyes, Ph.D.\n\nAda Reyes, Ph.D., is a rope maker known in three countries.",
      "- [One knot](#one)\n- [Two knots](#two)\n- [Three](#three)\n\n## Sell more rope\n\n**Rope Rocket** is our tool for selling rope.",
      "‍",
    ]) expect(out(`${ps}\n\n${end}`)).toBe(`${ps}\n`);
  });
  test("an author's own last words stay: a list of links they wrote, a part about a subject, one picture, a note", () => {
    for (const end of [
      "For more, see [Knots](https://quarry.example/knots) and [Cords](https://quarry.example/cords).",
      "About Stoicism\n\nIt is a school of thought that began in Athens and is read to this day.",
      "![The finished rope](a.png)", "Sign up for the race early: the best ropes go to whoever comes first, and every year a hundred people who came late went home with none at all to show for their morning.",
      "[^1]: Ada said so.",
    ]) expect(out(`${ps}\n\n${end}`)).toBe(`${ps}\n\n${end}\n`);
  });
  test("a first letter on its own line joins its word, dashes with no space are a list, and “Beat 1” is no heading", () => {
    expect(out(`R\n\nafael made his career. ${P}\n\n${ps}`)).toStartWith("Rafael made his career.");
    expect(out(`${P}\n\n–tie it\n\n–pull it\n\n–cut it\n\n${ps}`)).toContain("\n- tie it\n- pull it\n- cut it\n");
    const slides = Array.from({ length: 9 }, (_, i) => `### Beat ${i + 1}\n\n${P} ${i}`).join("\n\n");
    expect(out(slides)).not.toContain("Beat");
  });
  test("a recipe whose ingredients sit beside its steps has them over the steps", async () => {
    const data = { "@context": "https://schema.org", "@type": "Recipe", name: "Bread", recipeIngredient: ["4 1/2 cups (540g) bread flour", "1 tablespoon sugar", "2 teaspoons yeast"] };
    const html = (body: string) => page("Bread", { body: `<script type="application/ld+json">${JSON.stringify(data)}</script>${body}` });
    const { markdown } = await htmlToDoc(html(`${prose}<h2>Instructions</h2><p>Mix the flour and the sugar with the yeast. ${P}</p>`), "https://quarry.example/bread");
    expect(markdown).toContain("## Ingredients\n\n- 4 1/2 cups (540g) bread flour\n- 1 tablespoon sugar\n- 2 teaspoons yeast\n\n## Instructions");
    const had = await htmlToDoc(html(`${prose}<h2>Ingredients</h2><ul><li>4 1/2 cups (540g) bread flour</li><li>1 tablespoon sugar</li></ul><p>${P}</p>`), "https://quarry.example/bread");
    expect(had.markdown.match(/Ingredients/g)).toHaveLength(1);
  });
  test("a page that says it isn't there is refused, not saved as “404”", async () => {
    await expect(doc(prose, "https://quarry.example/gone", "404")).rejects.toThrow("isn’t there any more");
    expect((await doc(prose, "https://quarry.example/404", "404 errors, explained")).title).toBe("404 errors, explained");
  });
  test("titles lose the site's name, and authors its clock", async () => {
    expect((await doc(prose, "https://www.quarry.com/a", "Rope vs. cord on Quarry.com")).title).toBe("Rope vs. cord");
    expect((await doc(prose, "https://adareyes.com/a", "Ada Reyes · The Rope’s Grain")).title).toBe("The Rope’s Grain");
    expect((await htmlToDoc(page("Knots - the short way - Algorithms for Ropes", { body: prose, over: '<a href="/">Algorithms for Ropes</a>' }).replace("<h1>Knots</h1>", "<h1>Knots - the short way</h1>"), "https://ropes.example/a.html")).title).toBe("Knots - the short way");
    expect(cleanAuthor("Ada Reyes · Last updated on")).toBe("Ada Reyes");
  });
  test("who wrote it, from the line on them under the text, and from a one-person site", async () => {
    expect((await doc(`${prose}<p><a href="https://quarry.example/authors/ada-reyes">Ada Reyes</a></p><p>Ada is a freelance rope maker.</p>`)).author).toBe("Ada Reyes");
    expect((await doc(prose, "https://tonsky.me/blog/ropes/")).author).toBe("Nikita Prokopov");
  });
  test("an advert a site sets in every page of its own goes", () => {
    expect(out(`**Want to start a startup?** Get funded by [Y Combinator](http://ycombinator.com/apply.html).\n\n${ps}`, "https://paulgraham.com/ds.html")).toBe(`${ps}\n`);
  });
});

describe("books, docs and reference pages, found on 150 more live pages", () => {
  const ps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${P} ${n}`).join("\n\n");
  const out = (md: string, url = "https://quarry.example/a") => siteWords(md, url, undefined, undefined, "Ropes");
  const titled = async (tab: string, h1: string, { url = "https://quarry.example/a", head = "", first = "" } = {}) => (await htmlToDoc(`<html><head><title>${tab}</title>${head}</head><body><main><article><h1>${h1}</h1>${first}${prose}</article></main></body></html>`, url)).title;
  test("links to the page before and after, tags, and a site's small words go from both ends", () => {
    for (const end of [
      "[![Previous chapter](a.png)](https://quarry.example/0) [![Next chapter](b.png)](https://quarry.example/2)", "[« Previous](https://quarry.example/0) | [Next »](https://quarry.example/2)",
      "Next post ↑\n\n[Knots in August](https://quarry.example/knots)\n\nPrevious post ↓\n\n[Cords](https://quarry.example/cords)",
      "*Continue*: [1.2 Knots](https://quarry.example/12)", "[Ropes](https://quarry.example/tag/ropes/) [Knots](https://quarry.example/tag/knots/)", "Last edit November 10, 2014", "Shares", "No products in the cart.",
    ]) expect(out(`${ps}\n\n${end}`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n${P} 1\n\n${P} 2`, "https://learn.adafruit.com/ropes")).toBe(`${ps}\n`);
    expect(out(`${ps}\n\n${P} 1\n\n${P} 2`)).toEndWith(`${P} 1\n\n${P} 2\n`);
    for (const top of [
      "[Copy Markdown](https://quarry.example/a.md)", "For the complete documentation index, see [/llms.txt](https://quarry.example/llms.txt).", "[Español](https://quarry.example/es)", "0:00 / 0:00", "In this article", "Expert reviewed",
      "The Quarry website uses essential cookies to make our website work. You may disable these in your browser.", "- [Home](https://quarry.example/)\n- [Blog](https://quarry.example/blog/)\n- Ropes",
    ]) expect(out(`${top}\n\n${ps}`)).toBe(`${ps}\n`);
    expect(out(`${ps}\n\nSee [the next chapter on cords](https://quarry.example/2).`)).toEndWith("on cords](https://quarry.example/2).\n");
  });
  test("a page called only Introduction or Overview says whose it is", async () => {
    expect(await titled("Introduction | Apache Rope", "Introduction")).toBe("Introduction · Apache Rope");
    expect(await titled("Overview", "Overview", { head: '<meta property="og:site_name" content="Ropes">' })).toBe("Overview · Ropes");
    expect(await titled("Introduction to ropes | Quarry", "Introduction to ropes")).toBe("Introduction to ropes");
  });
  test("a title comes from the page's own heading, not the site's words or a bare number", async () => {
    expect(await titled("Tie vs. Bind | RopeDictionary.com", "Tie vs. Bind", { head: '<meta property="og:title" content="Knot Articles and Lessons">' })).toBe("Tie vs. Bind");
    expect(await titled("Chapter1", "Chapter1", { first: "<h2>1 ROPE BASICS</h2>" })).toBe("1 Rope Basics");
    expect(await titled("knots - Documentation for Rope 4.2", "knots")).not.toContain("Documentation");
  });
  test("a note loses the number that only leads back up, and one person is named once", () => {
    expect(out(`${ps} It holds.[^1]\n\n[^1]: [<sup>24</sup>](#up) Ada said so.`)).toEndWith("[^1]: Ada said so.\n");
    expect(cleanAuthor("Richard Stim, Rich Stim")).toBe("Richard Stim");
    expect(cleanAuthor("Ada Reyes, Tomas Reyes")).toBe("Ada Reyes, Tomas Reyes");
  });
});
