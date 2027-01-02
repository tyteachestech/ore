import { describe, expect, test } from "bun:test";
import { addressDate, ownRecord, siteWords } from "../src/ingest/site-words.ts";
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
    expect(clean(["Contents", "- [One](#one)\n- [Two](#two)", ...text])[0]).toBe("Contents");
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
