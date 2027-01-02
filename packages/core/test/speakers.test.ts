import { describe, expect, test } from "bun:test";
import { speakers } from "../src/ingest/speakers.ts";
import { htmlToDoc } from "../src/ingest/web.ts";

const said = (n: number) => `Point ${n} about how spacing practice out beats cramming it all into one long evening.`;
const page = (body: string, title = "A page") => `<html><head><title>${title}</title></head><body><article><h1>${title}</h1>${body}</article></body></html>`;

describe("who is speaking", () => {
  test("a name alone over what they say opens their words, and is not said again while they go on", () => {
    const turns = ["Ann Learner:", said(1), "Ann Learner:", said(2), "Bo:", said(3), "Ann Learner:", said(4), "Bo:", said(5), "Ann Learner:", said(6), "Bo:", said(7), "Ann Learner:", said(8)];
    expect(speakers(["The notes.", ...turns].join("\n\n"))).toBe(["The notes.", `**Ann Learner:** ${said(1)}`, said(2), `**Bo:** ${said(3)}`, `**Ann Learner:** ${said(4)}`, `**Bo:** ${said(5)}`, `**Ann Learner:** ${said(6)}`, `**Bo:** ${said(7)}`, `**Ann Learner:** ${said(8)}`].join("\n\n"));
  });
  test("a name that links to its own turn is read the same", () => {
    const md = Array.from({ length: 8 }, (_, i) => `[${i % 2 ? "Bo Tester" : "Ann Learner"}](#turn~${i})\n\n${said(i)}`).join("\n\n");
    expect(speakers(md)).toStartWith(`**Ann Learner:** ${said(0)}\n\n**Bo Tester:** ${said(1)}`);
  });
  test("a word over each part of a lesson is no speaker", () => {
    const md = Array.from({ length: 12 }, (_, i) => `Example:\n\n${said(i)}`).join("\n\n");
    expect(speakers(md)).toBe(md);
  });
});

test("notes in a page's margin are footnotes, and the star that pointed at each is its mark", async () => {
  const body = `<p>${said(1)} We keep a fact for longer<span class="marginnote"> The literature on this is vast.</span>. Then it fades.</p><p>I then do it*<span class="marginnote">* I first saw <a href="https://example.org/a">this analysis</a> in a review.</span>, every time.</p>${[3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}`;
  const { markdown } = await htmlToDoc(page(body), "https://example.org/essay");
  expect(markdown).toContain("for longer[^1]. Then it fades.");
  expect(markdown).toContain("I then do it[^2], every time.");
  expect(markdown).toContain("[^1]: The literature on this is vast.");
  expect(markdown).toContain("[^2]: I first saw [this analysis](https://example.org/a) in a review.");
});

test("an essay in Y Combinator's library comes in from the page's own data, with its links, headings and notes", async () => {
  const content = `${[1, 2, 3, 4].map(said).join("\n\n")}\n\nDo things that don’t scale ([an essay](https://example.org/ds)[1](#footnote1)), and *soon*.\n\n## The Pocket Guide\n\n- Launch now\n- Talk to **users**\n\n${[...Array(16).keys()].map(said).join("\n\n")}\n\n## References\n\n**1.** [The essay](https://example.org/ds) by Ann Learner [↩](#footnoteid1)`;
  const data = JSON.stringify({ props: { article: { title: "Essential advice", content, transcript: null, author: "Y Combinator", authors: [], created_at: "2020-06-09T01:07:16.711Z" } } }).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const doc = await htmlToDoc(`<html><head><title>Essential advice</title></head><body><div data-page="${data}"></div></body></html>`, "https://www.ycombinator.com/library/4D-essential-advice");
  expect([doc.title, doc.author, doc.published?.slice(0, 10)]).toEqual(["Essential advice", "Y Combinator", "2020-06-09"]);
  expect(doc.markdown).toContain("([an essay](https://example.org/ds)[^1]), and *soon*.");
  expect(doc.markdown).toContain("## The Pocket Guide\n\n- Launch now\n- Talk to **users**");
  expect(doc.markdown).toContain("[^1]: [The essay](https://example.org/ds) by Ann Learner");
});

test("a byline's editor and the note beside the name are no part of the author", async () => {
  const body = `<p class="byline author">Written by Ann Learner<sup><a data-type="noteref" id="n-m" href="#n">6</a></sup><br>Edited by Bo Tester</p>${[1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}<div data-type="footnotes"><p data-type="footnote" id="n"><sup><a href="#n-m">6</a></sup>Vice president.</p></div>`;
  expect((await htmlToDoc(page(body, "Introduction"), "https://sre.google/sre-book/introduction/")).author).toBe("Ann Learner");
});

test("three dollar signs for money open no formula", async () => {
  const { markdown } = await htmlToDoc(page(`${[1, 2, 3, 4].map((n) => `<p>${said(n)}</p>`).join("")}<p>“We’ll spend $$$s for compute resources,” they said.</p>`), "https://example.org/cost");
  expect(markdown).toContain("spend \\$\\$\\$s for compute");
});

