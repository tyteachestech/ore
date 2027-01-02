import { describe, expect, test } from "bun:test";
import { cleanAuthor } from "../src/ingest/check.ts";
import { addressDate, creditLine, dataAuthors, datedByline, ownRecord, proposalFacts, siteWords } from "../src/ingest/site-words.ts";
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
  test("a byline's day, \"By\", a button and a footer are no name", () => {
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