test("a free issue of Lenny's Newsletter opens on its article, not on what subscribers had this month", async () => {
  const body = `<h3>How one app grew again</h3><p>👋 Hey, Lenny here! Welcome to this month’s free edition.</p><p>If you’re not a subscriber, here’s what you missed:</p><ol><li><a href="/p/a">Growth inflections</a></li></ol><hr>${[1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}`;
  const { markdown } = await htmlToDoc(page(body, "Growing again"), "https://www.lennysnewsletter.com/p/growing-again");
  expect(markdown).not.toContain("Growth inflections");
  expect(markdown).toMatch(/^### How one app grew again\n\nPoint 1/);
});

test("a chapter of Software Engineering at Google is named by its own heading", async () => {
  const html = `<html><head><title>Software Engineering at Google</title></head><body><article><h1>Time and Change</h1>${[1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}</article></body></html>`;
  const doc = await htmlToDoc(html, "https://abseil.io/resources/swe-book/html/ch01.html");
  expect([doc.title, doc.author]).toEqual(["Time and Change", "Titus Winters et al."]);
});

test("letters a page saved twice over read as they were meant, and a page about them keeps its own", async () => {
  const body = `${[1, 2, 3, 4].map((n) => `<p>${said(n)}</p>`).join("")}<p>About Â¼ of the time, by KÃ¶hler. Stateâ€“dependent recall.Â&nbsp;Journal of Memory.</p>`;
  expect((await htmlToDoc(page(body), "https://example.org/memory")).markdown).toContain("About ¼ of the time, by Köhler. State–dependent recall. Journal of Memory.");
  expect((await htmlToDoc(page(body + "<p>This is called mojibake.</p>"), "https://example.org/letters")).markdown).toContain("KÃ¶hler");
});

test("a probability given that something didn't happen keeps its index", async () => {
  const body = `${[1, 2, 3, 4].map((n) => `<p>${said(n)}</p>`).join("")}<p>When <strong>P</strong><sub>~<em>H</em></sub>(<em>E</em>) is known, <strong>P</strong><em><sub>E</sub></em>(<em>H</em>) follows.</p>`;
  const { markdown } = await htmlToDoc(page(body), "https://plato.stanford.edu/entries/a-theorem/");
  expect(markdown).not.toContain("<sub>");
  expect(markdown).toContain("\\textasciitilde H");
});

test("a page with nothing in it says the site only answers a browser", async () => {
  expect(htmlToDoc(" ", "https://founders.example.org/documents/1")).rejects.toThrow("founders.example.org answered with an empty page");
});

test("texts kept for study come in without what their site says of itself", async () => {
  const many = Array.from({ length: 14 }, (_, n) => `<p>${said(n)}</p>`).join("");
  const classics = await htmlToDoc(page(`<blockquote><b>Commentary:</b> Quite a few comments have been posted.<br><br><b>Download:</b> A text-only version is available.</blockquote>${many}`, "The Meditations"), "https://classics.mit.edu/Antoninus/meditations.2.two.html");
  expect(classics.markdown).toContain("Point 1 ");
  expect(classics.markdown).not.toMatch(/comments have been posted|text-only version/);
});

test("a post on Linear's blog names all who wrote it", async () => {
  const html = `<html><head><title>How we redesigned it</title></head><body><article><h1>How we redesigned it</h1><span class="x_authors"><a>Ann Learner</a> and 1 others</span>${[1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}</article><script>self.x("\\"authors\\":[{\\"name\\":\\"Ann Learner\\"},{\\"name\\":\\"Bo Tester\\"}],\\"next\\":{\\"name\\":\\"Cy Other\\"}")</script></body></html>`;
  expect((await htmlToDoc(html, "https://linear.app/blog/redesign")).author).toBe("Ann Learner, Bo Tester");
});

test("code keeps the empty lines inside it, and the text around it loses its own", async () => {
  const code = "def one():\n    return 1\n\n\ndef two():\n    return 2";
  const d = await htmlToDoc(page(`${[1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("")}<pre><code>${code}</code></pre><p>${said(7)}</p>`), "https://notes.example.org/code");
  expect(d.markdown).toContain(code);
  expect(d.markdown.replace(code, "")).not.toMatch(/\n{3}/);
});

test("a guest's post on a one-person site is the guest's, and one with no name the owner's", async () => {
  const text = [1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("");
  expect((await htmlToDoc(page(`<div class="byline">By <a rel="author" href="/author/ada">Ada Reyes</a></div>${text}`), "https://andrewchen.com/guest")).author).toBe("Ada Reyes");
  expect((await htmlToDoc(page(text), "https://andrewchen.com/own")).author).toBe("Andrew Chen");
});

test("an article's own link to its demo stays at the end, and a shop's button goes", async () => {
  const text = [1, 2, 3, 4, 5, 6].map((n) => `<p>${said(n)}</p>`).join("");
  const end = async (more: string) => (await htmlToDoc(page(text + more), "https://notes.example.org/kiln")).markdown;
  expect(await end('<h2>Try it</h2><p><a href="https://kiln.example/demo">Live demo</a></p>')).toEndWith("## Try it\n\n[Live demo](https://kiln.example/demo)\n");
  expect(await end('<h2>Ready?</h2><p><a href="https://kiln.example/sign-up">Start free</a></p>')).not.toContain("Start free");
});
