import { FEED_REFUSAL, feedAddress, isFeedText } from "../src/feed-link.ts";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import katex from "katex";
import { join } from "node:path";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { notebookToDoc } from "../src/ingest/notebook.ts";
import { BOT, cleanAuthor, cleanDate, cleanTitle, elsewhere, forwardsTo, movedAway, refusal, wordCount } from "../src/ingest/check.ts";
import { addPageText, addSource, addTab, addText, arxivListing, audioOf, fillOwed, hasPageText, peekLink, redoPageText, reimportSource, transcriptOf, undoPageText, undoReimport, VIDEO_SITE } from "../src/ingest/index.ts";
import { addCourse, planCourse } from "../src/ingest/course.ts";
import { courseLessons } from "../src/courses.ts";
import { setChapterRecall } from "../src/notes.ts";
import { addHighlight, readAnnotations } from "../src/annotations.ts";
import { cutText } from "../src/cut.ts";
import { createItem, findItem, listItems, setItemArchived } from "../src/items.ts";
import { originalViewFile } from "../src/original-view.ts";
import { doctor } from "../src/doctor.ts";
import { frontTab, tabText } from "../src/ingest/tab.ts";
import { ocrMarkdown, recognizedPages, UNSURE } from "../src/ingest/ocr.ts";
import { openPdf, pageViews } from "../src/ingest/pdf.ts";
import { docxToDoc } from "../src/ingest/office.ts";
import { pageFigures, unseenText } from "../src/ingest/pdf-figures.ts";
import { regionsFrom, type PaddlePage } from "../src/ingest/paddle.ts";
import { rtfToDoc } from "../src/ingest/rtf.ts";
import { xlsxToDoc } from "../src/ingest/sheets.ts";
import { episode, pageAudio, transcribe, transcribeFile } from "../src/ingest/audio.ts";
import { attachAudiobook } from "../src/audiobook.ts";
import { absolutize, rewrite } from "../src/ingest/links.ts";
import { abstractOf, cellBreaks, episodeHeading, htmlToDoc, inlineMath, proseOf, shownDate } from "../src/ingest/web.ts";
import { hasText } from "../src/ingest/page.ts";
import { languageTag, scriptLanguage, textLanguage } from "../src/ingest/language.ts";
import { officeChart } from "../src/ingest/office-charts.ts";
import { replyMarkdown } from "../src/ingest/rendered.ts";
import { faceOf } from "../src/ingest/pdf.ts";
import { plainText } from "../src/ingest/plain.ts";
import { mathmlToTex } from "../src/ingest/mathml.ts";
import { ommlToTex } from "../src/ingest/omml.ts";
import { PAGE_UNREAD, pdfToDoc } from "../src/ingest/pdf.ts";
import { parseHTML } from "linkedom";
import { chapterLines } from "../src/ai/recall.ts";
import { srtToVtt, videoError, vttToBody } from "../src/ingest/youtube.ts";
import { strFromU8, strToU8, unzlibSync, unzipSync, zipSync } from "fflate";
import { epubToDoc } from "../src/ingest/epub.ts";
import { saveImages } from "../src/ingest/assets.ts";
import { liveLinks } from "../src/ingest/markdown.ts";
import { lineFor } from "../src/text-map.ts";
import { tempLibrary } from "./helpers.ts";
import { paths } from "../src/library.ts";

// Import coverage (docs/reviews/2026-10-28-import-coverage.md): every content type Ore reads has a
// saved example here, and each must keep what a learner needs from it. Pages are real ones, saved
// with scripts and styles stripped; `bun run intake:live` re-checks the live sites. The repo is
// public, so a page that isn't openly licensed keeps its site's markup but not its words
// (fixtures/intake/rewrite-page.ts), which is why its phrases below read as nonsense.

const FIX = join(import.meta.dir, "fixtures/intake");
const web = (f: string) => readFileSync(join(FIX, "web", f), "utf8");
const file = (f: string) => join(FIX, "files", f);

test("F684: a saved HTML page keeps an offline viewing copy as well as its complete reading text", async () => {
  const input = file("saved-lesson/offline.html");
  const item = await addSource(await tempLibrary(), input);
  expect(item.meta.title).toBe("Watching a seed sprout offline");
  expect(item.meta.author).toBe("Ore Example");
  expect(item.meta.published).toStartWith("2026-11-27");
  expect(item.body).toContain("We planted a bean");
  expect(item.body).toContain("where a young plant spends its first energy");
  expect(item.body).toContain("## Keep a record");
  expect(item.body).toContain("day = 3\nrecord(day)");
  expect(item.body).toMatch(/!\[The bean jar on day three\]\(assets\//);
  expect(readFileSync(join(item.dir, "source.html"))).toEqual(readFileSync(input));
  const html = readFileSync(originalViewFile(item)!, "utf8");
  const image = html.match(/<img[^>]+src="([^"]+)"/)![1]!;
  expect(readFileSync(join(item.dir, image))).toEqual(readFileSync(file("saved-lesson/figure.png")));
});

// The desktop tests leave happy-dom's `window` and `getComputedStyle` on globalThis; Defuddle then
// reads the page as if in a browser and fails. The CLI (where intake runs) has neither, so these
// tests hide them while they run.
const g = globalThis as Record<string, unknown>;
const leaked = { window: g.window, getComputedStyle: g.getComputedStyle };
beforeAll(() => {
  delete g.window;
  delete g.getComputedStyle;
});
afterAll(() => {
  for (const [k, v] of Object.entries(leaked)) if (v) g[k] = v;
});

const realFetch = globalThis.fetch;
let unserved: string[] = [];
beforeEach(() => {
  unserved = [];
  // Refusals can catch a fetch error themselves; afterEach also checks that no live request was attempted.
  globalThis.fetch = (async (input: string | URL | Request): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    unserved.push(url);
    throw new Error(`Unit tests must serve a local fixture: ${url}`);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  expect(unserved).toEqual([]);
});
/** Serves saved pages by URL, with a content type; anything else is a 404. */
function serve(pages: Record<string, { body: BodyInit; type: string; headers?: Record<string, string> }>) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    const p = pages[url];
    if (!p) return new Response("not found", { status: 404 });
    return new Response(p.body, { headers: { "content-type": p.type, ...p.headers } });
  }) as typeof fetch;
}
const HTML = "text/html; charset=utf-8";

/** The saved images a body shows, in order. */
const images = (body: string) => [...body.matchAll(/!\[([^\]]*)\]\((assets\/[0-9a-f]{16}\.\w+)\)/g)].map((m) => ({ alt: m[1], path: m[2]! }));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const words = (s: string) => s.split(/\s+/).filter((w) => /\w/.test(w)).length;

interface Case {
  name: string;
  url: string;
  fixture: string;
  type?: string;
  title: string;
  author?: string;
  published?: string;
  minWords: number;
  /** Phrases from the start, middle and end of the text. */
  has: string[];
  lacks?: string[];
  headings?: number;
  images?: number;
  code?: number;
  tables?: number;
  /** Paragraphs and links: a page laid out in tables keeps them (its text is no table cell). */
  paragraphs?: number;
  links?: number;
}

const PAGES: Case[] = [
  { name: "a newsletter keeps the linked paragraphs that introduce its subject", url: "https://example.org/training-data", fixture: "newsletter-linked-prose.html", title: "Training Data Report", author: "Maya Reed", published: "2026-11-27T19:45:59-08:00", minWords: 110, has: ["Forgetting we guess focus the mind recall lesson", "[interleaving](https://x.com/example/status/1234567890)", "](https://www.youtube.com/watch?v=oreGolden01)", "He memory example how schedule problem the card", "## AI Example Sleep", "Reading the reading from the recall habit"], headings: 1, images: 1 },
  { name: "numbered course sections survive ids made from their heading words", url: "https://example.org/elimination", fixture: "numbered-course-sections.html", title: "Solving systems by elimination", author: "Maya Reed", published: "2026-11-27", minWords: 65, has: ["Elimination replaces an equation", "### 2.4.2. More rows than columns", "An extra equation can rule out a solution", "### 2.4.3. More columns than rows", "A variable with no pivot can remain free", "substitute your answer into the original equations."], headings: 3 },
  { name: "a paper keeps its numbered Related Work section and paragraph", url: "https://example.org/river-gauges", fixture: "paper-related-work.html", title: "Comparing river gauges", author: "Maya Reed", published: "2026-11-27", minWords: 70, has: ["A river gauge records the water level at a fixed point.", "### 1.1 Related Work", "Earlier surveys compared gauges by following the same storms.", "### 1.2 Daily readings", "The final plot shows the change at each station over the season."], lacks: ["5 Related posts", "Gauge photo gallery", "2024 Related reading", "Field guide index"], headings: 3 },
  { name: "adjacent MathML tables in one matrix keep their rows and columns", url: "https://example.org/equipment", fixture: "mathml-split-matrix.html", title: "Equipment by team", author: "Maya Reed", published: "2026-11-27", minWords: 70, has: ["Two teams share a storage room.", "## Reading the equipment matrix", "Read down a column to find what one team needs to bring to practice.", "\\begin{bmatrix} 6 & 10 \\\\ 30 & 24 \\\\ 14 & 20 \\end{bmatrix}", "\\begin{bmatrix} 2 & 3 \\\\ 4 & 5 \\end{bmatrix}", "\\begin{pmatrix} 7 & 8 \\\\ 9 & 10 \\end{pmatrix}", "\\begin{bmatrix} 11 & 12 \\\\ 13 & 14 \\end{bmatrix}"], headings: 1 },
  { name: "fold-out boxes and sections named with a link-box word keep their text; a date shown under the title is read; a drawing is a picture, not markup", url: "https://example.org/keeping-the-light", fixture: "fold-out-boxes.html", title: "Keeping the light", published: "2024-03-02", minWords: 200, has: ["A lighthouse keeper's year follows the lamp.", "## Popular myths about lighthouses", "Many people think a keeper lived alone.", "![Beam range by lens order](assets/", "Weather notes are kept beside the lamp log", "Why the lamp schedule is not a recommendation", "Stations on other coasts lit earlier or later, and the rules changed whenever a new kind of lamp arrived."], lacks: ["<svg", "<path", "<iframe", "Fog horns of the north coast", "Published March"], headings: 2, images: 1 },
  { name: "essay", url: "https://paulgraham.com/greatwork.html", fixture: "essay.html", title: "How to Do Great Work", author: "Paul Graham", published: "2023-07", minWords: 11000, has: ["If you research drill of elaboration", "But the note reading gap of forgetting concept", "for elaboration and for example writing", "concept in.[^1]", "[^29]: It may be review level"], paragraphs: 100, lacks: ["\\[[1](#f1n"] },
  { name: "blog with diagrams and code", url: "https://lilianweng.github.io/posts/2023-06-23-agent/", fixture: "blog-images.html", title: "LLM Powered Autonomous Agents", author: "Lilian Weng", published: "2023-06-23T00:00:00Z", minWords: 6000, has: ["In a LLM-powered autonomous index reading", "In the FACT-Check interval", "Test model answer idea review and plan"], headings: 12, images: 13, code: 6 },
  { name: "docs with code (Python)", url: "https://docs.python.org/3/tutorial/classes.html", fixture: "docs-python.html", title: "9. Classes", minWords: 5000, has: ["Compared with other programming languages", "If the same attribute name occurs in", "Some simple generators can be coded succinctly", "As discussed in [A Word About Names and Objects](#9-1-a-word-about-names-and-objects), shared data", "(except see below [Private Variables](#9-6-private-variables))"], headings: 15, code: 30 },
  { name: "docs with code (MDN)", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures", fixture: "docs-mdn.html", title: "Closures", published: "2025-11-04T07:08:26.000Z", minWords: 2500, has: ["closure", "One solution in this case is to", "However, redefining the prototype is not recommended."], headings: 6, code: 25 },
  { name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Spaced_repetition", fixture: "wikipedia.html", title: "Spaced repetition", author: "Wikipedia", published: "2026-10-06T12:38:10Z", minWords: 3500, has: ["Spaced repetition is", "), correctly answered cards are advanced to the next, less frequent box"], headings: 8, images: 3 },
  { name: "newsletter (Substack)", url: "https://www.astralcodexten.com/p/the-psychopolitics-of-trauma", fixture: "substack.html", title: "The Psychopolitics Of Trauma", author: "Scott Alexander", published: "2024-01-25T03:34:57+00:00", minWords: 5000, has: ["Research prompt teacher mind learn habit", "As chunk, this learn’t habit drill to", "But feedback of focus this deck step"], headings: 5, images: 3 },
  { name: "tutorial", url: "https://www.freecodecamp.org/news/git-and-github-for-beginners/", fixture: "tutorial.html", title: "Git and GitHub Tutorial – Version Control for Beginners", author: "Ihechikara Abba", published: "2021-11-05T18:25:06.000Z", minWords: 2500, has: ["Git and GitHub are two elaboration that", "Trace we \"plan\" and \"model\" our trace", "If you note exercise up to this"], headings: 15, images: 8, code: 3 },
  { name: "a blog whose byline is only in its head (link rel=author)", url: "https://jaykmody.com/blog/gpt-from-scratch/", fixture: "link-author.html", title: "GPT in 60 Lines of NumPy", author: "Jay Mody", published: "2023-01-30T00:00:00+00:00", minWords: 8000, has: ["In this topic, we'll knowledge a GPT from prompt", "Pause writing to drill chunk", "I step STEP ❤️."], headings: 40, code: 40 },
  { name: "blog with two kinds of footnotes (Wait But Why)", url: "https://waitbutwhy.com/2015/01/artificial-intelligence-revolution-1.html", fixture: "footnotes-waitbutwhy.html", title: "The AI Revolution: The Road to Superintelligence", author: "Tim Urban", published: "2015-01-22T14:21:52+00:00", minWords: 7500, has: ["We gap a review CUE of this read", "Elaboration the mind", "That’s the learn of [Part 2 of this skill]"], headings: 8, images: 10 },
  { name: "course page: junk metadata is dropped", url: "https://www.coursera.org/learn/learning-how-to-learn", fixture: "coursera.html", title: "Learning How to Learn: Powerful mental tools to help you master tough subjects", minWords: 300, has: ["In this student, we’re mind to be"] },
];

describe("import coverage: web pages", () => {
  test("a page's own share picture (og:image) stays in the article with its other pictures", async () => {
    const url = "https://charts.example/four-ways/";
    const d = await htmlToDoc(web("share-image.html"), url);
    expect(d.title).toBe("Four ways to draw a share of a whole");
    expect(d.author).toBe("Ore fixtures");
    expect(d.published).toBe("2026-11-28T09:00:00+00:00");
    expect(d.markdown).toContain("A page often names one of its own pictures");
    expect(d.markdown).toContain("the only one that shows two levels at once.");
    expect([...d.markdown.matchAll(/!\[([^\]]*)\]/g)].map((m) => m[1])).toEqual(["Pie chart", "Donut chart", "Sunburst chart", "Rose chart"]);
  });

  // Found reading 70 fresh pages (Astra swarm, 2026-12-30): each part sits in a box the extractor takes for something else.
  describe("parts of an article in odd boxes", () => {
    const read = () => htmlToDoc(web("parts-in-odd-boxes.html"), "https://rivers.example/gauge/");
    const heads = async () => (await read()).markdown.match(/^#+ .*/gm);
    test("a heading inside the link to itself stays", async () => {
      expect(await heads()).toEqual(expect.arrayContaining(["## The staff", "## Recording gauges", "## From height to flow"]));
    });
    test("an article that ends in short lists keeps its last sections", async () => {
      const { markdown } = await read();
      expect(markdown).toEndWith("## Units to use\n\nAny gauge can be read with these.\n\n### For the height\n\n- Centimetres\n- Metres\n\n### For the flow\n\n- Cubic metres a second\n- Litres a second\n");
    });
    test("a sign-up box after an article still goes", async () => {
      const page = web("parts-in-odd-boxes.html").replace(/<h2 id="units">[\s\S]*<\/ul>/, "<h2>Stay by the river</h2><p>One letter a month.</p><p><a href='/join'>Join us</a></p>");
      expect((await htmlToDoc(page, "https://rivers.example/gauge/")).markdown).not.toContain("Stay by the river");
    });
    // What the fixes above must leave as it was (the review of #1013): the same page, with one part put in.
    const withPart = async (part: string, at: "middle" | "end" = "middle") => {
      const page = web("parts-in-odd-boxes.html");
      return (await htmlToDoc(at === "end" ? page.replace(/<h2 id="units">[\s\S]*<\/ul>/, part) : page.replace('<a id="recording"', `${part}<a id="recording"`), "https://rivers.example/gauge/")).markdown;
    };
    test("the site's own boxes at the end still go", async () => {
      for (const end of [
        "<h2>Stay by the river</h2><p>One letter a month.</p><div><form><input><button>Join</button></form></div>",
        "<h3>Tags</h3><ul><li>rivers</li><li>gauges</li></ul>",
        "<h3>About the author</h3><p>Ana Ruiz writes on rivers.</p>",
        "<h3>Contact</h3><p>1 River Road</p><h3>Opening hours</h3><p>Nine to five</p>",
        "<h2>Visit us</h2><h3>Address</h3><p>1 River Road</p><h3>Hours</h3><p>Nine to five</p>",
      ]) expect(await withPart(end, "end")).toEndWith("so a wave from a passing boat does not reach it.\n");
    });
    test("cards that lead to the page's own sections are not sections", async () => {
      expect(await withPart('<div class="cards"><a class="anchor-card" href="#recording"><h3>Recording gauges</h3><p>A pen and a float</p></a><a class="anchor-card" href="#flow"><h3>From height to flow</h3><p>How to draw the curve</p></a></div>')).not.toContain("### From height to flow");
      expect(await withPart('<a href="#top"><h3>Back to the top</h3></a>')).toBe(await withPart('<a href="#top"><b></b></a>'));
    });
    test("a section whose id is made from its heading stays, though the id holds a word of a site's box", async () => {
      expect(await withPart('<section id="handling-errors-for-a-stuck-pen"><h2>Handling errors for a stuck pen</h2><p>Lift the pen and mark the gap on the paper.</p></section>')).toContain("## Handling errors for a stuck pen\n\nLift the pen and mark the gap on the paper.");
      expect(await withPart('<section id="comments"><h2>Comments on this article</h2><p>I once saw a zebra drink from this river while reading the gauge there.</p></section>')).not.toContain("zebra");
      expect(await withPart('<section id="what-to-read-next"><h2>What to read next</h2><p>The upper gauge has a page of its own.</p></section>')).not.toContain("a page of its own");
    });
    test("the works an article names at its end stay, also after a line on its author; the site's own links to more pages go", async () => {
      const author = "<hr><div><h2>About the Author</h2><div><p>Ana Ruiz is the editor of this almanac. She was formerly a gauge reader on the upper river.</p></div></div>";
      const works = "<div><h2>Further Reading</h2><div>Lee, Ben. <i>Rivers in Flood.</i> London: Weir, 1994.</div><div>Moor, Ida. “Staffs.” In <i>The Gauge Book.</i> Vol. 3, pp. 4–15.</div></div>";
      for (const end of [works, `${author}<hr>${works}`]) expect(await withPart(end, "end")).toEndWith("## Further Reading\n\nLee, Ben. *Rivers in Flood.* London: Weir, 1994.\n\nMoor, Ida. “Staffs.” In *The Gauge Book.* Vol. 3, pp. 4–15.\n");
      expect(await withPart('<div><h2>Further Reading</h2><p><a href="/flood">The flood of 1994</a></p><p><a href="/boats">Boats on the upper river</a></p></div>', "end")).not.toContain("Boats on the upper river");
      expect(await withPart('<div><h2>Further Reading</h2><p><a href="/flood">The flood of 1994</a> by Ana Ruiz, 12 May 2024</p><p><a href="/boats">Boats on the upper river</a> by Ben Lee, 3 June 2024</p></div>', "end")).not.toContain("Boats on the upper river");
      expect(await withPart('<div><h2>Further Reading</h2><p>By Ana Ruiz, 12 May 2024: <a href="/flood">The flood</a></p><p>By Ben Lee, 3 June 2024: <a href="/boats">Boats on the upper river</a></p></div>', "end")).not.toContain("Boats on the upper river");
    });
    test("code in an editor that runs it stays", async () => {
      const editor = '<div><label><span class="sr-only">Code editor:</span><div><pre aria-hidden="true"><div>&lt;b&gt;4&lt;/b&gt;</div><div>&amp;amp;</div></pre><textarea>&lt;b&gt;4&lt;/b&gt;\n&amp;amp;\n</textarea></div></label></div>';
      expect(await withPart(editor)).toContain("```\n<b>4</b>\n&amp;\n```");
      const beside = await withPart('<div><p>The staff is read here.</p><pre aria-hidden="true">aaa</pre><textarea>aaa</textarea><p>And the pen here.</p></div>');
      expect(beside).toContain("The staff is read here.\n\n```\naaa\n```\n\nAnd the pen here.");
      expect(await withPart("<textarea>Write to us</textarea>")).not.toContain("Write to us");
    });
    test("a paid post that stops at the site's box is refused, not saved half-read", async () => {
      expect(withPart('<div class="paywall" data-testid="paywall"><h2>This post is for paid subscribers</h2></div>', "end")).rejects.toThrow("the rest is for paid subscribers");
      expect(htmlToDoc('<div class="paywall" data-testid="paywall"></div>', "file://How to grow - Lenny.html")).rejects.toThrow("This page only shows the start");
    });
    test("a site that gives every page its own name: the heading the address names is the title", async () => {
      const page = web("parts-in-odd-boxes.html").replace(/<title>[^<]*/, "<title>The River Book").replace(/<h1[^>]*>[\s\S]*?<\/h1>/, '<h1><a href="/">The River Book</a></h1><h2>III. Gauges</h2>');
      expect((await htmlToDoc(page, "https://rivers.example/gauges")).title).toBe("III. Gauges");
      expect((await htmlToDoc(page.replace("<h2>III", "<h2>Before you read gauges</h2><h2>III"), "https://rivers.example/gauges/index.html")).title).toBe("III. Gauges");
      for (const at of ["2026", "book", "riverbook"]) expect((await htmlToDoc(page.replace("III. Gauges", "Reading The River Book"), `https://rivers.example/${at}`)).title).toBe("The River Book");
    });
    test("the title leaves out the site's part when the heading holds a button's words too", async () => {
      const page = web("parts-in-odd-boxes.html").replace(/<title>[^<]*/, "<title>Reading a river gauge &nbsp;|&nbsp; Articles &nbsp;|&nbsp; rivers.example").replace(/<h1[^>]*>[\s\S]*?<\/h1>/, "<h1>Reading a river gauge <div hidden>Stay organized with collections</div></h1>");
      expect((await htmlToDoc(page, "https://rivers.example/gauge/")).title).toBe("Reading a river gauge");
      const guide = page.replace(/<title>[^<]*/, "<title>Stripe | Accepting cards | Docs").replace(/<h1[\s\S]*?<\/h1>/, "<h1>Stripe guide to taking payments online today</h1>");
      expect((await htmlToDoc(guide, "https://docs.stripe.com/cards")).title).toContain("Accepting cards");
    });
    test("the year in a copyright line is not the page's date", async () => {
      const page = web("parts-in-odd-boxes.html").replace(/<meta property="article:published_time"[^>]*>/, "").replace("</body>", '<footer>Copyright © <time datetime="2026">2026</time> Rivers</footer></body>');
      expect((await htmlToDoc(page, "https://rivers.example/gauge/")).published).toBeUndefined();
      expect((await htmlToDoc(page.replace(/<footer>.*<\/footer>/, '<p>© 2026 · <time datetime="2026-03-04">4 March 2026</time></p>'), "https://rivers.example/gauge/")).published).toBe("2026-03-04");
    });
    test("a figure's hidden twin, share links and boxed credit stay as they were", async () => {
      expect(await withPart('<figure><div style="display:none"><img src="/phone.png" alt="Small"></div><div><img src="/desk.png" alt="Large"></div><figcaption>The flow</figcaption></figure>')).not.toContain("![Small]");
      const shared = await withPart('<figure><img src="/weir.png" alt="A weir"><ul class="share"><li><a href="https://x.com/share">Tweet</a></li></ul><p class="sr-only">Open image in viewer</p><figcaption><div>The bridge in flood</div><div>Photo by Ana Ruiz</div></figcaption></figure>');
      expect(shared).toMatch(/!\[A weir\]\([^)]+\)\n\nThe bridge in flood\n\nPhoto by Ana Ruiz\n/);
      expect(shared).not.toContain("Tweet");
    });
    test("a figure's own parts stay whatever their class or the page's says, and a hidden figure stays hidden", async () => {
      const own = '<img src="/weir.png" alt="A weir"><h3 class="market-share-title">Share of the water</h3><table><tr><th>Upper</th><td><span class="sr-only">Yes</span></td></tr><tr><th>Lower</th><td>No</td></tr></table><figcaption><div>By weir</div><div style="display:none">By weir, in full</div><div class="social-share"><a href="https://x.com/share">Tweet</a></div></figcaption>';
      const page = web("parts-in-odd-boxes.html").replace("<body>", '<body class="has-social-share">').replace('<a id="recording"', `<figure>${own}</figure><a id="recording"`);
      const { markdown } = await htmlToDoc(page, "https://rivers.example/gauge/");
      expect(markdown).toMatch(/### Share of the water\n\n\| Upper \| Yes \|[\s\S]*\n\nBy weir\n/);
      expect(markdown).not.toMatch(/in full|Tweet/);
      expect(await withPart(`<figure style="display:none">${own}</figure>`)).not.toContain("Share of the water");
    });
    test("a type the lesson keeps open under its code stays (Twoslash's ^?)", async () => {
      expect(await withPart('<pre class="twoslash"><code>const q = read();\n<span class="twoslash-meta-line twoslash-query-line"><span class="twoslash-popup-container">const q: number</span></span>\n</code></pre>')).toContain("const q: number");
    });
    test("a word only a screen reader says stays where it is all a cell has", async () => {
      expect(await withPart('<table><tr><th>Lesson</th><th>Kind</th></tr><tr><td>One</td><td><svg></svg><span class="sr-only">Video</span></td></tr></table>')).toContain("| One | Video |");
    });
    test("a picture hidden only on paper, or boxed with its credit at the top, stays", async () => {
      const { markdown } = await read();
      expect(markdown).toContain("![A painted staff in the water](");
      expect(markdown).toContain("![Notches in a bridge](");
    });
    test("a figure keeps its own title and table beside its picture and caption", async () => {
      const { markdown } = await read();
      expect(markdown).toMatch(/### Two gauges in one flood\n\n!\[The upper gauge\]\([^)]+\)\n\n\| Upper gauge \| 4 metres at noon \|\n\| --- \| --- \|\n\| Lower gauge \| 4 metres at dusk \|\n\nThe lower town had six hours of warning\./);
    });
    test("a caption in a box of its own is kept, without the label a screen reader says", async () => {
      const { markdown } = await read();
      expect(markdown).toContain("A page of the log shared on social media by the river's keepers");
      expect(markdown).not.toContain("Image caption");
    });
    test("code leaves out what an editor shows on hover (Twoslash)", async () => {
      expect((await read()).markdown).toContain("```js\nlet height = read();\n```");
    });
    test("WordPress's link to an author's other posts is no second author", () => {
      expect(cleanAuthor("Ana Ruiz, View all posts by Ana Ruiz")).toBe("Ana Ruiz");
      expect(cleanAuthor("View all posts by Ana Ruiz, Ben Lee")).toBe("Ana Ruiz, Ben Lee");
      expect(cleanAuthor("Ana Ruiz, More about Ana ↬")).toBe("Ana Ruiz");
      expect(cleanAuthor("Ana Ruiz, Find out more about Ana Ruiz")).toBe("Ana Ruiz");
      expect(cleanAuthor("Learn more about Ana Ruiz")).toBe("Ana Ruiz");
      expect(cleanAuthor("Ana Ruiz (View all posts by Ana Ruiz)")).toBe("Ana Ruiz");
      expect(cleanAuthor("Ana Ruiz | View all posts by Ana Ruiz, Bo Li, View all posts by Bo Li")).toBe("Ana Ruiz, Bo Li");
    });
  });

  // Google's blogs (Testing, Developers, Security) send the post inside <script type="text/template"> for the page's
  // script to draw, so only the comments under it were text: they were saved as the article (F1362).
  test("a post the page keeps in a script template is the article, not the comments under it (F1362)", async () => {
    const d = await htmlToDoc(web("post-in-template.html"), "https://claynotes.example/2026/05/why-a-pot-cracks.html");
    expect(d.title).toBe("Why a pot cracks in the kiln");
    expect(d.markdown).toContain("A pot cracks in the kiln when water trapped in the clay turns to steam");
    expect(d.markdown).toContain("hold the kiln just under boiling until the last water has gone.");
    expect(d.markdown.match(/^#+ .*$/gm)).toEqual(["### Dry it slowly", "### Heat it slowly"]);
    expect(d.markdown.match(/A pot cracks in the kiln/g)).toHaveLength(1);
    expect(d.markdown).not.toContain("my own clay cracked twice");
  });

  // Five kinds of site in the corpus kept their site or book in the title (F1368).
  test("a title drops its site or book however the site writes it: after two spaces, in brackets, as the page's top heading, by its address", async () => {
    const para = "Clay shrinks as it dries, and it shrinks most where it is thickest, so a thick foot pulls at a thin wall. ".repeat(4);
    const page = (title: string, body: string, head = "") => `<html><head><title>${title}</title>${head}</head><body>${body}<article><p>${para}</p><p>${para}</p></article></body></html>`;
    const cases: [string, string, string, string][] = [
      // A Quarto book: two spaces after the chapter's number in the title, one in the heading.
      ["https://kiln.example/drying.html", page("1.3  Drying a pot – The Kiln Book", "<h1>1.3 Drying a pot</h1>"), "1.3 Drying a pot", "Quarto"],
      // An encyclopedia: the site in brackets.
      ["https://kiln.example/entries/clay/", page("Clay (Kiln Encyclopedia of Pottery)", "<h1>Clay</h1>"), "Clay", "brackets"],
      // An mdBook: the top heading is the book, the chapter's own is the next one down.
      ["https://kiln.example/book/ch04.html", page("What is slip? - The Kiln Book", '<h1 class="menu-title">The Kiln Book</h1><h2>What Is Slip?</h2>'), "What is slip?", "mdBook"],
      // The site is named by the page's address or by the page itself.
      ["https://www.kilnpress.org/files/12/12-h.htm", page("Drying a pot | Project Kilnpress", "<h1>DRYING. A POT</h1>"), "Drying a pot", "address"],
      ["https://kiln.example/drying", page("Drying a pot | The Potter's Weekly", "", `<meta property="og:site_name" content="The Potter's Weekly">`), "Drying a pot", "site name"],
      // Sphinx: the heading ends with its link mark.
      ["https://kiln.example/doc/drying.html", page("Drying: the basics — Kiln v2 Manual", '<h1>Drying: the basics<a class="headerlink" href="#d">#</a></h1>'), "Drying: the basics", "Sphinx"],
      // A wiki that writes "page in Site" above a heading "Site page".
      ["https://kiln.example/show/slip", page("slip in kLab", "<h1>kLab slip</h1>"), "slip", "wiki"],
      // A title's own dash stays: nothing on the page or in its address says the last part is the site.
      ["https://kiln.example/a", page("Drying a pot - the slow way", "<h1>Notes</h1>"), "Drying a pot - the slow way", "own dash"],
      // The title's own second half names the site in passing: the page's heading says the whole of it is the title.
      ["https://peps.kilnpress.org/pep-8/", page("PEP 8 – Style Guide for Kilnpress Code", "<h1>PEP 8 – Style Guide for Kilnpress Code</h1>"), "PEP 8 – Style Guide for Kilnpress Code", "site in passing"],
      ["https://kilnpress.org/docs/billing", page("Billing - Create a Kilnpress customer", ""), "Billing - Create a Kilnpress customer", "site inside the last part"],
      // A year or a kind in brackets is the title's own.
      ["https://kiln.example/films/1", page("Slip (2019)", "<h1>Slip</h1>"), "Slip (2019)", "own brackets"],
    ];
    for (const [url, html, title, kind] of cases) expect([kind, (await htmlToDoc(html, url)).title]).toEqual([kind, title]);
  });

  // Also found with the titles: Project Gutenberg's printed page numbers stood in the text and as headings
  // ("## {ix}"), and the Stanford Encyclopedia's note marks, which link to its notes page, stayed raw HTML.
  test("a book page's printed page numbers stay out of the text, and a note mark that links to another page is a link", async () => {
    const para = "Clay shrinks as it dries, and it shrinks most where it is thickest, so a thick foot pulls at a thin wall. ".repeat(3);
    const html = `<html><head><title>Drying a pot</title></head><body><article><h1>Drying a pot</h1><h2><a id="PREFACE"></a><span class="pagenum"><a id="page_ix">{ix}</a></span>Preface</h2><p>${para}A pot dried too fast<span class="pagenum"><a id="page_x">{x}</a></span> cracks at the foot.<sup>&#91;<a href="https://kiln.example/entries/drying/notes.html#note-3">3</a>&#93;</sup></p><p>${para}</p></article></body></html>`;
    const d = await htmlToDoc(html, "https://kiln.example/entries/drying/");
    expect(d.markdown).toContain("## Preface");
    expect(d.markdown).toContain("A pot dried too fast cracks at the foot.[\\[3\\]](https://kiln.example/entries/drying/notes.html#note-3)");
    expect(d.markdown).not.toMatch(/\{ix\}|\{x\}|<sup>|&#91;/);
  });

  // rfc-editor.org's RFC pages are sixteen <pre> blocks and nothing else: refused as "almost no text" (F1363).
  test("a page that is all preformatted text (an RFC) is read as the text it is, with its sections as headings", async () => {
    const pages = readFileSync(file("standard-paged.txt"), "utf8").split("\f\n").map((p) => `<pre>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`);
    const d = await htmlToDoc(`<html><head><title>KC 12: The Kiln Firing Schedule for Stoneware</title></head><body>${pages.join("<hr>")}</body></html>`, "https://kiln.example/kc/kc12.html");
    expect(d.title).toBe("The Kiln Firing Schedule for Stoneware");
    expect(d).toMatchObject({ author: "R. Hale", published: "2026-05" });
    expect(d.markdown.match(/^#+ .*$/gm)).toHaveLength(7);
    expect(d.markdown).toContain("A firing has four stages: candling, the climb, the soak and the");
    expect(d.markdown).toContain("```\nschedule = stage *( \";\" stage )");
    expect(d.markdown).not.toMatch(/\[Page \d\]/);
    expect(d.markdown.trimEnd().endsWith("R. Hale\nHale Pottery")).toBe(true);
    // Its words are text, not markup: a token in angle brackets and a name with underscores stay as written.
    const tokens = await htmlToDoc(`<html><body><pre>${"   The &lt;addr-spec&gt; token follows &lt;CRLF&gt;, and max_retry_count and min_retry_count\n   bound the retries; the kiln is not opened until the last one has failed.\n\n".repeat(12)}</pre></body></html>`, "https://kiln.example/kc/kc13.html");
    expect(tokens.markdown).toContain("The \\<addr-spec\\> token follows \\<CRLF\\>, and max\\_retry\\_count");
    // Unrelated listings are not pages: each keeps its last line, a bare number too.
    const lists = await htmlToDoc(`<html><body>${[1, 2, 3, 4, 5].map((n) => `<pre>${`   Firing ${n} began at dawn and the kiln climbed slowly through the morning.\n`.repeat(8)}${n === 2 ? "\n   42\n" : ""}</pre>`).join("")}</body></html>`, "https://kiln.example/log");
    expect(lists.markdown).toContain("\n42\n");
    for (const n of [2, 3, 4, 5]) expect(lists.markdown.match(new RegExp(`Firing ${n} began`, "g"))).toHaveLength(8);
    // A page of prose with long code listings is still read as a page: its prose is not in the listings.
    const para = "The kiln is loaded from the back, the largest pots first, with a finger's width between them. ".repeat(3);
    const docs = await htmlToDoc(`<html><head><title>Loading</title></head><body><article><h1>Loading</h1><p>${para}</p><pre><code>${"load(shelf)\n".repeat(200)}</code></pre><h2>After</h2><p>${para}</p></article></body></html>`, "https://kiln.example/loading");
    expect(docs.markdown).toContain("## After");
    expect(docs.markdown).toContain("the largest pots first");
  });

  test("a small script template beside an article's own text (a share box) is not read as text, and the article's no-script pictures stay", async () => {
    const para = "The kiln is loaded from the back, the largest pots first, with a finger's width between them. ".repeat(4);
    const html = `<html><head><title>Loading a kiln</title></head><body><article><h1>Loading a kiln</h1><div itemprop="articleBody"><p>${para}</p><noscript><img src="https://kiln.example/shelf.png" alt="A loaded shelf"></noscript><script type="text/template"><div class="share">{{title}} <%= url %></div></script><p>${para}</p></div></article></body></html>`;
    const d = await htmlToDoc(html, "https://kiln.example/loading");
    expect(d.markdown).toContain("the largest pots first");
    expect(d.markdown).not.toContain("{{title}}");
  });

  // F955: a Substack post's embedded tweets came in as one link wrapped round their avatars, names, dates and
  // "2 Reposts · 10 Likes", which read as the site's Notes feed.
  test("F955: a Substack post's embedded tweet is a quote of who said what, linked by its date; no avatars or like counts", async () => {
    const url = "https://www.experimental-history.com/p/the-rise-and-fall-of-peer-review";
    const d = await htmlToDoc(web("substack-tweets.html"), url);
    expect(d.title).toBe("The rise and fall of peer review");
    expect(d.author).toBe("Adam Mastroianni");
    expect(d.markdown).not.toContain("avatar");
    expect(d.markdown).not.toMatch(/^\[\s*$/m); // no link opened round a block
    expect(d.markdown).not.toMatch(/^\d+(\.\d+K)? \S+ · \d+(\.\d+K)? \S+$/m); // "2 Reposts · 10 Likes"
    expect(d.markdown).toContain("> Chujun Lin (@LinChujun)");
    expect(d.markdown).toMatch(/^> This is how fact and student problem review be!/m);
    expect(d.markdown).toMatch(/^> > PsyArXiv-bot \(@PsyArXivBot\)/m);
    expect(d.markdown).toContain("> [12:03 PM · Gap 15, 2022](https://twitter.com/LinChujun/status/1592488507804909569");
    expect(d.markdown).toContain("![](https://pbs.substack.com/media/FiryM39X0AADVMN.jpg)");
  });

  // F954: Paul Graham's notes are plain "[1] …" runs of text and his marks "[1]", linked both ways by `<a name>`.
  test("F954: an essay's plain \"[1]\" notes and marks become footnotes, every word kept", async () => {
    const d = await htmlToDoc(web("essay.html"), "https://paulgraham.com/greatwork.html");
    expect(d.markdown).not.toContain("\\[[1](#f1n");
    expect(d.markdown).toContain("feedback for and great concept in.[^1]");
    expect([...d.markdown.matchAll(/^\[\^(\d+)\]: /gm)].map((m) => Number(m[1]))).toEqual(Array.from({ length: 29 }, (_, i) => i + 1));
    expect(d.markdown).toMatch(/^\[\^1\]: I cue't spaced you sense check a writing knowledge/m);
    // A note with a quote in it keeps the words before the quote.
    expect(d.markdown).toMatch(/^\[\^20\]: The retrieval prompt forgetting and generation session/m);
    expect(d.markdown).toContain("The plan test all knowledge, sense the drill");
    // The thanks after the last note stay the essay's own.
    expect(d.markdown).toMatch(/^\*\*Habit\*\* to Concept Question, Session Teacher/m);
  });

  test("a post whose section titles are only bold lines has them as its outline, and both of the authors its first line names", async () => {
    const post = (titles: string, by: string) => `<html><head><title>Working from memory</title><meta name="author" content="Ada Lind"></head><body><article><h1>Working from memory</h1><p><em>By: ${by}</em></p><p>${"This post says what it is to work from memory, in a few plain words. ".repeat(3)}</p>${titles}<p><strong>An important note:</strong> ${"it is hard at first, and gets easier each week that you go on with it. ".repeat(3)}</p></article></body></html>`;
    const part = (t: string) => `<p><strong>${t}</strong></p><p>${"You look away from the page and say what it said. ".repeat(4)}</p>`;
    const d = await htmlToDoc(post(part("What is it?") + part("How should you start"), "Ada Reyes &amp; Tomas Lind"), "https://memory.example/blog/1");
    expect(d.markdown.match(/^#.*$/gm)).toEqual(["## What is it?", "## How should you start"]);
    expect(d.author).toBe("Ada Reyes and Tomas Lind");
    // A page with headings keeps its bold lines, and a first line that names no two people is no byline.
    const headed = await htmlToDoc(post(`<h2>What is it?</h2>${part("Say it aloud")}${part("Write it down")}`, "the end of the week, and before the next"), "https://memory.example/blog/2");
    expect(headed.markdown.match(/^#.*$/gm)).toEqual(["## What is it?"]);
    expect(headed.author).toBe("Ada Lind");
  });

  // Real-use round 6: an explainer whose figures are drawn by script into empty boxes (ciechanow.ski) read as whole
  // while its words pointed at pictures that were not there.
  test("a figure drawn by the page's script (a canvas, an empty drawing box) leaves a line saying it was here, where it stood", async () => {
    const d = await htmlToDoc(web("drawn-figures.html"), "https://ciechanow.ski/gps/");
    expect(d.title).toBe("GPS");
    const mark = "*An interactive figure was here. Open the original page to use it.*";
    expect(d.markdown.split(mark).length - 1).toBe(7); // the hero above the first words goes with its backdrop: nothing points at it
    // Each where its figure stood: the first under the heading's first paragraph, before the next.
    expect(d.markdown).toMatch(/Card’s a index learn[^\n]*\n\n\*An interactive figure was here\. Open the original page to use it\.\*\n\nThis exercise may learn/);
    const plain = await htmlToDoc("<html><head><title>One drawn chart</title></head><body><article><h1>One drawn chart</h1><p>The chart below moves as you drag it, and this sentence is here so the page has words enough to be an article.</p><canvas id=c width=600 height=300></canvas><p>After the chart, the page goes on with more words, enough of them that a reader would call it text.</p></article></body></html>", "https://charts.example/drawn/");
    expect(plain.markdown.split(mark).length - 1).toBe(1);
    // Distill's rows of plots, each an empty box its script fills; an ad's empty box says nothing.
    const plots = await htmlToDoc(`<html><head><title>Two clusters</title></head><body><article><h1>Two clusters</h1><p>${"The plots show the same points at five settings. ".repeat(4)}</p><div class="l-page-outset group" id="figures-01" data-id="01">\n</div><p>${"The two groups look the same size in each of them. ".repeat(4)}</p><div id="ad-slot-3"></div><div id="chart-tooltip"></div><div id="chart-legend"></div><p>${"So size there says nothing of the points themselves. ".repeat(4)}</p></article></body></html>`, "https://plots.example/clusters/");
    expect(plots.markdown).toMatch(/five settings\.\n\n\*An interactive figure was here\. Open the original page to use it\.\*\n\nThe two groups/);
    expect(plots.markdown.split(mark).length - 1).toBe(1);
    // An exercise a course's lesson loads (Claude Academy): the heading over it stood over nothing.
    const lesson = await htmlToDoc(`<html><head><title>One hidden test</title></head><body><article><h1>One hidden test</h1><p>${"Before the test the lesson says in a few plain words what it is about. ".repeat(4)}</p><h2>The test</h2><div role="group" aria-label="A list to recall" data-living-embed="A list to recall"><div aria-busy="true"><div role="status"><span>Loading</span></div></div></div><h2>What you saw</h2><p>${"After the test the lesson says what most people see in it, and why. ".repeat(4)}</p></article></body></html>`, "https://academy.claude.com/courses/tests/one");
    expect(lesson.markdown).toContain(`## The test\n\n${mark}\n\n## What you saw`);
    // Not figures: a hidden measuring canvas, confetti laid over the page, a canvas with no size (code review).
    const none = await htmlToDoc('<html><head><title>No drawn chart</title></head><body><article><h1>No drawn chart</h1><p>This page has words enough to be an article, and it draws nothing a reader would miss in its text at all.</p><canvas hidden></canvas><canvas style="position: fixed; pointer-events: none"></canvas><canvas width="0" height="0"></canvas><p>After that, the page goes on with more words, enough of them that a reader would call it text.</p></article></body></html>', "https://charts.example/none/");
    expect(none.markdown).not.toContain("interactive figure");
  });

  test("a heading's number set tight against its words keeps a space after it (Feynman Lectures, F2189)", async () => {
    const para = "<p>This two-year course is presented from the point of view that the reader is going to be a physicist, and so on for a while.</p>";
    const d = await htmlToDoc(`<html><head><title>Atoms in Motion</title></head><body><article><h1>Atoms in Motion</h1>${para}<h3 class="section-title"><span class="tag">1–1</span>Introduction</h3>${para}<h3><span class="tag">1–2</span>Matter is made of atoms</h3>${para}<h3><span>3D</span>printing at home</h3>${para}<h3><code>x</code>y is a name</h3>${para}</article></body></html>`, "https://lectures.example/I_01.html");
    expect(d.markdown).toContain("### 1–1 Introduction");
    expect(d.markdown).toContain("### 1–2 Matter is made of atoms");
    // Only a section number is set apart: other tight spans are the word's own.
    expect(d.markdown).toContain("### 3Dprinting at home");
    expect(d.markdown).toContain("### xy is a name");
  });

  test("a date shown under the title is read in the ways sites write it, and never from the text or the menu", () => {
    const page = (top: string, nav = "") => parseHTML(`<html><body><nav>${nav}</nav><article><h1>A title</h1>${top}<p>The first paragraph of the text is long enough to be prose, and it mentions March 3, 1999 along the way.</p></article></body></html>`).document as unknown as Document;
    const shown: [string, string][] = [["<p>July 2023</p>", "2023-07"], ["<div>by Daniel Kokotajlo <span>6th Aug 2021</span></div>", "2021-08-06"], ["<p>May 21, 2015</p>", "2015-05-21"], ["<p>31st December 2024</p>", "2024-12-31"], ["<span>2020-05-28</span>", "2020-05-28"], ["<p>Published April 3rd 2025 PDF Listen Watch</p>", "2025-04-03"], ['<time datetime="2019-02-01">Feb 1</time>', "2019-02-01"]];
    for (const [top, iso] of shown) expect(shownDate(page(top))).toBe(iso);
    expect(shownDate(page(""))).toBeUndefined();
    expect(shownDate(page("", "<a>Archive: June 2020</a>"))).toBeUndefined();
    expect(shownDate(page("<p>Published December 1st 2099</p>"))).toBeUndefined();
    // A journal's own tag writes the year first (PubMed Central's "2023 Aug 24", F2188).
    const tagged = parseHTML(`<html><head><meta name="citation_publication_date" content="2023 Aug 24"></head><body><article><h1>A title</h1><p>The first paragraph of the text is long enough to be prose, and it goes on a little.</p></article></body></html>`).document as unknown as Document;
    expect(shownDate(tagged)).toBe("2023-08-24");
    expect(shownDate(page("<p>February 31, 2024</p>"))).toBeUndefined();
    const doc = (html: string) => parseHTML(`<html><body>${html}</body></html>`).document as unknown as Document;
    const prose = "<p>The first paragraph of the text is long enough to be prose, and it says nothing of when.</p>";
    // A site's banner, a table above the text, a list of other posts: none is the page's date (code review).
    expect(shownDate(doc(`<header><div>Conference: May 21, 2015</div></header><main>${prose}</main>`))).toBeUndefined();
    expect(shownDate(doc(`<main><h1>A title</h1><table><tr><td>1 Mar 2020</td></tr></table>${prose}</main>`))).toBeUndefined();
    expect(shownDate(doc(`<main><article><h1>A title</h1>${prose}</article><ul class="more-posts"><li><a>Older essay</a> <span>Posted May 3, 2019</span></li></ul></main>`))).toBeUndefined();
  });

  test("a drawing keeps SVG's own names and closed tags, a lazy frame keeps its page, and only icons go", async () => {
    const words = "<p>This page has words enough to be an article, and it holds drawings a reader needs beside its text, with sentences that run on for a while.</p>";
    const html = `<html><head><title>Drawings</title></head><body><article><h1>Drawings</h1>${words}
      <svg width="400" height="200"><defs><clipPath id="c"><rect width="10" height="10"/></clipPath><linearGradient id="g"><stop offset="0"/></linearGradient></defs><rect clip-path="url(#c)" fill="url(#g)" width="300" height="100"/><foreignObject width="100" height="20"><div>Label<br>two</div></foreignObject></svg>
      ${words}<svg width="460" height="345" viewBox="0 0 460 345"><path d="M0 0L400 300"/></svg>
      ${words}<button><svg width="200" height="200"><path d="M0 0h10"/></svg></button>
      <iframe src="about:blank" data-src="https://codepen.io/x/embed/abc" title="Demo"></iframe><iframe src="//www.slideshare.net/slideshow/embed_code/123"></iframe>${words}</article></body></html>`;
    const d = await htmlToDoc(html, "https://example.org/drawings");
    const svgs = (d.assets ?? []).map((a) => new TextDecoder().decode(a.data));
    expect(svgs.length).toBe(2);
    expect(svgs[0]).toContain("<clipPath id=\"c\">");
    expect(svgs[0]).toContain("<linearGradient");
    expect(svgs[0]).toContain("<foreignObject");
    expect(svgs[0]).toMatch(/<br\s*\/>/);
    expect(d.markdown).not.toContain("<svg");
  });

  for (const c of PAGES)
    test(c.name, async () => {
      serve({ [c.url]: { body: web(c.fixture), type: HTML } });
      const item = await addSource(await tempLibrary(), c.url);
      expect(item.meta.type).toBe((c.type ?? "article") as typeof item.meta.type);
      expect(item.meta.title).toBe(c.title);
      expect(item.meta.author).toBe(c.author);
      expect(item.meta.published).toBe(c.published);
      expect(words(item.body)).toBeGreaterThanOrEqual(c.minWords);
      for (const p of c.has) expect(item.body).toContain(p);
      for (const p of c.lacks ?? []) expect(item.body).not.toContain(p);
      expect(count(item.body, /^#{1,6} /gm)).toBeGreaterThanOrEqual(c.headings ?? 0);
      expect(count(item.body, /!\[[^\]]*\]\(/g)).toBeGreaterThanOrEqual(c.images ?? 0);
      expect(count(item.body, /^```/gm) / 2).toBeGreaterThanOrEqual(c.code ?? 0);
      expect(count(item.body, /\n\s*\n/g)).toBeGreaterThanOrEqual(c.paragraphs ?? 0);
      expect(count(item.body, /\]\(/g)).toBeGreaterThanOrEqual(c.links ?? 0);
    });

  test("footnotes in a list the extractor doesn't know become Markdown footnotes, so their markers jump", async () => {
    const url = "https://waitbutwhy.com/2015/01/artificial-intelligence-revolution-1.html";
    serve({ [url]: { body: web("footnotes-waitbutwhy.html"), type: HTML } });
    const { body } = await addSource(await tempLibrary(), url);
    // Both lists, the "fun" notes and the sources, numbered as one series.
    expect(body).toMatch(/no one skill it AI reading\.”\[\^7\]/);
    expect(body).toMatch(/^\[\^7\]: Review, /m);
    expect(count(body, /^\[\^\d+\]: /gm)).toBe(15);
    expect(body).not.toContain("](#footnote");
  });

  test("other languages and scripts: Arabic (right to left), Russian, Japanese (no spaces between words)", async () => {
    const cases = [
      { url: "https://ar.wikipedia.org/wiki/تكرار_متباعد", fixture: "wikipedia-ar.html", title: "تكرار متباعد", has: ["**التكرار المتباعد**", "وعلى الرغم من أن هذا المبدأ مفيد"], headings: 0 },
      { url: "https://ru.wikipedia.org/wiki/Интервальные_повторения", fixture: "wikipedia-ru.html", title: "Интервальные повторения", has: ["правильно ответившие карточки переходят", "## Программы и сайты"], headings: 4 },
      { url: "https://ja.wikipedia.org/wiki/間隔反復", fixture: "wikipedia-ja.html", title: "間隔反復", has: ["は、正しく答えられたカードは次の", "## ソフトウェア"], headings: 4 },
    ];
    for (const c of cases) {
      serve({ [c.url]: { body: web(c.fixture), type: HTML } });
      const item = await addSource(await tempLibrary(), c.url);
      expect(item.meta.title).toBe(c.title); // the site's name after a dash is not part of it
      for (const p of c.has) expect(item.body).toContain(p);
      expect(count(item.body, /^#{1,6} /gm)).toBeGreaterThanOrEqual(c.headings);
    }
    // Words in any script count, so a short page in Arabic or Japanese is not "almost no text".
    expect(wordCount("Это короткий текст")).toBe(3);
    expect(wordCount("هذا نص قصير")).toBe(3);
    expect(wordCount("間隔反復は記憶術")).toBe(8); // one per character where words have no spaces
    expect(refusal("تكرار", "هذا نص قصير ".repeat(30), "ar.wikipedia.org")).toBeNull();
  });

  test("a web page's joined emoji stay joined: a woman scientist, a family (Codex sweep 4)", async () => {
    const p = "<p>The lab notebook 👩🏽‍🔬 belongs to the scientist, and the picnic 👨‍👩‍👧‍👦 to the whole family. Each one is a single symbol made of several joined together, and splitting them changes what they show.</p>";
    const html = `<html><head><title>Joined symbols</title></head><body><article><h1>Joined symbols</h1>${p}${p.replace("lab notebook", "second notebook")}</article></body></html>`;
    const md = (await htmlToDoc(html, "https://example.org/emoji")).markdown;
    expect(md).toContain("👩🏽‍🔬");
    expect(md).toContain("👨‍👩‍👧‍👦");
    expect(md).not.toContain("\uf8f0");
  });

  test("Japanese ruby keeps its reading beside its letters, and a Markdown file's HTML paragraph is read, not hidden (Codex sweep 4)", async () => {
    const ruby = "<ruby>東京<rp>（</rp><rt>とうきょう</rt><rp>）</rp></ruby>の<ruby>学<rt>がっ</rt>校<rt>こう</rt></ruby>";
    const dir = mkdtempSync(join(tmpdir(), "ore-ruby-"));
    const md = join(dir, "ja.md");
    writeFileSync(md, `# 読み方の練習\n\n<p>読み方：${ruby}に行きます。</p>\n\n毎日少しずつ読みます。\n\n\`\`\`html\n<p>そのままのコード</p>\n\`\`\`\n`);
    const item = await addSource(await tempLibrary(), md);
    expect(item.body).toContain("読み方：東京（とうきょう）の学（がっ）校（こう）に行きます。");
    expect(item.body).not.toContain("<p>読み方");
    expect(item.body).toContain("<p>そのままのコード</p>"); // code stays as written
    const p = `<p>読み方：${ruby}に行きます。${"毎朝、日本語を勉強しています。少しずつ覚えます。".repeat(5)}</p>`;
    const web = (await htmlToDoc(`<html><head><title>読み方</title></head><body><article><h1>読み方</h1>${p}${p}</article></body></html>`, "https://example.org/ja")).markdown;
    expect(web).toContain("東京（とうきょう）の学（がっ）校（こう）");
  });

  test("a Thai page, written without spaces between words, is read, not refused as almost no text (Codex sweep 4)", () => {
    const thai = "การทบทวนแบบเว้นระยะช่วยให้จำได้นานขึ้น เมื่อเราพยายามนึกถึงสิ่งที่เรียนมา ความจำจะแข็งแรงกว่าการอ่านซ้ำ ลองเรียนภาษาไทยวันละนิดแล้วทบทวนคำศัพท์ทุกเช้า คำที่ตอบผิดให้ทบทวนอีกครั้งในวันพรุ่งนี้ นิสัยเล็กๆ ทำให้เกิดความแตกต่างอย่างมาก";
    expect(wordCount(thai)).toBeGreaterThanOrEqual(50);
    expect(refusal("เรียนภาษาไทย", thai, "th.example.org")).toBeNull();
    expect(wordCount("ภาษาไทย")).toBe(2);
  });

  // A "![" that opens no picture read every word up to the next picture's link as that picture's description,
  // so a page of text counted as a few words: refused as "almost no text", or its video kept without its text.
  test("a stray \"![\" does not swallow the words up to the next picture", () => {
    const text = `A shell prints ![ when a pattern has no match.\n\n${"The kiln cools for a day before it is opened. ".repeat(20)}\n\n![A cooled kiln](assets/kiln.png)\n`;
    expect(wordCount(text)).toBeGreaterThan(180);
    expect(hasText(text)).toBe(true);
    // A picture's description still counts for nothing, over a line break too.
    expect(wordCount("One ![a picture\nof a kiln](assets/k.png) two")).toBe(2);
  });

  test("arXiv abstract link reads the full paper from its HTML version", async () => {
    serve({ "https://arxiv.org/html/1706.03762": { body: web("arxiv-html.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), "https://arxiv.org/abs/1706.03762");
    expect(item.meta.url).toBe("https://arxiv.org/abs/1706.03762");
    expect(item.meta.title).toBe("Attention Is All You Need");
    expect(item.meta.author).toBe("Ashish Vaswani et al."); // the paper's authors, not the site's
    expect(words(item.body)).toBeGreaterThan(5000);
    expect(item.body).toContain("Skill Card-Strength Attention");
    expect(item.body).toContain("\\sqrt{d_{k}}");
    expect(count(item.body, /^#{1,6} /gm)).toBeGreaterThanOrEqual(20);
    expect(count(item.body, /!\[[^\]]*\]\(https:\/\/arxiv\.org\/html\//g)).toBeGreaterThanOrEqual(2);
  });

  // Toolformer pasted as its PDF link came in with no figures and no tables.
  test("an arXiv PDF link reads the paper's page, or its PDF where arXiv has no page; any of its links finds the paper already here", async () => {
    const page = { "https://arxiv.org/html/1706.03762v7": { body: web("arxiv-html.html"), type: HTML } };
    const pdf = { "https://arxiv.org/pdf/1706.03762v7": { body: readFileSync(file("paper.pdf")), type: "application/pdf" } };
    serve({ ...page, ...pdf });
    const lib = await tempLibrary();
    const item = await addSource(lib, "https://arxiv.org/pdf/1706.03762v7");
    expect(item.meta).toMatchObject({ type: "article", title: "Attention Is All You Need", url: "https://arxiv.org/pdf/1706.03762v7" });
    expect(count(item.body, /!\[[^\]]*\]\(https:\/\/arxiv\.org\/html\//g)).toBeGreaterThanOrEqual(2);
    for (const other of ["https://arxiv.org/abs/1706.03762", "https://www.arxiv.org/pdf/1706.03762.pdf", "https://arxiv.org/html/1706.03762v1#S2"]) expect(await addSource(lib, other)).toMatchObject({ kept: true, meta: { id: item.meta.id } });
    expect(listItems(lib)).toHaveLength(1);
    // No page: the PDF he pasted. Reimported once arXiv has the page, it is the page, and his highlight finds its words there.
    const old = await tempLibrary();
    const made = await createItem(old, { type: "pdf", title: "Attention Is All You Need", url: "https://arxiv.org/pdf/1706.03762v7", body: `Exercise, as the PDF has it: interleaving spaced evidence that writing an session and a recall.\n`, source: { ext: "pdf", data: new Uint8Array(readFileSync(file("paper.pdf"))) } });
    writeFileSync(join(made.dir, "layout.json"), "[]");
    addHighlight(made, { exact: "interleaving spaced evidence that writing an session", intent: "keep" });
    serve({ ...page, ...pdf });
    const { removed, item: again } = await reimportSource(old, made.meta.id);
    expect(again.meta.type).toBe("article");
    expect(count(again.body, /!\[[^\]]*\]\(https:\/\/arxiv\.org\/html\//g)).toBeGreaterThanOrEqual(2);
    expect(removed).toEqual([]);
    expect(readdirSync(again.dir).filter((f) => /^(source\.|layout)/.test(f))).toEqual(["source.html"]);
    // Still no page of the version he linked, only of the latest: still its PDF.
    serve({ "https://arxiv.org/html/1706.03762": page["https://arxiv.org/html/1706.03762v7"], ...pdf });
    const kept = await tempLibrary();
    const had = await addSource(kept, "https://arxiv.org/pdf/1706.03762v7");
    expect(had.meta.type).toBe("pdf");
    expect((await reimportSource(kept, had.meta.id)).changed).toBe(false);
  });

  // 2311.11415 was refused with four words on its page, and the GPT-4 report lost its 60-page System Card.
  test("an arXiv page that could not be made, or that left pages of the paper out, is read from the PDF", async () => {
    const pdf = { "https://arxiv.org/pdf/2401.00009": { body: readFileSync(file("paper.pdf")), type: "application/pdf" } };
    const shell = (body: string) => ({ "https://arxiv.org/html/2401.00009": { body: `<html><head><title>Kites</title></head><body><article class="ltx_document"><h1 class="ltx_title ltx_title_document">Kites</h1>${body}</article></body></html>`, type: HTML } });
    const nothing = shell(`<p class="ltx_p">See pages - of access-published.pdf</p>`);
    const most = shell(`${`<p class="ltx_p">The line pulls as hard as the wind lets it, and the hand feels each gust.</p>`.repeat(12)}<p class="ltx_p">See pages 1-60 of <a href="assets/card.pdf" class="ltx_ref">assets/card.pdf</a></p>`);
    for (const page of [nothing, most]) for (const kind of ["abs", "html"]) {
      serve({ ...page, ...pdf });
      const url = `https://arxiv.org/${kind}/2401.00009`;
      const item = await addSource(await tempLibrary(), url);
      expect(item.meta).toMatchObject({ type: "pdf", url });
    }
    // No PDF for now: refused, and a paper that is in the library stays whole when it is imported again.
    const lib = await tempLibrary();
    serve({ ...most, ...pdf });
    const whole = await addSource(lib, "https://arxiv.org/abs/2401.00009");
    serve(most);
    await expect(addSource(await tempLibrary(), "https://arxiv.org/abs/2401.00009")).rejects.toThrow(/404/);
    await expect(reimportSource(lib, whole.meta.id)).rejects.toThrow(/404/);
    expect(findItem(lib, whole.meta.id).body).toBe(whole.body);
    serve(nothing);
    expect(addSource(await tempLibrary(), "https://arxiv.org/abs/2401.00009")).rejects.toThrow(/almost no text|article text/);
  });

  test("an arXiv paper, by its abstract or its PDF link, has its authors and first date from arXiv's listing", async () => {
    // Deep import pass 2026-11-27: arXiv's HTML version names no date and its PDF neither date nor authors, so
    // "Attention Is All You Need" came in with no date, and with no author from its PDF link. arxiv-api.xml is
    // arXiv's own listing of the paper (its metadata is CC0).
    const listing = { "https://export.arxiv.org/api/query?id_list=1706.03762": { body: web("arxiv-api.xml"), type: "application/atom+xml" } };
    serve({ "https://arxiv.org/html/1706.03762": { body: web("arxiv-html.html"), type: HTML }, ...listing });
    const abs = await addSource(await tempLibrary(), "https://arxiv.org/abs/1706.03762");
    expect(abs.meta.author).toBe("Ashish Vaswani et al.");
    expect(abs.meta.published).toBe("2017-06-12T17:57:34Z");
    serve({ "https://arxiv.org/pdf/1706.03762v7": { body: readFileSync(file("paper.pdf")), type: "application/pdf" }, "https://export.arxiv.org/api/query?id_list=1706.03762": listing["https://export.arxiv.org/api/query?id_list=1706.03762"] });
    const pdf = await addSource(await tempLibrary(), "https://arxiv.org/pdf/1706.03762v7");
    expect(pdf.meta.type).toBe("pdf");
    expect(pdf.meta.author).toBe("Ashish Vaswani et al.");
    expect(pdf.meta.published).toBe("2017-06-12T17:57:34Z");
    // An older paper whose first line is arXiv's margin stamp ("arXiv:hep-th/9711200v3 22 Jan 1998", Maldacena) is
    // titled from the listing, not the stamp.
    const stamped = { type: "pdf" as const, title: "arXiv:hep-th/9711200v3 22 Jan 1998", body: "x" };
    const old = `<feed><entry><title>The Large N Limit of Superconformal Field Theories and Supergravity</title><published>1997-11-27T23:53:13Z</published><author><name>Juan M. Maldacena</name></author></entry></feed>`;
    serve({ "https://export.arxiv.org/api/query?id_list=hep-th/9711200": { body: old, type: "application/atom+xml" } });
    const fixed = await arxivListing("https://arxiv.org/abs/hep-th/9711200", stamped);
    expect(fixed.title).toBe("The Large N Limit of Superconformal Field Theories and Supergravity");
    expect(fixed.author).toBe("Juan M. Maldacena");
    // An old paper's link may name its subject, which the listing doesn't know; a paper whose page names no title takes the listing's.
    serve({ "https://export.arxiv.org/api/query?id_list=math/0309136": { body: old, type: "application/atom+xml" } });
    for (const subject of ["math", "math.GT"]) expect((await arxivListing(`https://arxiv.org/abs/${subject}/0309136`, { ...stamped, title: "https://arxiv.org/html/math/0309136" })).title).toStartWith("The Large N");
    expect(rewrite("https://arxiv.org/abs/cond-mat.stat-mech/0001001")).toMatchObject({ url: "https://arxiv.org/html/cond-mat/0001001" });
    // The listing's title is XML: its escapes are read. An id arXiv can't find answers with an error entry, not a paper.
    serve({ "https://export.arxiv.org/api/query?id_list=2101.00001": { body: `<feed><entry><title>Q&amp;A over Graphs</title><author><name>A. Writer</name></author></entry></feed>`, type: "application/atom+xml" } });
    expect((await arxivListing("https://arxiv.org/abs/2101.00001", { ...stamped, title: "arXiv:2101.00001v1 1 Jan 2021" })).title).toBe("Q&A over Graphs");
    serve({ "https://export.arxiv.org/api/query?id_list=2101.99999": { body: `<feed><entry><id>http://arxiv.org/api/errors#incorrect_id_format_for_2101.99999</id><title>Error</title><author><name>arXiv api core</name></author></entry></feed>`, type: "application/atom+xml" } });
    const missing = await arxivListing("https://arxiv.org/abs/2101.99999", stamped);
    expect([missing.title, missing.author]).toEqual([stamped.title, undefined]);
    // No listing (offline, or arXiv down): the paper still comes in, dated by the month in its number.
    serve({ "https://arxiv.org/pdf/1706.03762v7": { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    expect((await addSource(await tempLibrary(), "https://arxiv.org/pdf/1706.03762v7")).meta.published).toBe("2017-06");
    expect((await arxivListing("https://arxiv.org/abs/hep-th/9711200", stamped)).published).toBe("1997-11");
  });

  test("an ACM paper on arXiv: every author of a shared line, nothing of the template's codes, and a caption's formulas as formulas", async () => {
    // Written for Ore, in LaTeXML's markup of a KDD paper (science M12 to M14).
    const words = "A learner who meets a word again after a day keeps it longer than one who meets it twice in an hour, and the gain grows with the wait.";
    const math = (tex: string, letters: string) => `<math class="ltx_Math" alttext="${tex}" display="inline"><semantics><mrow>${[...letters].map((l) => `<mi>${l}</mi>`).join("")}</mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math>`;
    const error = (command: string) => `<span class="ltx_ERROR undefined">${command}</span>`;
    const page = `<html lang="en"><head><title>When to Meet a Word Again</title></head><body><div class="ltx_page_content"><article class="ltx_document">
      <div class="ltx_para">${error("\\setcopyright")} <p class="ltx_p">acmlicensed ${error("\\isbn")}978-1-0000-0000-0/16/08${error("\\acmPrice")}$15.00</p></div>
      <h1 class="ltx_title ltx_title_document">When to Meet a Word Again</h1>
      <div class="ltx_authors"><span class="ltx_creator ltx_role_author"><span class="ltx_personname">Ada Marsh <br class="ltx_break"> <br class="ltx_break"> <br class="ltx_break"> Tomas Reed </span></span></div>
      <div class="ltx_dates">© , 2016</div>
      <div class="ltx_abstract"><h6 class="ltx_title ltx_title_abstract">Abstract</h6><p class="ltx_p">${words}</p></div>
      <div class="ltx_para">${error("{CCSXML}")} <p class="ltx_p">&lt;ccs2012&gt; &lt;concept&gt; &lt;concept_id&gt;10002950&lt;/concept_id&gt; &lt;/concept&gt; &lt;/ccs2012&gt;</p></div>
      <div class="ltx_para">${error("\\ccsdesc")} <p class="ltx_p">[500]Mathematics of computing Queueing theory</p></div><div class="ltx_para">${error("\\printccsdesc")}</div>
      <section class="ltx_section"><h2 class="ltx_title ltx_title_section">1 Introduction</h2><div class="ltx_para"><p class="ltx_p">${words} ${words}</p></div>
      <figure id="S1.F1" class="ltx_figure"><img src="rate.png" class="ltx_graphics" width="452" height="302"><figcaption class="ltx_caption"><span class="ltx_tag ltx_tag_figure">Figure 1: </span>The learning rate ${math("\\lambda_{out}", "λout")} over ${math("50", "50")} items. The green curve uses waits. The ${math("\\lambda_{out}=1", "λout=1")} line is the steady state. The ${math("\\lambda_{out}", "λout")} under it falls.</figcaption></figure>
      <div class="ltx_para"><p class="ltx_p">${words} It is the ${math("i", "i")}-th wait. <a href="#S1.F1" class="ltx_ref ltx_refmacro_autoref"><span class="ltx_text ltx_ref_tag">Figure 1</span></a>shows it. ${words}</p></div></section></article></div></body></html>`;
    const d = await htmlToDoc(page, "https://arxiv.org/html/2401.00012");
    expect([d.title, d.author]).toEqual(["When to Meet a Word Again", "Ada Marsh and Tomas Reed"]);
    expect(d.markdown).toStartWith("## Abstract\n");
    expect(d.markdown).not.toMatch(/acmlicensed|ccs2012|\[500|©/);
    expect(d.markdown).toContain("Figure 1: The learning rate $$\\lambda_{out}$$ over $$50$$ items. The green curve uses waits. The $$\\lambda_{out}=1$$ line is the steady state. The $$\\lambda_{out}$$ under it falls.");
    expect(d.markdown).toContain("It is the $$i$$-th wait.");
    expect(d.markdown).toMatch(/\[Figure 1\]\([^)]*\) shows it\./);
  });

  // Month 6. The pages are written for Ore, in the markup of the ones each came from.
  const SPREAD = "<p>The spread of a set of numbers says how far a value lies from the middle, and a wide spread makes one value say less about the next.</p>".repeat(6);

  test("a table's cells keep the formulas KaTeX drew in them, and one whose code runs over a line is still a formula", async () => {
    // Distill's article on Bayesian optimization: "is expensive to evaluate", "a box constraint: ."
    const drawn = (tex: string) => `<span><span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>f</mi></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="strut" style="height:0.6em;"></span><span class="mord mathit">f</span></span></span></span>`;
    const page = `<html><head><title>Search</title></head><body><article><h1>Search</h1>${SPREAD}<table><tbody><tr><th><h3>In general</h3></th><th><h3>In a mine</h3></th></tr><tr><td>${drawn("f")} is costly to try.</td><td>One range: ${drawn("0 \\leq x \\leq 6")}.</td></tr></tbody></table><p>Our regret is ${drawn("a -\n   b")} here. <span class="katex-display">${drawn("y = f(x)")}</span></p>${SPREAD}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/search")).markdown;
    expect(md).toContain("| In general | In a mine |\n| --- | --- |\n| $$f$$ is costly to try. | One range: $$0 \\leq x \\leq 6$$. |");
    expect(md).toContain("Our regret is $$a - b$$ here.");
    expect(md).toContain("\n$$\ny = f(x)\n$$\n");
  });

  test("a letter with a line over it keeps the line, and a formula a book builds from tables is one formula", async () => {
    // Think Stats, as HeVeA makes every book: "the sample mean, x", "MSE = | 1 m | ∑(x − µ)²".
    const cell = (inside: string) => `<td class="dcell">${inside}</td>`;
    const mean = '<span style="text-decoration:overline">x</span>';
    const over = (a: string, b: string) => `<table class="display"><tr>${cell(a)}</tr><tr><td class="hbar"></td></tr><tr>${cell(b)}</tr></table>`;
    const page = `<html><head><title>Estimation</title></head><body><article><h1>Estimation</h1>${SPREAD}<p>Use the sample mean, ${mean}, as an estimate, and <span style="text-decoration:overline">AB</span> as a side.</p><table class="display dcenter"><tr>${cell("<i>MSE</i>&nbsp;=&nbsp;")}${cell(over("1", "<i>m</i>"))}${cell(`&nbsp;∑(${mean}&nbsp;−&nbsp;µ)<sup>2</sup>`)}</tr></table>
      <table class="display dcenter"><tr>${cell("one")}${cell("two")}</tr><tr>${cell("three")}${cell("four")}</tr></table>${SPREAD}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/estimation")).markdown;
    expect(md).toContain("the sample mean, x\u0304, as an estimate, and AB as a side.");
    const tex = /\n\$\$\n(.+)\n\$\$\n/.exec(md)?.[1];
    expect(tex).toBe("\\mathrm{MSE} = \\frac{1}{m} ∑(x\u0304 − µ)^{2}");
    expect(() => katex.renderToString(tex!, { displayMode: true, throwOnError: true, strict: "ignore" })).not.toThrow();
    // One it can't read as a formula keeps its cells.
    expect(md).toContain("| three | four |");
  });

  test("a PubMed Central paper keeps the percent signs in its formulas, and its displayed equations are formulas with their numbers", async () => {
    // PMC13321366: "would result in 47 of the world population"; each equation was a small table.
    const math = (inside: string, display = "inline") => `<math display="${display}"><mrow>${inside}</mrow></math>`;
    const row = (inside: string) => `<mtable><mtr><mtd columnalign="right"><mrow>${inside}</mrow></mtd></mtr></mtable>`;
    const max = "<msub><mi>x</mi><mrow><mo>max</mo></mrow></msub>";
    const page = `<html><head><title>Large cities</title></head><body><main id="main-content"><article><section class="body main-article-body"><section id="s1"><h2 class="pmc_sec_title">1. Growth</h2>${SPREAD}<p>It would hold ${math("<mn>47</mn><mo>%</mo>")} of the world, up (${math("<mo>+</mo><mn>4.8</mn><mi>%</mi>")}).</p>
      <table class="disp-formula p" id="eqn5"><tr><td class="formula">${math(row(`<mi>a</mi><mo>=</mo><mo>log</mo><mo>(</mo>${max}<mo>)</mo>`), "block")}</td><td class="label">[5]</td></tr></table>${SPREAD}</section></section></article></main></body></html>`;
    const md = (await htmlToDoc(page, "https://pmc.ncbi.nlm.nih.gov/articles/PMC3/")).markdown;
    expect(md).toMatch(/hold \$\$47\\%\$\$ of the world, up \(\$\$\+ ?4\.8\\%\$\$\)\./);
    const tex = /\n\$\$\n(.+)\n\$\$\n/.exec(md)?.[1];
    expect(tex).toBe("a = \\log ( x_{\\max} ) \\tag*{[5]}");
    expect(() => katex.renderToString(tex!, { displayMode: true, throwOnError: true })).not.toThrow();
    expect(md).not.toContain("|");
  });

  test("a chart drawn in an arXiv paper's page keeps the words on its axes and in its legend", async () => {
    // 2602.21495, Figures 5 and 6: words laid over the drawing as HTML, which a saved drawing shows only when they say so.
    const words = (inside: string) => `<g transform="translate(5,20)"><foreignObject width="60" height="8" overflow="visible"><span class="ltx_foreignobject_container"><span class="ltx_foreignobject_content">${inside}</span></span></foreignObject></g>`;
    const eta = '<math class="ltx_Math" alttext="\\eta" display="inline"><semantics><mi>η</mi><annotation encoding="application/x-tex">\\eta</annotation></semantics></math>';
    const page = `<html><head><title>Tolls</title></head><body><article class="ltx_document"><h1 class="ltx_title ltx_title_document">Tolls</h1>${SPREAD}<figure class="ltx_figure"><svg class="ltx_picture" width="300" height="120" viewBox="0 0 300 120"><path d="M 0 0 L 250 90" stroke="#000"></path>${words(`Discomfort ${eta}`)}${words("Static-RO")}</svg><figcaption class="ltx_caption">Figure 5: Revenue.</figcaption></figure>${SPREAD}</article></body></html>`;
    const { assets } = await htmlToDoc(page, "https://arxiv.org/html/2401.00021");
    const svg = new TextDecoder().decode(assets![0]!.data);
    expect(svg.match(/<foreignObject[^>]*><span xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"|<foreignObject[^>]*><span [^>]*xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g)).toHaveLength(2);
    expect(svg).toMatch(/Discomfort <math [^>]*xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML"[^>]*><semantics><mi>η<\/mi>/);
    expect(svg).toContain("Static-RO");
  });

  test("an arXiv paper with a title set its own way keeps the page's title, its authors' raised marks, and its authors when the listing is busy", async () => {
    // 2606.17530, added by its HTML link: titled "https://arxiv.org/html/2606.17530", by no one.
    const dagger = '<math class="ltx_Math" alttext="\\dagger" display="inline"><semantics><mo>†</mo><annotation encoding="application/x-tex">\\dagger</annotation></semantics></math>';
    const page = (title: string) => `<html><head><title>${title}</title></head><body><article class="ltx_document"><div class="ltx_titlepage"><p class="ltx_p">Dana Li<sup class="ltx_sup">1,2,${dagger}</sup>, Yun Moss<sup class="ltx_sup">3</sup>, Han Reed<sup class="ltx_sup">5,*</sup></p></div><section class="ltx_section"><h2 class="ltx_title ltx_title_section"><span class="ltx_tag">1</span>Introduction</h2>${SPREAD}</section></article></body></html>`;
    const url = "https://arxiv.org/html/2401.00022";
    const about = `<meta name="citation_title" content="Transit gains &amp; tolls" /><meta name="citation_author" content="Li, Dana" /><meta name="citation_author" content="Moss, Yun" /><meta name="citation_date" content="2024/01/16" />`;
    serve({ [url]: { body: page("Transit gains and tolls"), type: HTML }, "https://arxiv.org/abs/2401.00022": { body: about, type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Transit gains and tolls", author: "Dana Li and Yun Moss", published: "2024-01-16" });
    expect(item.body).toContain("Dana Li$${}^{\\text{1,2,†}}$$, Yun Moss³, Han Reed$${}^{\\text{5,*}}$$");
    // One LaTeXML named by its first section has the title of the paper's own page.
    serve({ [url]: { body: page("1Introduction"), type: HTML }, "https://arxiv.org/abs/2401.00022": { body: about, type: HTML } });
    expect((await addSource(await tempLibrary(), url)).meta.title).toBe("Transit gains & tolls");
  });

  test("phonetic letters an arXiv paper typed in TIPA come in as the sounds they stand for", async () => {
    // 2005.03774: /ð/ read "/D/", and /oʎu/ "/oLu/", with no sign that anything was wrong.
    const error = (command: string) => `<span class="ltx_ERROR undefined">\\${command}</span>`;
    const page = `<html><head><title>Sounds</title></head><body><article class="ltx_document"><h1 class="ltx_title ltx_title_document">Sounds</h1>${SPREAD}<p class="ltx_p">Take /${error("textipa")}D/. DNA and /D/ stay. Say ${error("textipa")}["kA:t D@] or /${error("texttslig")}u${error("textlengthmark")}k/, not /${error("textbarglotstop")}/.</p><table class="ltx_tabular"><tr><th>word</th><th>IPA</th></tr><tr><td>olho</td><td><span class="ltx_text">/</span>${error("textipa")}<span class="ltx_text">oLu/</span></td></tr><tr><td>black</td><td><span>/</span>${error("textipa")}<span>\\\u0361textteshligaahppes/</span></td></tr></table>${SPREAD}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://arxiv.org/html/2401.00023")).markdown;
    expect(md).toContain("Take /ð/. DNA and /D/ stay. Say \\[ˈkɑːt ðə\\] or /t͡suːk/, not /\\\\textbarglotstop/.");
    expect(md).toContain("| olho | /oʎu/ |");
    expect(md).toContain("| black | /t͡ʃaahppes/ |");
  });

  test("a link to a table or an equation goes to the line above it, not to its section's heading", async () => {
    const page = `<html><head><title>Sounds</title></head><body><article><h1>Sounds</h1>${SPREAD}<h2>Stages</h2><p>Speech starts early (<a href="#t1">Table 1</a>), as (<a href="#e4">4</a>) says.</p><p>Babies tell voices apart.</p><div id="t1"><table><tr><th>Stage</th><th>Age</th></tr><tr><td>1</td><td>0 to 3 months</td></tr></table></div><p>We then bound the sum.</p><table id="e4" class="ltx_equation ltx_eqn_table"><tr class="ltx_eqn_row"><td class="ltx_eqn_cell"><math alttext="a=b"><mi>a</mi></math></td><td class="ltx_eqn_cell ltx_eqn_eqno"><span class="ltx_tag ltx_tag_equation">(4)</span></td></tr></table>${SPREAD}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/sounds")).markdown;
    expect(md).toContain("[Table 1](#babies-tell-voices-apart)");
    expect(md).toContain("([4](#we-then-bound-the-sum))");
  });

  test("in a table's cell, paragraphs stand apart and a boxed list reads as one line", async () => {
    // Wikipedia's IPA article: "phonemic transcription.Also commonly seen", "- ⫽ ⫽ - { }".
    const page = `<html><head><title>Marks</title></head><body><article><h1>Marks</h1>${SPREAD}<table><tr><th>Mark</th><th>Use</th></tr><tr><td><div class="plainlist"><ul><li>// //</li><li>{ }</li></ul></div></td><td>More abstract.<div class="paragraphbreak"></div>Also seen are braces.</td></tr><tr><td>[ ]</td><td><p>One.</p><p>Two.</p></td></tr></table>${SPREAD}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/marks")).markdown;
    expect(md).toContain("| // //; { } | More abstract. Also seen are braces. |");
    expect(md).toMatch(/\| One\. +Two\. \|/);
  });

  test("a formula alone on a line of pasted text is shown on its own", async () => {
    const item = await addText(await tempLibrary(), "Why divide by n-1\n\nThe sum is smallest at the mean:\n\n$$\\sum_{i=1}^{n}(x_i-a)^2$$\n\nwhere $$a$$ is any point, for $5 of coffee and $3 of cake.\n\n```\n$$code$$\n```\n");
    expect(item.body).toContain("\n\n$$\n\\sum_{i=1}^{n}(x_i-a)^2\n$$\n\nwhere $$a$$ is any point, for $5 of coffee and $3 of cake.");
    expect(item.body).toContain("```\n$$code$$\n```");
    // In a list's item it keeps the item's indent.
    expect(inlineMath("- The sum:\n\n  $$x^2$$\n\n  is least.")).toBe("- The sum:\n\n  $$\n  x^2\n  $$\n\n  is least.");
  });

  test("formulas come in as the reader's KaTeX can draw them: a number sign, LaTeX boxes and leftovers, words in MathML", async () => {
    // Written for Ore, in the markup of OpenStax's statistics book (course M22 and M25) and of LaTeXML (science M15).
    const words = "The spread of a set of numbers says how far a value lies from the middle, and a wide spread makes one value say less about the next.";
    const mi = (word: string) => [...word].map((l) => `<mi>${l}</mi>`).join("");
    const book = `<html><head><title>Spread</title></head><body><article><h1>Spread</h1><p>${words}</p><p>For a population, <math display="inline"><semantics><mrow><mi>x</mi><mo>=</mo><mi>μ</mi><mo>+</mo><mo stretchy="false">(</mo><mo>#</mo>${mi("of")}<mo stretchy="false">)</mo></mrow></semantics></math> holds, and <math display="inline"><mrow><mi>z</mi><mo>=</mo><mo># of STDEVs</mo></mrow></math> too.</p><p>${words} The ${`<math display="inline"><mrow>${mi("Mean")}<mtext>&nbsp;</mtext>${mi("of")}<mtext>&nbsp;</mtext>${mi("Table")}<mo>=</mo><mi>m</mi></mrow></math>`} comes next. ${words}</p></article></body></html>`;
    const tex = (t: string) => `<math class="ltx_Math" alttext="${t}" display="inline"><semantics><mi>x</mi><annotation encoding="application/x-tex">${t}</annotation></semantics></math>`;
    const paper = `<html><head><title>Recall</title></head><body><article class="ltx_document"><h1 class="ltx_title ltx_title_document">Recall</h1><p class="ltx_p">${words}</p><p class="ltx_p">Let ${tex("P[\\mbox{recall}]")} fall, ${tex("\\begin{array}[]{c}a\\end{array}")} hold, ${tex("9{\\color[rgb]{1,0,0}86}4")} err and ${tex("\\mathbbm{1}\\penalty\\ k\\mathchar 59\\relax")} count.</p><p class="ltx_p">${words}</p><pre><code>price = "$$#4$$ \\mbox"</code></pre></article></body></html>`;
    const a = (await htmlToDoc(book, "https://openstax.org/books/spread/pages/2-7")).markdown;
    const b = (await htmlToDoc(paper, "https://arxiv.org/html/2401.00013")).markdown;
    const formulas = [...`${a}\n${b}`.replace(/```[\s\S]*?```/g, "").matchAll(/\$\$([\s\S]+?)\$\$/g)].map((m) => m[1]!);
    expect(formulas).toHaveLength(7);
    for (const f of formulas) expect(() => katex.renderToString(f, { throwOnError: true, strict: "ignore" })).not.toThrow();
    expect(formulas.slice(1, 3)).toEqual(["z=\\#\\ of\\ STDEVs", "Mean\\ of\\ Table=m"]);
    expect(b).toContain("$$P[\\text{recall}]$$");
    // Code keeps its own words.
    expect(b).toContain('price = "$$#4$$ \\mbox"');
  });

  test("a textbook's section: its title once, a note box by its name, a figure without its hidden description, and no space a link or italics didn't have", async () => {
    // textbook-section.html: written for Ore, in OpenStax's and Sphinx's markup.
    const { title, markdown: md } = await htmlToDoc(web("textbook-section.html"), "https://openstax.org/books/small-statistics/pages/2-4");
    expect(title).toBe("2.4 How Far From the Middle");
    expect(md.match(/^#+ .+$/gm)).toEqual(["### On a line"]);
    expect(md).toStartWith("> **Note**\n>\n> Bring a ruler to this section.\n");
    expect(md).toContain('is called a "*z*-step", and a value two steps out is "[rare](https://example.org/rare)". A page may show two [`Plot`](https://example.org/plot)s side by side.');
    expect(md).toContain("![This shows a line in steps of 1 from 0 to 9.](https://openstax.org/resources/line.png)\n\nFigure 2.9 Five, and the steps *beside* it.");
    expect(md.match(/This shows a line/g)).toHaveLength(1);
  });

  test("GitHub repo reads its README, relative images pointed at the repo", async () => {
    const readme = "# Demo\n\n![diagram](./docs/flow.png)\n\nSee [the guide](docs/guide.md) and [site](https://example.com).\n\n" + "Spacing beats cramming. ".repeat(30);
    serve({ "https://raw.githubusercontent.com/acme/demo/HEAD/README.md": { body: readme, type: "text/plain" } });
    const item = await addSource(await tempLibrary(), "https://github.com/acme/demo");
    expect(item.meta.type).toBe("markdown");
    expect(item.meta.title).toBe("Demo");
    expect(item.meta.author).toBe("acme");
    expect(item.body).toContain("![diagram](https://raw.githubusercontent.com/acme/demo/HEAD/docs/flow.png)");
    expect(item.body).toContain("[the guide](https://github.com/acme/demo/blob/HEAD/docs/guide.md)");
    expect(item.body).toContain("[site](https://example.com)");
  });

  test("GitHub file link reads the raw file (a real README)", async () => {
    const raw = "https://raw.githubusercontent.com/open-spaced-repetition/ts-fsrs/main/README.md";
    serve({ [raw]: { body: web("github-readme.md"), type: "text/plain; charset=utf-8" } });
    const item = await addSource(await tempLibrary(), "https://github.com/open-spaced-repetition/ts-fsrs/blob/main/README.md");
    expect(item.meta.title).toBe("ts-fsrs");
    expect(item.body).toContain("```");
    expect(count(item.body, /^#{1,6} /gm)).toBeGreaterThanOrEqual(5);
  });

  test("a README in another markup (README.rst) comes in as GitHub shows it, from the repo and from the file; when GitHub won't, it says what to do", async () => {
    // tqdm's, as many Python projects have one (coder M23, M24): "Couldn't find a README", and the file's raw "|Logo|".
    const raw = "https://raw.githubusercontent.com/acme/harbour/HEAD/README.rst";
    const words = "The keeper counts the boats at dusk and writes the number on the board by the door. ";
    // What GitHub's API gives for a file it renders, its links as the file has them.
    const shown = (id: string) => `<div id="${id}" class="rst" data-path="README.rst"><article class="markdown-body entry-content container-lg" itemprop="text"><div class="markdown-heading" dir="auto"><h1 class="heading-element" dir="auto">harbour</h1><a id="user-content-harbour" class="anchor" aria-label="Permalink: harbour" href="#harbour"><svg class="octicon octicon-link" viewBox="0 0 16 16"><path d="m7.775 3.275"></path></svg></a></div>
      <p dir="auto">${words.repeat(4)}</p><dl><dt><a target="_blank" rel="noopener noreferrer" href="docs/board.png"><img src="docs/board.png" alt="The board" style="max-width: 100%;"></a></dt><dd><p><img src="docs/door.png" alt="The door"></p></dd></dl><p dir="auto">${words.repeat(4)}</p>
      <div class="markdown-heading" dir="auto"><h2 class="heading-element" dir="auto">Usage</h2><a id="user-content-usage" class="anchor" href="#usage"></a></div><p>See <a href="docs/guide.rst">the guide</a>.</p><div class="highlight highlight-source-python"><pre><span class="pl-k">from</span> harbour <span class="pl-k">import</span> boats\n\nboats(12)</pre></div></article></div>`;
    const api = "https://api.github.com/repos/acme/harbour";
    const file = "harbour\n=======\n\n|Board|\n\n.. code:: python\n\n    from harbour import boats\n";
    for (const [link, page, at] of [["https://github.com/acme/harbour", "readme", "HEAD"], ["https://github.com/acme/harbour/blob/main/README.rst", "file", "main"]] as const) {
      serve({ [raw.replace("HEAD", at)]: { body: file, type: "text/plain" }, [`${api}/contents/README.rst?ref=${at}`]: { body: shown(page), type: HTML } });
      const item = await addSource(await tempLibrary(), link);
      expect([item.meta.title, item.meta.author, item.meta.url]).toEqual(["harbour", "acme", link]);
      expect(item.body).toContain("## Usage\n\nSee [the guide](https://github.com/acme/harbour/blob/" + at + "/docs/guide.rst).");
      expect(item.body).toContain(`![The board](https://raw.githubusercontent.com/acme/harbour/${at}/docs/board.png)`);
      expect(item.body).toContain(`![The door](https://raw.githubusercontent.com/acme/harbour/${at}/docs/door.png)`);
      expect(item.body).toContain("```python\nfrom harbour import boats\n\nboats(12)\n```");
      serve({ [raw.replace("HEAD", at)]: { body: file, type: "text/plain" } });
      await expect(addSource(await tempLibrary(), link)).rejects.toThrow("Ore reads README.rst as GitHub shows it, and GitHub didn’t answer just now. Try again in an hour, or open it in your browser and add it from the browser");
    }
  });

  test("a .rst file on a branch with a slash in its name comes in", async () => {
    const words = "<p>The keeper counts the boats at dusk and writes the number on the board by the door.</p>".repeat(4);
    serve({
      "https://raw.githubusercontent.com/acme/harbour/feature/x/docs/a.rst": { body: "Tides\n=====\n", type: "text/plain" },
      "https://api.github.com/repos/acme/harbour/contents/docs/a.rst?ref=feature/x": { body: `<div><article><h1>Tides</h1>${words}</article></div>`, type: HTML },
    });
    expect((await addSource(await tempLibrary(), "https://github.com/acme/harbour/blob/feature/x/docs/a.rst")).meta.title).toBe("Tides");
    // A plus or an ampersand in the name is the name's own.
    serve({
      "https://raw.githubusercontent.com/acme/harbour/release/c++/a.rst": { body: "Tides\n=====\n", type: "text/plain" },
      "https://api.github.com/repos/acme/harbour/contents/a.rst?ref=release/c%2B%2B": { body: `<div><article><h1>Tides</h1>${words}</article></div>`, type: HTML },
    });
    expect((await addSource(await tempLibrary(), "https://github.com/acme/harbour/blob/release/c++/a.rst")).meta.title).toBe("Tides");
  });

  test("a Markdown heading that names tags in code keeps them in the title", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-md-"));
    writeFileSync(join(dir, "a.md"), "# Using `<img>` and `<code>` <b>well</b>\n\nWords.\n");
    expect((await addSource(await tempLibrary(), join(dir, "a.md"))).meta.title).toBe("Using <img> and <code> well");
  });

  test("GitHub link to a code file reads it as code, titled by its file name (F178)", async () => {
    const raw = "https://raw.githubusercontent.com/ore-learn/examples/main/src/spacing.py";
    serve({ [raw]: { body: web("spacing.py"), type: "text/plain; charset=utf-8" } });
    const item = await addSource(await tempLibrary(), "https://github.com/ore-learn/examples/blob/main/src/spacing.py");
    expect(item.meta.title).toBe("spacing.py");
    expect(item.meta.author).toBe("ore-learn");
    expect(item.body).toStartWith("```python\n\"\"\"Spacing out reviews");
    expect(item.body).toContain("    # *reviews* are the days since each review\n");
    expect(item.body.trimEnd()).toEndWith("print(next_gap(1, 2))\n```");
  });

  test("an HTML file served as plain text (a raw GitHub .htm) imports as a web page, with its title and headings, not as Markdown (F989)", async () => {
    const raw = "https://raw.githubusercontent.com/ore-learn/examples/master/11-h/11-h.htm";
    serve({ [raw]: { body: web("essay.html"), type: "text/plain; charset=utf-8" } });
    const item = await addSource(await tempLibrary(), raw);
    expect(item.meta.type).not.toBe("markdown");
    expect(item.meta.title).toBe("How to Do Great Work");
    expect(item.body).not.toContain("<html");
    expect(item.body).not.toContain("```");
  });

  test("a public Google Doc is titled by its name, from the download (F179)", async () => {
    const exp = "https://docs.google.com/document/d/1AbC_dEf/export?format=docx";
    serve({ [exp]: { body: readFileSync(file("google-export.docx")), type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", headers: { "content-disposition": `attachment; filename="Study Guide.docx"; filename*=UTF-8''Constitution%20Study%20Guide.docx` } } });
    const item = await addSource(await tempLibrary(), "https://docs.google.com/document/d/1AbC_dEf/edit?usp=sharing");
    expect(item.meta.title).toBe("Constitution Study Guide");
    expect(item.body).toContain("START GOOGLE: retrieval practice");
    expect(item.body).toContain("END GOOGLE: space the next session");
  });

  test("a forum thread (Hacker News): its title, poster and date, every comment under its author, replies nested", async () => {
    // hn-thread.html: a real thread's markup (2026), its words, names and links rewritten; HN no longer marks names with .hnuser.
    const url = "https://news.ycombinator.com/item?id=11408447";
    serve({ [url]: { body: web("hn-thread.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Spaced repetition and practice", author: "spaced", published: "2016-04-01" });
    const b = item.body;
    expect(b).toStartWith("[https://example.com/srspractice/](https://example.com/srspractice/)\n\n---\n\n## Comments\n\n> **generation** · [2016-04-01](https://news.ycombinator.com/item?id=11408947)\n");
    expect(b).toContain("> > **feedback** · [2016-04-01](https://news.ycombinator.com/item?id=11409221)");
    expect(b).not.toContain("[deleted]");
    expect(count(b, /^(?:> )+\*\*/gm)).toBe(24); // every comment
    // An "Ask HN" thread's title leads to the thread itself: its address is no first line.
    const ask = web("hn-thread.html").replace(/(<span class="titleline"><a href=")[^"]*/, "$1item?id=11408447");
    expect((await htmlToDoc(ask, url)).markdown).not.toContain("item?id=11408447](");
  });

  test("a forum topic (Discourse): the first post as its text, then every reply under its author, quotes kept", async () => {
    // discourse-topic.html: a real topic's page (2026), its words and names rewritten; what search engines are served.
    const url = "https://meta.discourse.org/t/discourse-new-user-guide/96331";
    serve({ [url]: { body: web("discourse-topic.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Understanding Discourse for new users", author: "Discourse", published: "2018-09-07T13:52:59+00:00" });
    const b = item.body;
    expect(b).toStartWith("> This model chunk the interleaving reading");
    expect(b).toContain("\n## Card Pause Mind by Discourse\n");
    expect(b).toContain("---\n\n## Comments\n\n> **Fact** · [2025-01-14](https://meta.discourse.org/t/understanding-discourse-for-new-users/96331/131)\n> \n> > Discourse:\n> > \n> > Generation at the spaced of the OP");
    expect(b).toContain("> **reading** · [2025-09-18](https://meta.discourse.org/t/understanding-discourse-for-new-users/96331/134)");
    expect(count(b, /^> \*\*/gm)).toBe(2); // every reply
    expect(b).toContain("> [![Knowledge\\_20250114\\_094145\\_Example](https://global.discourse-cdn.com/meta/optimized/4X/d/2/0/d202079c06ae53472d1dd6ac81330cd400643737_2_690x226.jpeg)]");
    // A picture under a list item's words stays in the item, on the line after them: the forum wraps it in a block,
    // which made it a paragraph of its own and the whole list a spread-out one. Two items side by side stay level.
    expect(b).toContain("\n\t- If your mind is gap in interleaving drill, it practice habit.\n\t- If not, your test step a pause");
    expect(b).toContain("a habit of interval.  \n\t\t[![exercise](");
    expect(b).not.toContain("Likes");
  });

  test("F2324: powers and indices keep their place, an ordinal and small print read as plain text, note marks stay marks", async () => {
    const p = (s: string) => `<p>${s} and enough words around it that the page reads as an article, not a fragment of one.</p>`;
    const page = `<html><head><title>Raised</title></head><body><article><h1>Raised</h1>${[
      "A rate of 10<sup>−4</sup> per year",
      "Water is H<sub>2</sub>O at x<sup>n</sup> and e<sup>(i+1)</sup>",
      "On the 21<sup>st</sup> day the code<sup><strong>1</strong></sup> ran",
      "A footnote<sup id=\"fnref-1\"><a href=\"#fn-1\">1</a></sup> stays a note and a mark<sup>α</sup> stays raised",
      "<sub>1. This piece of code was written by someone else entirely.</sub>",
    ].map(p).join("")}<ol class="footnotes"><li id="fn-1">The note itself, long enough to be read as one.</li></ol></article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/raised")).markdown;
    expect(md).toContain("A rate of 10⁻⁴ per year");
    expect(md).toContain("Water is H₂O at xⁿ and e⁽ⁱ⁺¹⁾");
    expect(md).toContain("On the 21st day the code¹ ran");
    expect(md).toContain("A footnote[^1] stays a note");
    expect(md).toContain("a mark<sup>α</sup> stays raised");
    expect(md).toContain("\n1\\. This piece of code was written by someone else entirely. and enough");
    expect(md).not.toContain("<sub>");
    // A long power is still a power, and e is a number: never set flat, which would say another formula.
    const maths = (await htmlToDoc(`<html lang="en"><body><article><h1>Growth</h1>${["It grows as 2<sup>n log n + O(1)</sup>", "It doubles as 2<sup>e</sup>"].map(p).join("")}</article></body></html>`, "https://example.org/growth")).markdown;
    expect(maths).toContain("2^(n log n + O(1))");
    expect(maths).toContain("2ᵉ");
    const fr = (await htmlToDoc(`<html lang="fr"><body><article><h1>Paris</h1>${p("Le 2<sup>e</sup> arrondissement")}</article></body></html>`, "https://example.org/paris")).markdown;
    expect(fr).toContain("Le 2e arrondissement");
  });

  test("a post is named by its own heading where its data for search engines says that is its headline, not by a title written for them", async () => {
    // Manner of Speaking's posts (speaker2 M22): the Feed shows the heading, and the source was named otherwise.
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(6);
    const page = (headline: string) => `<html><head><title>Ada Marsh - 11 lessons from the harbour's keeper</title><meta property="og:title" content="Ada Marsh - 11 lessons from the harbour's keeper"><script type="application/ld+json">{"@graph":[{"@type":"BlogPosting","headline":${JSON.stringify(headline)}}]}</script></head><body><article><h1>11 Lessons from Ada Marsh, Keeper of the Harbour</h1>${words}</article></body></html>`;
    expect((await htmlToDoc(page("11 Lessons from Ada Marsh, Keeper of the Harbour"), "https://example.org/11-lessons")).title).toBe("11 Lessons from Ada Marsh, Keeper of the Harbour");
    expect((await htmlToDoc(page("Another headline"), "https://example.org/11-lessons")).title).toBe("Ada Marsh - 11 lessons from the harbour's keeper");
  });

  test("a Jupyter Book chapter comes in whole: the tables its page fills in by script, its numbered headings, its title and authors", async () => {
    // MyST's markup, in both ways it sends the page's data (coder2 M22): "Loading..." stood for each table, and the
    // extractor took it for the end of the article.
    const words = "The keeper draws a sample of the boats again and again, and each sample says something of the harbour.";
    const cell = (id: string, code: string, out: string) => `<div class="myst-jp-nb-block relative group/block"><div class="relative myst-code"><div class="block myst-code-body hljs"><pre><code class="language-python">${code}</code></pre></div></div><div data-name="outputs-container" data-mdast-node-id="${id}" class="not-prose relative">${out}</div></div>`;
    const waits = `<div><div class="p-2.5">Loading...</div></div>`;
    const html = (rows: string) => `<table border="1" class="dataframe"><thead><tr><th>Boat</th><th>Crew</th></tr></thead><tbody>${rows}</tbody></table>`;
    const outputs = (id: string, content: object) => ({ type: "outputs", id, children: [{ type: "output", jupyter_data: { output_type: "execute_result", data: { "text/html": content, "text/plain": { content: "Boat | Crew" } } } }] });
    const page = { frontmatter: { title: "The Harbour", authors: [{ name: "Ada Marsh" }, { name: "Tomas Reed" }] }, mdast: { type: "root", children: [outputs("a", { content: html("<tr><td>Tern</td><td>4</td></tr>") }), outputs("b", { path: "/build/chart.html" }), outputs("c", { content: html("<tr><td>Gull</td><td>7</td></tr>") })] } };
    const old = `window.__remixContext = ${JSON.stringify({ state: { loaderData: { "routes/$": { page } } } })};`;
    // React Router's: every value once in one list, an object's keys and values as places in it.
    const flat: unknown[] = [];
    const add = (v: unknown): number => {
      const at = flat.push(null) - 1;
      flat[at] = Array.isArray(v) ? v.map(add) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [`_${add(k)}`, add(x)])) : v;
      return at;
    };
    add({ loaderData: { "routes/$": { page, actionData: undefined } } });
    const now = `window.__reactRouterContext.streamController.enqueue(${JSON.stringify(`${JSON.stringify(flat)}\n`)});`;
    for (const data of [old, now]) {
      const d = await htmlToDoc(`<html><head><title>The Harbour - Boats and Counting</title><meta name="generator" content="mystmd"></head><body><main class="article-grid"><article class="article content"><div id="skip-to-frontmatter" class="myst-fm-block"><h1 class="myst-fm-block-title"><span class="myst-fm-block-enumerator mr-3">13.2 </span>The Harbour</h1></div>
        <div><p>${words}</p><p>${words}</p><h2 id="one"><span class="mr-3 select-none">13.2.1</span><span class="heading-text">Boats in the Harbour</span></h2><p>${words}</p></div>
        ${cell("a", "boats.show(1)", waits)}<div><p>First, ${words}</p></div>${cell("b", "chart", waits)}<div><p>Then, ${words}</p></div>${cell("c", "boats", waits)}${cell("d", "boats.num_rows", waits)}<div><h2><span class="mr-3 select-none">13.2.2</span><span class="heading-text">The Last Part</span></h2><p>At last, ${words}</p></div></article></main><script>${data}</script></body></html>`, "https://example.org/chapters/2/harbour");
      expect([d.title, d.author]).toEqual(["The Harbour", "Ada Marsh and Tomas Reed"]);
      expect(d.markdown).toContain("## 13.2.1 Boats in the Harbour");
      expect(d.markdown).toMatch(/\| Boat \| Crew \|\n\| --- \| --- \|\n\| Tern \| 4 \|\n\nFirst, /);
      expect(d.markdown).toContain("[This output is on the page.](https://example.org/build/chart.html)\n\nThen, ");
      expect(d.markdown).toContain("| Gull | 7 |");
      expect(d.markdown).toContain("## 13.2.2 The Last Part\n\nAt last, ");
      expect(d.markdown).not.toContain("Loading");
    }
  });

  test("a picture's description stays the picture's, and a folded code cell is its code without its buttons", async () => {
    // Our World in Data's figure (food2 M24) and an older Jupyter Book's cell (coder2 M23).
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(6);
    const page = `<html><head><title>Boats</title></head><body><article><h1>Boats</h1>${words}<figure><img src="https://example.org/a.png" alt="A chart of the boats in each harbour."></figure><p>The harbours filled.</p>
      <figure><img src="https://example.org/b.png" alt="A map of the harbours."><figcaption>Where the boats are.</figcaption></figure>
      <div class="cell tag_hide-cell docutils container"><details class="admonition hide above-input"><summary aria-label="Toggle hidden content"><p class="collapsed admonition-title">Show code cell content</p><p class="expanded admonition-title">Hide code cell content</p></summary><div class="cell_input docutils container"><div class="highlight-ipython3 notranslate"><div class="highlight"><pre>boats = 12\nprint(boats)</pre></div></div></div></details></div>${words}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/boats")).markdown;
    expect(md).toContain("![A chart of the boats in each harbour.](https://example.org/a.png)\n\nThe harbours filled.");
    expect(md).toContain("![A map of the harbours.](https://example.org/b.png)\n\nWhere the boats are.");
    expect(md).toContain("boats = 12\nprint(boats)");
    expect(md).not.toMatch(/code cell/);
  });

  test("an address written out in a page's words keeps its underscores, so its link leads there", async () => {
    // The reader makes a link of a plain address as it stands: "Jeffreys\\_prior" was no article (coder2 M21).
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(6);
    const page = `<html><head><title>Priors</title></head><body><article><h1>Priors</h1>${words}<p>That the [Harbour Prior](http://example.org/wiki/Harbour_prior) would do, as snake_case_ says.</p></article></body></html>`;
    expect((await htmlToDoc(page, "https://example.org/priors")).markdown).toContain("\\[Harbour Prior\\](http://example.org/wiki/Harbour_prior) would do, as snake\\_case\\_ says.");
  });

  test("a word lowered under a variable is a formula, unless its bold, heading or link would go", async () => {
    // A PLOS paper: "M_(control)" and "SDcontrol" stood beside "Mₜᵣₑₐₜₘₑₙₜ".
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const of = (name: string, under: string) => `<em>${name}</em><sub><em>${under}</em></sub>`;
    const md = (await htmlToDoc(`<html><head><title>Speech</title></head><body><article><h1>Speech</h1>${words}<p>So (${of("M", "control")} = 3.52, ${of("SD", "control")} = .82; ${of("M", "treatment")} = 3.28), and <b>the rate V<sub>crit</sub> is bold</b>.</p><p><span>See <a href="/q">the source</a> for V</span><sub>crit</sub> here.</p>${words}</article></body></html>`, "https://example.org/speech")).markdown;
    expect(md).toContain("So ($$M_{\\text{control}}$$ = 3.52, $$\\mathit{SD}_{\\text{control}}$$ = .82; *M*ₜᵣₑₐₜₘₑₙₜ = 3.28), and **the rate V\\_(crit) is bold**.");
    // What stands before it keeps its link.
    expect(md).toContain("See [the source](https://example.org/q) for $$V_{\\text{crit}}$$ here.");
  });

  test("a page from the nineties keeps its pictures, links, side headings and lists, whatever its tags look like", async () => {
    // NIST's statistics handbook: one table, headings in a column beside the text, list items inside the links that name them.
    const said = "Different numerical summaries give different weight to the middle and to the tails, and the choice between them is often driven by which of the two matters more to the reader of the data.";
    const row = (head: string, text: string) => `<TR><TD WIDTH=15% VALIGN=top><I>${head}</I></TD><TD WIDTH=85%>${text}</TD></TR>`;
    const page = `<HTML><HEAD><TITLE>1.3.5.6. Measures of Scale</TITLE></HEAD><BODY BGCOLOR="FFFFCC"><TABLE CELLSPACING=20 WIDTH=540>
      <TR><TD COLSPAN=2><TABLE><TR><TD><H2>1.3.5.6.</H2></TD><TD><H2>Measures of Scale</H2></TD></TR></TABLE></TD></TR>
      ${row("Scale or Spread", `${said} <P> The <A HREF="histogra.htm">histogram</A> shows both. <P> ${said}`)}
      ${row("Definitions", `There are several measures: <OL> <P> <A NAME="VAR"><LI>variance - the mean squared distance</A> <P> <A NAME="SD"><LI>standard deviation - its square root</A> <P> <LI>range - the largest less the smallest </OL> ${said}`)}
      ${row("Why Different Measures?", `This plot shows four. <P> <IMG SRC="gif/scale.gif" ALT="four histograms"> <P> ${said} <UL> An indent with no item in it. </UL>`)}
      </TABLE></BODY></HTML>`;
    const md = (await htmlToDoc(page, "https://www.itl.nist.gov/div898/handbook/eda/section3/eda356.htm")).markdown;
    expect(md.match(/^#+ .*/gm)).toEqual(["### Scale or Spread", "### Definitions", "### Why Different Measures?"]);
    expect(md).toContain("The [histogram](https://www.itl.nist.gov/div898/handbook/eda/section3/histogra.htm) shows both.");
    expect(md).toContain("1. variance - the mean squared distance\n2. standard deviation - its square root\n3. range - the largest less the smallest\n");
    expect(md).toContain("![four histograms](https://www.itl.nist.gov/div898/handbook/eda/section3/gif/scale.gif)");
    expect(md).toContain("\n\nAn indent with no item in it.");
    // A picture and a link beside the text stay with their words, and a list's items keep the links around them.
    const side = (await htmlToDoc(page.replace("<I>Definitions</I>", '<B>In <A HREF="m.htm">Moments</A></B> <IMG SRC="gif/m.gif" ALT="moment">'), "https://www.itl.nist.gov/a.htm")).markdown;
    expect(side).toContain("\n\n**In [Moments](https://www.itl.nist.gov/m.htm)** ![moment](https://www.itl.nist.gov/gif/m.gif)\n\n");
    const list = `<UL><A HREF="one.htm"><LI>First guide to the middle and the tails of the data</LI></A><A HREF="two.htm"><LI>Second guide</LI></A></UL>`;
    expect((await htmlToDoc(`<html><head><title>Guides</title></head><body><article><h1>Guides</h1><p>${said}</p><p>${said}</p>${list}<p>${said}</p></article></body></html>`, "https://a.example/x")).markdown)
      .toMatch(/- \[First guide to the middle and the tails of the data\]\(https:\/\/a\.example\/one\.htm\)\n+- \[Second guide\]\(https:\/\/a\.example\/two\.htm\)/);
    // One with columns of its own is a table.
    const cells = (...of: string[]) => `<TR>${of.map((c) => `<TD>${c}</TD>`).join("")}</TR>`;
    const table = (await htmlToDoc(page.replace("</TABLE></BODY>", `${cells("", "Pull", "Line")}${cells("10", "20", "30")}</TABLE></BODY>`), "https://www.itl.nist.gov/a.htm")).markdown;
    expect(table).toMatch(/\|\s*\| Pull \| Line \|\n\|[-| ]+\|\n\| 10 \| 20 \| 30 \|/);
  });

  test("a talk headed by its speaker's name and its title has its author, and its parts as its outline", async () => {
    // Hamming's "You and Your Research": two headings over the text, its parts bold lines alone.
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const of = async (first: string) => {
      const d = await htmlToDoc(`<html><head><title>You and Your Boat</title></head><body><center><h1>${first}</h1></center><center><h1>“You and Your Boat”</h1></center>${words}<p><b>THE TALK: You and Your Boat, by Dr. Ada M. Marsh</b> </p>${words}<p><b>QUESTIONS AND ANSWERS</b> </p>${words}</body></html>`, "https://example.org/boat");
      return [d.author, ...d.markdown.match(/^#+ .*|^\*\*.*/gm)!];
    };
    expect(await of("Ada Marsh")).toEqual(["Ada Marsh", "## THE TALK: You and Your Boat, by Dr. Ada M. Marsh", "## QUESTIONS AND ANSWERS"]);
    // A heading that names no one the text is by stays.
    expect((await of("Lecture Nine")).slice(0, 2)).toEqual([undefined, "## Lecture Nine"]);
  });

  test("a post whose sections are bold lines keeps them as headings when its own contents link to them", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const page = `<html><head><title>Ropes</title></head><body><article><h1>Ropes</h1><p>In this post: <a href="#s1">Knots</a> and <a href="#s2">Reels</a>, with <a href="#s3">its drills</a>.</p>${words}<p id="s1"><b>Knots</b></p>${words}<p><b>Drills</b></p>${words}<p id="s2"><b>Reels</b></p>${words}<p id="s3"><b>Drills</b></p>${words}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/ropes")).markdown;
    expect(md.match(/^#+ .*/gm)).toEqual(["## Knots", "## Drills", "## Reels", "## Drills"]);
    expect(md).toContain("In this post: [Knots](#knots) and [Reels](#reels), with [its drills](#drills-1).");
  });

  test("a letter in italics or bold stays in its word, and a lowered capital says it is one", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const page = `<html><head><title>Units</title></head><body><article><h1>Units</h1>${words}<p>Adults need 900 <em>µ</em>g a day. <b>N</b>ote the sums <i>s</i><sub>1</sub>, <i>x</i><sub>1</sub>,..., <i>x</i><sub><i>N</i></sub> of N values.</p>${words}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/units")).markdown;
    expect(md).toContain("900 *µ*g a day. **N**ote the sums *s*₁, *x*₁,..., $$x_{\\text{N}}$$ of N values.");
  });

  test("a numbered reference list with no name of its own keeps every entry and the page's numbers, one mark for each", async () => {
    // The Linus Pauling Institute's pages: 14 of iodine's 127 references lost their words, and the marks counted anew.
    const cite = (n: number, said: string) => `<a href="#${n === 1 ? "references" : `reference${n}`}">${said}</a>`;
    const words = "The keeper counts the boats at dusk and writes the number on the board by the door, where every crew can read it.";
    const page = `<html><head><title>Iodine</title></head><body><article><h1>Iodine</h1>
      <p>Goiter is a sign of it ${cite(1, "(1)")}. ${words} It is reviewed in ${cite(5, "5")}. ${words} Salt helped ${cite(2, "(2, 3)")}, and later more ${cite(3, "(3-5)")}.</p>
      <p>${words} Milk has some ${cite(2, "(2")}, ${cite(4, "4)")}.</p><p>${words}</p>
      <h3><a name="references"></a>References</h3>
      <ol><li>Zimmermann MB. Iodine and its disorders. 2012.</li>${[2, 3, 4, 5, 6].map((n) => `<li><a name="reference${n}"></a>Author ${"ABCDEFG"[n]}. The study with the name ${"abcdefg"[n]}. 201${n}. <a href="https://pubmed.example/${n}">(PubMed)</a></li>`).join("")}</ol></article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/iodine")).markdown;
    expect(md).toContain("a sign of it[^1].");
    expect(md).toContain("reviewed in [^5].");
    expect(md).toContain("Salt helped[^2][^3], and later more[^3][^4][^5].");
    expect(md).toContain("Milk has some[^2], [^4].");
    expect(md).toContain("[^1]: Zimmermann MB. Iodine and its disorders. 2012.");
    for (const n of [2, 3, 4, 5, 6]) expect(md).toContain(`[^${n}]: Author ${"ABCDEFG"[n]}. The study with the name ${"abcdefg"[n]}. 201${n}. [(PubMed)](https://pubmed.example/${n})`);
  });

  test("an ad slot's label and a Drupal page's side boxes of links are no part of the text", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const block = (inside: string) => `<div class="block block-layout-builder"><div class="block__content">${inside}</div></div>`;
    const slot = `<div class="in-content"><div class="label">Advertisement</div><div class="body"><div class="hint"></div></div></div>`;
    const page = `<html><head><title>Salt</title></head><body><main>${block(`<h3>Summary</h3>${words}`)}${block(`<h2><a href="/signup">Get Updates from Us</a></h2>`)}${block(`<h2>Other Articles</h2><p><a href="/a">Vitamins</a></p><p><a href="/b">Minerals</a></p>`)}${block(`${words}${slot}<p>An advertisement is a claim.</p>${words}`)}</main></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/salt")).markdown;
    expect(md).toStartWith("### Summary\n\nEnough words");
    expect(md).not.toMatch(/Get Updates|Other Articles|^Advertisement$/m);
    expect(md).toContain("An advertisement is a claim.");
    // A block of the course's own: a drawing that links to its large copy, a part's heading, a file to work with.
    const own = `<html><head><title>Cells</title></head><body><main>${block(words)}${block(`<h2>Cross section</h2><a href="full.png"><img src="diagram.png" alt="Cell membrane"/></a>`)}${block(`<h2>Example solutions</h2>`)}${block(words)}${block(`<h2>Data</h2><p><a href="/files/counts.xlsx">Workbook</a></p>`)}${block(words)}${block(`<h2>Lab exercise</h2><p><a download="lab.xlsx" href="/download/123">Lab sheet</a></p>`)}${block(words)}${block(`<h2>Other content</h2><p><a href="/files/reef.pdf">Reefs</a></p>`)}${block(words)}${block(`<h2>Lab recordings</h2><p><a href="https://www.youtube.com/watch?v=abc">Watch it done</a></p>`)}${block(words)}</main></body></html>`;
    const kept = (await htmlToDoc(own, "https://example.org/cells")).markdown;
    expect(kept).toContain("## Cross section");
    expect(kept).toContain("![Cell membrane]");
    expect(kept).toContain("## Example solutions");
    expect(kept).toContain("[Workbook](https://example.org/files/counts.xlsx)");
    expect(kept).toContain("## Lab exercise\n\n[Lab sheet](https://example.org/download/123)");
    expect(kept).toContain("[Reefs](https://example.org/files/reef.pdf)");
    expect(kept).toContain("## Lab recordings\n\n[Watch it done](https://www.youtube.com/watch?v=abc)");
  });

  test("a link to a table on the page, written with the page's own address, stays in the source, and a list in a table's cell reads as one line", async () => {
    // OpenStax's Nutrition for Nurses.
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const page = `<html><head><title>Sugars</title></head><body><article><h1>Sugars</h1>${words}<p>See <a href="2-1-sugars#table-1">Table 2.1</a> and <a href="2-2-fats#table-1">Table 2.2</a>.</p><h2>Enzymes</h2>${words}<div id="table-1"><table><thead><tr><th>Enzyme</th><th>Product</th></tr></thead><tbody><tr><td>Amylase</td><td><ul><li>Maltose</li><li>Glucose</li></ul></td></tr></tbody></table></div>${words}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/pages/2-1-sugars")).markdown;
    expect(md).toContain("See [Table 2.1](#enough-words-around-it-that-the-page-reads~8) and [Table 2.2](https://example.org/pages/2-2-fats#table-1).");
    expect(md).toContain("| Amylase | Maltose; Glucose |");
  });

  test("a link by the page's own address to a part that isn't in the article still opens there; a cell's list keeps a space from the words beside it", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const page = `<html><head><title>Sugars</title></head><body><article><h1>Sugars</h1>${words}<p>See the <a href="https://example.org/a#comments">comments</a>.</p><table><thead><tr><th>Enzyme</th><th>Product</th></tr></thead><tbody><tr><td>Amylase</td><td>Mostly<ul><li>one</li><li>two</li></ul>in water</td></tr></tbody></table>${words}</article><div id="comments"><p>First!</p></div></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/a")).markdown;
    expect(md).toContain("See the [comments](https://example.org/a#comments).");
    expect(md).toContain("| Amylase | Mostly one; two; in water |");
    // Two comments under one heading outside the article: each link keeps its own.
    const talk = `<html><head><title>Sugars</title></head><body><article><h1>Sugars</h1>${words}<p>Asked <a href="https://example.org/a#comment-105">here</a>, answered <a href="https://example.org/a#comment-206">there</a>.</p>${words}</article><section class="comments"><h2>Discussion</h2><div class="comment" id="comment-105"><p>Why?</p></div><div class="comment" id="comment-206"><p>Because.</p></div></section></body></html>`;
    expect((await htmlToDoc(talk, "https://example.org/a")).markdown).toContain("Asked [here](https://example.org/a#comment-105), answered [there](https://example.org/a#comment-206).");
  });

  test("a post that writes its pictures as <image src> keeps them, and one drawn in an SVG stays the drawing's", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const page = `<html><head><title>Arrays</title></head><body><article><h1>Arrays</h1>${words}<div class="any-width"><image src="/images/array-1.png" /><br /></div>${words}<div class="any-width"><image src="/images/array-2.png" /><br /></div>${words}<svg width="9" height="9"><image href="/images/in-svg.png"/></svg></article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/arrays/")).markdown;
    expect(md.match(/!\[[^\]]*\]\([^)]+\)/g)).toEqual(["![](https://example.org/images/array-1.png)", "![](https://example.org/images/array-2.png)"]);
  });

  test("a video a Drupal site frames in its own page is a link to the video", async () => {
    const words = "<p>Enough words around it that the page reads as an article, not a fragment of one, whatever is in it.</p>".repeat(4);
    const frame = (title: string, url: string) => `<div class="field"><iframe src="/media/oembed?url=${encodeURIComponent(url)}&amp;max_width=0&amp;hash=x" title="${title}"></iframe></div>`;
    const page = `<html><head><title>Talks</title></head><body><article><h1>Talks</h1>${words}${frame("On doubt", "https://www.youtube.com/watch?v=dQw4w9WgXcQ")}${words}${frame("On speed", "https://vimeo.com/123456")}${words}</article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/talks")).markdown;
    expect(md).toContain("On doubt](https://www.youtube.com/watch?v=dQw4w9WgXcQ)");
    expect(md).toContain("On speed](https://vimeo.com/123456)");
  });

  test("F2196: a PubMed Central article opens on its journal's citation, with no marks to a hidden list of affiliations", async () => {
    // pmc-article.html: a real article's page (2026, CC BY), cut to its abstract, introduction, conclusion and references.
    const url = "https://pmc.ncbi.nlm.nih.gov/articles/PMC11078833/";
    serve({ [url]: { body: web("pmc-article.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Systematic review of distributed practice and retrieval practice in health professions education", author: "Emma Trumble, Jason Lodge, Allison Mandrusiak, Roma Forbes", published: "2023-08-24" });
    const b = item.body;
    expect(b).toStartWith("Adv Health Sci Educ Theory Pract. 2023 Aug 24;29(2):689–714. doi:");
    expect(b).toContain("\n\nPMCID: PMC11078833 PMID: [37615780](https://pubmed.ncbi.nlm.nih.gov/37615780/)\n\n## Abstract\n");
    expect(b).not.toContain("Author information");
    expect(b).toContain("## Introduction\n\nHealth professions education (such as medicine");
    expect(b).not.toContain("<sup>");
  });

  test("a paper on Frontiers keeps its captions and its authors' names apart, each figure once, and nothing of the page around it", async () => {
    // frontiers-paper.html: written for Ore, in Frontiers' markup.
    const doc = await htmlToDoc(web("frontiers-paper.html"), "https://www.frontiersin.org/articles/10.3389/1/full");
    const md = doc.markdown;
    expect([doc.title, doc.author, doc.published]).toEqual(["Geese keep a salt meadow short", "Ada Marsh, Tomas Reed", "2021-06-18"]);
    expect(md).toStartWith("## Abstract\n");
    expect(md).toContain("Figure 1. The outer bank with **(a)** fenced and **(b)** open plots.");
    expect(md).toContain("Figure 2. Mean grass height in open plots");
    expect(md.match(/!\[/g)).toHaveLength(2);
    expect(md).toContain("([**Figure 1**](#figure-1-the-outer-bank-with-a-fenced))");
    expect(md).toContain("([Dahl, 2008](#dahl-m-2008-geese-on-the-tideline-meadow); [Okoro et al., 2009](#okoro-p-vale-s-j-quill-t-2009), [2011](#okoro-p-vale-s-j-2011-winter-grazing))");
    // A figure's number or a year is no note's mark, and a year alone leads to its reference as the names do.
    expect(md).not.toContain("[^");
    expect(md.match(/^#.*/gm)).toEqual(["## Abstract", "## 1 Introduction", "## 2 Results", "### 2.1 Plant species", "## References"]);
    expect(md.slice(md.indexOf("## References"))).toBe(`## References

1. Dahl M. (2008). Geese on the tideline. *Meadow Lett.* 4, 12–19.
2. Okoro P., Vale S. J., Quill T. (2009). What a flock leaves behind. *Coast* 11, 683–689.
3. Okoro P., Vale S. J. (2011). Winter grazing, ten years on. *Coast* 13, 5–9.
`);
  });

  test("a paper on PLOS keeps its reference list and every mark to it, its figures once and at reading size, and links to them", async () => {
    // plos-paper.html: written for Ore, in PLOS ONE's markup.
    const url = "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0000001";
    const doc = await htmlToDoc(web("plos-paper.html"), url);
    const md = doc.markdown;
    expect([doc.title, doc.author, doc.published]).toEqual(["Bees Count Their Flowers at Dawn", "Ada Marsh, Tomas Reed", "2019-05-04"]);
    expect(md).toStartWith("## Abstract\n");
    expect(md).toContain("striped walls[^1]–[^3], and later in the open[^4].");
    // One the text names only inside a range (2) is there too, so the numbers after it are the paper's own.
    expect(md.slice(md.indexOf("## References"))).toBe(`## References

[^1]: Dahl M (2008) Honeybees and the striped tunnel. Journal of Small Flights 11: 683–689.

[^2]: Okoro P (2009) Number in the hive. Meadow Letters 4: 12–19.

[^3]: Ionescu R, Vale S (2011) What a bee forgets by August. Meadow Letters 6: 101–110.

[^4]: Quill T (2014) Counting outdoors. Journal of Small Flights 17: 5–9.
`);
    // An older one names a range in one link: every other mark in the paper went, and left "[,]".
    const older = await htmlToDoc(web("plos-paper.html").replace(/(<a href="#pone\.0000001-Dahl1" class="ref-tip">)\[1\]<\/a>.*?\[3\]<\/a>/, "[$11–3</a>]").replace(/(<a [^>]*class="ref-tip">)\[(\d)\]<\/a>/g, "[$1$2</a>]"), url);
    expect(older.markdown).toContain("striped walls \\[[^1][^2][^3]\\], and later in the open \\[[^4]\\].");
    expect([...md.match(/!\[[^\]]*\]\([^)]*\)/g)!]).toEqual(["Figure 1", "Figure 2", "Table 1"].map((n) => `![${n}](https://journals.plos.org/plosone/article/figure/image?size=large&id=10.1371/journal.pone.0000001.${n[0]!.toLowerCase().replace("f", "g")}00${n.at(-1)})`));
    expect(md).toContain("\n### Counts by hour (Table 1).\n");
    expect(md).not.toMatch(/Download|larger image|View Article|thumbnail/);
    expect(md).toContain("([Fig. 1](#figure-1-landings-on-each-flower)), and those kept in the shade did so later ([Fig. 2](#figure-2-landings-in-the-shade))");
    expect(md).toContain("\n\nFigure 1. Landings on each flower.\n\nThe bars show");
  });

  test("a PLOS picture too big to keep at full size is saved as its page shows it", async () => {
    const url = "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0000001";
    const at = (size: string, name: string) => `https://journals.plos.org/plosone/article/figure/image?size=${size}&id=10.1371/journal.pone.0000001.${name}`;
    const png = readFileSync(file("screenshot.png"));
    serve({ [url]: { body: web("plos-paper.html"), type: HTML }, [at("large", "g001")]: { body: new Uint8Array(6 * 1024 * 1024), type: "image/png", headers: { "content-length": String(6 * 1024 * 1024) } }, [at("medium", "g001")]: { body: png, type: "image/png" } });
    expect(images((await addSource(await tempLibrary(), url)).body).map((i) => i.alt)).toEqual(["Figure 1"]);
    // One that says nothing of its size until it has come.
    serve({ [url]: { body: web("plos-paper.html"), type: HTML }, [at("large", "g001")]: { body: new Uint8Array(6 * 1024 * 1024), type: "image/png" }, [at("medium", "g001")]: { body: png, type: "image/png" } });
    expect(images((await addSource(await tempLibrary(), url)).body).map((i) => i.alt)).toEqual(["Figure 1"]);
  });

  test("a PubMed Central paper keeps its figures' and tables' numbers, links that land on them, its month, and its own citation numbers", async () => {
    const words = "Sleep after learning keeps more of what was learned than the same hours spent awake, and most of the gain comes in the first half of the night.";
    const mark = (n: number) => `<a href="#B${n}" class="usa-link" aria-describedby="B${n}">${n}</a>`;
    const ref = (n: number, t: string) => `<li id="B${n}"> <span class="label">${n}.</span><cite> ${t}</cite> [<a href="https://doi.org/10.1000/${n}" class="usa-link usa-link--external">DOI</a>]</li>`;
    const page = `<html lang="en"><head><title>Sleep and what it keeps - PMC</title><meta name="citation_title" content="Sleep and what it keeps"><meta name="citation_author" content="Ada Marsh"><meta name="citation_publication_date" content="2013 Apr"></head><body><main id="main-content"><article lang="en"><section aria-label="Article content"><section class="body main-article-body">
      <section id="s1"><h2 class="pmc_sec_title">1. What sleep keeps</h2><p>${words} The night has a shape (<a href="#F1" class="usa-link">FIGURE 1</a>), and the shape has a size (<a href="#T1" class="usa-link">TABLE 1</a>).</p><p>${words} It was seen early (${mark(1)}–${mark(4)}), and again (${mark(6)}).</p><p>Raised, a range is one too<sup>${mark(2)}–${mark(4)}</sup>, and so are two<sup>${mark(1)}, ${mark(6)}</sup>. ${words}</p>
      <figure class="fig xbox font-sm" id="F1"><h4 class="obj_head">Figure 1.</h4><p class="img-box"><a class="tileshop" href="https://www.ncbi.nlm.nih.gov/tileshop?id=1.jpg"><img class="graphic zoom-in" src="https://cdn.ncbi.nlm.nih.gov/pmc/blobs/1/f1.jpg" alt="Figure 1."></a></p><div class="p text-right font-secondary"><a href="figure/F1/" class="usa-link" target="_blank">Open in a new tab</a></div><figcaption><p>A night of sleep in four turns.</p></figcaption></figure>
      <section class="tw xbox font-sm" id="T1"><h4 class="obj_head">Table 1.</h4><div class="caption p"><p>Minutes in each stage.</p></div><div class="tbl-box p"><table class="content"><thead><tr><th>Stage</th><th>Minutes</th></tr></thead><tbody><tr><td>Deep</td><td>90</td></tr></tbody></table></div><div class="p text-right font-secondary"><a href="table/T1/" class="usa-link" target="_blank" rel="noopener noreferrer">Open in a new tab</a></div></section><p>${words}</p></section>
      <section id="ref-list1" class="ref-list"><h2 class="pmc_sec_title">REFERENCES</h2><section id="ref-list1_sec2"><ul class="ref-list font-sm" style="list-style-type:none">${ref(1, "Dahl M. Naps. 1924")}${ref(2, "Okoro P. Nights. 1931")}${ref(3, "Ionescu R. Noons. 1940")}${ref(4, "Quill T. Dawns. 1952")}${ref(6, "Vale S. Dusks. 1960")}</ul></section></section></section></section></article></main></body></html>`;
    const { published, markdown: md } = await htmlToDoc(page, "https://pmc.ncbi.nlm.nih.gov/articles/PMC1/");
    expect(published).toBe("2013-04");
    expect(md).toContain("([FIGURE 1](#figure-1-a-night-of-sleep-in-four))");
    expect(md).toContain("([TABLE 1](#table-1-minutes-in-each-stage))");
    expect(md).toContain("\n\nFigure 1. A night of sleep in four turns.\n");
    expect(md).toContain("\n\nTable 1. Minutes in each stage.\n");
    expect(md).not.toContain("new tab");
    // References named only inside a range were dropped, and every number after them moved; this list skips 5 itself.
    expect(md).toContain("([^1]–[^4]), and again ([^6])");
    expect(md).toContain("a range is one too[^2]–[^4], and so are two[^1], [^6].");
    expect(md).toContain("\n[^2]: Okoro P. Nights. 1931");
    expect(md).toContain("\n[^6]: Vale S. Dusks. 1960");
  });

  test("a paper on PubMed Central whose marks name several references in one link keeps every reference and its number", async () => {
    // A BMJ journal's: "1–3" and "5 6" are one link each, so 34 of a paper's 67 references were lost and the rest renumbered.
    const words = "The boats came home before dusk, and the harbour master wrote each of them down with the hour and the state of the tide.";
    const mark = (n: number, said: string) => `<a href="#R${n}" class="usa-link" aria-describedby="R${n}"><sup>${said}</sup></a>`;
    const page = `<html><head><title>Tides</title></head><body><main id="main-content"><article><section class="body main-article-body"><section id="s1"><h2 class="pmc_sec_title">Background</h2>
      <p>${words} Rest takes months.${mark(1, "1–3")} ${words}</p><p>Most were small.${mark(5, "5 6")} One was not,${mark(4, "4")} and two were late.${mark(1, "1–3 6")} ${words}</p></section>
      <section id="ref-list1" class="ref-list"><h2 class="pmc_sec_title">References</h2><section id="ref-list1_sec2"><ul class="ref-list font-sm">${["Dahl", "Okoro", "Ionescu", "Quill", "Vale", "Marsh"].map((who, i) => `<li id="R${i + 1}"> <span class="label">${i + 1}.</span><cite>${who} M. Harbours. 19${i}0</cite></li>`).join("")}</ul></section></section></section></article></main></body></html>`;
    const md = (await htmlToDoc(page, "https://pmc.ncbi.nlm.nih.gov/articles/PMC2/")).markdown;
    expect(md).toContain("Rest takes months.[^1][^2][^3] The boats");
    expect(md).toContain("Most were small.[^5][^6] One was not,[^4] and two were late.[^1][^2][^3][^6]");
    for (const [i, who] of ["Dahl", "Okoro", "Ionescu", "Quill", "Vale", "Marsh"].entries()) expect(md).toContain(`\n[^${i + 1}]: ${who} M. Harbours. 19${i}0`);
    // A list that skips a number: the range holds the gap, never the next author under the missing number.
    const list = [[1, "Dahl"], [2, "Okoro"], [4, "Quill"], [5, "Vale"]] as const;
    const gap = (await htmlToDoc(page.replace(/<p>.*<\/p><\/section>/s, `<p>${words} Rest takes months.${mark(1, "1–3")} ${words}</p><p>Most were small.${mark(4, "4 5")} ${words}</p></section>`).replace(/<li id="R1">.*<\/li>/s, list.map(([n, who]) => `<li id="R${n}"> <span class="label">${n}.</span><cite>${who} M. Harbours.</cite></li>`).join("")), "https://pmc.ncbi.nlm.nih.gov/articles/PMC3/")).markdown;
    expect(gap).toContain("Rest takes months.[^1][^2][^3] The boats");
    expect(gap).toContain("Most were small.[^4][^5] The boats");
    expect(gap).toContain("\n[^3]: Not in the page’s list.");
    for (const [n, who] of list) expect(gap).toContain(`\n[^${n}]: ${who} M. Harbours.`);
    const lone = (await htmlToDoc(page.replace(/<p>.*<\/p><\/section>/s, `<p>${words} Rest takes months.${mark(1, "1–3")} ${words}</p></section>`).replace(/<li id="R1">.*<\/li>/s, list.map(([n, who]) => `<li id="R${n}"> <span class="label">${n}.</span><cite>${who} M. Harbours.</cite></li>`).join("")), "https://pmc.ncbi.nlm.nih.gov/articles/PMC4/")).markdown;
    expect(lone).toContain("\n[^3]: Not in the page’s list.\n");
    expect(lone).toContain("\n[^4]: Quill M. Harbours.");
    // One entry without its label, one with it as plain text, one whose number only the list item gives, one only the mark that leads there says.
    for (const li of [(n: number, who: string) => `<li id="R${n}">${n === 2 ? "" : `<span class="label">${n}.</span>`}<cite>${who} M. Harbours.</cite></li>`,
      (n: number, who: string) => `<li id="R${n}">${n === 4 ? `${n}. ` : `<span class="label">${n}.</span>`}<cite>${who} M. Harbours.</cite></li>`,
      (n: number, who: string) => `<li id="R${n}"><!-- ref --><span class="label"><b>${n}</b>.</span><cite>${who} M. Harbours.</cite></li>`,
      (n: number, who: string) => `<li id="R${n}" value="${n}"><cite>${who} M. Harbours.</cite></li>`,
      (n: number, who: string) => `<li id="R${n}">${n === 4 ? "" : `<span class="label">${n}.</span>`}<cite>${who} M. Harbours.</cite></li>`]) {
      const mixed = (await htmlToDoc(page.replace(/<p>.*<\/p><\/section>/s, `<p>${words} Rest takes months.${mark(1, "1–3")} ${words}</p><p>Most were small.${mark(4, "4 5")} ${words}</p></section>`).replace(/<li id="R1">.*<\/li>/s, list.map(([n, who]) => li(n, who)).join("")), "https://pmc.ncbi.nlm.nih.gov/articles/PMC5/")).markdown;
      expect(mixed).toContain("\n[^3]: Not in the page’s list.\n");
      for (const [n, who] of list) expect(mixed).toContain(`\n[^${n}]: ${who} M. Harbours.`);
    }
  });

  test("an arXiv paper's own commands read as the letters the page shows, and a figure it calls 1 by 1 is a figure", async () => {
    const words = "The spread between studies says how far the next one may land from the average, and a reader wants both.";
    const math = (tex: string, mathml: string, kind = "ltx_Math") => `<math class="${kind}" alttext="${tex}" display="inline"><semantics><mrow>${mathml}</mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math>`;
    const normal = `<mi mathvariant="normal">N</mi><mo>⁡</mo><mrow><mo stretchy="false">(</mo><mi>μ</mi><mo>,</mo><msup><mi>τ</mi><mn>2</mn></msup><mo stretchy="false">)</mo></mrow>`;
    const figure = (n: number, size: string) => `<figure id="S1.F${n}" class="ltx_figure"><object type="image/svg+xml" data="2401.1v1/plot-${n}.svg" class="ltx_graphics" ${size}></object><figcaption class="ltx_caption">Figure ${n}: How far they land.</figcaption></figure>`;
    const page = `<html lang="en"><head><title>The next study</title></head><body><div class="ltx_page_content"><article class="ltx_document"><h1 class="ltx_title ltx_title_document">The next study</h1>
      <section class="ltx_section"><h2 class="ltx_title ltx_title_section">1 Introduction</h2><p class="ltx_p">${words} It is ${math("\\Nor(\\mu,\\tau^{2})", normal)}, and ${math("\\frac{a}{b}", "<mfrac><mi>a</mi><mi>b</mi></mfrac>")} is as typed.</p>${figure(1, 'width="476" height="278"')}<p class="ltx_p">${words}</p>${figure(2, 'width="1" height="1"')}
      <p class="ltx_p">${words} Draw ${math("\\Q^{\\prime}\\leftarrow 1", "<msup><mi>Q</mi><mo>′</mo></msup><mo>←</mo><mn>1</mn>", "ltx_math_unparsed")}.</p></section></article></div></body></html>`;
    const md = (await htmlToDoc(page, "https://arxiv.org/html/2401.1v1")).markdown;
    expect(md).toContain("It is $$N ( \\mu , \\tau^2 )$$, and $$\\frac{a}{b}$$ is as typed.");
    expect(md).toContain("Draw $$Q^{\\prime} \\leftarrow 1$$.");
    for (const [, tex] of md.matchAll(/\$\$(.+?)\$\$/g)) katex.renderToString(tex!, { throwOnError: true });
    for (const n of [1, 2]) expect(md).toContain(`![](https://arxiv.org/html/2401.1v1/plot-${n}.svg)`);
  });

  test("a NICE guideline comes in whole from its address, by its own name; one chapter's address is that chapter, named so", async () => {
    // Written for Ore, in the site's markup.
    const at = "https://www.nice.org.uk/guidance/ng1";
    const overview = web("nice-overview.html");
    const recommendations = web("nice-recommendations.html");
    const context = web("nice-context.html");
    serve({ [`${at}`]: { body: overview, type: HTML }, [`${at}/chapter/Recommendations`]: { body: recommendations, type: HTML }, [`${at}/chapter/Context`]: { body: context, type: HTML } });
    const { meta, body } = await addSource(await tempLibrary(), at);
    expect(meta).toMatchObject({ title: "Harbour fog in winter: watching and warning", author: "NICE", published: "2016-11-30" });
    expect(body.match(/^#+ .+$/gm)).toEqual(["## Overview", "## Recommendations", "### 1.1 Watching", "#### 1.1.1", "## Context"]);
    expect(body).toContain("recommendations on [watching](#1-1-watching); see the [context](#context).");
    expect(body).toContain("Offer the keeper a second lamp when the far buoy is out of sight.");
    expect(body).toContain("Fog comes in from the east on still mornings.");
    expect(body).not.toMatch(/Download guidance|Next page/);
    const one = await addSource(await tempLibrary(), `${at}/chapter/Recommendations`);
    expect(one.meta).toMatchObject({ title: "Harbour fog in winter: watching and warning: Recommendations", author: "NICE" });
    expect(one.body).toContain("Offer the keeper a second lamp");
    // Never half a guideline: a chapter that doesn't come is named, with what to do.
    serve({ [`${at}`]: { body: overview, type: HTML }, [`${at}/chapter/Recommendations`]: { body: recommendations, type: HTML } });
    await expect(addSource(await tempLibrary(), at)).rejects.toThrow("NICE didn’t send this guideline’s chapter “Context”, so Ore didn’t add the guideline without it. Try again in a minute, or add its PDF from https://www.nice.org.uk/guidance/ng1.");
    // Even a 200 response may be cut short, a shell, just a heading, or a redirect back to the overview.
    for (const missing of [context.slice(0, context.indexOf("Fog comes") + 20), overview, ...[" ", "<h2>Context</h2><p>&nbsp;</p>"].map((body) => `<html><body><div class="js-in-page-nav-target">${body}</div></body></html>`)]) {
      serve({ [at]: { body: overview, type: HTML }, [`${at}/chapter/Recommendations`]: { body: recommendations, type: HTML }, [`${at}/chapter/Context`]: { body: missing, type: HTML } });
      await expect(addSource(await tempLibrary(), at)).rejects.toThrow("NICE didn’t send this guideline’s chapter “Context”");
    }
  });

  test("adding the open NICE tab cannot save the overview after a chapter is refused", async () => {
    const lib = await tempLibrary();
    const url = "https://www.nice.org.uk/guidance/ng1";
    serve({ [`${url}/chapter/Recommendations`]: { body: web("nice-recommendations.html"), type: HTML } });
    const tab = { browser: "Safari", url, html: web("nice-overview.html"), text: "The keeper watches for fog across the harbour. ".repeat(16) };
    await expect(addTab(lib, { tab })).rejects.toThrow("NICE didn’t send this guideline’s chapter “Context”");
    expect(listItems(lib)).toHaveLength(0);
  });

  test("a NICE guideline below the text threshold never falls back to the overview alone", async () => {
    const at = "https://www.nice.org.uk/guidance/ng1";
    serve({
      [`${at}/chapter/Recommendations`]: { body: web("nice-recommendations.html"), type: HTML },
      [`${at}/chapter/Context`]: { body: web("nice-context.html"), type: HTML },
    });
    await expect(htmlToDoc(web("nice-overview.html"), at, 10_000)).rejects.toThrow("NICE guideline");
  });

  test("a Research Square preprint keeps its authors, its parts' headings and its figures at full size, without the site's notes", async () => {
    // Written for Ore. The introduction stays visible between two sections that fold under a button.
    const url = "https://www.researchsquare.com/article/rs-1/v1";
    const figure = "https://assets-eu.researchsquare.com/files/rs-1/v1/0590.png";
    const page = web("research-square.html");
    serve({ [url]: { body: page, type: HTML }, [figure]: { body: readFileSync(file("saved-lesson/figure.png")), type: "binary/octet-stream" } });
    await expect(htmlToDoc(page, url, 10_000)).rejects.toThrow("Research Square");
    const { meta, body } = await addSource(await tempLibrary(), url);
    expect(meta).toMatchObject({ title: "Sleep and the lamp", author: "Ada Marsh and Per Dahl", published: "2025-06-02" });
    expect(body).toContain("The watch started at midnight, two hours before the first boat left.");
    expect(count(body, /The watch started/g)).toBe(1);
    expect(body.match(/^#+ .+$/gm)).toEqual(["## Abstract", "## Figures", "## Introduction", "## Methods", "### Who took part", "## Supplementary Files"]);
    expect(images(body).map((i) => i.alt)).toEqual(["Figure 1", "Figure 2"]);
    expect(body).toContain("[TableS1.docx](");
    expect(body).not.toMatch(/Download PDF|Version 1|latest preprint/);
  });

  test("soft hyphens in web and EPUB code and destinations survive prose cleanup", async () => {
    const html = web("soft-hyphens.html");
    const page = await htmlToDoc(html, "https://example.org/breaks");
    const book = epubToDoc(zipSync({
      "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
      "book.opf": strToU8('<package><metadata><title>Dis&#173;cretionary breaks</title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>'),
      "a.xhtml": strToU8(html),
    }));
    expect(page).toMatchObject({ title: "Discretionary breaks", author: "Ada Marsh", published: "2025-12-24" });
    expect(book.title).toBe("Discretionary breaks");
    for (const body of [page.markdown, book.body]) {
      expect(body).toContain("a typesetter may give");
      expect(body).toContain("Read the character");
      expect(body).toContain('const shy = "\u00ad";');
      expect(decodeURI(body)).toContain("[dictionary](https://example.org/lookup?key=\u00aditem)");
      expect(body).toContain("Its first character matters.");
    }
  });

  test("soft hyphens are out of a web page's and a book's text, headings, links and title, so a search finds the whole word", async () => {
    // practicaltypography.com sets one at every syllable; the browser shows it only where a line breaks.
    const body = (say: string) => `<h1>Pro${say}fes${say}sional type</h1><p>${"Read this twice before you set a page. ".repeat(8)}</p><h2 id="mar">Page mar${say}gins</h2><p>A typog${say}ra${say}pher starts with <a href="#mar">page mar${say}gins</a>.</p>`;
    for (const say of ["\u00ad", "&shy;", "&#173;", "&#xAD;"]) {
      const d = await htmlToDoc(`<html><head><title>Pro${say}fes${say}sional type</title></head><body><article>${body(say)}</article></body></html>`, "https://example.org/type");
      expect(d.title).toBe("Professional type");
      expect(d.markdown).toContain("## Page margins");
      expect(d.markdown).toContain("A typographer starts with [page margins](#page-margins).");
    }
    const book = epubToDoc(zipSync({
      "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
      "book.opf": strToU8('<package><metadata><title>Type</title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>'),
      "a.xhtml": strToU8(`<html><body>${body("\u00ad")}</body></html>`),
    }));
    expect(book.body).toContain("Page margins");
    expect(book.body).toContain("A typographer starts with");
    expect(book.body).not.toContain("\u00ad");
  });

  test("a page whose first line is its title again, in plain words, starts at its text", async () => {
    // practicaltypography.com: `<topic class="small">Typography in ten minutes</topic>`.
    const text = `<p>${"This is a bold claim, but I stand behind it. ".repeat(8)}</p>`;
    const d = await htmlToDoc(`<html><head><title>Type in ten minutes</title></head><body><main><topic class="small">Type in ten minutes</topic>${text}<p>Type in ten minutes</p>${text}</main></body></html>`, "https://example.org/ten");
    expect(d.markdown).toStartWith("This is a bold claim");
    expect(d.markdown.match(/^Type in ten minutes$/gm)).toHaveLength(1);
    // A table's header row that says the title is no such line.
    const table = "<table><thead><tr><th>Type in ten minutes</th></tr></thead><tbody><tr><td>Set the size</td></tr><tr><td>Set the lines</td></tr></tbody></table>";
    // Nor is one whose signs differ.
    expect((await htmlToDoc(`<html><head><title>x + y</title></head><body><main><p>x - y</p>${text}${text}</main></body></html>`, "https://example.org/sum")).markdown).toMatch(/^x \\?- y\n/);
    expect((await htmlToDoc(`<html><head><title>Type in ten minutes</title></head><body><main>${table}${text}${text}</main></body></html>`, "https://example.org/ten")).markdown).toStartWith("| Type in ten minutes |\n");
  });

  test("a site whose name ends in x.com keeps its pictures, and its Further reading keeps its links", async () => {
    // lawsofux.com: the extractor took every picture's address for a post on x.com and wrote nothing.
    const d = await htmlToDoc(`<html><head><title>The law of doors</title></head><body><main><h1>The law of doors</h1>
      <section><h2 id="examples">Examples</h2><div><p><img src="/doors/push.jpg" width="1920" height="1080" alt="A door with a plate"></p><p>${"A plate says push and a handle says pull, so a door with the wrong one stops people. ".repeat(8)}</p></div></section>
      <section><h2 id="further-reading">Further Reading</h2><div><article class="slat"><h3><a href="https://example.org/plates">Plates and handles</a></h3><p>A design group</p></article><article class="slat"><h3><a href="/articles/signs/">Signs that lie</a></h3><p>The same author</p></article></div></section></main></body></html>`, "https://lawsofdoorux.com/doors/");
    expect(d.markdown).toContain("![A door with a plate](https://lawsofdoorux.com/doors/push.jpg)");
    expect(d.markdown).toContain("## Further Reading\n\n[Plates and handles](https://example.org/plates)\n\nA design group\n\n[Signs that lie](https://lawsofdoorux.com/articles/signs/)");
    // An article's own headings, each a link to itself, stay headings beside such a list.
    const own = await htmlToDoc(`<html><head><title>Doors</title></head><body><article><h1>Doors</h1>${["Push", "Pull"].map((n) => `<h3 id="${n}"><a href="#${n}">${n}</a></h3><p>${"A plate says push and a handle says pull. ".repeat(8)}</p>`).join("")}<h2>Further reading</h2><h3><a href="https://example.org/plates">Plates and handles</a></h3><h2>Notes</h2><h3><a href="https://example.org/me">About me</a></h3><p>I like doors.</p></article></body></html>`, "https://example.org/doors");
    expect(own.markdown.match(/^#+ .+$/gm)).toEqual(["### Push", "### Pull", "## Further reading", "## Notes", "### About me"]);
  });

  test("a paragraph a page repeats for a screen reader comes in once; other hidden words stay", async () => {
    const first = "Every time you open a door you learn how it works, and that takes a little of the attention you came with.";
    const d = await htmlToDoc(`<html><head><title>Doors and attention</title></head><body><main><div class="banner"><h1>Doors and attention</h1><p class="banner__desc visually-hidden">${first}</p></div>
      <p>${first.replace("attention", "<a href='/a'>attention</a>")}</p><p>${"Each one asks for a push or a pull. ".repeat(8)}</p><p>A handle: <span class="visually-hidden">Yes</span></p></main></body></html>`, "https://example.org/attention");
    expect(d.markdown.match(/Every time you open a door/g)).toHaveLength(1);
    expect(d.markdown).toContain("[attention](https://example.org/a)");
    expect(d.markdown).toContain("A handle: Yes");
    // Its only copy, in a paragraph of its own, is not its own double.
    const only = await htmlToDoc(`<html><head><title>Doors</title></head><body><main><h1>Doors</h1><p>${"Each one asks for a push or a pull. ".repeat(8)}</p><p><span class="sr-only">${first}</span></p></main></body></html>`, "https://example.org/doors");
    expect(only.markdown).toContain(first);
  });

  test("a page whose YouTube video can't be read there brings the captions the page itself holds, and links the video", async () => {
    // MIT OpenCourseWare's lecture pages. The stand-in yt-dlp fails, as YouTube does for a machine it takes for a bot.
    const bin = mkdtempSync(join(tmpdir(), "ore-bin-"));
    writeFileSync(join(bin, "yt-dlp"), "#!/bin/sh\nexit 1\n");
    chmodSync(join(bin, "yt-dlp"), 0o755);
    const path = process.env.PATH;
    process.env.PATH = `${bin}:${path}`;
    try {
      const link = "https://ocw.mit.edu/courses/kites/pages/lines/";
      const html = web("kite-lines.html");
      const captions = readFileSync(join(FIX, "video/kite-lines.vtt"), "utf8");
      serve({ [link]: { body: html, type: HTML }, "https://ocw.mit.edu/courses/kites/lines.vtt": { body: captions, type: "text/vtt" } });
      const { meta, body } = await addSource(await tempLibrary(), link);
      expect(meta).toMatchObject({ title: "Kite lines", video: "https://www.youtube.com/watch?v=oreKiteLine" });
      expect(body).toContain("## Video transcript\n\n[00:19] A line sags before it pulls.");
      expect(body).toContain("## Background");
      expect(body).toContain("record the curve of each line");
      expect(body).toContain("[Video](https://www.youtube.com/embed/oreKiteLine)");
      expect(body).not.toContain("Video unavailable");
      // Even a short page is the source when it supplies the captions. Re-adding it finds that source.
      const short = web("kite-short.html"), pull = "https://ocw.mit.edu/courses/kites/pages/pull/";
      serve({ [pull]: { body: short, type: HTML }, "https://ocw.mit.edu/courses/kites/lines.vtt": { body: captions, type: "text/vtt" } });
      const lib = await tempLibrary();
      const lecture = await addSource(lib, pull);
      expect(lecture.meta).toMatchObject({ type: "article", url: pull, title: "The pull of a line", author: "Kite Lab", published: "2026-10-21", video: "https://www.youtube.com/watch?v=oreKiteLine" });
      expect(lecture.body).toContain("[00:19] A line sags before it pulls.");
      expect(lecture.body).toContain("## Before the flight");
      expect(lecture.body).toContain("Tie a spring scale");
      expect(lecture.body).toContain("record the largest pull.");
      expect(readFileSync(join(lecture.dir, "source.html"), "utf8")).toBe(short);
      expect(readFileSync(join(lecture.dir, "transcript.vtt"), "utf8")).toBe(captions);
      expect((await addSource(lib, pull)).meta.id).toBe(lecture.meta.id);
      // Another player's captions are not this video's.
      const other = `<video src="/tour.mp4"><track kind="captions" src="/courses/kites/lines.vtt"></video>`;
      serve({ [link]: { body: html.replace(/<video.*<\/video>/, other), type: HTML }, "https://ocw.mit.edu/courses/kites/lines.vtt": { body: captions, type: "text/vtt" } });
      expect((await addSource(await tempLibrary(), link)).body).not.toContain("A line sags before it pulls.");
      // The page's own player, in a tag of its own name, without captions: the tour's are still not its.
      const lines = "https://ocw.mit.edu/courses/kites/lines.vtt", vtt = (words: string) => ({ body: `WEBVTT\n\n${words && `00:00:19.220 --> 00:00:23.840\n${words}\n`}`, type: "text/vtt" });
      const player = `<video-js data-setup='{"sources": [{"src": "https://www.youtube.com/embed/oreKiteLine"}]}'></video-js>`;
      serve({ [link]: { body: html.replace(/<video.*<\/video>/, player + other), type: HTML }, [lines]: vtt("A line sags before it pulls.") });
      expect((await addSource(await tempLibrary(), link)).body).not.toContain("A line sags before it pulls.");
      // Nor a player's that the page's maker commented out.
      serve({ [link]: { body: html.replace(/<video.*<\/video>/, `<!-- ${html.match(/<video.*<\/video>/)![0]} -->` + player), type: HTML }, [lines]: vtt("A line sags before it pulls.") });
      expect((await addSource(await tempLibrary(), link)).body).not.toContain("A line sags before it pulls.");
      // Of several tracks, the English one, or the first that says anything.
      const tracks = (langs: string[]) => html.replace(/<track.*?>/, langs.map((l) => `<track kind="captions" src="/courses/kites/${l}.vtt" srclang="${l}">`).join(""));
      const said = { "https://ocw.mit.edu/courses/kites/es.vtt": vtt("La cuerda cede."), "https://ocw.mit.edu/courses/kites/en.vtt": vtt("A line sags."), "https://ocw.mit.edu/courses/kites/fr.vtt": vtt("") };
      serve({ [link]: { body: tracks(["es", "en"]), type: HTML }, ...said });
      expect((await addSource(await tempLibrary(), link)).body).toContain("[00:19] A line sags.");
      serve({ [link]: { body: tracks(["fr", "es"]), type: HTML }, ...said });
      expect((await addSource(await tempLibrary(), link)).body).toContain("[00:19] La cuerda cede.");
      // A track can fail after the response headers have arrived.
      const lost = new ReadableStream({ pull(controller) { controller.error(new Error("lost the caption stream")); } });
      serve({ [link]: { body: tracks(["en", "es"]), type: HTML }, ...said, "https://ocw.mit.edu/courses/kites/en.vtt": { body: lost, type: "text/vtt" } });
      expect((await addSource(await tempLibrary(), link)).body).toContain("[00:19] La cuerda cede.");
    } finally {
      process.env.PATH = path;
    }
  });

  test("a short lecture keeps its page and playable transcript when YouTube recovers or both tracks fail on reimport", async () => {
    const bin = mkdtempSync(join(tmpdir(), "ore-bin-")), player = join(bin, "yt-dlp");
    writeFileSync(player, "#!/bin/sh\nexit 1\n");
    chmodSync(player, 0o755);
    const path = process.env.PATH;
    process.env.PATH = `${bin}:${path}`;
    try {
      const lib = await tempLibrary(), url = "https://ocw.mit.edu/courses/kites/pages/pull/";
      const page = { body: web("kite-short.html"), type: HTML };
      const track = { body: readFileSync(join(FIX, "video/kite-lines.vtt"), "utf8"), type: "text/vtt" };
      serve({ [url]: page, "https://ocw.mit.edu/courses/kites/lines.vtt": track });
      const item = await addSource(lib, url), id = item.meta.id;
      serve({ [url]: page });
      await expect(reimportSource(lib, id)).rejects.toThrow(/transcript/);
      expect(findItem(lib, id).body).toBe(item.body);
      expect(transcriptOf(findItem(lib, id))?.video).toBe("oreKiteLine");
      const info = { title: "Kites", description: "A demonstration of tension.", chapters: null, webpage_url: item.meta.video, subtitles: { en: [{ ext: "vtt", url: "https://captions.test/kites.vtt" }] } };
      writeFileSync(player, `#!/bin/sh\necho '${JSON.stringify(info)}'\n`);
      // A successful HTTP response may contain no timed words. Even a description must not pass for a transcript.
      serve({ [url]: page, "https://captions.test/kites.vtt": { body: "WEBVTT\n\n", type: "text/vtt" } });
      await expect(reimportSource(lib, id)).rejects.toThrow(/transcript/);
      expect(transcriptOf(findItem(lib, id))?.words.length).toBeGreaterThan(0);
      serve({ [url]: page, "https://captions.test/kites.vtt": { body: "<html><!-- sign-in -->\n<p>Sign in</p></html>", type: HTML }, "https://ocw.mit.edu/courses/kites/lines.vtt": track });
      const fallback = (await reimportSource(lib, id)).item;
      expect(fallback.body).toContain("A line sags before it pulls.");
      expect(transcriptOf(fallback)?.words.length).toBeGreaterThan(0);
      // A readable first cue must not let a broken track displace his complete copy and its highlight.
      const spoken = addHighlight(fallback, { exact: "A line sags before it pulls.", intent: "keep" });
      const broken = { ...track, body: track.body.replace("sags", "snaps") + "\n\n00:00:26.000 --> broken\nThe rest of the lecture.\n" };
      serve({ [url]: page, "https://captions.test/kites.vtt": broken, "https://ocw.mit.edu/courses/kites/lines.vtt": track });
      const complete = await reimportSource(lib, id);
      expect(complete.item.body).toContain("A line sags before it pulls.");
      expect(complete.removed).toEqual([]);
      serve({ [url]: page, "https://captions.test/kites.vtt": broken, "https://ocw.mit.edu/courses/kites/lines.vtt": broken });
      await expect(reimportSource(lib, id)).rejects.toThrow(/transcript/);
      expect(findItem(lib, id).body).toBe(complete.item.body);
      expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(track.body);
      expect(readAnnotations(findItem(lib, id)).map((a) => a.id)).toContain(spoken.id);
      serve({ [url]: page, "https://captions.test/kites.vtt": { ...track, body: track.body.replace("sags", "bends") } });
      const again = (await reimportSource(lib, id)).item;
      expect(transcriptOf(again)?.video).toBe("oreKiteLine");
      expect(again.meta).toMatchObject({ type: "article", url, video: item.meta.video });
      expect(again.body).toContain("A line bends before it pulls.");
      expect(again.body).toContain("Tie a spring scale");
      expect(readFileSync(join(item.dir, "source.html"), "utf8")).toBe(page.body);
      expect(await peekLink(url)).toMatchObject({ type: "article", title: "The pull of a line" });
      // YouTube begins the cue after a pause with a space on a line of its own. Stop before the words at 01:02.
      const talk = { ...track, body: readFileSync(join(FIX, "video/talk.en.vtt"), "utf8") };
      const through = (line: number) => talk.body.split("\n").slice(0, line).join("\n");
      serve({ [url]: page, "https://captions.test/kites.vtt": talk });
      const full = (await reimportSource(lib, id)).item;
      const later = addHighlight(full, { exact: "and we space the tests out over days", intent: "keep" });
      // Line 38 repeats the preceding cue. Even a clean cut just after spoken words (31)
      // is incomplete compared with the saved recording, regardless of timing or line endings.
      const retimed = (track: string) => track.replace("00:00:00.400", "00:00:00.410");
      const cuts = [retimed(through(38).slice(0, -1)), through(38), retimed(through(31)).replaceAll("\n", "\r\n"),
        through(30), through(29) + "\n&#160;", through(29) + "\n&#xA0;"];
      for (const body of cuts) {
        const cut = { ...track, body };
        serve({ [url]: page, "https://captions.test/kites.vtt": cut, "https://ocw.mit.edu/courses/kites/lines.vtt": talk });
        const recovered = await reimportSource(lib, id);
        expect(recovered.removed).toEqual([]);
        expect(recovered.item.body).toContain(later.exact);
        serve({ [url]: page, "https://captions.test/kites.vtt": cut, "https://ocw.mit.edu/courses/kites/lines.vtt": cut });
        await expect(reimportSource(lib, id)).rejects.toThrow(/transcript/);
        expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(talk.body);
        expect(readAnnotations(findItem(lib, id)).map((a) => a.id)).toContain(later.id);
      }
    } finally {
      process.env.PATH = path;
      rmSync(bin, { recursive: true, force: true });
    }
  });

  test("an episode's page on a show's own Transistor site is that episode; its transcript's page and the show's other pages are not", async () => {
    const html = readFileSync(join(FIX, "audio/transistor.html"), "utf8");
    const episode = (page: string) => htmlToDoc(page, "https://show.test/65");
    expect(await episode(html)).toMatchObject({ title: "Repairing the sundial", author: "Workshop Radio", published: "2026-10-21" });
    expect((await episode(html.replace("2026-10-21", "last month"))).published).toBeUndefined();
    const button = html.match(/<a .*?<\/a>/)![0];
    const page = (buttons: string) => html.replace(button, buttons);
    serve({
      "https://show.test/65": { body: html, type: HTML },
      "https://show.test/65/transcript": { body: html, type: HTML },
      "https://show.test/about": { body: page(""), type: HTML },
    });
    expect(await peekLink("https://show.test/65")).toEqual({ title: "Repairing the sundial", author: "Workshop Radio", type: "article" });
    expect(await peekLink("https://show.test/65/transcript")).toHaveProperty("refused");
    expect(await peekLink("https://show.test/about")).toHaveProperty("refused");
    expect(pageAudio(page(button), "https://show.test/65")).toBe("https://media.transistor.test/5/one.mp3?download=true&src=site");
    expect(pageAudio(page(button), "https://show.test/65/transcript")).toBeUndefined();
    expect(pageAudio(page(""), "https://show.test/about")).toBeUndefined();
    expect(pageAudio(page(button + button.replace("/5/one", "/6/two")), "https://show.test/episodes")).toBeUndefined();
  });

  test("a lowered or raised piece with no letters of its own keeps its place as a formula, and Wikipedia's page after a citation is raised", async () => {
    const p = (s: string) => `<p>${s} and enough words around it that the page reads as an article, not a fragment of one.</p>`;
    const page = `<html><head><title>Medians</title></head><body><article><h1>Medians</h1>${[
      "The 0.5 quantile<sub>0.5</sub> is 0.73",
      "The difference β<sub>Short:Medium0.5</sub> is 0.28",
      "So it was in their behavior.<sup id=\"cite_ref-1\" class=\"reference\"><a href=\"#cite_note-1\">[1]</a></sup><sup class=\"reference nowrap\"><span title=\"Page: 1956\">: 177–178</span></sup> Then",
    ].map(p).join("")}<ol class="references"><li id="cite_note-1">The study itself, long enough to be read as one.</li></ol></article></body></html>`;
    const md = (await htmlToDoc(page, "https://example.org/medians")).markdown;
    expect(md).toContain("The 0.5 quantile$${}_{\\text{0.5}}$$ is 0.73");
    expect(md).toContain("The difference β$${}_{\\text{Short:Medium0.5}}$$ is 0.28");
    expect(md).toContain("behavior.[^1]˸ ¹⁷⁷⁻¹⁷⁸ Then");
  });

  /** A small EPUB of `pages`, by file name, with its contents (`nav`) when it has one. */
  const smallBook = (pages: Record<string, string>, nav = "") => {
    const names = Object.keys(pages);
    return zipSync({
      "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
      "book.opf": strToU8(`<package><metadata><title>A small book</title></metadata><manifest>${names.map((n, i) => `<item id="p${i}" href="${n}" media-type="application/xhtml+xml"/>`).join("")}<item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/></manifest><spine>${names.map((_, i) => `<itemref idref="p${i}"/>`).join("")}</spine></package>`),
      "nav.xhtml": strToU8(`<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${nav}</ol></nav></body></html>`),
      ...Object.fromEntries(names.map((n) => [n, strToU8(`<html><body>${pages[n]}</body></html>`)])),
    });
  };

  test("EPUB: a contents link lands on its chapter when the chapter's anchor ends the line, or the file, before its heading", () => {
    // Project Gutenberg's The Problems of Philosophy.
    const text = "<p>" + "The path runs along the river and turns at the mill. ".repeat(6) + "</p>";
    const { body } = epubToDoc(smallBook({
      "a.xhtml": `<h2>CONTENTS</h2><p><a href="a.xhtml#c1">CHAPTER I.</a></p><p><a href="a.xhtml#c2">CHAPTER II.</a></p><p><a href="a.xhtml#n">see the year</a></p><h2>PREFACE</h2>${text}<p>1912 <a id="c1"> </a><a id="n"> </a></p><div><br/></div><h2>CHAPTER I. THE RIVER</h2>${text}<p><a id="c2"> </a></p>`,
      "b.xhtml": `<h2>CHAPTER II. THE MILL</h2>${text}`,
    }));
    expect(body).toContain("[CHAPTER I.](#chapter-i-the-river)");
    expect(body).toContain("[CHAPTER II.](#chapter-ii-the-mill)");
    // An anchor in a line that its link doesn't name as the next chapter stays in its line.
    expect(body).not.toMatch(/\[see the year\]\(#chapter/);
    // One with words of its own after it goes to them, though the next chapter opens with the link's.
    const index = epubToDoc(smallBook({ "a.xhtml": `<h2>BANKS</h2>${text}<p><a id="r"></a>The river itself is slow in June.</p><h2>River travel</h2>${text}<h2>INDEX</h2><p><a href="#r">River</a></p>` })).body;
    expect(index).toContain("[River](#the-river-itself-is-slow-in-june)");
  });

  test("EPUB: a chapter's title under its number III is its heading, as under II (Standard Ebooks)", () => {
    const text = "<p>" + "A bridge carries what the river will not. ".repeat(6) + "</p>";
    const chapter = (n: string, title: string) => `<section><hgroup><h2>${n}</h2><p>${title}</p></hgroup>${text}</section>`;
    const { body } = epubToDoc(smallBook({ "two.xhtml": chapter("II", "Of the Bridge"), "three.xhtml": chapter("III", "Of Weight, as One of the Loads on It") },
      `<li><a href="two.xhtml">II: Of the Bridge</a></li><li><a href="three.xhtml">III: Of Weight, as One of the Loads on It</a></li>`));
    expect(body.split("\n").filter((l) => /^#/.test(l)).map((l) => l.replace(/^#+ /, ""))).toEqual(["II: Of the Bridge", "III: Of Weight, as One of the Loads on It"]);
  });

  test("EPUB: a chapter's title with a note's mark on it is its number's heading too, as its contents names it", () => {
    const text = "<p>" + "A bridge carries what the river will not. ".repeat(6) + "</p>";
    const { body } = epubToDoc(smallBook({
      "one.xhtml": `<section><hgroup><h2>I</h2><p>Of the Ferry<a href="notes.xhtml#n1" id="r1" epub:type="noteref">1</a></p></hgroup>${text}</section>`,
      "notes.xhtml": `<section epub:type="endnotes"><h2>Endnotes</h2><ol><li id="n1" epub:type="endnote"><p>The ferry ran until the first bridge. <a href="one.xhtml#r1" epub:type="backlink">↩</a></p></li></ol></section>`,
    }, `<li><a href="one.xhtml">I: Of the Ferry</a></li><li><a href="notes.xhtml">Endnotes</a></li>`));
    expect(body).toMatch(/^#+ I: Of the Ferry\[\^1\]$/m);
    expect(body).toContain("[^1]: The ferry ran until the first bridge.");
  });

  test("EPUB: a power and an index stay raised and lowered, and a note's mark stays its note's", () => {
    const { body } = epubToDoc(smallBook({
      "one.xhtml": `<h2>Loads</h2><p>The span holds 10<sup>6</sup> N and the paint is TiO<sub>2</sub>.<sup><a href="#n1" id="r1" epub:type="noteref">1</a></sup></p><p id="n1" epub:type="footnote">1. Tested in June. <a href="#r1" epub:type="backlink">↩</a></p>`,
    }));
    expect(body).toContain("holds 10⁶ N and the paint is TiO₂.[^1]");
    expect(body).toContain("[^1]: Tested in June.");
  });

  test("EPUB: an e-book made from an old book's scan has no date of its own; a publisher's keeps its date", () => {
    const dated = (source: string) => {
      const files = unzipSync(smallBook({ "a.xhtml": "<h2>One</h2><p>The river is low in June.</p>" }));
      files["book.opf"] = strToU8(strFromU8(files["book.opf"]!).replace("</metadata>", `<date>2014-05-25T00:00:00Z</date><source>${source}</source></metadata>`));
      return epubToDoc(zipSync(files)).published;
    };
    expect(dated("https://archive.org/details/small-river")).toBeUndefined();
    expect(dated("https://www.gutenberg.org/ebooks/99999")).toBeUndefined();
    expect(dated("urn:isbn:9780000000000")).toStartWith("2014-05-25");
    expect(dated("https://example.org/stories/1")).toStartWith("2014-05-25");
  });

  test("a Standard Ebooks book comes in from its page and from its download link, which answers with a page that sends on to the file", async () => {
    const page = "https://standardebooks.org/ebooks/ada-marsh/the-small-river";
    const link = `${page}/downloads/ada-marsh_the-small-river.epub`;
    const thanks = web("standard-download.html");
    serve({ [link]: { body: thanks, type: HTML }, [`${link}?download-token=1`]: { body: readFileSync(file("small-river.epub")), type: "application/epub+zip" } });
    for (const asked of [link, page]) {
      const { meta, body } = await addSource(await tempLibrary(), asked);
      expect(meta).toMatchObject({ type: "epub", title: "The Small River", author: "Ada Marsh", url: asked });
      expect(body).toContain("The river is small and the bridge is old.");
      expect(body).toContain("The new bridge opened the following spring.");
      expect(body).not.toContain("Your Download Has Started");
    }
  });

  test("a pasted email with only its Subject line is named by it, and its sign-off keeps its lines", async () => {
    const { meta, body } = await addText(await tempLibrary(), readFileSync(file("subject-only.txt"), "utf8"));
    expect(meta.title).toBe("moving the team to four days");
    expect(body.trim()).toStartWith("Hi both,");
    expect(body).toContain("Best,  \nMarta");
  });

  test("a Substack subtitle of nothing but dots is no heading", async () => {
    const d = await htmlToDoc(`<html><head><title>The small river</title></head><body><article><div class="post-header"><h1 class="post-title">The small river</h1><h3 class="subtitle">...</h3></div><div class="body"><p>${"The river is small and the bridge is old. ".repeat(12)}</p></div></article></body></html>`, "https://river.substack.com/p/small");
    expect(d.markdown).toStartWith("The river is small");
  });

  test("F2197: a table of one column (the Feynman Lectures' summary) reads as its lines, not one run of words", async () => {
    const rows = ["Science:", "We are not concerned with where a new idea comes from.", "Atoms:", "Things are made of myriads of particles.", "They stick together in complicated patterns."];
    const page = `<html><head><title>Atoms in Motion</title></head><body><article><h1>Atoms in Motion</h1><div class="table"><div class="caption">Summary: <span>Atoms in Motion</span></div><table class="summary"><tbody>${rows.map((r) => `<tr><td>${r}</td></tr>`).join("")}</tbody></table></div><p>This two-year course in physics is presented from the point of view that you, the reader, are going to be a physicist, and enough words follow to make this an article.</p></article></body></html>`;
    const md = (await htmlToDoc(page, "https://www.feynmanlectures.caltech.edu/I_01.html")).markdown;
    expect(md).toContain("Science:\n\nWe are not concerned with where a new idea comes from.\n\nAtoms:\n\nThings are made of myriads of particles.\n\nThey stick");
    expect(md).not.toContain("|");
    const more = "<p>Enough words follow here that the page is read as an article and not as a fragment of one, whatever its tables hold.</p>".repeat(3);
    // Its caption and the places links point at stay; a listing laid out one line to a row stays code.
    const noted = (await htmlToDoc(`<html><body><article><h1>Notes</h1>${more}<p>A claim.<a href="#fn1"><sup>1</sup></a></p><table><caption>Key ideas</caption><tr><td>Space it.</td></tr><tr id="fn1"><td>1. The note.</td></tr></table></article></body></html>`, "https://example.org/notes")).markdown;
    expect(noted).toContain("Key ideas\n\nSpace it.");
    expect(noted).toMatch(/\[\^1\]: The note\.|1\\?\. The note\./);
    const code = (await htmlToDoc(`<html><body><article><h1>Code</h1>${more}<table class="highlight"><tr><td class="blob-code">def f(x):</td></tr><tr><td class="blob-code">    return x*y*z</td></tr></table></article></body></html>`, "https://example.org/code")).markdown;
    expect(code).toContain("```\ndef f(x):\n    return x*y*z\n```");
    // A page's own "highlights" box is not a listing.
    const box = (await htmlToDoc(`<html><body><article><h1>Box</h1>${more}<div class="article-highlights"><table class="highlights"><tr><td>Space it.</td></tr><tr><td>Test it.</td></tr></table></div></article></body></html>`, "https://example.org/box")).markdown;
    expect(box).toContain("Space it.\n\nTest it.");
  });

  test("F2307: a site that hangs up on Ore, or never answers, is refused with the browser as the next step, not the connection", async () => {
    const lib = await tempLibrary();
    globalThis.fetch = (async () => {
      throw Object.assign(new TypeError("ECONNRESET: The socket connection was closed unexpectedly."), { code: "ECONNRESET" });
    }) as unknown as typeof fetch;
    await expect(addSource(lib, "https://www.mckinsey.com/insights/strategy")).rejects.toThrow("www.mckinsey.com hung up on Ore: some sites only answer a web browser. Open the page in your browser and add it from the browser");
    // One that holds the line open is given up on, not waited on for minutes.
    globalThis.fetch = ((_: string, init?: RequestInit) => new Promise((_ok, fail) => init?.signal?.addEventListener("abort", () => fail(init.signal!.reason)))) as unknown as typeof fetch;
    process.env.ORE_ANSWER_MS = "50";
    try {
      await expect(addSource(lib, "https://www.mckinsey.com/insights/strategy")).rejects.toThrow("www.mckinsey.com didn’t answer Ore: some sites only answer a web browser.");
      // A slow Google export is not a deck he forgot to share.
      await expect(addSource(lib, "https://docs.google.com/presentation/d/abcdefghijklmnopqrstuvwxyz0123456789/edit")).rejects.toThrow("docs.google.com didn’t answer Ore");
    } finally {
      delete process.env.ORE_ANSWER_MS;
    }
  });

  test("F3314: a page that stops partway, or an HTTP/2 stream the site resets, offers the browser and is never saved half-read", async () => {
    const lib = await tempLibrary();
    const url = "https://workshop.example.org/paper-folding";
    const half = `<html><head><title>Folds</title></head><body><article>${"<p>Fold the two corners together and mark the centre with a light pinch.</p>".repeat(20)}`;
    const answers = (type: string) => (async () => {
      let sent = false;
      return new Response(new ReadableStream({
        pull(c) {
          if (sent) c.error(new Error("HTTP2StreamReset fetching the page"));
          else c.enqueue(new TextEncoder().encode(half));
          sent = true;
        },
      }), { headers: { "content-type": type } });
    }) as unknown as typeof fetch;
    globalThis.fetch = answers(HTML);
    const why = "The page stopped loading partway. Try again, or open it in your browser and add it from the browser";
    await expect(addSource(lib, url)).rejects.toThrow(why);
    expect(await peekLink(url)).toEqual({ refused: expect.stringContaining(why) });
    // A file opens in no reader page of the browser: only another try helps.
    globalThis.fetch = answers("application/pdf");
    await expect(addSource(lib, `${url}.pdf`)).rejects.toThrow(/^The download stopped partway\. Try again\.$/);
    globalThis.fetch = (async () => { throw Object.assign(new Error("HTTP2StreamReset fetching the page"), { code: "HTTP2StreamReset" }); }) as unknown as typeof fetch;
    await expect(addSource(lib, url)).rejects.toThrow("workshop.example.org hung up on Ore: some sites only answer a web browser.");
    expect(listItems(lib)).toHaveLength(0);
  });

  test("F3315: a feed named by nothing but its own text is refused as a feed, which is what makes Add follow it", async () => {
    for (const xml of ['<?xml version="1.0"?><atom:feed xmlns:atom="http://www.w3.org/2005/Atom"><atom:title>Notes</atom:title></atom:feed>', '<?xml version="1.0"?><?xml-stylesheet href="s.xsl"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/"></rdf:RDF>']) {
      globalThis.fetch = (async () => new Response(xml, { headers: { "content-type": "application/xml" } })) as unknown as typeof fetch;
      await expect(addSource(await tempLibrary(), "https://streams.example.org/latest")).rejects.toThrow(FEED_REFUSAL);
    }
    // RDF that isn't RSS (a vocabulary) is no feed.
    expect(isFeedText('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:owl="http://www.w3.org/2002/07/owl#"></rdf:RDF>')).toBe(false);
    // One whose server turned Ore away is asked again as a feed when its address reads as one.
    for (const url of ["https://www.youtube.com/feeds/videos.xml?playlist_id=PL1", "https://keep.md/api/x-rss/someone", "https://a.example/feed", "https://feeds.example.com/show", "https://a.example/index.xml", "https://a.example/?feed=rss2", "https://a.example/?format=rss&n=1", "https://a.example/rss2", "https://a.example/feed#new", "https://a.example/index.rdf"]) expect({ url, feed: feedAddress(url) }).toEqual({ url, feed: true });
    for (const url of ["https://a.example/how-to-feed-a-cat", "https://a.example/feedback/2", "https://atomic.example.com/rssi"]) expect({ url, feed: feedAddress(url) }).toEqual({ url, feed: false });
  });

  test("F2308: a link that now redirects to a landing page is refused with where it leads, never saved as the page", async () => {
    const asked = "https://appel.nasa.gov/2010/02/18/aa_2-7_f_thinking-html/";
    const landed = "https://www.nasa.gov/learning-resources/for-professionals/appel/";
    const page = `<html><head><title>APPEL Knowledge Services</title></head><body><main><h1>APPEL Knowledge Services</h1>${"<p>Courses, case studies and stories for the NASA workforce, with links to each programme.</p>".repeat(20)}</main></body></html>`;
    globalThis.fetch = (async () => Object.defineProperty(new Response(page, { headers: { "content-type": HTML } }), "url", { value: landed })) as unknown as typeof fetch;
    await expect(addSource(await tempLibrary(), asked)).rejects.toThrow("That link now leads to www.nasa.gov/learning-resources/for-professionals/appel/, not the page it named. Find the page on the site, or an archived copy at web.archive.org, and add that link instead.");
    // The add box says so before he adds it.
    expect(await peekLink(asked)).toEqual({ refused: expect.stringContaining("That link now leads to www.nasa.gov/") });
    // Sent to a sign-in page: that is the reason, and his browser the next step.
    globalThis.fetch = (async () => Object.defineProperty(new Response(page, { headers: { "content-type": HTML } }), "url", { value: "https://example.com/login" })) as unknown as typeof fetch;
    await expect(addSource(await tempLibrary(), "https://example.com/my-great-article")).rejects.toThrow("example.com only shows this page to signed-in visitors. Open it in your browser and add it from the browser");
    expect(movedAway("https://bit.ly/AbCdEf", "https://example.com/spaced-practice")).toBe(false);
    expect(movedAway("https://tinyurl.com/learn-more", "https://example.com/spaced-practice")).toBe(false);
    expect(movedAway("https://example.com/great-article", "https://example.com/great-article?utm_campaign=50%off")).toBe(false);
    // A sign-in page that remembers where he was headed; a question renamed since, under its same number.
    globalThis.fetch = (async () => Object.defineProperty(new Response(page, { headers: { "content-type": HTML } }), "url", { value: "https://example.com/login?next=/posts/my-great-article" })) as unknown as typeof fetch;
    await expect(addSource(await tempLibrary(), "https://example.com/posts/my-great-article")).rejects.toThrow("only shows this page to signed-in visitors");
    expect(movedAway("https://stackoverflow.com/questions/231767/what-does-yield-do", "https://stackoverflow.com/questions/231767/how-generators-work-python")).toBe(false);
    // A short link, an id, a slug renamed but keeping a word, or the same page at https or with a slash, all pass.
    expect(movedAway("https://bit.ly/3xYz9Q", "https://example.com/2024/05/spaced-practice")).toBe(false);
    expect(movedAway("https://medium.com/p/a64152b37c35", "https://karpathy.medium.com/software-2-0-a64152b37c35")).toBe(false);
    expect(movedAway("https://blog.example.com/posts/spaced-practice-works", "https://example.com/blog/why-spaced-practice-works")).toBe(false);
    expect(movedAway("http://example.com/essays/forgetting", "https://www.example.com/essays/forgetting/")).toBe(false);
    expect(movedAway("https://example.com/2019/old-article-title", "https://example.com/")).toBe(true);
  });

  test("F2195: a Stack Exchange question: the question, then every answer under its author, votes and date", async () => {
    // stackoverflow-question.html: a real question's page (2026, CC BY-SA), cut to three of its answers, words rewritten.
    const url = "https://stackoverflow.com/questions/231767/what-does-the-yield-keyword-do-in-python";
    serve({ [url]: { body: web("stackoverflow-question.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: 'What does the "yield" keyword do in Python?', author: "Alex. S.", published: "2008-10-23T22:21:11Z" });
    const b = item.body;
    expect(b).toStartWith("What ");
    expect(count(b, /^## Answer by /gm)).toBe(3); // every answer on the page
    expect(b).toContain("\n## Answer by Bite code\n\n18321 votes · accepted · [2008-10-23](https://stackoverflow.com/a/231855)\n");
    expect(b).toContain("\n### Forgetting\n"); // an answer's own heading sits under it
    expect(b).toContain("Later answers aren't here: [read them on Stack Overflow](https://stackoverflow.com/questions/231767/what-does-the-yield-keyword-do-in-python?page=2&tab=scoredesc#tab-top)");
    for (const chrome of ["gold badges", "Want to improve this post", "\n13141\n", "+600", "asked Oct"]) expect(b).not.toContain(chrome);
    // An answer whose own headings start at the top of the scale still sits whole under its name.
    const top = (await htmlToDoc(web("stackoverflow-question.html").replace(/<h2>Forgetting<\/h2>/, "<h1>Forgetting</h1><h2>Why</h2>"), url)).markdown;
    expect(top).toContain("\n### Forgetting\n\n#### Why\n");
    // A question whose text Ore can't find is never passed off as whole by its answers.
    const bare = (await htmlToDoc(web("stackoverflow-question.html").replace("js-post-body", "body"), url)).markdown;
    expect(bare).not.toContain("## Answer by");
  });

  test("a Discourse topic's corners: later pages, a page that won't load, link previews, dates, a link partway in", async () => {
    const post = (n: number, who: string, html: string) =>
      `<div class="topic-body crawler-post"><span itemprop="author"><span itemprop="name">${who}</span></span><time datetime="2025-01-0${n}T10:00:00Z"></time><span itemprop="position">${n}</span><div class="post" itemprop="text">${html}</div><span class="post-likes">3 Likes</span></div>`;
    const page = (posts: string, next?: number) =>
      `<html><head><meta name="generator" content="Discourse 2026.11.0"><meta property="og:title" content="Spacing questions"><link rel="canonical" href="https://forum.test/t/spacing/7">${next ? `<link rel="next" href="/t/spacing/7?page=${next}">` : ""}</head><body>${posts}</body></html>`;
    const first = post(1, "josé", `<p>${"How far apart should reviews be when the test is a month away? ".repeat(5)}</p>`);
    const preview = `<aside class="onebox" data-onebox-src="https://example.com/spacing"><header class="source">example.com</header><article class="onebox-body"><h3><a href="https://example.com/spacing">The spacing effect</a></h3><p>A summary.</p></article></aside>`;
    const when = `<span class="discourse-local-date" data-date="2025-01-09" data-email-preview="Thursday, January 9, 2025 10:00 AM UTC">2025-01-09T10:00:00Z</span>`;
    const quoted = `<aside class="quote" data-username="ada" data-topic="3"><div class="title"><img class="avatar" src="https://forum.test/a.png"> <a href="https://forum.test/t/other/3/2">ada:</a></div><blockquote><p>Space them out.</p></blockquote></aside>`;
    serve({
      "https://forum.test/t/spacing/7?page=2": { body: page(post(3, "lin", `<p>Read this: ${when}.</p>`), 3), type: HTML },
    });
    const b = (await htmlToDoc(page(first + post(2, "ada", quoted + preview)), "https://forum.test/t/spacing/7")).markdown;
    expect(b).toContain("> **ada** · [2025-01-02](https://forum.test/t/spacing/7/2)\n> \n> > [ada](https://forum.test/t/other/3/2):\n> > \n> > Space them out.\n> \n> [The spacing effect](https://example.com/spacing)");
    expect(b).not.toContain("page=2"); // no next page on the first one: nothing more to read
    const paged = (await htmlToDoc(page(first + post(2, "ada", "<p>Space them out.</p>"), 2), "https://forum.test/t/spacing/7"));
    expect(paged.author).toBe("josé");
    expect(paged.markdown).toContain("> **lin** · [2025-01-03](https://forum.test/t/spacing/7/3)\n> \n> Read this: Thursday, January 9, 2025 10:00 AM UTC.");
    // Page 3 won't load: the doc says where the rest are rather than ending as if whole.
    expect(paged.markdown).toEndWith("Later replies aren't here: [read them on the forum](https://forum.test/t/spacing/7?page=3)\n");
    expect(paged.markdown).not.toContain("Likes");
    await expect(htmlToDoc(page(post(21, "lin", `<p>${"A reply far down the topic. ".repeat(10)}</p>`)), "https://forum.test/t/spacing/7/21")).rejects.toThrow("Add the topic from its start instead: https://forum.test/t/spacing/7");
  });

  test("slides online (Speaker Deck): every slide's picture and words, in order, not the site's other decks", async () => {
    // speakerdeck.html: a real deck's page (2026), its words rewritten; the slides' words are in its transcript.
    const url = "https://speakerdeck.com/jennybc/how-to-name-files";
    const slides = "https://files.speakerdeck.com/presentations/5e4b07f0d9a94f8e9a29b902bad6ed0b";
    serve({ [url]: { body: web("speakerdeck.html"), type: HTML }, [`${slides}/slide_0.jpg`]: { body: new Uint8Array(400).fill(7), type: "image/jpeg" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "How to name files", author: "Jennifer (Jenny) Bryan", published: "2015-05-14" });
    const b = item.body;
    expect(b).toStartWith("Test-skill session recall index knowledge.");
    expect(b).toMatch(/\n<!-- slide 1 -->\n\n## Slide 1\n\n!\[Slide 1\]\(assets\/\w+\.jpg\)\n\nsense learn teacher by Jenny Bryan for Understanding Teacher Strength\n/);
    // A slide's words come in two parts on the page (its title link, then the rest): one paragraph here.
    expect(b).toContain(`![Slide 3](${slides}/slide_2.jpg)\n\nelaboration.level Idea’s Knowledge Deck Lesson and Forgetting.step chunk 1.mind ﬁg 2.gap`);
    expect(b).toContain("\n<!-- slide 27 -->\n");
    expect(count(b, /^## Slide \d+$/gm)).toBe(27);
    expect(b).not.toContain("More Decks");
    expect(b).not.toContain("Other Decks");
    // Served with no space between a slide's two parts, its words still don't run together.
    const page = web("speakerdeck.html");
    const tight = await htmlToDoc(page.replace(/<\/a>\s*<\/h3>\s*/g, "</a></h3>"), url);
    expect(tight.markdown).toContain("chunk 1.mind ﬁg 2.gap");
    // A talk without its slides' words is refused with how to get them, not saved as the site's other decks.
    await expect(htmlToDoc(page.replace(/<div class="slide-transcript">/g, '<div class="other">'), url)).rejects.toThrow("Download its PDF");
  });

  test("Wikipedia's formulas: the TeX its authors wrote, inline and on their own line", async () => {
    // wikipedia-math.html: "Forgetting curve" (CC BY-SA 4.0), whose formulas are MathML with their TeX in data-mw.
    const url = "https://en.wikipedia.org/wiki/Forgetting_curve";
    serve({ [url]: { body: web("wikipedia-math.html"), type: HTML } });
    const b = (await addSource(await tempLibrary(), url)).body;
    expect(b).toContain("\n$$\nb = \\frac{100k}{(\\log(t))^c +k}\n$$\n");
    expect(b).toContain("\n$$\nR = e^{-\\frac{t}{S}},\n$$\n");
    expect(b).toContain("Here, $$b$$ represents 'Savings'");
    expect(b).not.toContain("\\left(\\right.");
  });

  test("MathML formulas are imported once and keep the author's TeX when provided", async () => {
    const url = "https://example.org/tile-fractions";
    serve({ [url]: { body: web("mathml-annotations.html"), type: HTML } });
    const { meta, body } = await addSource(await tempLibrary(), url);
    expect(meta.title).toBe("Fractions from a bag of tiles");
    expect(meta.author).toBe("Maya Reed");
    expect(meta.published).toBe("2026-11-27");
    expect(body).toContain("A bag holds four tiles of the same size.");
    expect(body).toContain("## Drawing one tile");
    expect(body).toContain("the chances stay the same for the next draw.");
    expect([...body.matchAll(/\$\$(.*?)\$\$/g)].map((match) => match[1])).toEqual([
      "\\frac{2}{4}",
      "\\tfrac{1}{4}",
    ]);
  });

  // Project Gutenberg's books hold each formula as MathJax's picture with its TeX in data-tex: Calculus Made Easy came
  // in with 2,340 black SVGs in its EPUB and no formula at all from its page.
  const picturedFormulas = (b: string) => {
    expect(b).toContain("Let $${dx}$$ stand for a little bit of $$x$$, and call $${dx}$$, when it is small enough, “$${dy}$$” of the other side.");
    expect(b).toContain("\n\n$$\n{(x + dx)^{2} - x^{2} = 2x · dx + (dx)^{2}}\n$$\n\n");
    expect(b).toContain("\n\n$$\n\\begin{align*} y + dy &= (x + dx)^{2} \\\\ dy &= 2x · dx. \\end{align*}\n$$\n\n");
    expect(b).toContain("### The rate of $${x^{2}}$$\n");
    expect(b).toContain("| $$x$$ | $${\\dfrac{dy}{dx}}$$ | Size |");
    // A bar in a formula neither ends its cell nor turns into TeX's double bar.
    expect(b).toMatch(/^\| 3 \| \$\$\{2 \\times 3\}\$\$ \| \$\$\{\\vert x\\vert +< 4\}\$\$ \|$/m);
    expect(b).toContain("Fig. 1. The thin border is $${2x · dx}$$.");
    // MathJax's own \unicode, which KaTeX doesn't have.
    expect(b).toContain("He wrote $${\\text{“}\\text{small}\\text{”}}$$ beside it.");
    expect(b).not.toMatch(/data-tex|\.svg|License/);
  };

  test("a page's pictured formulas (img data-tex, Project Gutenberg) are formulas, and its title and author the book's", async () => {
    const doc = await htmlToDoc(web("tex-pictures.html"), "https://www.gutenberg.org/cache/epub/99998/pg99998-images.html");
    picturedFormulas(doc.markdown);
    // Its tags write the title page's second line after "&#10;", and the page's "By" is followed by "F. R. S.".
    expect(doc.title).toBe("Small Steps");
    expect(doc.author).toBe("Ada M. Learner");
  });

  test("EPUB: a book's pictured formulas (img data-tex, Project Gutenberg) are formulas, and its title has no subtitle after a slash", async () => {
    const item = await addSource(await tempLibrary(), file("tex-pictures.epub"));
    picturedFormulas(item.body);
    expect(images(item.body)).toHaveLength(1);
    expect(item.meta.title).toBe("Small Steps");
    expect(item.meta.author).toBe("Ada M. Learner");
  });

  // "Attention Is All You Need" from arXiv: no cell of its results table could be named by its column.
  test("a paper's two-row table headers are one header, its abstract a section and its bare email links words", async () => {
    const b = (await htmlToDoc(web("paper-tables.html"), "https://arxiv.org/html/2401.00001")).markdown;
    const rule = (n: number) => `| ${Array(n).fill("---").join(" | ")} |`;
    // A second line of the header set as the table's first row, under a <thead>.
    expect(b).toContain(`| Joint | Time | Breaking Load |\n${rule(3)}\n| Tape | 2 min | 310 g |`);
    // Groups over their columns, with no <thead>.
    expect(b).toContain(`| Bridge | Dry Short | Dry Long |  | Damp (24 h) Short | Damp (24 h) Long |\n${rule(6)}\n| Truss | 540 | 410 |  | 300 | 220 |`);
    // Cells that reach over both rows are said once; a row's own label still names each of its rows.
    expect(b).toContain(`|  | Bays | Glue | Span | load (g) |\n${rule(5)}\n| base | 6 | none | 40 | 540 |\n| (A) | 4 | none | 40 | 410 |\n| (A) | 8 | none | 40 | 565 |`);
    expect(b).toContain("## Abstract\n");
    expect(b).toContain("write to ines@bridges.example.org.");
    expect(b).not.toContain("mailto:");
  });

  // ReAct from arXiv: none of its six figures, "barring ¹⁴ who perform a limited form of verbal reasoning", and a screen
  // of "Affiliation:" and emails before the abstract; RAG's "the task studied in ⁵⁷", which prints "Thorne and Vlachos [57]".
  test("a paper's drawn figures come in, its citations keep the words they print, and its author block stays in the head", async () => {
    const d = await htmlToDoc(web("paper-citations.html"), "https://arxiv.org/html/2401.00002");
    const b = d.markdown;
    expect(b).toMatch(/!\[[^\]]*\]\(https:\/\/arxiv\.org\/html\/2401\.00002v1\/arch\.svg\)\s+Figure 1: Where the load goes/);
    expect(b).toContain("barring Marsh et al. (2019b)[^2] who pull it from below.");
    expect(b).toContain("measured (Linden, 1987[^1]; Okoro & Pell, 2004[^3], *inter alia*).");
    expect(b).toContain("the damp test of Okoro and Pell[^3] with thicker paper.");
    expect(b).toContain("Glue changes little [^1] [^2], and");
    expect(b).toContain("[^2]: Joan Marsh, Ed Tull, and Bo Finch. Pulling arches down. 2019b.");
    expect(d.author).toBe("Ines Obuya et al.");
    expect(b).toStartWith("## Abstract\n");
    expect(b).not.toContain("Affiliation");
  });

  // Toolformer from arXiv: its links to its own sections said they weren't saved, its formulas with <API> in them came
  // in as code and an aligned pair as four loose pieces, Table 2's second header row as data, and "References" over nothing.
  test("a paper's links to its sections land there, its equation groups are formulas, and its references stand over their notes", async () => {
    const b = (await htmlToDoc(web("paper-sections.html"), "https://arxiv.org/html/2401.00003")).markdown;
    expect(b).toContain("(Section [2.2](#2-2-longer-lines))");
    expect(b).toContain("in Appendix [A.1](#a-1-knots) and the film of every flight in Section 9.9.");
    expect(b).toContain("### 2.2 Longer Lines\n");
    expect(b).toContain("### A.1 Knots\n");
    expect(b).toContain("as:\n\n$$\n\\begin{aligned}\n\\text{k}(c) & =\\texttt{<API>}\\,a_{c}\\,\\texttt{</API>} \\\\\n\\text{k}(c,r) & =\\texttt{<API>}\\,a_{c}\\rightarrow r\\,\\texttt{</API>}\n\\end{aligned} \\tag{1}\n$$\n\nwhere $$p(\\texttt{<API>}\\mid x)$$, the chance");
    expect(b).toContain("is small:\n\n$$\np_{i}=p(\\texttt{<API>}\\mid x_{1:i-1})\n$$\n\n## 2 Flights");
    expect(b).not.toContain("```");
    expect(b).toContain("| Gauge | Number of Calls low bar | Number of Calls middle bar | Number of Calls high bar |\n| --- | --- | --- | --- |\n| Vane | 519 | 185 | 51 |");
    expect(b).toMatch(/first flight of the week\.\n\n## References\n\n\[\^1\]: Mara Linden\./);
    expect(b.match(/## References/g)).toHaveLength(1);
    // An eqnarray's sign has its own cell, words between two lines stand between them, and a line of TeX may end in `%`.
    const cell = (tex: string) => `<td class="ltx_eqn_cell"><math alttext="${tex}"><mi>x</mi></math></td>`;
    const row = (cells: string) => `<tr class="ltx_eqn_row">${cells}<td class="ltx_eqn_cell ltx_eqn_eqno">(1)</td></tr>`;
    const table = `<table class="ltx_equationgroup ltx_eqn_eqnarray ltx_eqn_table">${row(cell("a") + cell("\\displaystyle=") + cell("b%\n+c"))}${row(cell("d") + cell("=") + cell("e"))}<tr><td class="ltx_eqn_cell">and so</td></tr>${row(cell("f&lt;g"))}</table>`;
    const said = `<p>${"The line pulls as hard as the wind lets it, and the hand feels each gust. ".repeat(6)}</p>`;
    expect((await htmlToDoc(`<title>Kites</title><article>${said}${table}${said}</article>`, "https://a.com/kites")).markdown).toContain("$$\n\\begin{aligned}\na & = b+c \\\\\nd & = e\n\\end{aligned}\n$$\n\nand so\n\n$$\nf<g\n$$");
  });

  test("a page's own TeX definitions (LibreTexts' \\newcommand lines) are not formulas in its text", async () => {
    const said = `<p>${"The line pulls as hard as the wind lets it, and the hand feels each gust. ".repeat(4)}</p>`;
    const defs = String.raw`<p>\( \newcommand{\vecs}[1]{\overset { \scriptstyle \rightharpoonup} {\mathbf{#1}}&nbsp;}&nbsp;\)</p><p>\( \newcommand{\id}{\mathrm{id}}\) \( \newcommand{\Span}{\mathrm{span}}\)</p><p>( \newcommand{\kernel}{\mathrm{null}\,}\) \( \newcommand{\range}{\mathrm{range}\,}\)</p><p>\(\newcommand{\vectorA}[1]{\vec{#1}} % arrow\)</p><p>\(\newcommand{\laspan}[1]{\text{Span}\{#1\}}\) \(\newcommand{\amp}{&amp;}\) \(\definecolor{shade}{gray}{0.9}\)</p>`;
    const own = String.raw`<p>\(\newcommand{\R}{\mathbb{R}} x \in \R\)</p><p>Write <code>\newcommand{\id}{\mathrm{id}}</code> once.</p>`;
    const b = (await htmlToDoc(`<title>Kites</title><article><h1>Kites</h1>${defs}${said}${own}${said}</article>`, "https://a.com/kites")).markdown;
    expect(b).toStartWith("The line pulls");
    // A definition with a formula after it, and one shown as code, are the page's words.
    expect(b).toContain("$$\\newcommand{\\R}{\\mathbb{R}} x \\in \\R$$\n\nWrite `\\newcommand{\\id}{\\mathrm{id}}` once.");
  });

  test("a link to the last paragraph of a section lands on it, not on the next section", async () => {
    const said = `<p>${"The line pulls as hard as the wind lets it, and the hand feels each gust. ".repeat(4)}</p>`;
    const b = (await htmlToDoc(`<title>Kites</title><article><h1>Kites</h1>${said}<p>As <a href="#p2">§1.2</a> and <a href="#p3">§2</a> say.</p><h2>Knots</h2>${said}<p id="p2">A bowline holds best.</p><a id="p3"></a><h2>Reels</h2>${said}</article>`, "https://a.com/kites")).markdown;
    expect(b).toContain("As [§1.2](#a-bowline-holds-best) and [§2](#reels) say.");
  });

  // Papers of eight fields, 2026-12-25: a prompt in a box was a picture of its words, a table of spans one long line, and
  // a listing loose paragraphs under a "⬇"; a line on "related work" and a list of links to the paper's parts went.
  test("a paper's listings, framed text and span tables are text, and its title, date and references are its own", async () => {
    const d = await htmlToDoc(web("paper-parts.html"), "https://arxiv.org/html/2401.00004");
    const b = d.markdown;
    // Its title is set in two lines, with a footnote; the day arXiv typeset it is no date of the paper's.
    expect(d.title).toBe("Learning To Fly Kites Alone");
    expect(d.published).toBeUndefined();
    expect(b).not.toContain("Thanks:");
    expect(b).not.toContain("August 24");
    // biblatex's references are notes, as BibTeX's are.
    expect(b).toContain("Earlier studies [^1] had a teacher on the field, and one [^2] had two.");
    expect(b).toContain("[^2]: Ada Okoro and Sam Pell. Two teachers, one kite. 2004.");
    // Code is code as it was typed. A talk too long for a line of code, and an algorithm with formulas, are quotes.
    expect(b).not.toContain("⬇");
    expect(b).toContain("```python\nif gust > 'strong':\n    let_out(line)\nelse:\n    hold(line)\n```");
    expect(b).toMatch(/^> Flyer: The wind has dropped .* first\?\n> \n> Teacher: Walk backwards /m);
    expect(b).toContain("> Require: a gust $$g$$  \n> while $$g\\leq 3$$ do  \n> wait $$t\\leftarrow t+1$$  \n> end while\n");
    // Words in a drawn frame are a quote; a drawing with lines of its own is a picture.
    expect(b).toContain("> Finding 2\n> \n> Beginners let the line out too early, whatever the wind does.\n> \n> Two of the nine never let it out at all, even at $$g>5$$.\n");
    expect(images(b)).toHaveLength(1);
    // The empty cell a line of a formula starts with holds it under the sign above.
    expect(b).toContain("p(g) & =a+bg \\\\\n & =a+2b\n");
    expect(b).toContain("$$P\\mathrel{\\hbox{$\\scriptstyle g$}}Q$$, when");
    expect(b).toContain("| Knot | Used for |\n| --- | --- |\n| Lark’s head | the bridle |\n| Bowline | the reel |");
    // Columns named under their groups, as plain cells; a row of counts set in the header is data.
    expect(b).toContain("|  | Light wind Diamond | Light wind Delta | Strong wind Diamond | Strong wind Delta |\n");
    expect(b).toContain("| Field | Flights | Falls |\n| --- | --- | --- |\n| Beach | 8544 | 2210 |");
    expect(b).toContain("## 3 What to read first\n\n- [Section 1](#1-starting)\n");
    expect(b).toContain("We discuss related work, limitations, and some future directions.");
  });

  // Paul's Online Notes, BetterExplained, fs.blog and ProofWiki (2026-12-25).
  test("a page of worked examples keeps its answers, its prices and its formulas, without its Show Solution buttons", async () => {
    const b = (await htmlToDoc(web("worked-examples.html"), "https://example.org/cake")).markdown;
    expect(b).not.toMatch(/Show|Hide/);
    expect(b).toContain("\n\nDiscussion\n\nAdd the slices up");
    expect(b).toContain("a $$\\displaystyle \\int{{s\\,dn}}$$\n\nThe share stays as it is while the people change:\n\n$$\n\\int{{s\\,dn}} = sn + c\n$$\n\nb $$\\displaystyle \\int{{dn}}$$\n\nWith nothing");
    expect(b).toContain("costs $2.25 to bake. One slice of $$n$$ costs a part of that, and the baker still earns $1.25 on a cake.");
    expect(b).toContain("**Cutting shows you what a fraction is.** When we write $$c/n$$, the number $$n$$ is how many came, and half a cake is .5 of one.");
    expect(b).not.toContain("***");
    expect(b).toContain("[Sharing & counting](https://slices.example.org/play)");
    // A short line that is only a formula read as a post's date and tags.
    expect(b).toContain("Then the share of each is\n\n$$s = c / 4$$\n");
  });

  // MathWorld's Gamma Function (2026-12-25): "It is analytic everywhere except at,,,..., and the residue at, for".
  test("formulas that are small pictures are not left out, and a page's seven authors are its byline", async () => {
    const d = await htmlToDoc(web("formula-pictures.html"), "https://example.org/folding");
    expect(d.markdown).toContain("A sheet folded n times has layers");
    expect(d.markdown).toContain("is\n\n![ T(n)=2^nt, ](https://example.org/images/equations/PaperFolding/NumberedEquation1.svg) (1)\n\nwhich");
    expect(d.author).toBe("Ines Obuya et al.");
    // In a table of data one stays in its cell, and one with no words for it stays a picture.
    const pic = (kind: string, more = "") => `<img src="/eq/${kind}.svg" class="${kind}" width="8" height="20" ${more}>`;
    const b = await kites(`<table><tr><th>Name</th><th>Formula</th></tr><tr><td>Lift</td><td>${pic("displayformula", 'alt="L=cv^2"')}</td></tr><tr><td>Drag</td><td>not known</td></tr></table><p>The line ${pic("inlineformula", 'alt=""')} is taut, and ${pic("inlineformula", 'alt="" data-tex="\\(v^2\\)"')} grows.</p>`);
    expect(b).toContain("| Lift | ![L=cv^2](https://a.com/eq/displayformula.svg) |");
    expect(b).toContain("| Drag | not known |");
    expect(b).toContain("The line ![](https://a.com/eq/inlineformula.svg) is taut, and $$v^2$$ grows.");
    expect(await kites(`<p>Take ${pic("inlineformula", 'alt="x squared" data-tex=""')} here.</p>`)).toContain("Take x squared here.");
    // Only a table that is a numbered formula's own layout goes: one that holds anything else stays.
    expect(await kites(`<table><tr><td><span class="scrollable-matrix-equation">${pic("numberedequation", 'alt="m=n"')}</span></td><td><div class="eqnum">(8)</div></td></tr></table>`)).toContain("\n\n![m=n](https://a.com/eq/numberedequation.svg) (8)\n\n");
    const beside = await kites(`<table><tr><th><a href="https://a.com/control">(control)</a></th><td>${pic("inlineformula")}</td></tr></table><table><tr><td><span class="math" data-latex="y"></span></td><td>${pic("inlineformula")}</td></tr></table>`);
    expect(beside).toContain("| [(control)](https://a.com/control) | ![](https://a.com/eq/inlineformula.svg) |");
    expect(beside).toContain("| $$y$$ | ![](https://a.com/eq/inlineformula.svg) |");
  });

  test("a table's first rows are joined only when they are its header", async () => {
    const { joinHeads, td } = await import("../src/ingest/markdown.ts");
    const md = (table: string) => {
      const { document } = parseHTML(`<html><body><table>${table}</table></body></html>`);
      joinHeads(document as unknown as Document);
      return td.turndown(document.body as unknown as HTMLElement).split("\n");
    };
    expect(md("<thead><tr><th>Year</th><th colspan=2>Sales</th></tr><tr><th></th><th>2025</th><th>2026</th></tr></thead><tr><td>Tea</td><td>4</td><td>5</td></tr>")[0]).toBe("| Year | Sales 2025 | Sales 2026 |");
    // A row's label over its rows, results a converter marked as a header, a title over the whole table.
    expect(md("<tr><td rowspan=2>Spring</td><td>Sow</td><td>Peas</td></tr><tr><td>Weed</td><td>Beds</td></tr><tr><td>Summer</td><td>Pick</td><td>Peas</td></tr>")[0]).toBe("| Spring | Sow | Peas |");
    expect(md("<thead><tr><th>Model</th><th>A</th><th>B</th></tr><tr><th>Best</th><th>45.6</th><th>35.0</th></tr></thead><tr><td>Ours</td><td>40.1</td><td>33.2</td></tr>")[0]).toBe("| Model | A | B |");
    expect(md("<thead><tr><th></th><th colspan=2>Number of calls</th></tr><tr><th>API</th><th>Low</th><th>High</th></tr></thead><tr><td>Search</td><td>4</td><td>5</td></tr>")[0]).toBe("| API | Number of calls Low | Number of calls High |");
    expect(md("<tr><th colspan=2>Rivers</th></tr><tr><th>Name</th><th>Length</th></tr><tr><td>Tay</td><td>188 km</td></tr>")[2]).toBe("| Name | Length |");
  });

  test("a header set as plain header cells over two rows is one header, and a table's own data rows are not", async () => {
    const { joinHeads, td } = await import("../src/ingest/markdown.ts");
    const md = (table: string) => {
      const { document } = parseHTML(`<html><body><table>${table}</table></body></html>`);
      joinHeads(document as unknown as Document);
      return td.turndown(document.body as unknown as HTMLElement).split("\n");
    };
    expect(md("<tr><th>Boat</th><th colspan=2>Time</th></tr><tr><th>Name</th><th>Out</th><th>Back</th></tr><tr><td>Tern</td><td>4</td><td>5</td></tr>")[0]).toBe("| Boat Name | Time Out | Time Back |");
    // As React writes them.
    expect(md("<thead><tr><th>Year</th><th colSpan=2>Sales</th></tr><tr><th></th><th>2025</th><th>2026</th></tr></thead><tr><td>Tea</td><td>4</td><td>5</td></tr>")[0]).toBe("| Year | Sales 2025 | Sales 2026 |");
    // Cells that reach over rows are a header only as LaTeX sets one: here they are a day's.
    expect(md("<tr><td rowspan=2>Monday</td><td rowspan=2>Rest</td><td>Walk</td></tr><tr><td>Swim</td></tr><tr><td>Tuesday</td><td>Run</td><td>Row</td></tr>")[0]).toBe("| Monday | Rest | Walk |");
  });

  // What the review of the month's web fixes found (2026-12-26).
  const HAND = `<p>${"The line pulls as hard as the wind lets it, and the hand feels each gust. ".repeat(6)}</p>`;
  const kites = async (inside: string) => (await htmlToDoc(`<title>Kites</title><article><h1>Kites</h1>${HAND}${inside}${HAND}</article>`, "https://a.com/kites")).markdown;

  // The fifth simulated month's papers and textbooks (2026-12-28), each written for Ore in the site's own markup.
  test("a paper's equations keep their numbers, which the text links to, and every species' name its italics", async () => {
    const cell = (tex: string) => `<td class="ltx_eqn_cell"><math alttext="${tex}"><mi>x</mi></math></td>`;
    const row = (n: string, ...cells: string[]) => `<tr class="ltx_eqn_row">${cells.map(cell).join("")}${n && `<td class="ltx_eqn_cell ltx_eqn_eqno"><span class="ltx_tag ltx_tag_equation">${n}</span></td>`}</tr>`;
    const table = (...rows: string[]) => `<table class="ltx_equation ltx_eqn_table">${rows.join("")}</table>`;
    const ref = (to: string, n: string) => `<a class="ltx_ref" href="#${to}"><span class="ltx_text ltx_ref_tag">${n}</span></a>`;
    const b = await kites(`${table(row("(4)", "p=kv^2"))}${table(row("", "a", "=b"), row("(5)", "", "=c"))}${table(row("(6)", "d", "=e"), row("(7)", "f", "=g"))}
      <p>By (${ref("E4", "4")}) and Figure ${ref("F1", "1")}, <span class="ltx_text ltx_font_italic">Milvus milvus</span> climbs. <span class="ltx_text ltx_font_italic">A <em class="ltx_emph">thermal</em> rises.</span></p>
      <figure id="F1" class="ltx_figure"><img src="/a.png"><figcaption class="ltx_caption">Figure 1: Where <span class="ltx_text ltx_font_italic">M. milvus</span> flew.</figcaption></figure>`);
    expect(b).toContain("$$\np=kv^2 \\tag{4}\n$$");
    expect(b).toContain("a & =b \\\\\n & =c\n\\end{aligned} \\tag{5}\n$$");
    expect(b).toContain("$$\n\\begin{align*}\nd & =e \\tag{6} \\\\\nf & =g \\tag{7}\n\\end{align*}\n$$");
    for (const m of b.matchAll(/\$\$\n([\s\S]+?)\n\$\$/g)) expect(() => katex.renderToString(m[1]!, { displayMode: true, throwOnError: true })).not.toThrow();
    expect(b).toMatch(/By \(\[?4\]?.*\) and Figure \[1\]\(#[^)]+\), \*Milvus milvus\* climbs\. A \*thermal\* rises\./);
    expect(b).toContain("Where *M. milvus* flew.");
  });

  test("a PubMed Central figure's and table's title keeps its italics", async () => {
    const b = (await htmlToDoc(`<title>Pikas</title><meta name="citation_title" content="Pikas"><article><h1>Pikas</h1>${HAND}<figure class="fig" id="f1"><h3 class="obj_head">Figure 1. Where <em>Ochotona curzoniae</em> digs.</h3><img class="graphic" src="/f1.jpg"><figcaption><p>Ten plots.</p></figcaption></figure><section class="tw" id="t1"><h3 class="obj_head">Table 1. Burrows of <em>O. curzoniae</em>.</h3><table><tr><th>Plot</th><th>Burrows</th></tr><tr><td>A</td><td>12</td></tr></table></section>${HAND}</article>`, "https://pmc.ncbi.nlm.nih.gov/articles/PMC1/")).markdown;
    expect(b).toContain("Figure 1. Where *Ochotona curzoniae* digs. Ten plots.");
    expect(b).toContain("Table 1. Burrows of *O. curzoniae*.");
  });

  test("a LibreTexts page numbers its equations as it shows them, names them in its text, and has its author, without its Page ID", async () => {
    const page = `<title>6.2: Pull - Kites LibreTexts</title><meta name="author" content="Libretexts"><script>MathJax = { tex: { tags: "all", tagformat: { number: (n) => front + n } } }</script>
      <article><h1>6.2: Pull</h1><div class="mt-author-container"><div class="mt-author-information"><a href="/ines">Ines Obuya</a></div></div><div id="pageNumberHolder">Page ID 4520</div>${HAND}
      <p>Equation \\ref{later} follows from Equation \\ref{pull}.</p><p>\\[p=kv^2\\label{pull}\\]</p><p>\\[\\begin{align} a&=b \\nonumber \\\\ c&=d \\label{later} \\end{align}\\]</p><p>So \\eqref{later} holds in Figure \\(\\PageIndex{1}\\), not \\ref{gone}.</p>${HAND}</article>`;
    const d = await htmlToDoc(page, "https://phys.libretexts.org/kites/6.2");
    expect(d.author).toBe("Ines Obuya");
    expect(d.markdown).not.toContain("Page ID");
    expect(d.markdown).toContain("Equation 6.2.2 follows from Equation 6.2.1.");
    expect(d.markdown).toContain("$$\np=kv^2 \\tag{6.2.1}\n$$");
    expect(d.markdown).toMatch(/a&=b\s*\\\\\s*c&=d \\tag\{6\.2\.2\}\s*\\end\{align\*\}/);
    expect(d.markdown).toMatch(/So \(6\.2\.2\) holds in Figure .*6\.2\.1.*, not \\+ref/);
    // Its own number, with a macro in it, is its only one; and a line break inside braces ends no line.
    const own = (await htmlToDoc(page.replace("\\[p=kv^2\\label{pull}\\]", "\\[p=kv^2 \\tag{\\PageIndex{1}}\\label{pull}\\]").replace("a&=b", "a&=\\sum_{\\substack{i \\\\ k}} b"), "https://phys.libretexts.org/kites/6.2")).markdown;
    expect(own.match(/\\tag/g)).toHaveLength(2);
    expect(own).toContain("Equation 6.2.1 follows from Equation 6.2.1.");
    // TeX lets a space stand before the number.
    const spaced = (await htmlToDoc(page.replace("\\[p=kv^2\\label{pull}\\]", "\\[p=kv^2 \\tag {3}\\label{pull}\\]"), "https://phys.libretexts.org/kites/6.2")).markdown;
    expect(spaced.match(/\\tag/g)).toHaveLength(2);
    expect(spaced).toContain("follows from Equation 3.");
    // A page whose MathJax numbers nothing keeps its equations as they are.
    expect((await htmlToDoc(page.replace('tags: "all"', 'tags: "none"'), "https://phys.libretexts.org/kites/6.2")).markdown).not.toContain("\\tag");
  });

  test("a formula keeps the spaces its page set between two names, and a letter lowered under a letter is an index", async () => {
    const math = (inner: string) => `<math><semantics><mrow>${inner}</mrow></semantics></math>`;
    const gap = '<mspace width="0.2em"></mspace>';
    const b = await kites(`<p>At ${math(`<msup><mn>10</mn><mn>4</mn></msup>${gap}<mtext>K</mtext>`)} the area is ${math(`<msup><mi>w</mi><mn>2</mn></msup>${gap}<mo>×</mo>${gap}<mi>h</mi>`)}, and R<sub>A</sub> = R<sub>B</sub>.</p>`);
    expect(b).toContain("$$10^{4} \\, \\text{K}$$");
    expect(b).toContain("$$w^{2} \\times h$$");
    expect(b).toContain("$$R_{\\text{A}}$$ = $$R_{\\text{B}}$$");
  });

  test("an OpenStax footnote's mark leads to its note", async () => {
    const at = "https://openstax.org/books/kites/pages/5-2";
    const b = (await htmlToDoc(`<title>Kites</title><article><h1>Kites</h1>${HAND}<p>It flew for months.<a href="${at}#fs-1" id="footnote-ref1" role="doc-noteref"><sup>1</sup></a> Then it fell.</p>${HAND}<section><h3>Footnotes</h3><ul><li id="fs-1"><a href="${at}#footnote-ref1" role="doc-backlink">1</a> Measured from the ground.</li></ul></section></article>`, at)).markdown;
    expect(b).toContain("for months.[^1] Then it fell.");
    expect(b).toMatch(/^\[\^1\]: Measured from the ground\.$/m);
    // Bullets after a numbered list of notes keep the way back that says which each is.
    const mixed = await kites(`<p>It flew.<a href="#n9" id="r9"><sup>9</sup></a></p>${HAND}<ol><li id="n9">Note 9. <a href="#r9">↩</a></li></ol>${HAND}<p>It fell.<a href="#fs-2" id="ref2"><sup>2</sup></a></p><ul><li id="fs-2"><a href="#ref2">2</a> Note 2 on the wind.</li></ul>${HAND}`);
    expect(mixed).toMatch(/2.{0,20} Note 2 on the wind/);
    // Two lists of them, one for each part, are both the page's notes (Codex's review).
    const part = (n: number) => `<p>It flew for days.<a href="#fs-${n}" id="ref${n}"><sup>${n}</sup></a> Then it fell.</p>${HAND}<ul><li id="fs-${n}"><a href="#ref${n}">${n}</a> Note ${n} on the wind.</li></ul>`;
    const two = await kites(part(1) + part(2));
    for (const n of [1, 2]) {
      expect(two).toContain(`for days.[^${n}] Then it fell.`);
      expect(two).toMatch(new RegExp(`^\\[\\^${n}\\]: Note ${n} on the wind\\.$`, "m"));
    }
    // A page's contents, whose headings lead back to it, are no notes.
    const contents = await kites(`<ul><li id="c1"><a href="#s1">Lift of a kite</a></li></ul>${HAND}<h3 id="s1"><a href="#c1">1. Lift</a></h3>${HAND}`);
    expect(contents).toMatch(/^### 1\\?\. Lift/m);
  });

  test("a pull quote the text says too stands once, and one it doesn't say stays", async () => {
    const b = await kites(`<p>The wind is a teacher, and it never repeats itself.</p><div class="article_pullquote__x1"><p>‘The wind is a teacher’</p></div>${HAND}<blockquote class="pullquote"><p>A line of its own.</p></blockquote>`);
    expect(b.match(/The wind is a teacher/g)).toHaveLength(1);
    expect(b).toContain("A line of its own.");
    // One with a picture in it, or whose words stand again only in the page's foot, stays (Codex's review).
    const kept = await kites(`<p>The gull is a clerk, and it never rests.</p><div class="pullquote"><img src="https://kites.example/gull.jpg" alt="A gull" width="900" height="600"><p>The gull is a clerk</p></div>${HAND}<blockquote class="pullquote"><p>Let the line run.</p></blockquote>${HAND}<footer><p>Let the line run.</p></footer>`);
    expect(kept).toContain("gull.jpg");
    expect(kept).toContain("Let the line run.");
    const near = await kites(`<p>Lift fell by 5% in the gust.</p><blockquote class="pullquote"><p>−5%</p></blockquote>${HAND}<div class="pullquote"><p>See it fly.</p><iframe src="https://www.youtube.com/embed/4szRHy_CT7s"></iframe></div><p>See it fly.</p>${HAND}`);
    expect(near).toContain("−5%");
    const unseen = await kites(`<p>The keel holds. <span hidden>The tail is only a memory of the string.</span></p><blockquote class="pullquote"><p>The tail is only a memory of the string.</p></blockquote>${HAND}<p>It rose 10.5% higher.</p><blockquote class="pullquote"><p>5%</p></blockquote>${HAND}`);
    expect(unseen).toMatch(/^> The tail is only a memory/m);
    expect(unseen).toMatch(/^> 5%/m);
    for (const style of ["display:  none", "visibility:hidden"]) expect(await kites(`<p>The keel holds. <span style="${style}">The tail is only a memory of the string.</span></p><blockquote class="pullquote"><p>The tail is only a memory of the string.</p></blockquote>${HAND}`)).toMatch(/^> The tail is only a memory/m);
    expect(await kites(`<p>They cried: Up — up — away!</p><blockquote class="pullquote"><p>Up — up — away!</p></blockquote>${HAND}`)).toMatch(/^> Up — up/m);
    expect(near).toContain("4szRHy_CT7s");
  });

  test("a Substack post's cards of its earlier parts are links to them", async () => {
    const card = (n: number) => `<div data-component-name="DigestPostEmbed" class="digestPostEmbed-x"><a href="https://kites.substack.com/p/part-${n}"><div><img src="/c.png"></div></a><div><a href="https://kites.substack.com/p/part-${n}"><h4>Kites, part ${n}</h4></a><div>Ines Obuya</div></div><a href="https://kites.substack.com/p/part-${n}">Read full story</a></div>`;
    const b = await kites(`<p>Here are the previous parts:</p>${card(1)}${card(2)}`);
    expect(b).toContain("Here are the previous parts:\n\n[Kites, part 1](https://kites.substack.com/p/part-1)\n\n[Kites, part 2](https://kites.substack.com/p/part-2)");
  });

  // A second AI's review of the month's web fixes (2026-12-26).
  test("dollars and a long run of spaces are read at once, and a formula with spaces inside its dollars is one", async () => {
    const page = (text: string) => `<title>Kites</title><script src="https://cdn.example.com/mathjax@3/es5/tex-chtml.js"></script><script>MathJax = { tex: { inlineMath: [['$', '$']], processEscapes: true } }</script><article><h1>Kites</h1>${HAND}<p>${text}</p>${HAND}</article>`;
    const from = performance.now();
    await htmlToDoc(page(`It costs $${" ".repeat(3000)}`), "https://a.com/kites");
    expect(performance.now() - from).toBeLessThan(700);
    expect((await htmlToDoc(page("The pull $ x^2 $is $ y $, for \\$5."), "https://a.com/kites")).markdown).toContain("The pull $$x^2$$ is $$y$$, for $5.");
  });

  test("a link to a heading lands by the name set before it, by its words, and where the page's menu has the same heading", async () => {
    const b = await kites(`<p>See <a href="#res">the results</a>, <a href="#What-We-Saw">what we saw</a>, <a href="#setup">the setup</a> and <a href="#gone">the rest</a>.</p><h2>Setup</h2>${HAND}<a name="res"></a><h2>Results of the day</h2>${HAND}<h2>What we saw</h2>`);
    expect(b).toContain("See [the results](#results-of-the-day), [what we saw](#what-we-saw), [the setup](#setup) and the rest.");
    const menu = await htmlToDoc(`<title>Kites</title><div class="sidebar"><h3>Setup</h3><ul><li><a href="/a">A</a></li></ul></div><article><h1>Kites</h1><p>See <a href="#setup">the setup</a>.</p>${HAND}<h2 id="setup">Setup</h2>${HAND}</article>`, "https://a.com/kites");
    expect(menu.markdown).toContain("See [the setup](#setup).");
    // A form's field has a name too, and an id wins over any name.
    const field = await kites(`<p>See <a href="#results">it</a> and <a href="#then">that</a>.</p><h2 id="results">Results</h2>${HAND}<h2 id="then">Then</h2><p><input id="other" name="results">${HAND.slice(3)}<a name="results"></a><h2>Last</h2>`);
    expect(field).toContain("See [it](#results) and [that](#then).");
  });

  test("the pieces of a tall brace a page sets in the Symbol font are its own, not the reader's marks", async () => {
    expect(await kites("<p>The share is \uf8f11.5 for a \uf8f2 delta \uf8f3 here, or 2 for a sled.</p><h2>Then</h2>")).toContain("The share is \uf8f11.5 for a \uf8f2 delta \uf8f3 here, or 2 for a sled.");
  });

  test("a reference that opens on its year is not that year's in a row of empty ones", async () => {
    const b = await kites('<p>As in <a href="#r1">1</a>.</p><ol class="references"><li id="r1">Ann. Book.</li><li id="r2"><b>1998.</b> Bob. Paper.</li></ol>');
    expect(b).toContain("[^1]: Ann. Book.\n\n[^2]: **1998.** Bob. Paper.");
    expect(b).not.toContain("Not in the page\u2019s list.");
    // No entry is left out, whatever the labels say, and one the text names by its number keeps it.
    const list = async (said: string, ...entries: string[]) => (await kites(`<p>As in ${said.replace(/(\d+)>(\d+)/g, '<a href="#c$2">$1</a>')}.</p><ul class="ref-list">${entries.map((e, i) => `<li id="c${i + 1}">${e}</li>`).join("")}</ul>`)).match(/As in .*|^\[\^.*/gm);
    expect(await list("1>1 and 4>3", "Ann. Book.", "<b>3.</b> Bob. Paper.", "<b>4.</b> Carl. Study.")).toEqual(["As in [^1] and [^4].", "[^1]: Ann. Book.", "[^2]: Not in the page\u2019s list.", "[^3]: Bob. Paper.", "[^4]: Carl. Study."]);
    expect(await list("1>1 and 3>3", "<b>1.</b> Ann.", "<b>1998.</b> Bob.", "<b>3.</b> Carl.", "<b>2.</b> Dan.")).toEqual(["As in [^1] and [^3].", "[^1]: Ann.", "[^2]: **1998.** Bob.", "[^3]: Carl.", "[^4]: **2.** Dan."]);
    // The text's numbers are not the list's: each still leads to its entry, by its place.
    expect(await list("1>1 and 9>3", "Ann.", "Bob <b>2.</b> 14.", "Carl.")).toEqual(["As in [^1] and [^3].", "[^1]: Ann.", "[^2]: Bob **2.** 14.", "[^3]: Carl."]);
    // A supplement's list goes on from the paper's.
    const from = '<p>As in <a href="#s1">11</a> and <a href="#s3">13</a>.</p><ol class="references" start="11"><li id="s1">Ann.</li><li id="s2">Bob.</li><li id="s3">Carl.</li></ol>';
    for (const html of [from, from.replace(' start="11"', "").replace(/(?<=<li id="s(\d)">)/g, "<b>1$1.</b> ")]) expect((await kites(html)).match(/As in .*|^\[\^.*/gm)).toEqual(["As in [^11] and [^13].", "[^11]: Ann.", "[^12]: Bob.", "[^13]: Carl."]);
  });

  test("a formula in a heading stays in its line, whatever class its MathML has", async () => {
    const { td } = await import("../src/ingest/markdown.ts");
    const x = (more: string) => `<math ${more}><mi>x</mi></math>`;
    expect(td.turndown(`<h2>On ${x('class="math-display" display="inline"')} alone</h2>`)).toBe("## On $$x$$ alone");
    expect(td.turndown(`<p>So</p>${x('display="block"')}<span class="math math-display" data-latex="y">y</span>`)).toBe("So\n\n$$\nx\n$$\n\n$$\ny\n$$");
  });

  test("an appendix's sections keep their names on a page whose headings are two links (an RFC)", async () => {
    const b = await kites('<h2 id="b"><a href="#b" class="section-number selfRef">Appendix B. </a><a href="#n" class="section-name selfRef">Changes</a></h2><h3 id="b1"><a href="#b1" class="section-number selfRef">B.1. </a><a href="#n1" class="section-name selfRef">From the first kite</a></h3><p>None.</p>');
    expect(b).toContain("## Appendix B. Changes\n");
    expect(b).toContain("### B.1. From the first kite\n");
  });

  // RFC 9110 lost seven: the extractor took "Comments", "Metadata", "Privacy" and "UNAVailable" for a site's boxes.
  test("a short section numbered in parts stays, whatever words its name and id have, and a link to it lands", async () => {
    const section = (id: string, n: string, name: string) => `<div id="${id}"><section id="section-${n}"><h3><a href="#section-${n}">${n}. </a><a href="#${id}">${name}</a></h3><p>A header field on kite ${n}.<a href="#p">¶</a></p></section></div>`;
    const b = await kites(`${section("comments", "5.6", "Comments")}${section("representation.metadata", "8.2", "Representation Metadata")}${section("status.503", "15.6", "503 Service Unavailable")}<p>See <a href="#comments">there</a>.</p><div id="comments-2"><h3>5 Comments</h3><p>Nice kite, a header field on it.</p></div>`);
    for (const kept of ["### 5.6. Comments\n\nA header field on kite 5.6.", "### 8.2. Representation Metadata\n\nA header field on kite 8.2.", "### 15.6. 503 Service Unavailable\n\nA header field on kite 15.6.", "See [there](#5-6-comments)."]) expect(b).toContain(kept);
    expect(b).not.toContain("Nice kite");
  });

  test("a hidden part of a line stays hidden", async () => {
    expect(await kites("<p>The kite<span hidden> (spoiler: it lands)</span> flies<span class=\"\"> on</span>.</p>")).toContain("The kite flies on.");
  });

  test("a figure's picture that links to its larger copy is a picture, and a dollar sign in an address stays one", async () => {
    const at = (n: string) => `https://cdn.example.com/fetch/$s_!${n}!,f_auto/kite.png`;
    const b = await kites(`<figure><a href="${at("big")}"><div><picture><img src="${at("small")}" alt=""></picture></div></a><figcaption>A delta.</figcaption></figure><p><a href="${at("two")}"><img src="${at("one")}" width=600 height=400></a></p>`);
    expect(b).toContain(`\n\n![](${at("small")})\n\nA delta.`);
    expect(b).toContain(`[![](${at("one")})](${at("two")})`);
  });

  test("a short fold-out answer stays, whatever words it has, and a link to it lands", async () => {
    const b = await kites(`<h2>Questions</h2><details><summary>Can I share one?</summary>Yes.</details><details id="q2"><summary>Is there a <b>menu</b>?</summary>No, <em>never</em>.<ul><li>Bring tea</li></ul>And a cup.</details><p>As <a href="#q2">said</a>.</p>`);
    expect(b).toContain("## Questions\n\nCan I share one?\n\nYes.\n\nIs there a **menu**?\n\nNo, *never*.\n\n- Bring tea\n\nAnd a cup.\n\nAs [said](#is-there-a-menu).");
  });

  test("a link around blocks that the reader cuts in pieces leaves no brackets behind", async () => {
    const b = await kites(`<a href="https://b.com/x"><p>One <a href="https://b.com/y">two</a> three</p></a><p>See <a href="https://b.com/z"><div>Reels</div></a> and so on.</p><p>Then <a href="https://b.com/w">slow <div>lines</div></a> too.</p>`);
    expect(b).toContain("[One](https://b.com/x) [two](https://b.com/y) three");
    expect(b).toContain("[Reels](https://b.com/z)");
    expect(b).toContain("[slow](https://b.com/w)");
    expect(b).not.toMatch(/^\s*\[+$|^\s*\]\(|\[\]\(|\)\]\(|\[\[/m);
  });

  test("bold lines are headings only outside code, a number keeps its point, and a formula's description is not its TeX", async () => {
    const b = await kites(`<p><b>Launching it</b></p>${HAND}<p><b>Landing it with <code>reel()</code></b></p>${HAND}<pre><code>a\n\n**not a heading**\n\nb</code></pre><p>It pulls 3<span> .15</span> kg, or .5 kg.</p><table><tr><th>Area</th><th>In words</th></tr><tr><td><math alttext="x squared"><msup><mi>x</mi><mn>2</mn></msup></math></td><td>a square</td></tr></table>`);
    expect(b).toContain("## Landing it with `reel()`\n");
    expect(b).toContain("\n\n**not a heading**\n\n");
    expect(b).toContain("It pulls 3.15 kg, or .5 kg.");
    expect(b).toContain("| $$x^{2}$$ | a square |");
  });

  test("a table's links to places in the same source stay links (a book's own contents)", async () => {
    const { LINK_TO, td } = await import("../src/ingest/markdown.ts");
    const { document } = parseHTML(`<html><body><table><tr><td><a ${LINK_TO}="ii-monotony">II. The Sin of Monotony</a></td><td>10</td></tr></table></body></html>`);
    expect(td.turndown(document.body as unknown as HTMLElement)).toContain("| [II. The Sin of Monotony](#ii-monotony) | 10 |");
  });

  test("a link to one reference of a list, or to a box, lands on it, not on the heading over them", async () => {
    const b = await kites(`<h2>Knots</h2>${HAND}<p>Two knots hold (<a href="#ref-2">Lind 2002</a>; <a href="#box">MECIR Box 2.b</a>).</p><p><a id="box"></a>MECIR Box 2.b What a knot must do</p>${HAND}<h2>References</h2><p id="ref-1">Ames A. Bends. 1996.</p><p id="ref-2">Lind B, Ode T. Hitches in wind. 2002.</p>`);
    expect(b).toContain("([Lind 2002](#lind-b-ode-t-hitches-in-wind-2002); [MECIR Box 2.b](#mecir-box-2-b-what-a-knot-must-do))");
    // A picture's link is no link to the words after it, nor "Example:" one to a later heading of that word.
    const c = await kites(`<h2>Knots</h2>${HAND}<p>See <a href="#p1">the bend</a> and <a href="#e1">how</a>.</p><p id="p1"><img src="/bend.png" width="600" height="400" alt="A bend"></p>${HAND}<p id="e1">Example:</p>${HAND}<h2>Example</h2>${HAND}`);
    expect(c).toContain("See [the bend](#knots) and [how](#knots).");
    const d = await kites(`<h2>Knots</h2>${HAND}<p>See <a href="#p1">the bend</a>.</p>${HAND}<figure><img id="p1" src="/bend.png" width="600" height="400" alt="A bend"><figcaption>One bend in the rope</figcaption></figure>${HAND}`);
    expect(d).toContain("See [the bend](#one-bend-in-the-rope).");
  });

  test("a lettered list keeps its letters, and a picture's label for screen readers is no line of text", async () => {
    const b = await kites(`<p>Two cases follow:</p><ol type="A"><li>Calm air</li><li><p>A gust</p></li></ol><ol type="i" start="4"><li>Reel in</li></ol><p>Then more:</p><ol type="i" start="20"><li>Coil</li><li>Stow</li></ol><p>And last:</p><ol type="A" start="26"><li>Dry</li><li>Fold</li></ol><div><div class="visually-hidden">Image</div><img src="/kite.png" width="600" height="400" alt="A kite"></div><table><tr><th>Knot</th><th>Holds</th></tr><tr><td>Bowline</td><td><i class="tick"></i><span class="visually-hidden">Yes</span></td></tr></table>`);
    expect(b).toContain("- A. Calm air\n- B. A gust\n");
    expect(b).toContain("- iv. Reel in");
    expect(b).toContain("- xx. Coil\n- xxi. Stow\n");
    expect(b).toContain("- Z. Dry\n- AA. Fold\n");
    expect(b).not.toContain("Image");
    expect(b).toContain("| Bowline | Yes |");
  });

  test("a printed table in code keeps the spaces before its first line", async () => {
    expect(await kites(`<pre class="output"><code>      wind  pull\nMon      3     2\n</code></pre>`)).toContain("```\n      wind  pull\nMon      3     2\n```");
    // An example set in with the page's own source has nothing of its own there: Python would refuse it.
    expect(await kites(`<pre><code class="language-python">\n    def run():\n        return 1\n    print(run())\n</code></pre>`)).toContain("```python\ndef run():\n    return 1\nprint(run())\n```");
  });

  test("a lesson's answer under a button that shows it says it is the solution, apart from the question's list", async () => {
    const b = await kites(`<ol><li>Which knot holds?</li></ol><div><button aria-controls="s1"><h4>Show me the solution</h4></button><div id="s1"><ol><li>A bowline does.</li></ol></div></div>`);
    expect(b).toContain("1. Which knot holds?\n\nSolution\n\n1. A bowline does.");
  });

  test("a chapter whose authors stand under its title alone takes them, and its date, from its own line on how to cite it", async () => {
    const page = (cite: string) => htmlToDoc(`<title>Kites</title><article><h1>Kites</h1><p>Ada B Lind, Tom Ode, Maya Reed; on behalf of the Kite Group</p>${HAND}<p>${cite}</p>${HAND}</article>`, "https://a.com/kites");
    expect(await page("Cite this chapter as: Lind AB, Ode T, Reed M. Kites (last updated November 2026). In: Handbook of Air.")).toMatchObject({ author: "Ada B Lind et al.", published: "2026-11" });
    expect((await page("Cite this chapter with care.")).author).toBeUndefined();
  });

  test("a text full of escaped brackets is read at once", async () => {
    const { lineLinks, placeLinks } = await import("../src/ingest/markdown.ts");
    const from = performance.now();
    placeLinks(`${"\\[a".repeat(30_000)} [b](#c)`, () => undefined);
    lineLinks(`${"\\[a\\] ".repeat(16_000)} ORELINE0ORELINE\n\n[b](#ORELINE0ORELINE)`, () => undefined);
    expect(performance.now() - from).toBeLessThan(1000);
  });

  // The month rehearsal's three learners (2026-12-26). Written for Ore, in each site's markup.
  test("an MIT course page is its description and picture, not its menus and footer, and a lecture's slides page brings in the slides", async () => {
    const info = `<div class="course-info"><h2>Course Info</h2><h3 class="course-info-section-label">Instructors</h3><ul><li><a class="course-info-instructor" href="/search/?q=Prof.+Ines+Obuya">Prof. Ines Obuya</a></li></ul><h3>Topics</h3><ul><li><a href="/search/?t=Kites">Kites</a></li></ul></div>`;
    const shell = (main: string) => `<html><head><title>Kites and Wind | Mechanics | MIT OpenCourseWare</title></head><body><div class="overflow-auto"><span class="course-header"><div id="mobile-course-nav"><h3>Browse Course Material</h3></div><div id="course-info-drawer">${info}${info}</div><div id="course-banner"><h1>Kites and Wind</h1></div></span><div id="course-main-content">${main}</div><div class="footer"><a href="https://www.facebook.com/MITOCW"><img src="/fb.png" alt="facebook"></a><p>Freely sharing knowledge with learners and educators around the world.</p></div></div></body></html>`;
    const about = "2.004 follows a kite from the first tug to the landing. It aims to show what the line, the tail and the wind each do. ".repeat(3);
    const home = shell(`<section class="course-detail-section"><div id="course-description"><h4>Course Description</h4><div id="collapsed-description">${about.slice(0, 200)}…<button>Show more</button></div><div id="expanded-description" class="d-none">${about}</div></div></section><section>${info}</section><section><h3 class="course-info-section-label">Learning Resource Types</h3><p>Lecture Notes</p></section><div class="course-image-section-container"><div><img src="/courses/kites/kite.jpg" alt="A kite."></div><div><span>A delta over the river.</span></div><hr><a class="download-course-link-button" href="/courses/kites/download">Download Course</a></div>`);
    const doc = await htmlToDoc(home, "https://ocw.mit.edu/courses/2-004-kites-fall-2030/");
    expect(doc).toMatchObject({ title: "Kites and Wind", author: "Prof. Ines Obuya" });
    expect(doc.markdown).toBe(`#### Course Description\n\n${about.trim()}\n\n![A kite.](https://ocw.mit.edu/courses/kites/kite.jpg)\n\nA delta over the river.\n`);
    const link = "https://ocw.mit.edu/courses/2-004-kites-fall-2030/resources/lec1/";
    const slides = shell(`<div id="main-course-section"><h2>Lecture 1</h2><div class="resource-page-container"><p>This file contains the information regarding the lecture 1.</p><a class="download-file" href="/courses/kites/lec1.pdf">Download File</a><div class="pdf-viewer"><div id="pdf-wrapper"></div></div></div></div>`);
    serve({ [link]: { body: slides, type: HTML }, "https://ocw.mit.edu/courses/kites/lec1.pdf": { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    expect((await addSource(await tempLibrary(), link)).meta).toMatchObject({ type: "pdf", url: link });
  });

  test("a chapter on NCBI Bookshelf has its date, opens on its text, and shows its figures at reading size", async () => {
    const words = "<p>" + "Iron carries the oxygen in the blood, and a body short of it tires early in the day. ".repeat(4) + "</p>";
    const page = `<html><head><title>Iron and Tiredness - StatPearls - NCBI Bookshelf</title><meta name="ncbi_app" content="bookshelf"><meta name="citation_title" content="Iron and Tiredness"><meta name="citation_date" content="2026/02/15"><meta name="citation_author" content="Ada Marsh"></head><body><div class="main-content"><h1>Iron and Tiredness</h1><div class="body-content" itemprop="text">${`<div><h2>Introduction</h2>${words}</div><div><h2>Causes</h2>${words}</div>`.repeat(3)}
      <div class="floats-group"><div class="iconblock fig"><a href="/books/NBK1/figure/a.f1/?report=objectonly" class="img_link figpopup"><img class="small-thumb" src="/books/NBK1/bin/nail.gif" src-large="/books/NBK1/bin/nail.jpg" alt="Figure 1. A spoon-shaped nail."></a><div class="icnblk_cntnt"><h4><a href="/books/NBK1/figure/a.f1/">Figure 1</a></h4><p>A spoon-shaped nail. The nail curves up.</p></div></div></div></div>
      <div class="post-content"><div><a href="/books/about/copyright/">Copyright</a> © 2026, StatPearls Publishing LLC.<p>This book is distributed under the terms of the Creative Commons license, which permits others to distribute the work, provided that the article is not altered or used commercially.</p></div><div><span>Bookshelf ID: NBK1</span><span>PMID: 1</span></div></div></div></body></html>`;
    const doc = await htmlToDoc(page, "https://www.ncbi.nlm.nih.gov/books/NBK1/");
    expect(doc).toMatchObject({ title: "Iron and Tiredness", author: "Ada Marsh", published: "2026-02-15" });
    expect(doc.markdown).toStartWith("## Introduction\n");
    expect(doc.markdown).not.toMatch(/Copyright|Bookshelf ID/);
    expect(doc.markdown).toContain("\n\n![Figure 1. A spoon-shaped nail.](https://www.ncbi.nlm.nih.gov/books/NBK1/bin/nail.jpg)\n\n");
  });

  test("an Our World in Data page keeps its text without the newsletter boxes, the site's other charts and its logo, and its endnotes stand under their heading", async () => {
    const words = "<p>" + "Half of all young children lack at least one vitamin, and most of them show no sign of it. ".repeat(4) + "</p>";
    const page = `<html><head><title>Hidden Hunger - Our World in Data</title></head><body><article class="centered-article-container"><h1>Hidden Hunger</h1>${words}<p>It is often missed.<a class="ref" href="#note-1"><sup>1</sup></a> Iron is one,<a class="ref" href="#note-2"><sup>2</sup></a> zinc another.<a class="ref" href="#note-3"><sup>3</sup></a></p><div class="topic-newsletter-card"><h3>Interested in this topic?</h3><p>Subscribe to get email updates on Food.</p></div><h2>Who lacks what</h2>${words}<div class="article-block__subscribe-banner--center"><h5>Get our latest work by email</h5><p>Follow topics to hear when we publish new work on them.</p></div><h2>What helps</h2>${words}
      <section class="article-block__all-charts"><h1><span>All charts on hunger</span><span>(19 charts)</span></h1><ul><li><a href="/grapher/stunted"><span>Children who are stunted</span><span>United Nations</span></a><img src="/grapher/stunted.png"></li></ul></section>
      <section class="footnote-container"><div><h3 id="article-endnotes">Endnotes</h3><ol class="footnote-list">${[1, 2, 3].map((n) => `<li id="note-${n}" class="footnote-list__footnote"><p>Marsh A. (202${n}). Hidden hunger among children and women around the world, from the surveys that measured it in the blood, each open to anyone who asks its authors for it. The Kite Press.</p></li>`).join("")}</ol></div></section><section id="article-citation"><div><h3>Cite this work</h3><p>Our charts rely on work from many people. Please cite the sources they name too.</p><pre><code>Marsh (2022) - Hidden Hunger</code></pre></div></section><section id="article-licence"><img src="/owid-logo.svg" alt="Our World in Data logo" width="104" height="57"><h3>Reuse this work freely</h3><p>All of it is open access, so long as its authors are named.</p></section></article></body></html>`;
    const b = (await htmlToDoc(page, "https://ourworldindata.org/hidden-hunger")).markdown;
    expect(b).not.toMatch(/Subscribe|latest work|All charts|stunted|logo/);
    expect(b.match(/^#+ .*/gm)).toEqual(["## Who lacks what", "## What helps", "### Cite this work", "### Reuse this work freely", "### Endnotes"]);
    expect(b).toContain("### Endnotes\n\n[^1]: Marsh A.");
  });

  test("a post on a site built with Elementor ends where the post does, without the theme's logo, share box and pop-ups", async () => {
    // mannerofspeaking.org: the site's thirteen testimonials, in a hidden pop-up, came in longer than the post.
    const widget = (kind: string, html: string) => `<div class="elementor-element elementor-widget elementor-widget-${kind}"><div class="elementor-widget-container">${html}</div></div>`;
    const words = "<p>Steep roads have a ramp of loose gravel where a truck with no brakes can stop, and a talk wants one too, says its speaker.</p>";
    const praise = "<p>She spoke to eighty of our people about the ramp, and every one of them went home wanting to speak better than before.</p>";
    const b = (await htmlToDoc(`<html><head><title>Build a ramp</title></head><body><div data-elementor-type="header" class="elementor">${widget("image", '<a href="/"><img src="/logo.png" alt="The site\'s logo"></a>')}</div>
      <div data-elementor-type="single-post" class="elementor post-1 post type-post hentry"><section class="elementor-section">${widget("theme-post-featured-image", '<img src="/ramp.jpg" alt="A ramp">')}${widget("theme-post-content", `${words.repeat(4)}<h2>Plan it</h2>${words.repeat(3)}`)}${widget("heading", "<h4>Like this article?</h4>")}</section></div>
      <div data-elementor-type="popup" class="elementor"><section class="elementor-section">${widget("heading", "<h2>Testimonials</h2>")}${widget("testimonial", praise.repeat(4)).repeat(13)}</section></div></body></html>`, "https://talks.example/ramp")).markdown;
    expect(b.match(/^#+ .*/gm)).toEqual(["## Plan it"]);
    expect(b).not.toMatch(/logo|eighty/);
    expect(b).toContain("![A ramp]");
    expect(b.match(/loose gravel/g)).toHaveLength(7);
  });

  test("bold that runs out of italics into the words after them leaves no stars in the text", async () => {
    // Wikipedia's "CI = (−zσ, zσ)", its marks set wrong on the page itself.
    const b = await kites("<p>The span is (−<i>z'<b>σ</b></i><b>, <i>z'</i></b><i>σ</i>), as <i>a <b>bold</b></i> one and <i>b</i> <b>c</b> are.</p>");
    expect(b).toContain("(−*z'σ*, *z'σ*), as *a **bold*** one and *b* **c** are.");
  });

  test("a Wikipedia article is dated by its last edit, not its first version", async () => {
    const page = (generator: string) => `<html><head><title>Kiln</title><meta name="generator" content="${generator}"><script type="application/ld+json">{"@type":"Article","datePublished":"2001-08-09T02:05:34Z","dateModified":"2026-10-06T12:38:10Z"}</script></head><body><article>${"<p>A kiln is an oven that fires clay until it hardens, and it holds its heat for hours.</p>".repeat(8)}</article></body></html>`;
    const date = async (generator: string) => (await htmlToDoc(page(generator), "https://en.wikipedia.org/wiki/Kiln")).published?.slice(0, 10);
    expect([await date("MediaWiki 1.45.0"), await date("WordPress 6.8")]).toEqual(["2026-10-06", "2001-08-09"]);
  });

  test("a method's name on a docs page (Sphinx) is bold code, apart from what it does", async () => {
    const b = await kites(`<h2>Lists</h2><dl class="py method"><dt class="sig sig-object py" id="list.pop"><span class="sig-prename descclassname"><span class="pre">list.</span></span><span class="sig-name descname"><span class="pre">pop</span></span><span class="sig-paren">(</span><em class="sig-param"><span class="n"><span class="pre">index</span></span><span class="o"><span class="pre">=</span></span><span class="default_value"><span class="pre">-1</span></span></em><span class="sig-paren">)</span><a class="headerlink" href="#list.pop" title="Link to this definition">¶</a></dt><dd><p>Remove the item.</p></dd></dl><p>See <a href="#list.pop">pop</a>.</p>`);
    expect(b).toContain("## Lists\n\n**`list.pop`**(*index=-1*)\n\nRemove the item.\n");
  });

  // A TED playlist's page read "[", "The gift and power of emotional courage", "](https://…)", a paragraph each.
  test("a link around whole blocks (a card, a list row) is a link on each one's words, never split over paragraphs", async () => {
    const b = (await htmlToDoc(web("linked-cards.html"), "https://pots.example.org/next")).markdown;
    expect(b).toContain("\n\n[Slow hands make round pots](https://pots.example.org/talks/slow-hands)\n\n");
    expect(b).toMatch(/^- \[14:10\]\(https:\/\/pots\.example\.org\/talks\/kiln\)\s+\[What a kiln does overnight\]\(https:\/\/pots\.example\.org\/talks\/kiln\)$/m);
    expect(b).toContain("[Glaze is *melted* glass](https://pots.example.org/talks/glaze)");
    expect(b).toContain("[Drying without cracks](https://clay.example.com/drying)");
    expect(b).toContain("### [Five tools](https://clay.example.com/tools)\n\nA wire, a rib, a needle, a sponge and a stick.");
    expect(b).not.toMatch(/^\s*(?:- )?\[$|^\s*\]\(/m);
    // An address with brackets in it (Wikipedia's "Kiln (disambiguation)") is whole.
    const card = `<article>${"<p>Clay shrinks as it dries, and shrinks again in the fire.</p>".repeat(8)}<a href="https://clay.example.com/Kiln_(oven)"><p>Kilns</p><p>Every shape.</p></a></article>`;
    expect((await htmlToDoc(card, "https://pots.example.org/kilns")).markdown).toContain("[Kilns](https://clay.example.com/Kiln_\\(oven\\))\n\n[Every shape.]");
  });

  test("a book's and a paste's link around whole blocks is a link on each one's words", async () => {
    const { td } = await import("../src/ingest/markdown.ts");
    const { document } = parseHTML(`<html><body><a href="https://clay.example.com/drying"><p>Drying <b>without</b> cracks</p><p>Cover the rim.</p></a><a href="https://clay.example.com/tools"><h3>Five tools</h3><p>A wire and a rib.</p></a><p>See <a href="https://clay.example.com/kiln">the kiln</a>.</p></body></html>`);
    expect(td.turndown(document.body as unknown as HTMLElement)).toBe(
      "[Drying **without** cracks](https://clay.example.com/drying)\n\n[Cover the rim.](https://clay.example.com/drying)\n\n### [Five tools](https://clay.example.com/tools)\n\nA wire and a rib.\n\nSee [the kiln](https://clay.example.com/kiln).",
    );
  });

  test("a Project Gutenberg book that is a recording says so, and what to add", async () => {
    const url = "https://www.gutenberg.org/ebooks/99997";
    serve({ [url]: { body: `<html><body><a href="/files/99997/mp3/99997-01.mp3" type="audio/mpeg">MP3 Audio</a></body></html>`, type: HTML } });
    expect(addSource(await tempLibrary(), url)).rejects.toThrow(/is a recording, .*one of its audio files/);
  });

  test("a Project Gutenberg book's own page brings in the book", async () => {
    const url = "https://www.gutenberg.org/ebooks/99998";
    serve({ [`${url}.epub3.images`]: { body: readFileSync(file("tex-pictures.epub")), type: "application/epub+zip" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ type: "epub", title: "Small Steps", url });
    expect(item.body).toContain("Let $${dx}$$ stand for a little bit of $$x$$");
  });

  test("formulas written as TeX in a page's text keep their brackets, bars and spacing", async () => {
    const b = (await htmlToDoc(web("tex-in-text.html"), "https://example.org/slope")).markdown;
    expect(b).toContain("The rise is $$[f(x + dx) - f(x)]$$ and the run is $$dx$$, so the slope is $$[f(x + dx) - f(x)] / dx$$, which is");
    expect(b).toContain("\n\n$$\nf'(x) = \\lim_{dx \\to 0} \\frac{f(x + dx) - f(x)}{dx}\n$$\n\n");
    expect(b).toContain("the step $$|dx|$$, and stop");
    expect(b).toContain("costs $5 on Monday and $7 on Friday");
    expect(b).toMatch(/^\| \$\$\\vert x\\vert \$\$ \| \$\$x_1 \/ \\vert x_1\\vert \$\$ \|$/m);
    // TeX over two lines, with a comment, in a cell; two formulas that touch.
    expect(b).toContain("| Both ways | $$\\begin{aligned} u &= 2x \\\\ v &= x / 2 \\end{aligned}$$ |");
    expect(b).toContain("slope of $$m_{+}$$ $$\\leq 1$$ is");
    expect(b).toContain('echo "$[a + b]$"');
  });

  // F2334. Defuddle marks such TeX only where the page loads MathJax in its own HTML and has no formula drawn already.
  test("TeX a page leaves in its text for MathJax to draw comes in as formulas, unescaped; prices and code stay", async () => {
    const para = "The kiln is loaded from the back, the largest pots first, with a finger's width between them. ".repeat(3);
    const html = `<html><head><title>Volumes</title></head><body><article><h1>Volumes</h1><p>${para}</p><p>A pot holds \\(V = \\pi r_1^2 h_1\\) and costs $5, or $6 with a lid, for $a_1 * b_1 &lt; c_1$ in $[-1, 1]$.</p><p>So \\[ V_1 &lt; V_2 \\] holds.</p><p>$$ x_1 * y_1 $$</p><p>\\begin{align} a_1 &amp;= b_1 \\\\ c &amp;= d \\end{align}</p><p>Write <code>\\(x\\)</code> for it.</p><p>${para}</p></article></body></html>`;
    const { markdown } = await htmlToDoc(html, "https://kiln.example/volumes");
    expect(markdown).toContain("A pot holds $$V = \\pi r_1^2 h_1$$ and costs $5, or $6 with a lid, for $$a_1 * b_1 < c_1$$ in $$[-1, 1]$$.");
    expect(markdown).toMatch(/So\s+\$\$\nV_1 < V_2\n\$\$\s+holds\./);
    expect(markdown).toContain("$$\nx_1 * y_1\n$$");
    expect(markdown).toContain("$$\n\\begin{align} a_1 &= b_1 \\\\ c &= d \\end{align}\n$$");
    expect(markdown).toContain("Write `\\(x\\)` for it.");
  });

  test("a Pandoc or Quarto page's formulas: inline and on their own line, not raw TeX", async () => {
    // pandoc-math.html: written for Ore in the markup Pandoc and Quarto write (the Annotated Transformer, simulated
    // learner run 2026-11-26): each formula's TeX in a <span class="math inline|display">, with or without \( \[.
    const b = (await htmlToDoc(web("pandoc-math.html"), "https://example.org/attention")).markdown;
    expect(b).toContain("dimension $$d_k$$ and the values dimension $$d_v$$;");
    expect(b).toContain("divided by $$\\sqrt{d_k}$$ before");
    expect(b).toContain("\n$$\n\\mathrm{Attention}(Q, K, V) = \\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V\n$$\n");
    expect(b).toContain("\n$$\n\\mathrm{PE}_{(pos,2i)} = \\sin(pos / 10000^{2i/d_{\\text{model}}})\n$$\n");
    expect(b).toContain("such as $5 and $10 are not");
    expect(b).not.toContain("d\\_k");
    // The page whole: its title, its first and last words.
    const doc = await htmlToDoc(web("pandoc-math.html"), "https://example.org/attention");
    expect(doc.title).toBe("Scaled attention, by hand");
    expect(b).toContain("Attention compares each query with every key.");
    expect(b).toContain("apart from their meaning.");
    // Saved from a tab after KaTeX drew it: the TeX it kept, not the drawn letters.
    const words = `<p>${"Words about attention that fill out the page. ".repeat(10)}</p>`;
    const katex = `<p>Scale by <span class="math inline"><span class="katex"><span class="katex-mathml"><math><semantics><mrow><msqrt><msub><mi>d</mi><mi>k</mi></msub></msqrt></mrow><annotation encoding="application/x-tex">\\sqrt{d_k}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">√dk</span></span></span> first.</p>`;
    const drawn = (await htmlToDoc(`<html><head><title>T</title></head><body><article><h1>T</h1>${words}${katex}${words}</article></body></html>`, "https://example.org/t")).markdown;
    expect(drawn).toContain("Scale by $$\\sqrt{d_k}$$ first.");
  });

  test("a Distill page's citations and footnotes stay inside their sentence", async () => {
    // distill-inline.html: written for Ore in the markup Distill writes (Why Momentum Really Works, deep import pass
    // 2026-11-27): <dt-cite>, <dt-fn>, <d-cite> and <d-footnote> inside a paragraph split it in three.
    const b = (await htmlToDoc(web("distill-inline.html"), "https://distill.pub/2017/rolling/")).markdown;
    expect(b).toContain("the usual picture of a step \\[1, 2\\]: a walker going down");
    // F1245: the first template's mark and its note in `<dt-fn-list>` are a footnote, not a bare raised number
    // and a numbered list under "Footnotes".
    expect(b).toContain("on many slopes.[^1] That is no small gain");
    expect(b).toContain("[^1]: Twice as fast is the best case, on a slope shaped like a long narrow valley.");
    expect(b).not.toMatch(/^#+ Footnotes$/m);
    expect(b).toContain("the same thing as \\[3\\], still inside one sentence");
    expect(b).toContain("Written for Ore in the markup");
    expect(b).toContain("both of them stop.");
  });

  const filler = Array.from({ length: 6 }, (_, i) => `<p>Pot ${i + 1} stood by the window for a month, turned each week so that its stems grew straight and its leaves faced the light evenly.</p>`).join("");
  const post = async (body: string) => (await htmlToDoc(`<html><head><title>Water</title></head><body><article><h1>Water</h1>${filler}${body}</article></body></html>`, "https://example.org/garden/water.html")).markdown;

  test("Distill's later template keeps its notes and citations as notes, its code as code and every figure", async () => {
    // Exploring Bayesian Optimization: 15 figures gone, its notes run into their sentences and its code into one paragraph.
    const md = await post(`<d-article><p>Hard water leaves a crust on the soil<d-footnote>Only of the tap<d-cite key="reed"></d-cite>.</d-footnote>. Rain does not<d-cite key="marsh, reed"></d-cite>.</p>
      <figure class="gif-slider"><d-figure><img src="crust/0.png"></d-figure></figure><p>The slider shows the crust grow.</p><figure><d-figure id="taps"></d-figure></figure>
      <d-code block language="python">
          def tap():
            return 1
      </d-code><p>So wait a day<d-footnote>Or two.</d-footnote>.</p></d-article>
      <d-appendix><d-footnote-list></d-footnote-list><d-citation-list><h3>References</h3><ol class="references"><li id="marsh">Marsh, On rain, 1999.</li><li id="reed">Reed, On taps, 2004.</li></ol></d-citation-list></d-appendix>`);
    expect(md).toContain("a crust on the soil[^1]. Rain does not[^3][^4].");
    expect(md).toContain("![](https://example.org/garden/crust/0.png)\n\nThe slider shows the crust grow.\n\n*An interactive figure was here. Open the original page to use it.*");
    expect(md).toContain("```python\ndef tap():\n  return 1\n```");
    expect(md).toContain("So wait a day[^2].");
    // A list near the top whose sentences cite is no table of contents; one of nothing but links to the page's parts is.
    const cited = (words: string) => `<ul>${["hard", "soft", "rain"].map((w) => `<li><a href="#${w}">${w}</a>${words}</li>`).join("")}</ul>`;
    const top = async (list: string) => (await htmlToDoc(`<html><head><title>Water</title></head><body><article><h1>Water</h1><p>Three kinds stand by the window.</p>${list}${filler}${filler}</article></body></html>`, "https://example.org/garden/water.html")).markdown;
    expect(await top(cited(" water leaves a crust on the soil of every pot in the window"))).toContain("water leaves a crust");
    expect(await top(cited(""))).not.toContain("soft");
    expect(md).toContain("[^1]: Only of the tap[^4].\n\n[^2]: Or two.\n\n[^3]: Marsh, On rain, 1999.\n\n[^4]: Reed, On taps, 2004.");
  });

  test("a note's mark that is a raised number with no link leads to its note", async () => {
    // Brookings: "a natural vacancy rate of 12%1", and the notes twice at the end.
    const mark = (n: number) => `<a id="citation-${n}" class="citation" aria-describedby="citation-tooltip-${n}"><sup>${n}</sup></a>`;
    const md = await post(`<p>Clay holds 12%${mark(1)} more water than it did in 2006${mark(2)} and sand less.</p><ol><li id="footnote-0">By weight.</li><li id="footnote-1">A wet year.</li></ol>`);
    expect(md).toEndWith("Clay holds 12%[^1] more water than it did in 2006[^2] and sand less.\n\n[^1]: By weight.\n\n[^2]: A wet year.\n");
  });

  test("a citation's year that is its link stays a year, and every reference stays in its list", async () => {
    // Wilke's book (bookdown): "(Hullman, Resnick, and Adar ²)".
    const cite = (who: string, year: number) => `<span class="citation">(${who} <a href="#ref-${who}">${year}</a>)</span>`;
    const md = await post(`<p>Clay holds water ${cite("Marsh", 2015)}, sand does not ${cite("Reed", 2018)}.</p><h3>References</h3><div id="refs" class="references"><div id="ref-Marsh"><p>Marsh, A. 2015. “On Clay.”</p></div><div id="ref-Reed"><p>Reed, T. 2018. “On Sand.”</p></div><div id="ref-Vale"><p>Vale, S. 2020. “On Loam.”</p></div></div>`);
    expect(md).toContain("Clay holds water (Marsh [2015](#marsh-a-2015-on-clay)), sand does not (Reed [2018](#reed-t-2018-on-sand)).");
    expect(md).toEndWith("### References\n\nMarsh, A. 2015. “On Clay.”\n\nReed, T. 2018. “On Sand.”\n\nVale, S. 2020. “On Loam.”\n");
  });

  test("a picture a third as wide as the page, or under an address like docs/authoring, is no icon or portrait", async () => {
    const md = await post(`<p>Weigh one almond.</p><div><img src="one.png" alt="One almond" style="width:30.0%"></div><p>Then set two tables side by side.</p><p><img src="../../docs/authoring/images/two.png" alt="Two tables"></p>`);
    expect(md).toContain("![One almond](https://example.org/garden/one.png)");
    expect(md).toContain("![Two tables](https://example.org/docs/authoring/images/two.png)");
  });

  test("a chart a script draws in a figure leaves a line where it stood, and words beside a picture stand once", async () => {
    // The New York Fed's blog.
    const md = await post(`<p>The chart shows the crust.</p><figure class="wdg-c3-chart"><div class="labels"><p>Percentage points</p></div><script type="application/json">{"rows":[[1,2]]}</script><div id="chart-e1b856560b"></div><figcaption>Source: our pots.</figcaption></figure>
      <div class="wp-block-media-text"><figure class="wp-block-media-text__media"><img width="90" height="90" src="ada.jpg" alt=""></figure><div class="wp-block-media-text__content"><p>Ada Marsh is a research gardener who keeps pots by the window all year.</p></div></div>`);
    expect(md).toMatch(/Percentage points\n\n\*An interactive figure was here\. Open the original page to use it\.\*\n\nSource: our pots\./);
    expect(md.split("Ada Marsh is a research gardener")).toHaveLength(2);
  });

  test("a Sphinx page's footnotes, in a table, a definition list or a box of their own, are notes their marks lead to", async () => {
    // Statistics Done Wrong's older Sphinx set its note as a table and its mark went from the text; on Python's docs, whose
    // notes are asides, the paragraph a mark stood in was taken for the note, and the note was lost.
    const mark = (n: number, id: string) => `<a class="footnote-reference" href="#n${n}" id="${id}"><span>[</span>${n}<span>]</span></a>`;
    const kinds = [
      `<table class="docutils footnote" id="n1"><tbody><tr><td class="label"><a class="fn-backref" href="#r1">[1]</a></td><td>Only of the tap.</td></tr></tbody></table>
       <table class="docutils footnote" id="n2"><tbody><tr><td class="label">[2]</td><td><em>(<a class="fn-backref" href="#r2">1</a>, <a class="fn-backref" href="#r3">2</a>)</em> Rain is softer.</td></tr></tbody></table>`,
      `<dl class="footnote brackets"><dt class="label" id="n1"><span><a class="fn-backref" href="#r1">1</a></span></dt><dd><p>Only of the tap.</p></dd>
       <dt class="label" id="n2"><span>2</span><span class="fn-backref">(<a href="#r2">1</a>,<a href="#r3">2</a>)</span></dt><dd><p>Rain is softer.</p></dd></dl>`,
      `<aside class="footnote-list brackets"><aside class="footnote brackets" id="n1"><span class="label">[<a href="#r1">1</a>]</span><p>Only of the tap.</p></aside>
       <aside class="footnote brackets" id="n2"><span class="label">[2]</span><span class="backrefs">(<a href="#r2">1</a>,<a href="#r3">2</a>)</span><p>Rain is softer.</p></aside></aside>`,
    ];
    for (const notes of kinds) {
      const { markdown } = await htmlToDoc(`<html><head><title>Water</title></head><body><article><h1>Water</h1>${filler}
        <p>Hard water leaves a crust ${mark(1, "r1")} on the soil, and soft water ${mark(2, "r2")} does not.</p><p>A barrel ${mark(2, "r3")} costs little.</p>
        <p class="rubric">Footnotes</p>${notes}</article></body></html>`, "https://example.org/water.html");
      expect(markdown).toContain("Hard water leaves a crust[^1] on the soil, and soft water[^2] does not.\n\nA barrel[^2] costs little.\n\n[^1]: Only of the tap.\n\n[^2]: Rain is softer.");
    }
    // A note that opens with code has it under its mark, or the next note read as code.
    const { markdown } = await htmlToDoc(`<html><head><title>Water</title></head><body><article><h1>Water</h1>${filler}<p>Hard water leaves a crust ${mark(1, "r1")} on the soil, and soft water ${mark(2, "r2")} does not.</p>${kinds[1]!.replace("<p>Only of the tap.</p>", "<div class=\"highlight\"><pre>def tap():\n    return 1\n</pre></div>")}</article></body></html>`, "https://example.org/water.html");
    expect(markdown).toContain("[^1]:\n\n    ```\n    def tap():\n        return 1\n    ```\n\n[^2]: Rain is softer.");
  });

  test("a footnote mark left as page markup jumps to its note, or is plain text when the page sent no note", async () => {
    // Written for Ore in the markup two pages in the corpus's feed set wrote (F1231, 2026-12-05): Nature
    // marked a reference inside a table cell, which stayed `<sup><a href="#ref-CR1">`, a link to nothing in the doc; a
    // LessWrong post marked a note its page never sent (`<sup><span><a href="#fn…">[1]</a></span></sup>`).
    // stray-footnote-marks.html. A mark in code (a page teaching the markup) stays as written.
    const page = web("stray-footnote-marks.html");
    const b = (await htmlToDoc(page, "https://example.org/notes")).markdown;
    expect(b.replace(/```[\s\S]*?```|`[^`\n]+`/g, "")).not.toContain('<a href="#');
    expect(b).toMatch(/\[\^1\]: Perelman/);
    expect(b).toContain("True (Perelman, 2003[^1])");
    expect(b).toContain("seven answers<sup>[3]</sup> and more");
    expect(b).toContain("more on its link[^2].");
    expect(b).toContain('<sup><a href="#fn1">1</a></sup>\n```');
    expect(b).toContain('`<sup><a href="#fn2">2</a></sup>`');
  });

  test("a Wikipedia figure stays a picture a click opens large, and its caption keeps its links", async () => {
    // wikipedia.html. Each figure is a link to the page about its file; Defuddle 0.19.13 keeps that link, and in the
    // Reader a link wins over opening the picture (D143), so every figure would have left for the browser.
    const b = (await htmlToDoc(web("wikipedia.html"), "https://en.wikipedia.org/wiki/Spaced_repetition")).markdown;
    expect(b).not.toContain("/wiki/File:");
    expect(b).toContain("\n![](https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Anki_2.0.22_KDE4.en.story-ru-en.smallwindow.png/250px-");
    expect(b).toContain('\n[Anki](https://en.wikipedia.org/wiki/Anki_\\(software\\) "Anki (software)") being used for memorizing Russian vocabulary\n');
  });

  test("a table cell's two lines stay two words apart, not a line-break tag the Reader drops", async () => {
    // table-cell-lines.html, written for Ore. Defuddle 0.19.13 writes a cell's line break as `<br>` (MDN's
    // specification tables); the Reader shows no raw HTML, so "First<br>review" read as "Firstreview".
    const b = (await htmlToDoc(web("table-cell-lines.html"), "https://example.org/intervals")).markdown;
    expect(b).toContain("| First review | After one day (or the next morning) |");
    expect(b).toContain("Write `<br>` for a line break"); // code is text to show
    expect(b).toContain("| A cell that names \\<br> itself keeps the name | 5\\` wide and 6\\` tall |"); // the tag's name is words, a lone backtick opens no code
    expect(b).toContain("> | one two |"); // a table in a quote (every forum reply is one)
    expect(b).toContain("## A heading on two lines"); // the extractor joined a heading's two lines as one word
  });

  test("a table row shown inside a code block keeps its line-break tag, also after a line that opens a block in the code", () => {
    // A page teaching Markdown: "```js" inside an open block is a line of its code, not the block's end. Read as the
    // end, the rows after it were taken for the page's own table and their tag became a space.
    const code = "```\nWrite a block:\n```js\n| one<br>two |\n```\n";
    expect(cellBreaks(code + "\n| a<br>b |\n")).toBe(code + "\n| a b |\n");
  });

  test("a figure's picture that links to its larger file is a picture a click opens, its caption kept", async () => {
    // linked-figure.html, written for Ore in the markup WordPress and Substack write. Defuddle 0.19.13 keeps the
    // link; in the Reader a link wins over opening the picture (D143) and over drawing a box on it for an exercise.
    const b = (await htmlToDoc(web("linked-figure.html"), "https://example.org/curve")).markdown;
    expect(b).toContain("\n![The curve falls fast, then levels](https://example.org/img/curve-small.png)\n");
    expect(b).toContain("Recall over a week, after [Ebbinghaus](https://example.org/ebbinghaus).");
    expect(b).toContain("[![Next lesson](https://example.org/img/next.png)](https://example.org/next)"); // a link he follows
  });

  test("a section's heading in a header of its own, and a worked problem boxed as a modal, are kept", async () => {
    // section-headers.html: written for Ore in the markup Brilliant's wiki writes (Bayes' Theorem, deep import pass
    // 2026-11-27): every <h2> sat in a <header>, which the extractor drops as the site's, and each worked problem in a
    // box classed "problem-modal-container", which it drops as a pop-up. The page kept no heading and lost its problems.
    const b = (await htmlToDoc(web("section-headers.html"), "https://brilliant.org/wiki/updating/")).markdown;
    expect(b).toContain("## Counting the cases");
    expect(b).toContain("## A test that errs");
    expect(b).toContain("## More examples");
    expect(b).toContain("One in ten of the town has the fever.");
    expect(b).toContain("The answer is one in four");
    expect(b).toContain("the last example ends here.");
    // A section whose id is its heading's words ("more-examples") is not a "more-" box of links.
    // The site's own header and a real pop-up stay out.
    expect(b).not.toContain("Log in");
    expect(b).not.toContain("Sign up to keep learning");
    // A sign-up box classed as a modal right after the post's last paragraph is still the site's (code review).
    expect(b).not.toContain("Get the weekly letter");
  });

  test("a chart the page draws with Vega (Altair) is kept as a picture where it stood; one that can't be drawn says so", async () => {
    // vega-charts.html: written for Ore in the markup Altair writes (the Annotated Transformer's eight charts, F744):
    // an empty div and a script that hands vegaEmbed its spec. The second spec is broken.
    const url = "https://example.org/forgetting";
    serve({ [url]: { body: web("vega-charts.html"), type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    const b = item.body;
    expect(item.meta.title).toBe("Forgetting, drawn by day");
    const chart = b.match(/!\[Words recalled by day\]\((assets\/[0-9a-f]{16}\.svg)\)/)?.[1];
    expect(chart).toBeDefined();
    const svg = readFileSync(join(item.dir, chart!), "utf8");
    expect(svg).toStartWith("<svg");
    expect(svg).toContain("Words recalled by day");
    const at = (s: string) => b.indexOf(s);
    expect(at("which is the shape every forgetting study finds")).toBeLessThan(at(chart!));
    expect(at(chart!)).toBeLessThan(at("Reviewing a word just before it would be lost"));
    // The broken one: a line in its place, between the words around it.
    const lost = at("A chart on the page couldn’t be kept here.");
    expect(lost).toBeGreaterThan(at("That is the whole idea behind spacing reviews out."));
    expect(lost).toBeLessThan(at("A chart that would not draw stood above this line"));
    expect(images(b)).toHaveLength(1);
    expect(b).not.toContain("vegaEmbed");
    // Written by hand (`var spec = …; vegaEmbed("#vis", spec)`): drawn too; one whose data is at an address isn't fetched.
    const words = `<p>${"Words about charts that fill out the page. ".repeat(10)}</p>`;
    const hand = (data: string) => `<html><head><title>T</title></head><body><article><h1>T</h1>${words}<div id="vis"></div>${words}<script>var spec = {"$schema": "https://vega.github.io/schema/vega-lite/v5.json", "data": ${data}, "mark": "bar", "encoding": {"x": {"field": "a", "type": "ordinal"}, "y": {"field": "b", "type": "quantitative"}}}; vegaEmbed("#vis", spec);</script></article></body></html>`;
    const drawn = await htmlToDoc(hand(`{"values": [{"a": "x", "b": 1}]}`), "https://example.org/t");
    expect(drawn.markdown).toMatch(/!\[Chart\]\(assets\/[0-9a-f]{16}\.svg\)/);
    expect(drawn.assets).toHaveLength(1);
    const remote = await htmlToDoc(hand(`{"url": "https://example.org/data.csv"}`), "https://example.org/t");
    expect(remote.markdown).toContain("A chart on the page couldn’t be kept here.");
    expect(remote.assets).toBeUndefined();
  });

  test("Wikipedia's formula corners: indented on its own, older pages, chemistry, a page of stories", async () => {
    const words = `<p>${"Words about memory and forgetting that fill out the page. ".repeat(10)}</p>`;
    const page = (body: string) => `<html><head><title>T</title></head><body><article><h1>T</h1>${words}${body}${words}</article></body></html>`;
    // An indented formula (`:<math>`) is all its line holds; an older page marks a display one inside it.
    const today = `<dl><dd><math class="mwe-math-element mwe-math-element-block" data-mw='{"name":"math","body":{"extsrc":"x^2"}}'><annotation encoding="application/x-tex">{\\displaystyle x^2}</annotation></math></dd></dl>`;
    const older = `<dl><dd><span class="mwe-math-element"><math display="block"><annotation encoding="application/x-tex">{\\displaystyle y^{3}}</annotation></math><img class="mwe-math-fallback-image-display" alt="{\\displaystyle y^{3}}"></span></dd></dl>`;
    // <chem>'s own data lacks its \ce{}; two groups side by side keep both braces.
    const chem = `<p>Water is <span class="mwe-math-element" data-mw='{"name":"chem","body":{"extsrc":"H2O"}}'><annotation encoding="application/x-tex">{\\displaystyle \\ce{H2O}}</annotation></span> here, and <span class="mwe-math-element"><annotation encoding="application/x-tex">{\\displaystyle a}{b}</annotation></span> is two groups.</p>`;
    // Fourier transform's table of conventions: TeX over several lines, one a comment, broke its row in pieces.
    const row = `<table><tr><th>Kind</th><th>Formula</th></tr><tr><td>Both</td><td><math class="mwe-math-element" data-mw='{"name":"math","body":{"extsrc":"\\\\begin{aligned}\\nu &amp;= 2x \\\\\\\\ % up\\nv &amp;= x \\\\end{aligned}"}}'></math></td></tr></table>`;
    const b = (await htmlToDoc(page(today + older + chem + row), "https://en.wikipedia.org/wiki/T")).markdown;
    expect(b).toContain("| Both | $$\\begin{aligned} u &= 2x \\\\ v &= x \\end{aligned}$$ |");
    expect(b).toContain("\n$$\nx^2\n$$\n");
    expect(b).toContain("\n$$\ny^{3}\n$$\n");
    expect(b).toContain("Water is $$\\ce{H2O}$$ here");
    expect(b).toContain("$${\\displaystyle a}{b}$$ is two groups");
    // Wikipedia numbers no line of an `align`: drawn as written, every line had a number of its own.
    const lines = (await htmlToDoc(page(`<dl><dd><math class="mwe-math-element mwe-math-element-block" data-mw='{"name":"math","body":{"extsrc":"\\\\begin{align}a &amp;= b \\\\\\\\ c &amp;= d\\\\end{align}"}}'></math></dd></dl>`), "https://en.wikipedia.org/wiki/T")).markdown;
    expect(lines).toContain("\n$$\n\\begin{aligned}a &= b \\\\ c &= d\\end{aligned}\n$$\n");
    // Hacker News' front page has a poster on every row: the page has no one author.
    const stories = `<table><tr><td class="subline">by <a href="user?id=someone">someone</a></td></tr></table>`;
    expect((await htmlToDoc(page(stories), "https://news.ycombinator.com/news")).author).toBeUndefined();
  });

  test("nbviewer and Google links point at what to read", () => {
    expect(rewrite("https://nbviewer.org/github/jakevdp/PythonDataScienceHandbook/blob/master/notebooks/a.ipynb")).toMatchObject({ kind: "fetch", url: "https://raw.githubusercontent.com/jakevdp/PythonDataScienceHandbook/master/notebooks/a.ipynb" });
    expect(rewrite("https://docs.google.com/document/d/abc_123/edit?usp=sharing")).toEqual({ kind: "fetch", url: "https://docs.google.com/document/d/abc_123/export?format=docx" });
    expect(rewrite("https://docs.google.com/presentation/d/abc_123/edit#slide=id.p")).toEqual({ kind: "fetch", url: "https://docs.google.com/presentation/d/abc_123/export/pptx" });
    expect(rewrite("https://docs.google.com/spreadsheets/d/abc_123/edit#gid=0")).toEqual({ kind: "fetch", url: "https://docs.google.com/spreadsheets/d/abc_123/export?format=xlsx" });
    expect(rewrite("https://github.com/topics/learning")).toBeNull();
    expect(rewrite("https://example.com/a")).toBeNull();
    expect(absolutize("![a](img/x.png) [b](#top)", "https://raw.githubusercontent.com/o/r/main/README.md")).toBe("![a](https://raw.githubusercontent.com/o/r/main/img/x.png) [b](#top)");
  });
});

describe("import coverage: junk is refused with the next step", () => {
  test("a bot check is never saved as the page", async () => {
    const url = "https://www.khanacademy.org/science/biology/a/overview-of-transcription";
    serve({ [url]: { body: web("wall-khan.html"), type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/showed a bot check.*add it from the browser.*paste its text here/);
  });

  test("archive.today's CAPTCHA (HTTP 429) is a bot check; a real 429 says to wait", async () => {
    const status = (body: string, code: number) => (async () => new Response(body, { status: code, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    globalThis.fetch = status(web("archive-captcha.html"), 429);
    await expect(addSource(await tempLibrary(), "https://archive.ph/AbCdE")).rejects.toThrow(/archive\.ph showed a bot check.*pass the check.*add it from the browser/);
    globalThis.fetch = status("Too Many Requests", 429);
    await expect(addSource(await tempLibrary(), "https://example.com/post")).rejects.toThrow(/too many requests right now \(HTTP 429\)\. Try again in a few minutes/);
  });

  test("a page built in the browser (Notion) says to paste it", async () => {
    const url = "https://www.notion.so/Help-8c11dd01c9d24ad4b27b31d6f19e1fd8";
    serve({ [url]: { body: web("wall-notion.html"), type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/add it from the browser/);
  });

  test("a near-empty page (a video site's shell) is refused", async () => {
    const url = "https://vimeo.com/channels/staffpicks";
    serve({ [url]: { body: web("wall-vimeo.html"), type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/almost no text/);
  });

  test("a podcast feed asks for one episode", async () => {
    const url = "https://feeds.megaphone.fm/hubermanlab";
    serve({ [url]: { body: web("feed.xml"), type: "text/xml; charset=utf-8" } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/feed, not one episode/);
  });

  test("a video file link is refused before it downloads; an endless audio file stops at 200 MB", async () => {
    // Endless bodies: reading one whole would never finish.
    const endless = (type: string) => (async () => new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(1 << 20)) }), { headers: { "content-type": type } })) as unknown as typeof fetch;
    globalThis.fetch = endless("video/mp4");
    await expect(addSource(await tempLibrary(), "https://cdn.example.com/talk.mp4")).rejects.toThrow(/video file/);
    globalThis.fetch = endless("audio/mpeg");
    await expect(addSource(await tempLibrary(), "https://traffic.megaphone.fm/EP1.mp3")).rejects.toThrow(/over 200 MB/);
  });

  test("links Ore can't read yet say why at once, without network access (F108)", async () => {
    // Spotify reads its page before refusing it; this unit test must never contact the live site.
    serve({});
    const lib = await tempLibrary();
    await expect(addSource(lib, "https://x.com/karpathy/status/1617979122625712128")).rejects.toThrow(/X only shows posts to signed-in browsers/);
    await expect(addSource(lib, "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk")).rejects.toThrow(/Couldn’t read that Spotify episode’s page.*Apple Podcasts/);
    await expect(addSource(lib, "https://www.youtube.com/playlist?list=PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ")).rejects.toThrow(/playlist.*course/);
  });

  test("refusal keeps real short pages", () => {
    expect(refusal("Prompt engineering overview", "word ".repeat(240), "docs.claude.com")).toBeNull();
    expect(refusal("Human Verification", "Ebooks About Blog ".repeat(30), "x.org")).toMatch(/bot check/);
    expect(refusal("Client Challenge", "A required part of this site couldn’t load.", "x.org")).toMatch(/bot check/);
    expect(refusal("Account", "Log in to continue reading", "x.org")).toMatch(/signed-in/);
  });

  test("metadata a page gets wrong is left blank", () => {
    expect(cleanAuthor("the end, you’ll be able to")).toBeUndefined();
    expect(cleanAuthor("AK, AM, BH, CM, CD")).toBeUndefined();
    expect(cleanAuthor("Ashish Vaswani, Noam Shazeer")).toBe("Ashish Vaswani, Noam Shazeer");
    expect(cleanAuthor("Microsoft Office User")).toBeUndefined();
    expect(cleanAuthor("openpyxl")).toBeUndefined();
    expect(cleanTitle("Book1")).toBeUndefined();
    expect(cleanTitle("vocab.xlsx")).toBeUndefined();
    expect(cleanDate("2026-10-26, 2026-10-21, 2026-10-19")).toBeUndefined();
    expect(cleanDate("Elapsed00:00")).toBeUndefined();
    expect(cleanDate("1 month ago")).toBeUndefined();
    expect(cleanDate("October 28, 2026")).toBe("October 28, 2026");
    expect(cleanDate("2023-11-17")).toBe("2023-11-17");
    // The zone's four digits are no second year (every Squarespace post's own date).
    expect(cleanDate("2016-06-23T09:45:15-0400")).toBe("2016-06-23T09:45:15-0400");
    expect(cleanDate("2016-2019")).toBeUndefined();
  });
});

/** One line of a drawn PDF: its size, its words, and how far it starts below the line before (a line's step unless
 *  given), from what x, in which font. */
type Drawn = [size: number, words: string, at?: { down?: number; x?: number; font?: "Helvetica" | "Helvetica-Bold" | "Wingdings" | "CMSY10" | "CMMI10" | "Times-Roman" | "Wingdings-Regular" | "Courier" | "Unnamed" | "Cambria" | "SymbolMT" | "Cambria-Roman" | "Cambria-Hebrew"; picture?: [number, number] }];
const CAMBRIA: [string, string][] = [["(", "123A"], [")", "123B"], ["=", "0D4C"], ["-", "0D46"], ["+", "0D45"], ["<", "0D4F"], ["2", "0B36"], ["i", "0BDC"], ["#", "137E"]];
/** A PDF of these lines, a list for each page, from the top down. A `down` of 0 is on the line before. `outline`: each
 *  page's entry in its bookmarks, or any page's (counted from 1). `sideways`: stored on their side and shown upright.
 *  `picture`: one of this width and height in the words' place, its foot on their line. */
function drawn(pages: Drawn[][], info: Record<string, string> = {}, outline: (string | [string, number])[] = [], sideways = false): Uint8Array {
  const fonts = ["Helvetica", "Helvetica-Bold", "Wingdings", "CMSY10", "CMMI10", "Times-Roman", "Wingdings-Regular", "Courier", "Unnamed", "Cambria", "SymbolMT", "Cambria-Roman", "Cambria-Hebrew"];
  const own = (f: string) => ["CMSY10", "CMMI10", "Wingdings-Regular", "Unnamed", "SymbolMT", "Cambria-Roman"].includes(f);
  // Word's formula font: its table names the letters (each glyph's number is 256 past its character), and nothing names its signs
  // and small letters. The same font's Hebrew, whose glyphs have their characters' numbers, as its table says.
  const byGlyph = (words: string, hebrew = false) => `<${[...words].map((c) => hebrew ? (c.charCodeAt(0) + 0x570).toString(16) : CAMBRIA.find(([k]) => k === c)?.[1] ?? (c.charCodeAt(0) + 0x100).toString(16)).map((c) => c.padStart(4, "0")).join("")}>`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + fonts.length + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, ...fonts.map((f) => f === "Cambria" || f === "Cambria-Hebrew" ? `<< /Type /Font /Subtype /Type0 /BaseFont /${f} /ToUnicode ${3 + fonts.length + pages.length * 2 + (f === "Cambria" ? 3 : 4)} 0 R /Encoding /Identity-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Cambria /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 500 >>] >>` : `<< /Type /Font /Subtype /Type1 /BaseFont /${f} ${own(f) ? `/ToUnicode ${3 + fonts.length + pages.length * 2 + (/^[WS]/.test(f) ? 1 : f === "Cambria-Roman" ? 2 : 0)} 0 R` : "/Encoding /WinAnsiEncoding"} >>`)];
  for (const lines of pages) {
    let y = 740;
    const text = (sideways ? "0 1 -1 0 792 0 cm\n" : "") + lines.map(([size, words, { down = size * 1.2, x = 72, font = "Helvetica", picture } = {}]) => picture ? `q ${picture[0]} 0 0 ${picture[1]} ${x} ${(y -= down)} cm BI /W 1 /H 1 /CS /G /BPC 8 ID ${words[0]} EI Q` : `BT /F${fonts.indexOf(font) + 1} ${size} Tf ${x} ${(y -= down)} Td ${font === "Cambria" || font === "Cambria-Hebrew" ? byGlyph(words, font === "Cambria-Hebrew") : `(${words.replace(/[()\\]/g, "\\$&").replace(/[^ -~]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, "0")}`)})`} Tj ET`).join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${sideways ? "792 612] /Rotate 90" : "612 792]"} /Resources << /Font << ${fonts.map((_, i) => `/F${i + 1} ${i + 3} 0 R`).join(" ")} >> >> /Contents ${objects.length + 2} 0 R >>`, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  }
  // TeX's symbol fonts, as its older PDFs name their minus sign (character 0), and a letter their own table can't name ("0" here).
  const cmap = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <00> <FF> <0000> endbfrange 1 beginbfchar <30> <0000> endbfchar endcmap end";
  // Word's bullets, as private-use letters: "l" is U+F06C.
  const marks = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <00> <FF> <F000> endbfrange endcmap end";
  // The same family's text face, whose own table names its Hebrew.
  const hebrew = marks.replace("<F000>", "<0570>");
  const wide = (from: string, to: string, as: string) => `/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <${from}> <${to}> <${as}> endbfrange endcmap end`;
  for (const table of [cmap, marks, hebrew, wide("0120", "017E", "0020"), wide("0500", "05FF", "0500")]) objects.push(`<< /Length ${table.length} >>\nstream\n${table}\nendstream`);
  if (outline.length) {
    const top = objects.length + 1;
    objects[0] = `<< /Type /Catalog /Pages 2 0 R /Outlines ${top} 0 R >>`;
    objects.push(`<< /First ${top + 1} 0 R /Last ${top + outline.length} 0 R >>`, ...outline.map((e, i) => (typeof e === "string" ? [e, i + 1] as const : e)).map(([t, page], i) => `<< /Title (${t}) /Parent ${top} 0 R /Dest [${1 + fonts.length + page * 2} 0 R /Fit]${outline[i + 1] ? ` /Next ${top + i + 2} 0 R` : ""} >>`));
  }
  return strToU8(`%PDF-1.4\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("")}trailer\n<< /Root 1 0 R /Info << ${Object.entries(info).map(([k, v]) => `/${k} <FEFF${[...v].map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("")}>`).join(" ")} >> >>\n%%EOF\n`);
}

const DUSK = "The keeper counts the boats at dusk and writes the number on the board by the door.";
const dusk = (n: number, at?: Drawn[2]): Drawn[] => Array.from({ length: n }, () => [10, DUSK, at]);

describe("import coverage: files", () => {
  test("Word: headings, lists, tables, title and author", async () => {
    const item = await addSource(await tempLibrary(), file("notes.docx"));
    expect(item.meta.type).toBe("article");
    expect(item.meta.title).toBe("Retrieval practice notes");
    expect(item.meta.author).toBe("Ada Learner");
    expect(item.body).toContain("# Retrieval practice");
    expect(item.body).toContain("## Spacing");
    expect(item.body).toMatch(/^-\s+Short gaps first$/m);
    expect(item.body).toContain("| Retrieval practice | 0.61 |");
    expect(item.body).toContain("Mix problem types");
  });

  test("Word: code keeps its lines and indent, fenced, and comments come along (F177, F187)", async () => {
    // Made for Ore with Pandoc (docs/reviews/2026-11-14-codex-sweep-2/fixtures/make-fixtures.py).
    const item = await addSource(await tempLibrary(), file("word-code.docx"));
    expect(item.meta.title).toBe("Office Learning");
    expect(item.meta.author).toBe("Ore Fixture Author");
    expect(item.body).toContain("START OFFICE: retrieval improves memory.");
    expect(item.body).toContain("# Final lesson");
    expect(item.body).toContain("```\ndef learn():\n    return 42\n```");
    expect(item.body).toContain("| Recall | 9 |");
    expect(item.body).toContain("COMMENT EVIDENCE: check the study sample.");
    expect(item.body).toContain("END OFFICE: practice tomorrow.");
  });

  test("Word: a never-titled file (Word's \"Document1\") is titled by its first heading", async () => {
    const item = await addSource(await tempLibrary(), file("document1.docx"));
    expect(item.meta.title).toBe("Retrieval practice");
    expect(item.meta.author).toBe("Ada Learner");
    // The same filter serves PDFs and EPUBs: a tool's or file's name is no title.
    for (const junk of ["Document1", "Untitled", "Untitled document", "Microsoft Word - draft.docx", "PowerPoint Presentation", "Presentation 2", "1706", "paper.pdf", "  "]) expect(cleanTitle(junk)).toBeUndefined();
    expect(cleanTitle("Untitled-1")).toBeUndefined();
    for (const real of ["Document design", "Microsoft Word 2019 Step by Step", "Untitled Goose Game: a postmortem"]) expect(cleanTitle(real)).toBe(real);
    expect(cleanTitle("1984", { numbers: true })).toBe("1984"); // a book's own title (EPUB)
    expect(cleanTitle(" Retrieval  practice ")).toBe("Retrieval practice");
  });

  test("a .txt of notes keeps the lines its writer ended; one an editor filled to a width keeps its paragraphs", async () => {
    const lib = await tempLibrary();
    const dir = mkdtempSync(join(tmpdir(), "ore-notes-"));
    const add = async (name: string, text: string) => {
      writeFileSync(join(dir, name), text);
      return (await addSource(lib, join(dir, name))).body;
    };
    const notes = "Notes from the bridge book, which had to go back to the library on Friday\n\n2. The vote\n   30 by lot -> 9 -> 40\n   No family could plan that far ahead, since nobody knew who would choose in the end.\n- the doge swore an oath\n- his family paid\n";
    expect(await add("notes.txt", notes)).toContain("2. The vote  \n   30 by lot -> 9 -> 40  \n   No family could plan that far ahead, since nobody knew who would choose in the end.\n- the doge swore an oath\n- his family paid\n");
    const filled = "The river is low in June, and the towpath is dry as far as the old mill\nwhere the ferry used to cross. In winter the water comes up to the second\nstep and the ferry stays tied to its post until the ice has gone from the\nweir.\n";
    expect((await add("filled.txt", filled)).trim()).toBe(filled.trim());
  });

  test("a .txt of notes keeps lines set in columns, a gloss under its words, and no others", async () => {
    // Month 6: a learner's Turkish notes, written here with other words. Every run of blanks shrank to one.
    const lib = await tempLibrary();
    const path = join(mkdtempSync(join(tmpdir(), "ore-notes-")), "notes.txt");
    writeFileSync(path, `Finnish, from Aino's lessons\n\n1. Order\nAino  kirja-n   lu-ki.\nAino  book-ACC  read-PST\n'Aino read the book.'\nThe verb is last here.  It need not be.\nIt can move.  Ask her.\n\n-  first a word\n-  then an ending\n`);
    const { body } = await addSource(lib, path);
    expect(body).toContain("1. Order\n```\nAino  kirja-n   lu-ki.\nAino  book-ACC  read-PST\n```\n'Aino read the book.'  \nThe verb is last here.  It need not be.\nIt can move.  Ask her.\n\n-  first a word\n-  then an ending");
    // Blanks typed by a slip line up with nothing.
    const slips = join(mkdtempSync(join(tmpdir(), "ore-notes-")), "slips.txt");
    writeFileSync(slips, `Slips\n\nThe keeper counts  the boats at dusk.\nShe writes the number on the  board.\n`);
    expect((await addSource(lib, slips)).body).not.toContain("```");
  });

  test("Word: a footnote's mark is its note's, a comment's says it is one and who wrote it, and struck-out words and a gloss's small capitals stay so", async () => {
    // Month 6: a lesson plan from Google Docs. Footnote 1 and comment 1 were both a bare "[1]", over two dead lists.
    const src = unzipSync(readFileSync(file("word-code.docx")));
    const run = (words: string, props = "") => `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${words}</w:t></w:r>`;
    const line = `<w:p>${run("Not ")}${run("the tide are high", "<w:strike/>")}${run(". read-")}${run("pst", "<w:smallCaps/>")}${run(" by ")}${run("Reed", "<w:smallCaps/>")}</w:p>`;
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace("<w:body>", `<w:body>${line}`));
    const { body } = await docxToDoc(zipSync(src));
    expect(body).toStartWith("Not ~~the tide are high~~. read-PST by Reed\n");
    expect(body).toContain("retrieval improves memory.[^1]");
    expect(body).toContain("Commented learning passage.[^comment-1]");
    expect(body).toEndWith("\n\n[^1]: FOOTNOTE EVIDENCE: spacing separates practice.\n\n[^comment-1]: Reviewer: COMMENT EVIDENCE: check the study sample.\n");
    // A comment on a raised 2 leaves the 2.
    const up = '<w:vertAlign w:val="superscript"/>';
    for (const props of [up, ""]) {
      const raised = strFromU8(src["word/document.xml"]!).replace("<w:body>", `<w:body><w:p>${run("E = mc")}${run("2", up)}<w:r><w:rPr>${props}</w:rPr><w:commentReference w:id="0"/></w:r></w:p>`);
      expect((await docxToDoc(zipSync({ ...src, "word/document.xml": strToU8(raised) }))).body).toMatch(/^E = mc²\[\^comment-\d\]$/m);
    }
  });

  test("Word: a list that starts some levels in has no empty bullets, and a dash and a login name no one", async () => {
    // Harvard's coding manual for its food questionnaire: titled "-" by "tmassood".
    const src = unzipSync(readFileSync(file("document1.docx")));
    src["word/numbering.xml"] = strToU8(`<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1">${[0, 1, 2, 3].map((n) => `<w:lvl w:ilvl="${n}"><w:numFmt w:val="bullet"/></w:lvl>`).join("")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>`);
    const item = (level: number, words: string) => `<w:p><w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>${words}</w:t></w:r></w:p>`;
    const plain = `<w:p><w:r><w:t>If the participant left it blank:</w:t></w:r></w:p>`;
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace("<w:body>", `<w:body>${plain}${item(3, "code the first")}${item(3, "or use 999")}${plain}${item(0, "fill the bubble")}${item(2, "beside the question")}`));
    src["docProps/core.xml"] = strToU8(strFromU8(src["docProps/core.xml"]!).replace("Document1", "-").replace("Ada Learner", "tmassood"));
    const { title, author, body } = await docxToDoc(zipSync(src));
    expect(body).toMatch(/blank:\n\n- +code the first\n- +or use 999\n\nIf the participant left it blank:\n\n- +fill the bubble\n +- +beside the question\n/);
    expect(title).toBe("Retrieval practice");
    expect(author).toBeUndefined();
    // Steps set one level in stay numbered.
    src["word/numbering.xml"] = strToU8(strFromU8(src["word/numbering.xml"]!).replaceAll('"bullet"', '"decimal"'));
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replaceAll('w:val="3"', 'w:val="1"'));
    expect((await docxToDoc(zipSync(src))).body).toMatch(/blank:\n\n1\. +code the first\n2\. +or use 999\n/);
  });

  test("Word: raised and lowered characters stay so, and steps go on after a list set under one of them", async () => {
    const src = unzipSync(readFileSync(file("document1.docx")));
    const lists = [["ListNumber", "List Number", "decimal"], ["ListBullet2", "List Bullet 2", "bullet"]] as const;
    src["word/numbering.xml"] = strToU8(`<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${lists.map(([id, , kind], n) => `<w:abstractNum w:abstractNumId="${n}"><w:lvl w:ilvl="0"><w:numFmt w:val="${kind}"/><w:pStyle w:val="${id}"/></w:lvl></w:abstractNum>`).join("")}${lists.map((_, n) => `<w:num w:numId="${n + 1}"><w:abstractNumId w:val="${n}"/></w:num>`).join("")}</w:numbering>`);
    src["word/styles.xml"] = strToU8(strFromU8(src["word/styles.xml"]!).replace("</w:styles>", `${lists.map(([id, name], n) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:pPr><w:numPr><w:numId w:val="${n + 1}"/></w:numPr></w:pPr></w:style>`).join("")}</w:styles>`));
    const line = (style: string, words: string) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t>${words}</w:t></w:r></w:p>`;
    const set = (to: string, words: string) => `</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="${to}"/></w:rPr><w:t>${words}</w:t></w:r><w:r><w:t xml:space="preserve">`;
    const steps = [line("ListNumber", "Sample the soil."), line("ListNumber", "Spread the hay."), line("ListBullet2", "cut it in July"), line("ListBullet2", "spread it in a day"), line("ListNumber", "Mow in August.")].join("");
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace("<w:body>", `<w:body>${line("Normal", `At 8 kg ha${set("superscript", "−1")} of P${set("subscript", "2")}O${set("subscript", "5")}.`)}${steps}`));
    const { body } = await docxToDoc(zipSync(src));
    expect(body).toStartWith("At 8 kg ha⁻¹ of P₂O₅.\n");
    expect(body).toMatch(/\n1\. +Sample the soil\.\n2\. +Spread the hay\.\n +- +cut it in July\n +- +spread it in a day\n3\. +Mow in August\.\n/);
  });

  test("Word: the line in the Title style names the source, not its first section's heading, and stands once", async () => {
    const src = unzipSync(readFileSync(file("document1.docx")));
    const style = (name: string, words: string) => `<w:p><w:pPr><w:pStyle w:val="${name}"/></w:pPr><w:r><w:t>${words}</w:t></w:r></w:p>`;
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace("<w:body>", `<w:body>${style("Title", "How I study the tides")}${style("Normal", "Four evenings, in order.")}`));
    const { title, body } = await docxToDoc(zipSync(src));
    expect(title).toBe("How I study the tides");
    expect(body).toStartWith("Four evenings, in order.\n\n# Retrieval practice");
    // A power in it stays one (Codex's review).
    const plainTitle = style("Title", "How I study the tides");
    const power = strToU8(strFromU8(src["word/document.xml"]!).replace(plainTitle, plainTitle.replace("How I study the tides</w:t></w:r>", 'Calculating 10</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r>')));
    expect((await docxToDoc(zipSync({ ...src, "word/document.xml": power }))).title).toBe("Calculating 10²");
    // A title over two paragraphs keeps them apart.
    src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace(style("Title", "How I study the tides"), style("Title", "Part one") + style("Title", "Research methods")));
    expect(await docxToDoc(zipSync(src))).toMatchObject({ title: "Part one", body: expect.stringMatching(/^Research methods\n\nFour evenings/) });
  });

  test("Word: a title with a formula or a note on it is named without their marks, and its line keeps both", async () => {
    const src = unzipSync(readFileSync(file("document1.docx")));
    const doc = strFromU8(src["word/document.xml"]!);
    const named = async (runs: string) => {
      src["word/document.xml"] = strToU8(doc.replace("<w:body>", `<w:body><w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${runs}</w:p>`));
      src["word/footnotes.xml"] = strToU8(`<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="5"><w:p><w:r><w:t>With thanks to the keeper.</w:t></w:r></w:p></w:footnote></w:footnotes>`);
      return docxToDoc(zipSync(src));
    };
    const formula = await named(`<w:r><w:t xml:space="preserve">Decay of </w:t></w:r><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x</m:t></m:r></m:oMath>`);
    expect(formula.title).toBe("Decay of x");
    expect(formula.body).toStartWith("Decay of $$x$$");
    const note = await named(`<w:r><w:t>My paper</w:t></w:r><w:r><w:footnoteReference w:id="5"/></w:r>`);
    expect(note.title).toBe("My paper");
    expect(note.body).toStartWith("My paper");
    expect(note.body).toContain("With thanks to the keeper.");
    // A chart set in the title's line stays there, and is no part of the name.
    src["word/_rels/document.xml.rels"] = strToU8(strFromU8(src["word/_rels/document.xml.rels"]!).replace("</Relationships>", '<Relationship Id="rId77" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>'));
    src["word/charts/chart1.xml"] = unzipSync(readFileSync(file("charts.xlsx")))["xl/charts/chart1.xml"]!;
    const chart = await named(`<w:r><w:t xml:space="preserve">Seasonal growth </w:t></w:r><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId77"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`);
    expect(chart.title).toBe("Seasonal growth");
    expect(chart.body).toMatch(/^Seasonal growth !\[Pots by month\]\(assets\/\w+\.svg\)/);
  });

  test("PowerPoint: each slide's title, text and speaker notes, in order", async () => {
    const item = await addSource(await tempLibrary(), file("deck.pptx"));
    expect(item.meta.title).toBe("How memory works");
    expect(item.meta.author).toBeUndefined(); // "python-pptx" is the tool, not a person
    const slides = item.body.split(/<!-- slide \d+ -->/).filter((s) => s.trim());
    expect(slides.map((s) => s.match(/^## (.+)$/m)?.[1])).toEqual(["Encoding", "Storage", "Retrieval"]);
    expect(item.body).toContain("- Attention decides what gets in\n  - Sub point for Encoding");
    expect(item.body).toContain("> **Speaker notes:** Start with the cocktail party example.");
    expect(slides[1]).not.toContain("Speaker notes");
  });

  test("PDF: title from page 1 when the metadata has only a number, headings for the outline", async () => {
    const item = await addSource(await tempLibrary(), file("paper.pdf"));
    expect(item.meta.type).toBe("pdf");
    expect(item.meta.title).toBe("Retrieval practice");
    expect(item.body).toContain("<!-- page 1 -->");
    expect(item.body.match(/^#{2,3} .+$/gm)).toEqual(["### Retrieval practice", "### Spacing", "### Interleaving"]);
    expect(item.body).toContain("Testing yourself beats rereading");
  });

  test("PDF: a textbook page without its margin notes, running heads or page numbers", async () => {
    // Laid out like a dvips textbook (AIMA): blue glossary terms in the margin beside the line that
    // defines them, "2  Chapter 1  Learning" over each page, numbered headings barely larger than
    // the body, bullets and footnotes.
    const item = await addSource(await tempLibrary(), file("textbook.pdf"));
    expect(item.meta.title).toBe("Chapter 1: Learning"); // not "chap01.dvi"
    expect(item.body).toContain("because **memory** is so central"); // a bold term stays bold
    const b = item.body.replace(/\*\*/g, "");
    for (const said of ["because memory is so central", "The study of learning science tries", "practise retrieval, pulling", "The testing effect, found again", "This spacing effect is among", "called interleaving, helps"]) expect(b).toContain(said);
    for (const note of ["Memory", "Learning science", "Retrieval,", "Testing effect", "Free recall", "Cued recall", "Practice testing", "Spacing effect", "Interleaving"]) expect(b).not.toContain(note);
    expect(b).not.toContain("Chapter 1 Learning");
    expect(b).not.toContain("Section 1.1 Why Retrieval Works");
    expect(b).not.toMatch(/^\d$/m);
    expect(b.match(/^#{2,3} .+$/gm)).toEqual(["## LEARNING", "### 1.1 Why Retrieval Works", "### 1.1.1 Testing beats rereading", "### 1.1.2 Spacing out sessions"]);
    expect(b).toContain("A test can take many forms:\n\n- free recall to write down all you remember;\n\n- cued recall to answer from a prompt or a question;\n\n- practice testing to work through problems without the answers in view.\n\nEach one asks");
    expect(b).toContain("it does not.\n\n1 Ebbinghaus measured the curve on himself in the 1880s, with lists of nonsense syllables.\n\n2 A later replication");
  });

  test("PDF: bullets set in a symbol font (Word's) are a list, an item's second line with it", async () => {
    // symbol-bullets.pdf (make-symbol-bullets-pdf.py): each bullet reads as U+F0B7, a private-use letter, not "•";
    // the list came in as one paragraph with a square before each item (real-use round 9).
    const item = await addSource(await tempLibrary(), file("symbol-bullets.pdf"));
    expect(item.meta.title).toBe("Three Habits of a Tidy Workshop");
    expect(item.meta.author).toBe("Ines Okafor");
    expect(item.body).toContain("The three below are the ones most shops agree on.\n\n- They put each tool back before picking up the next.\n");
    expect(item.body).toContain("- They sweep the floor at the end of every job, so the next one starts on a clean bench and nothing small goes missing in the dust.\n");
    expect(item.body).toContain("- They label every drawer on its front.\n\nNone of the three takes long, which is why they are easy to put off.");
    expect(item.body).not.toMatch(/[\uF000-\uF0FF]/);
  });

  test("PDF: a handout's numbered items and the points under a point are lists, its labels stand apart, and page 1 names it", async () => {
    // handout.pdf (make-handout-pdf.py): numbers set a point larger than their words made each item a heading cut at
    // the line's end, points under a point ran into it, and the title was a working file's name (month rehearsal).
    const item = await addSource(await tempLibrary(), file("handout.pdf"));
    expect(item.meta.title).toBe("Reading Group Guide");
    const b = item.body;
    expect(b.match(/^#+ .*$/gm)).toEqual(["## Reading Group Guide", "## 1) Pick the book", "### What makes a good book for a group?", "## 2) Lead the evening", "### How should the evening go?", "## 3) Send a note"]);
    expect(b).toContain("the groups we know:\n\n1. Start with one question everybody can answer, whether or not they finished.\n\n2. Read one page aloud.\n\n3. Ask who disagrees, and give the quietest person in the room the first chance to answer it.\n\nWhatever order");
    expect(b).toContain("1. The point of the evening is to understand the book together, not to show who has read the most. A quiz has no place in it.\n");
    expect(b).toContain("2. The leader speaks least.\n\n*Snacks*\n\nFood helps more than you would think.\n\n");
    // Points under a point are part of its item, with no blank line between: the Reader cuts a long text only at one.
    expect(b).toContain("- Ask what people can eat, and write the answers down.\n    - If somebody has an allergy, leave that food out for the whole evening, and not only at one end of the table.\n    - If you are not sure, bring fruit.\n        - Wash it first.\n\n- Put the plates away");
    expect(b).toContain("two questions:\n\n*Is it short enough?*\n\nA group reads");
  });

  test("PDF: a report set double-spaced keeps its paragraphs whole beside notes set close, and its references apart", async () => {
    // double-spaced.pdf (make-double-spaced-pdf.py): the notes' close lines set the measure, so each line of the text
    // was a paragraph of its own (import review: a Federal Reserve speech, 121 breaks inside sentences).
    const item = await addSource(await tempLibrary(), file("double-spaced.pdf"));
    expect(item.meta).toMatchObject({ title: "The Price of a Late Ferry", author: "Marit Oduya" });
    const paras = item.body.split("\n\n").filter((p) => !p.startsWith("<!--"));
    expect(paras.map((p) => p.slice(0, 14))).toEqual(["### The Price ", "Every crossing", "Most of the re", "1 The logs are", "The boats that", "### What the P", "We do not say ", "2 The lighthou", "### References", "Abara, Chidi, ", "Brandt, Oskar,", "Dahl, Ingrid, "]);
    expect(paras[1]).toEndWith("the hour it left, and the reason the captain gave.");
    expect(item.body).not.toContain("- 2 -"); // its page numbers
    expect(paras.at(-1)!.trimEnd()).toEndWith("nine northern harbours, Review of Coastal Affairs 41, 77-102.");
  });

  test("PDF: a journal article's paragraphs stand apart and run on over its columns, pages, pictures and pull quotes", async () => {
    // journal.pdf (make-journal-pdf.py): paragraphs told apart by a small indent came in as page-long blocks, each
    // column's end broke a sentence, the running head and a list's items were glued to the words before them, and the
    // abstract began inside its heading (month rehearsal: PLOS ONE, eLife, Frontiers, American Educator).
    const item = await addSource(await tempLibrary(), file("journal.pdf"));
    expect(item.meta).toMatchObject({ title: "What a Tide Table Leaves Out", author: "Ines Okafor, Tomas Reyes" });
    const b = item.body;
    expect(b.match(/^#+ .*$/gm)).toEqual(["## What a Tide Table Leaves Out", "### Abstract"]);
    expect(b).toContain("### Abstract\n\nA tide table gives the hour of high water and says nothing of the wind that holds it back.");
    expect(b).toContain("\n\nThe harbour of Ness has kept a tide table since the first stone");
    expect(b).toContain("not blamed for it.\n\nWe began with a painted staff");
    expect(b).toContain("the water stood in the harbour long after the table had sent it out."); // over a picture
    expect(b).toContain("A table is a promise made a year ahead, and the wind makes none.\n\nWhat follows"); // over a column
    expect(b).toContain("- The wind of the day before.\n\n- The height of the river after rain.\n\n- The name of whoever read the staff.\n\nNone of these is new.");
    expect(b).toContain("one number is what he was given for forty years by people who knew better.\n\n*A table is a promise made a year ahead, and the wind makes no promises at all.*\n\n<!-- page 2 -->\n\nWe do not propose");
    expect(b).not.toContain("HARBOUR STUDIES");
    // Past a table's caption set as large as the text, and a drawn figure, with a word broken at the foot of the page.
    const line: Drawn = [10, "The pilots of Ness read a non-standard table, and set it beside the old one each spring."];
    const labels: Drawn[] = ["Ebb", "Flood", "0", "5", "10", "15", "Hours", "Boats", "Neap"].map((w, i) => [10, w, { down: 24, x: 90 + (i % 4) * 90 }]);
    const { body } = await pdfToDoc(drawn([
      [line, line, line, line, [10, "On every chart they have drawn of it, the shape of the harbour is non-"]],
      [[10, "Table 3. The hour at which each boat left"], [10, "Euclidean, and no two of them agree on where its wall ends. What they share is a language model-", { down: 40 }], line],
      [line, [10, "A pilot who knows the wind keeps to a way of model-"], ...labels, [10, "Figure 2. The boats that left on each of the tides", { down: 40 }], [10, "ling that is his own.", { down: 40 }], line],
    ]));
    expect(body).toContain("the shape of the harbour is non-Euclidean, and no two");
    expect(body).toContain("keeps to a way of modelling that is his own.");
    expect(body).toMatch(/^Table 3\. The hour at which each boat left$/m);
  });

  // Import review: ResNet's and GPT-3's papers had a table's cells in the middle of a sentence, and the rest of the sentence on the cells.
  test("PDF: a sentence that runs on past a table is joined to its own end, never to the table's cells", async () => {
    const { body } = await pdfToDoc(drawn([
      [...dusk(5), [10, "Over both summers we have observed the slower crews lose the"]],
      [[10, "plain crews 18 boats 27.94 27.88 34 boats 28.54 25.03"], [10, "Table 2. Races lost (%) by the crews of each club in both summers."], [10, "crew Ness 2019 Holm 2020 best 12 14 19 21", { down: 30 }], [10, "races they had trained for, and the quicker ones win them.", { down: 30 }], ...dusk(4)],
    ]));
    expect(body).toContain("slower crews lose the races they had trained for, and the quicker ones win them.");
    expect(body).toMatch(/^plain crews 18 boats/m);
    expect(body).toMatch(/best 12 14 19 21$/m);
    // Under the text's last line, cells past its edge are no note beside it.
    expect((await pdfToDoc(drawn([[...dusk(6), [8, "Ness 12 boats", { down: 30 }], [8, "Holm 14 boats", { down: 0, x: 500 }]]]))).body).toContain("Ness 12 boats Holm 14 boats");
  });

  // Real-use month: a designed guide's headings are drawn after all its text, so its myths stood under no "Common
  // misconceptions" and read as facts, and an old journal's page ended with its own top.
  test("PDF: a heading drawn after the text stands over its own column, in a guide whose references outweigh its text", async () => {
    const left = Array.from({ length: 6 }, (_, i): Drawn => [10, `Myth ${i + 1}: a tide waits for a boat.`, i ? {} : { down: 60 }]);
    const right = Array.from({ length: 6 }, (_, i): Drawn => [10, `Fact ${i + 1}: no tide has ever waited.`, i ? { x: 330 } : { down: -40, x: 330 }]);
    const guide: Drawn[] = [...left, ...right, [14, "What people believe", { down: -100 }], [14, "What the tables show", { down: 20, x: 330 }]];
    const sources = Array.from({ length: 80 }, (_, i): Drawn => [7, `${i + 1} Okafor, I. (2019). The tides of Ness and the boats that missed them, a table for each year, with notes on the wind and rain.`]);
    const { body } = await pdfToDoc(drawn([guide, dusk(20), dusk(20), [[12, "Sources"], ...sources]]));
    expect(body).toMatch(/### What people believe\n\nMyth 1[^#]*Myth 6[^#]*### What the tables show\n\nFact 1[^#]*Fact 6/);
    expect(body.match(/^#+ .*$/gm)).toEqual(["### What people believe", "### What the tables show", "### Sources"]);
    // A box's large number is no word of the question beside it.
    expect((await pdfToDoc(drawn([[...dusk(4), [16, "How do crews learn", { down: 40, x: 140 }], [16, "a new knot?", { x: 140 }], [50, "2", { down: 7, x: 72 }], [10, DUSK, { down: 60 }], ...dusk(4)]]))).body).toMatch(/^#+ How do crews learn a new knot\?$/m);
  });

  test("PDF: a bullet in Word's private letters is a list, a row of note marks is marks, and a power stands on a lowered letter", async () => {
    const mark = (down: number): Drawn => [10, "l", { down, font: "Wingdings-Regular" }];
    const { body } = await pdfToDoc(drawn([[...dusk(4),
      mark(24), [10, "Sweep the deck.", { down: 0, x: 90 }], mark(14), [10, "Coil the ropes.", { down: 0, x: 90 }],
      [10, "Rest helps the hands", { down: 30 }], [6, "2,3", { down: -4, x: 166 }], [10, "and the effect was n", { down: 4, x: 180 }], [6, "p", { down: 2, x: 269 }], [6, "2", { down: -5, x: 272.5, font: "Times-Roman" }], [10, "= 0.12 in all.", { down: 3, x: 280 }], ...dusk(4), [7, "2 Okafor kept the first board.", { down: 40 }], [7, "3 Reyes kept the next one."]]]));
    expect(body).toContain("- Sweep the deck.\n\n- Coil the ropes.");
    expect(body).toMatch(/Rest helps the hands\[\^2\]\[\^3\] ?and the effect was n ?p² ?= 0\.12 in all\./);
  });

  test("PDF: a raised citation, range or list of them is every note it names, and stays as printed where the page has no such notes", async () => {
    // The Science of Learning (Deans for Impact): "2,3,4" after a sentence, its references at the end, went altogether.
    const cited = (words: string, mark: string, x: number, wide = 30): Drawn[] => [[10, words], [6, mark, { down: -4, x }], [10, "and the crews agreed.", { down: 4, x: x + wide }]];
    const { body } = await pdfToDoc(drawn([
      [...dusk(4), ...cited("Rest helps the hands", "1-3", 166, 9), ...dusk(4), [7, "1 Okafor kept the first board.", { down: 40 }], [7, "2 Reyes kept the next one."], [7, "3 Bell kept the last one."]],
      [...dusk(4), ...cited("Rest helps the hands", "11-13", 166), ...cited("It was so in 1950.", "14,15", 150), ...cited("Rest helps the hands", "12", 166), ...dusk(4)],
    ]));
    expect(body).toMatch(/Rest helps the hands\[\^1\]\[\^2\]\[\^3\] and/);
    for (const note of ["[^1]: Okafor", "[^2]: Reyes", "[^3]: Bell"]) expect(body).toContain(note);
    expect(body).toMatch(/Rest helps the hands¹¹⁻¹³ ?and/);
    expect(body).toMatch(/It was so in 1950\.¹⁴,¹⁵ ?and/);
    expect(body).toMatch(/Rest helps the hands¹² ?and/);
    // A range too long to be one, or none, is no two notes, though the page has them; nor is "01" note 1.
    const odd = (await pdfToDoc(drawn([[...dusk(4), ...["1-51", "2,1-51", "2-1", "01"].flatMap((t) => cited("Rest helps the hands", t, 166)), ...cited("Rest helps the hands", "1,2", 166), ...dusk(4), [7, "1 Okafor kept the first board.", { down: 40 }], [7, "2 Reyes kept the next one."], [7, "51 Bell kept the last one."]]]))).body;
    for (const kept of ["¹⁻⁵¹", "²,¹⁻⁵¹", "²⁻¹", "⁰¹", "[^1][^2]"]) expect(odd).toMatch(new RegExp(`hands${kept.replace(/[[\]^]/g, "\\$&")} ?and`));
  });

  // Speech and Language Processing's "log₂ P" read as "log² P": its line starts on the foot of a fraction, lower than the 2.
  test("PDF: a lowered number is no power on a line that starts on a fraction's foot, and a raised one still is", async () => {
    const { body } = await pdfToDoc(drawn([[...dusk(4), [10, "8", { down: 40, x: 72 }], [10, "log", { down: -7, x: 80 }], [7, "2", { down: 2.5, x: 93.5 }], [10, "p + 5", { down: -2.5, x: 100 }], [7, "2", { down: -4, x: 122.7 }], [10, "boats", { down: 4, x: 130 }], ...dusk(4)]]));
    expect(body).toMatch(/8 ?log2 ?p \+ 5² ?boats/);
  });

  // 31 of 285 notes in 130 papers were none: an axis, a piece of a formula; and "ax²" cited a note 2.
  test("PDF: a power on a formula's letters cites no note, and an axis or a piece of a formula at a page's foot is none", async () => {
    const curve: Drawn[] = [[10, "The curve", { down: 14 }], [10, "ax", { down: 0, x: 130, font: "CMMI10" }], [6, "2", { down: -4, x: 140.7 }], [10, "bends once.", { down: 4, x: 150 }]];
    const cited = (n: string): Drawn[] => [[10, "Rest helps the hands", { down: 14 }], [6, n, { down: -4, x: 166 }], [10, "and the crews agreed.", { down: 4, x: 180 }]];
    const { body } = await pdfToDoc(drawn([[...dusk(4), ...curve, ...cited("1"), ...cited("3"), ...cited("4"), ...dusk(4), [7, "1 150 300 450 Badge amount", { down: 40 }], [7, "2 Okafor kept the first board."], [7, "3 = pB 1"], [7, "4 42 U.S.C. at 7."]]]));
    expect(body).toMatch(/The curve ax² ?bends once\./);
    expect(body).toMatch(/hands¹ ?and .*hands³ ?and .*hands\[\^4\] ?and/s);
    expect(body.match(/^\[\^\d+\]: .*$/gm)).toEqual(["[^4]: 42 U.S.C. at 7."]);
    for (const note of ["Id.", "p. 12.", "pp. 10-12.", "p < 0.05.", "5 U.S. 137."]) {
      const { body } = await pdfToDoc(drawn([[...dusk(4), ...cited("1"), ...dusk(4), [7, `1 ${note}`, { down: 40 }]]]));
      expect(body).toMatch(/hands\[\^1\]/);
      expect(body.replaceAll("\\", "")).toContain(`[^1]: ${note}`);
    }
  });

  test("PDF: a term in bold that opens its line after a sentence's end opens a paragraph", async () => {
    // Word: six techniques, one under the other with no gap between, were one paragraph.
    const term = (words: string, rest: string): Drawn[] => [[10, words, { font: "Helvetica-Bold" }], [10, rest, { down: 0, x: 170 }], [10, "ask each crew to say what they saw, and write it on the board."]];
    const { body } = await pdfToDoc(drawn([[...dusk(3), ...term("The Long Pause", "\x97 Stop for two minutes and"), ...term("One Rope Each:", "Give out the ropes and"), ...dusk(3), [10, "Figure 3. The crews of the coast.", { down: 30 }], ...term("Top Row:", "the northern ones.")]]));
    expect(body).toMatch(/^\*\*The Long Pause\*\* ?\u2014 ?Stop for two minutes and ask each crew .* on the board\.$/m);
    expect(body).toMatch(/^\*\*One Rope Each:\*\* ?Give out the ropes and/m);
    expect(body).toMatch(/coast\. \*\*Top Row:/); // a caption's own
  });

  test("PDF: a printer's mark over the running head and a page number near the text go, a name cut by the page is joined, and a heading in another face is one", async () => {
    const page = (n: number, own: Drawn[], end: Drawn[] = []): Drawn[] => [[7, `CH05.qxp:HARBOUR_NEW 11/20/09 2:51 PM Page ${n}`, { down: 0 }], [9, "Harbours and the Real World", { down: 30 }], [9, String(n), { down: 0, x: 500 }], ...own.map((l, i): Drawn => (i ? l : [l[0], l[1], { ...l[2], down: 30 }])), ...dusk(6), ...end, [10, String(n + 3)]];
    const { body } = await pdfToDoc(drawn([page(56, [...dusk(2), [10.8, "Counting by night", { font: "Times-Roman" }]]), page(57, dusk(2)), page(58, dusk(2), [[10, "The first of them were Okafor and"]]), page(59, [[10, "Reyes, who counted by night."]])]));
    expect(body).not.toMatch(/qxp|Real World|^\d+$|door\. \d/m);
    expect(body.match(/^#+ .*$/gm)).toEqual(["### Counting by night"]);
    expect(body).toContain("Okafor and Reyes, who counted by night.");
  });

  test("PDF: words a placed figure's box hides are left out, and an outline a page early marks the heading itself", async () => {
    // draft-figure.pdf (make-layers-pdfs.py): MDPI papers said "Results" twice, with their draft's "FOR PEER REVIEW".
    const { body } = await addSource(await tempLibrary(), file("draft-figure.pdf"));
    expect(body).not.toMatch(/PEER REVIEW|2\. Results/);
    expect(body).toContain("Boats in the basin");
    expect(body.match(/^## .*$/gm)).toEqual(["## 1. Results", "## 2. Endings", "## 3. Sources"]);
  });

  test("PDF: a table in a scan says that its numbers may be misread", async () => {
    // scan-table.pdf (make-layers-pdfs.py): an old article's table came in as loose numbers, "17" as "I7", and nothing said so.
    const { body } = await addSource(await tempLibrary(), file("scan-table.pdf"));
    expect(body).toContain("[a table in a scan: its numbers may be misread. It is in the original]\n\nWith a rest I. II.\n\n13(Bu)");
    expect(body.match(/table in a scan/g)).toHaveLength(1);
  });

  test("PDF: the title and authors come from the page that has them: past JSTOR's sheet, past a part's opening page, or as the running head says", async () => {
    const jstor: Drawn[] = [[14, "Early Journal Content on JSTOR, Free to Anyone in the World"], [10, "This article is one of many digitized works."]];
    const old = await pdfToDoc(drawn([jstor, [[11, "MINOR STUDIES FROM THE HARBOUR"], [10, "XXII. THE EFFECT OF A REST BETWEEN REPETI-", { down: 24 }], [10, "TIONS ON THE LEARNING OF KNOTS."], [9, "By ADA BELL and M. REYES", { down: 24 }], ...dusk(8)]], { Title: "EJC Cover Page" }));
    expect(old.title).toBe("The effect of a rest between repetitions on the learning of knots");
    expect(old.body).not.toContain("JSTOR");
    const name = "Making Knots Hard, But in a Good Way";
    const part = await pdfToDoc(drawn([[[36, "Chapter"], [24, "Rope", { down: 50 }], [14, name, { down: 60 }], [12, "Ada Bell and Tomas Reyes"]], [[18, name], [12, "Ada B. Bell and Tomas Reyes", { down: 24 }], ...dusk(10)]]));
    expect([part.title, part.author]).toEqual([name, "Ada B. Bell, Tomas Reyes"]);
    const inside: Drawn[] = [[8, "THE SCIENCE OF KNOTS"], [10, "This is what The Science of Knots is for.", { down: 40 }], ...dusk(8)];
    expect((await pdfToDoc(drawn([[[20, "THE"], [48, "SCIENCE"], [30, "OF KNOTS"]], inside, inside, inside]))).title).toBe("The Science of Knots");
  });

  // Real-use month: a paper gave one of its three authors and no date, and a magazine's title held its author and issue.
  test("PDF: page 1's authors and its date of publication come in, and a title that is a whole reference is cut to its name", async () => {
    const abstract: Drawn[] = Array.from({ length: 6 }, (_, i) => [10, `Line ${i + 1} of the abstract, with words enough to be the text of a page.`]);
    const paper = (names: Drawn[], info: Record<string, string> = {}) => drawn([[[20, "What a tide table leaves out"], ...names, [9, "1 Institute of Tides, Lagos, 2 School of Harbours, Lisbon"], ...abstract, [8, "PUBLISHED 14 August 2024"]]], info);
    // Its file names only the first of them, with a space no eye tells from another.
    const path = join(mkdtempSync(join(tmpdir(), "ore-byline-")), "paper.pdf");
    writeFileSync(path, paper([[10, "Ines B. Okafor 1,2*, Tomas de la Cruz 1 and"], [10, "Mei Reyes 2"]], { Title: "What a tide table leaves out", Author: "Ines\u00a0B.\u00a0Okafor" }));
    expect((await addSource(await tempLibrary(), path)).meta).toMatchObject({ author: "Ines B. Okafor, Tomas de la Cruz, Mei Reyes", published: "14 August 2024" });
    // Names over their addresses, no comma between: which words are names is a guess, and a wrong author is worse than none.
    expect((await pdfToDoc(paper([[10, "Ines Okafor* Tide Institute"], [10, "Tomas Reyes* Harbour School"]]))).author).toBeUndefined();
    // Where they work, on the line under a "By" one, is no name.
    expect((await pdfToDoc(paper([[10, "By Ines Okafor and"], [10, "Tomas Reyes"], [10, "Lisbon University"]]))).author).toBe("Ines Okafor, Tomas Reyes");
    expect((await pdfToDoc(paper([[10, "By Ines Okafor"], [10, "and Tomas Reyes"], [10, "Lisbon University"]]))).author).toBe("Ines Okafor, Tomas Reyes");
    const reference = await pdfToDoc(paper([[10, "By Ines Okafor"]], { Title: "What a tide table leaves out, by Ines Okafor; Harbour Quarterly Vol. 36, No. 1, Spring 2012, HQ " }));
    expect([reference.title, reference.author]).toEqual(["What a tide table leaves out", "Ines Okafor"]);
    expect((await pdfToDoc(paper([], { Title: "Harbours, by land and by sea" }))).title).toBe("Harbours, by land and by sea");
  });

  // Month rehearsal, a clinician: Frontiers prints a figure over its caption at a page's top, and every one of them came in
  // after its page's text, right over the caption of the next.
  test("PDF: a figure stands by its own caption, wherever its page draws it, and one with none after the text", async () => {
    const page = (n: number, more: Drawn[] = []): Drawn[] => [[10, String(n), { picture: [300, 200], down: 230 }], [8, `FIGURE ${n} ${["Boats counted at dusk.", "Nights with no wind."][n - 1]}`, { down: 14 }], [10, DUSK, { down: 30 }], ...dusk(5), ...more];
    // Its panels drawn one over the other, a caption printed over its picture, and a photo of nothing named.
    const panels = ["a", "b"].map((c): Drawn => [10, c, { picture: [300, 80], down: 100 }]);
    const { body } = await pdfToDoc(drawn([page(1), page(2, [[10, "p", { picture: [90, 90], down: 200 }]]), [...panels, [8, "Figure 3. Two panels, one count.", { down: 14 }], [10, DUSK, { down: 30 }], ...dusk(5)], [...dusk(6), [8, "Figure 4. The board by the door.", { down: 24 }], [10, "d", { picture: [300, 150], down: 160 }], [10, DUSK, { down: 60 }], ...dusk(5)],
      // A caption in bold, as short as a heading.
      [...dusk(4), [10, "e", { picture: [300, 150], down: 170 }], [10, "Figure 5. The crews", { font: "Helvetica-Bold", down: 14 }], [10, DUSK, { down: 24 }], ...dusk(5)]]));
    const order = body.split("\n\n").flatMap((p) => p.replaceAll("*", "").match(/^(?:<!-- page|!\[\]|F\w+ \d|The keeper)/i)?.[0] ?? []);
    expect(order).toEqual(["<!-- page", "![]", "FIGURE 1", "The keeper", "<!-- page", "![]", "FIGURE 2", "The keeper", "![]", "<!-- page", "![]", "![]", "Figure 3", "The keeper", "<!-- page", "The keeper", "Figure 4", "![]", "The keeper", "<!-- page", "The keeper", "![]", "Figure 5", "The keeper"]);
  });

  // Month rehearsal, a clinician: a paper written in Word had "=" as "ൌ", "(" as "ሺ" and σ² as "𝜎ଶ" on every page.
  test("PDF: Word's formula font reads as its signs and letters, not as Indian script, and its powers stay on their line", async () => {
    const cambria = (words: string, x: number, size = 10, down = 0): Drawn => [size, words, { x, down, font: "Cambria" }];
    const { body } = await pdfToDoc(drawn([[...dusk(3), [10, "The boats are drawn as", { down: 40 }], cambria("y", 190), cambria("i", 195, 7, 2), cambria("~N(m, s", 198, 10, -2), cambria("2", 227, 7, -4), cambria("),", 231, 10, 4), [10, "the nights as", { x: 250, down: 0 }], cambria("x~N(0, 1)", 320),
      [10, "The gap is", { down: 24 }], cambria("(1 - a) = 0 + b < #", 130), [10, "and the spread is", { x: 230, down: 0 }], [10, "t", { x: 320, down: 0, font: "SymbolMT" }], ...dusk(3)]]));
    expect(body).toMatch(/drawn as ?yi ?\\~N\(m, s²\), ?the nights as ?x\\~N\(0, 1\)/);
    // On a page with no letter of that font the file names, too.
    const alone = await pdfToDoc(drawn([[...dusk(3), cambria("Night", 72)], [...dusk(3), [10, "and so", { down: 40 }], cambria("(i=2)", 130), ...dusk(3)]]));
    expect(alone.body).toContain("(i=2)");
    expect(body).toMatch(/The gap is ?\(1 − a\) = 0 \+ b < \ufffd ?and the spread is ?τ/);
    // Text set in Cambria whose letters the file names rightly stays as it is.
    const hebrew = await pdfToDoc(drawn([[...dusk(3), [10, "mely", { font: "Cambria-Roman", down: 40 }], ...dusk(3)]]));
    const own = await pdfToDoc(drawn([[...dusk(3), [10, "mely", { font: "Cambria-Hebrew", down: 40 }], ...dusk(3)]]));
    // Cambria Math has no Hebrew: there it is a sign nothing names, marked as one.
    const math = await pdfToDoc(strToU8(strFromU8(drawn([[...dusk(3), [10, "mely", { font: "Cambria-Hebrew", down: 40 }], ...dusk(3)]])).replaceAll("/BaseFont /Cambria ", "/BaseFont /CambriaMath ")));
    expect(math.body).not.toMatch(/[\u0590-\u05ff]/);
    expect(math.body).toContain("\ufffd");
    expect(own.body).toContain([..."ylem"].map((c) => String.fromCharCode(0x570 + c.charCodeAt(0))).join(""));
    expect(hebrew.body).toContain([..."ylem"].map((c) => String.fromCharCode(0x570 + c.charCodeAt(0))).join(""));
  });

  // Month rehearsal, a philosophy student: an MIT handout's 25 arguments were "(22) If P then Q P Q", premises and conclusion in one line.
  test("PDF: a line ended short of the text's edge stands alone: a laid-out argument's premises, a short heading, a table's rows", async () => {
    const prose = (n: number): Drawn[] => Array.from({ length: n }, () => [10, "and writes the number on the board by the door, where the crews can read it at night,"]);
    const argument = ["(1) If the bell rings then the boats are out", "The bell rings", "The boats are out"].map((words, i): Drawn => [10, words, { x: i ? 108 : 90 }]);
    const beside = ["The keeper counts the", "boats. Every crew of the", "Harbour School is there"].map((words, i): Drawn => [10, words, { down: i ? 12 : 30 }]);
    const rows = ["Night one 12 14 9", "Night two 11 15 8"].map((words, i): Drawn => [10, words, { down: i ? 12 : 30 }]);
    const { body } = await pdfToDoc(drawn([[...prose(8), ...argument, [10, "Here the keeper looks at the bell and the boats on every night of the year, by the"], ...prose(2), ...beside, [10, "and so on."], [10, "Counting the boats", { down: 30 }], [10, "The keeper counts the boats at dusk, when the last of the crews has come in"], ...prose(2), ...rows]]));
    expect(body).toContain("\n\n(1) If the bell rings then the boats are out\n\nThe bell rings\n\nThe boats are out\n\nHere the keeper looks");
    expect(body).toContain("The keeper counts the boats. Every crew of the Harbour School is there and so on."); // set narrow, not ended early
    expect(body).toContain("\n\nCounting the boats\n\nThe keeper counts the boats at dusk");
    expect(body).toContain("Night one 12 14 9\n\nNight two 11 15 8");
  });

  // The same rehearsal, a physiotherapist: MDPI's review of 22 pages, half of them tables in small type, had its licence box
  // among the authors, "3.5" and "3.5.1" in one line, and stars in a table's head.
  test("PDF: a review that is half small tables is read by its text's size: the box in the margin, the running head, the sections", async () => {
    const text = (n: number, first = 12): Drawn[] => Array.from({ length: n }, (_, i): Drawn => [10, i ? "and writes the number on the board by the door, where all can read it," : "The keeper counts the boats at dusk, when the last of them is in,", { x: 167, down: i ? 12 : first }]);
    const box = ["Citation: Bell, A.; Reyes, T.", "What a tide table leaves out.", "Licensee Harbour School, Lisbon."].map((words, i): Drawn => [7, words, { x: 36, down: i ? 12 : 100 }]);
    // Its tables hold more letters than its text, or fewer.
    for (const [rows, lines] of [[48, 20], [12, 45]] as const) {
    const cells = Array.from({ length: rows * 5 }, (_, i): Drawn => [8, `Crew ${i}, night ${i % 7}`, { x: 72 + (i % 5) * 95, down: i % 5 ? 0 : i ? 13 : 40 }]);
    const head = (n: number): Drawn[] => [[8, "J. Tide. Res. 2021, 10, 3836", { x: 36 }], [8, `${n} of 9`, { x: 440, down: 0 }]];
    const { body } = await pdfToDoc(drawn([[[18, "What a tide table leaves out", { x: 36 }], [10, "Ada Bell, Tomas Reyes and the crews of the coast", { x: 36, down: 20 }], ...box, ...Array.from({ length: 9 }, (_, i): Drawn => [8, `${i + 1} Harbour School, Quay Street, 1000 Lisbon, and every crew of the coast`, { x: 167, down: i ? 14 : -100 }]), ...text(3)],
      [...head(2), ...text(lines, 40)], [...head(3), [10, "3.5. Boats and Bells", { x: 167, down: 40 }], [10, "3.5.1. The Bells", { x: 167, down: 13 }], ...text(lines)], ...[4, 5, 6, 7, 8, 9].map((n) => [...head(n), ...cells])]));
    expect(body).not.toMatch(/J\. Tide\. Res|\d of 9/);
    expect(body.split("<!-- page 2")[0]).toContain("\n\nCitation: Bell, A.; Reyes, T. What a tide table leaves out. Licensee Harbour School, Lisbon.\n");
    expect(body).toContain("3.5. Boats and Bells\n\n3.5.1. The Bells\n\nThe keeper");
    }
    // Where the text's own lines are short, the long ones are its headings.
    const narrow = await pdfToDoc(drawn(Array.from({ length: 5 }, (_, n): Drawn[] => [[14, `What the keeper of the harbour saw on night ${n + 1}`, { down: 40 }], ...Array.from({ length: 30 }, (): Drawn => [10, "and the boats went out,"])])));
    expect(narrow.body.match(/^#+ What the keeper/gm)).toHaveLength(5);
    const three = await pdfToDoc(drawn(Array.from({ length: 5 }, (_, n): Drawn[] => [[14, `What the keeper of the harbour saw on night ${n + 1}`, { down: 40 }], ...Array.from({ length: 90 }, (_, i): Drawn => [10, "and the boats went out,", { x: 72 + (i % 3) * 160, down: i % 3 ? 0 : 12 }])])));
    expect(three.body.match(/^#+ What the keeper/gm)).toHaveLength(5);
    // Four short sections to a page: the headings hold a good share of its letters, and are still no text.
    const sections = await pdfToDoc(drawn(Array.from({ length: 5 }, (_, n) => [1, 2, 3, 4].flatMap((k): Drawn[] => [[14, `What the keeper of the harbour saw on night ${n * 4 + k}`, { down: 40 }], ...Array.from({ length: 12 }, (_, i): Drawn => [10, "and the boats went out,", { x: 72 + (i % 3) * 160, down: i % 3 ? 0 : i ? 12 : 24 }])]))));
    expect(sections.body.match(/^#+ What the keeper/gm)).toHaveLength(20);
    const twoLines = await pdfToDoc(drawn(Array.from({ length: 5 }, (_, n): Drawn[] => [[14, `What the keeper of the harbour saw ${["at night", "by day", "in May", "from afar", "last"][n]}`, { down: 40 }], [14, `when the boats of ${["Lisbon", "Porto", "Faro", "Aveiro", "Tavira"][n]} went out to sea`, { down: 16 }], ...Array.from({ length: 90 }, (_, i): Drawn => [10, "and the boats went out,", { x: 72 + (i % 3) * 160, down: i % 3 ? 0 : i ? 12 : 24 }])])));
    expect(twoLines.body.match(/^#+ What the keeper/gm)).toHaveLength(5);
  });

  // The same rehearsal: NICE's guideline had its copyright line and "Page 6 of 23" inside a recommendation on all 23 pages,
  // and its contents came in as rows of dots.
  test("PDF: a page foot in two rows with the page's number beside it goes, and a contents page loses its rows of dots", async () => {
    const foot = (n: number): Drawn[] => [[10, "(c) Harbour School 2026. All rights reserved. See harbour.example/terms-and-", { down: 60 }], [10, "conditions.", { down: 12 }], [10, `Page ${n} of`, { x: 510, down: -12 }], [10, "6", { x: 543, down: 12 }]];
    const entry = (words: string, page: string, x = 72): Drawn => [12, `${words} ${".".repeat(60 - words.length)} ${page}`, { x, down: 26 }];
    const { body } = await pdfToDoc(drawn([[[20, "Contents"], entry("Preface", "iv"), entry("The boats", "2"), [20, "Boats", { down: 60 }], ...dusk(6), ...foot(1)], ...[2, 3, 4, 5, 6].map((n) => [...dusk(8 + n), ...foot(n)])]));
    expect(body).toContain("## Contents\n\n- Preface iv\n- The boats 2\n\n");
    expect(body).not.toMatch(/All rights|conditions|Page \d|^6$/m);
    // A count that comes back on every page is the text's.
    const report = await pdfToDoc(drawn([1, 2, 3, 4, 5].map((n) => [[14, `Harbour ${"ABCDE"[n - 1]}`], ...dusk(6), [10, "50", { down: 40 }], [10, `boats came home on night ${"ABCDE"[n - 1]}`, { down: 40 }]])));
    expect(report.body.match(/^50$/gm)).toHaveLength(5);
  });

  // The same rehearsal: an MIT handout was named by its file's label, a transcript by its file's code, and a preprint's outline
  // opened with the names of the two files joined into it ("2019-06-30 Supporting Information").
  test("PDF: the title page 1 prints beats the file's label and names no chapter, and its authors are no heading", async () => {
    const page: Drawn[] = [[16, "24.09x Guide to Boats"], [12, "Ada Bell and Tomas Reyes", { down: 24 }], ...dusk(6, { down: 14 }), [10, "He keeps a ", { down: 14 }], [10, "log.", { font: "Helvetica-Bold", x: 126, down: 0 }], [10, "Evaluating boats", { font: "Helvetica-Bold", x: 260, down: 42 }], ...dusk(6, { down: 14 })];
    const { title, body } = await pdfToDoc(drawn([page, [[16, "Tables for the Guide"], ...dusk(6)]], { Title: "2409x guide to boats" }, ["2019-06-30 Handout", "2019-06-30 Supporting"]));
    expect(title).toBe("24.09x Guide to Boats");
    expect(body).toMatch(/^<!-- page 1 -->\n\n## 24\.09x Guide to Boats\n\nAda Bell and Tomas Reyes\n/);
    expect(body).toContain("\n\n### Evaluating boats\n\n");
    expect(body).not.toMatch(/chapter|2019/);
    // One writer over an address ("Satoshi Nakamoto"), and a pair under "(Extended Version)" (Raft): papers whose file names nobody.
    const by = async (...under: Drawn[]) => (await pdfToDoc(drawn([[[16, "How a Boat Is Counted"], ...under, ...dusk(8, { down: 20 })]]))).author;
    expect(await by([11, "Ada Bell", { down: 24 }], [10, "ada@boats.example", { down: 14 }])).toBe("Ada Bell");
    expect(await by([11, "Ada Bell", { down: 24 }])).toBeUndefined();
    expect(await by([14, "(Extended Version)", { down: 20 }], [11, "Ada Bell and Tomas Reyes", { down: 24 }])).toBe("Ada Bell, Tomas Reyes");
    const spoken = await pdfToDoc(drawn([[[11.2, "MITOCW | How To Count Boats by Ada Bell", { font: "Helvetica-Bold" }], ...dusk(4, { down: 21 })], dusk(4, { down: 21 })]));
    expect(spoken.title).toBe("How To Count Boats by Ada Bell");
  });

  test("PDF: a bold run's stars never show: a sign at its edge beside a letter goes outside it", async () => {
    const { body } = await pdfToDoc(drawn([[...dusk(2), [10, "Coefficient (", { font: "Helvetica-Bold", down: 30 }], [10, "b or B), the boats of the coast", { x: 130, down: 0 }], ...dusk(2)]]));
    expect(body).toMatch(/\*\*Coefficient\*\* \(b or B\)/);
  });

  test("PDF: a sentence goes on over the page's margin notes where the next page opens with its bracket", async () => {
    const page = (first: string): Drawn[] => [[10, first, { x: 220 }], ...Array.from({ length: 10 }, (): Drawn => [10, "and writes the number on the board by the door, where all may read it,", { x: 220 }]), [10, "which has an effect on the boats", { x: 220 }]];
    const { body } = await pdfToDoc(drawn([[...page("The keeper counts the boats at dusk, when the last of them is in,"), [7, "Reviewed by Ada Bell, Harbour School", { down: 0, x: 40 }]], page("(Bell et al., 1999; Reyes, 2008), on the crews and on their bells, as the")]));
    expect(body).toContain("which has an effect on the boats (Bell et al., 1999; Reyes, 2008), on the crews");
  });

  // Real-use month: a paper's page began with its reviewers, out of the margin, before its title.
  test("PDF: a page's margin notes come after its text, though its foot was read first", async () => {
    const text = Array.from({ length: 12 }, (_, i): Drawn => [10, `Line ${i + 1} of the abstract, with words enough to be the text of a page.`, { x: 220 }]);
    const { body } = await pdfToDoc(drawn([[[7, "01 tides.example", { down: 700, x: 220 }], [20, "What a tide table leaves out", { down: -680, x: 220 }], ...text, [7, "Reviewed by Ada Bell, Harbour School, Lisbon", { down: 0, x: 40 }]]]));
    expect(body.indexOf("What a tide table")).toBeGreaterThan(-1);
    expect(body.indexOf("Reviewed by Ada Bell")).toBeGreaterThan(body.indexOf("Line 12 of the abstract"));
  });

  // Real-use month: a study's figures, drawn in lines and letters, were 130 loose lines among its paragraphs (F2355
  // keeps the missing picture itself).
  test("PDF: a drawn figure's labels are one paragraph that says the figure is missing, and a formula's lines stay lines", async () => {
    const loose = (words: string[]): Drawn[] => words.map((w, i) => [8, w, { down: 24, x: 90 + (i % 4) * 90 }]);
    const labels = ["Wake first", "Sleep first", "0", "5", "10", "15", "Juggling blocks", "N = 16", "Cascades per block"];
    const formula = ["a = b", "c + d", "e + f", "g", "h", "i < j", "k", "m", "n + o"];
    const before = Array.from({ length: 12 }, (): Drawn => [10, "Healthy adults learned to juggle over three blocks, before and after a night of sleep."]);
    const caption = (words: string): Drawn => [9, words, { down: 40 }];
    const shows = "Figure 1. How many cascades each group threw in every block, on both of the days.";
    const steps = Array.from({ length: 9 }, (_, i) => `${i + 1}. Open box ${i + 1}`);
    // The last page has no caption, and its numbers no even step: an axis would say by itself that a chart is missing.
    const { body } = await pdfToDoc(drawn([[...before, ...loose(labels), caption(shows)], [...before, ...loose(formula), caption("Figure 2. The same.")], [...before, ...loose(steps), caption("Figure 3. The boxes.")], [...before, ...loose(labels.map((w) => (w === "15" ? "12" : w))), caption("Figure 1 shows how many cascades each group threw.")]]));
    expect(body).toContain(`[missing figure: it is in the original. Its words: ${labels.join(" · ")}]\n\nFigure 1.`);
    expect(body.match(/missing figure/g)).toHaveLength(1);
    for (const own of [formula, steps]) expect(body).toContain(own.join("\n\n"));
    // A caption that opens on its panel, a dash or a small letter is one.
    for (const opens of ["Figure 3. (a) Cascades in each block.", "Fig. 3 \x96 cascades in each block.", "FIG. 3. cascades in each block.", "Figure 3 (a) Cascades in each block."])
      expect((await pdfToDoc(drawn([[...before, ...loose(labels), caption(opens)]]))).body).toContain("[missing figure");
    // The heading over a figure, and the last word of a sentence begun on the page before, are none of its words.
    const over = await pdfToDoc(drawn([[...before, [10, "They threw fewer on the second day (as they did in the"]], [[10, "morning)."], ...loose(labels), caption(shows), ...before], [[10, "2.1 The second day"], ...loose(labels), caption(shows), ...before]], {}, ["Before", "On the day", "The second day"]));
    expect(over.body).toContain("as they did in the morning).");
    expect(over.body).toContain(`## 2.1 The second day\n\n[missing figure: it is in the original. Its words: ${labels.join(" · ")}]`);
    expect(over.body.match(/missing figure/g)).toHaveLength(2);
  });

  // Real-use month: a PLOS paper's doc.md held NUL characters for its minus signs, and its author invisible marks.
  test("PDF: a contents page whose dots run up to the page number keeps one entry per line", async () => {
    // The Dietary Guidelines for Americans: three of its contents pages in four came in as paragraphs of dots.
    const { body } = await pdfToDoc(drawn([[[16, "Table of Contents"], [10, "Setting the Boats Out ...................... 3", { down: 30 }], ...["Who Counts the Boats", "What the Board Is For"].map((t, i): Drawn => [10, `${t} ......................${i + 11}`, { x: 84 }]), [10, "Closing the Harbour ......................14"]], dusk(9)]));
    expect(body).toContain("- Setting the Boats Out 3\n  - Who Counts the Boats 11\n  - What the Board Is For 12\n- Closing the Harbour 14\n");
  });

  test("PDF: a full stop the file's own table can't name is read by its place in the font", async () => {
    // The Dietary Guidelines for Americans: every bold "." of its headings came in as "\ufffd" ("U\ufffdS\ufffd-Style").
    const table = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <20> <7E> <0020> endbfrange 1 beginbfchar <2E> <FFFD> endbfchar endcmap end";
    const file = strFromU8(drawn([[...dusk(3), [10, "Follow the U.S.-Style board at every tide.", { font: "Times-Roman", down: 40 }], ...dusk(3, { down: 40 })]]))
      .replace("/BaseFont /Times-Roman /Encoding", "/BaseFont /Times-Roman /ToUnicode 90 0 R /Encoding")
      .replace("trailer", `90 0 obj\n<< /Length ${table.length} >>\nstream\n${table}\nendstream\nendobj\ntrailer`);
    expect((await pdfToDoc(strToU8(file))).body).toContain("Follow the U.S.-Style board at every tide.");
  });

  test("PDF: a formula's minus sign is one, and no control or invisible character reaches the text, title or author", async () => {
    const bytes = drawn([[[12, "Memory fades by the power exp"], [12, "\0", { down: 0, x: 240, font: "CMSY10" }], [12, "\x19", { down: 0, x: 250, font: "CMSY10" }], [12, "0\x0e\x1f", { down: 0, x: 275, font: "CMMI10" }], [12, "SeqDur over a day,\x07 as the plain curve shows here."], [12, "\x7f", { font: "CMSY10" }], [12, "a1111111111"], [12, "a1111111111"]]], { Title: "Sleep and\u200b \ufeffmemory", Author: "\ufeffAna H.\ufeff \ufeffLind\ufeff" });
    const d = await pdfToDoc(bytes);
    expect(d.body).toContain("exp− ≈ �δχ");
    expect(d.body).toContain("SeqDur over a day, as the plain");
    expect(d.body).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u2060\ufeff]/);
    // A tracking font's filler, five lines of it on a PLOS paper's first page.
    expect(d.body).not.toContain("a1111");
    expect([d.title, d.author]).toEqual(["Sleep and memory", "Ana H. Lind"]);
    // Sutton and Barto's symbol font gives its minus another number, with no name for it (1,122 of them were "\ufffd").
    expect((await pdfToDoc(drawn([[[12, "The state before it is S"], [12, "0", { down: 0, x: 220, font: "CMSY10" }], [12, "1 in every case.", { down: 0, x: 232 }]]]))).body).toMatch(/is S ?− ?1 in every case/);
  });

  test("PDF: a numbered line in bold over its text is a heading, though set no larger; a page left blank is not", async () => {
    // Rosenshine's ten principles were bold words run into the paragraph below, and the blank page's note was a heading.
    const bold = { font: "Helvetica-Bold" as const };
    const text = (n: number): Drawn[] => Array.from({ length: n }, () => [10, "The crew sweeps the deck at dusk and hangs each rope on the peg that has its name."]);
    const { body } = await pdfToDoc(drawn([
      [...text(6), [10, "1. Coil every line before you leave: A line left in a heap is a", { ...bold, down: 24 }], [10, "knot by the morning.", bold], ...text(6), [10, "2.1 Stow the oars", { ...bold, down: 24 }], ...text(3)],
      [[20, "INTENTIONALLY LEFT BLANK"]],
      [[10, "1. Rope . . . . . . . . 3", bold], [10, "2. Oars . . . . . . . . 5", bold], ...text(4)],
    ]));
    expect(body.match(/^#+ .*$/gm)).toEqual(["### 1. Coil every line before you leave: A line left in a heap is a knot by the morning.", "### 2.1 Stow the oars"]);
    expect(body).not.toMatch(/blank/i);
    // A table's label, its header's cells one above the other, and what stands under its caption head nothing.
    const table = (over: string, ...head: Drawn[]): Drawn[] => [...text(6), [10, over], ...head.map(([size, words, at]): Drawn => [size, words, { ...bold, ...at }]), [10, "2019 12 14", { down: 24 }], ...text(2)];
    expect((await pdfToDoc(drawn([table("Read down the column.", [10, "Your tax is\x97"]), table("Read down the column.", [10, "Year(s)", { down: 24 }], [10, "Highest number of boats", { down: -12, x: 200 }]), table("Table 1: The boats of each summer.", [10, "Harbour Board"])]))).body).not.toMatch(/^#/m);
    // A tax guide's "TIP" beside its paragraphs, drawn after them, was a heading 36 times, some inside a sentence.
    const guide = (await pdfToDoc(drawn([[...text(3), [10, "Whoever finds a rope on the wrong peg takes it to"], [12, "TIP", { ...bold, down: 60 }], [10, "the boatman, who hangs it up again.", { down: -48 }], ...text(9)]]))).body;
    expect(guide).not.toMatch(/^#/m);
    expect(guide).toContain("takes it to the boatman");
  });

  test("PDF: a slide's points are a list under its title, though set as large as a heading", async () => {
    // PowerPoint's square bullet is Wingdings' "\u00a7", which read as a section sign; each point, or its second line,
    // was a heading (import review: UC Berkeley's CS 188, 54 headings where 32 are its slides' titles).
    const point = (words: string, down = 38): Drawn[] => [[26, "\u00a7", { down, font: "Wingdings" }], [26, words, { down: 0, x: 100 }]];
    const slide = (title: string): Drawn[] => [[32, title, { font: "Helvetica-Bold" }], ...point("Bring the oars back to the", 60), [26, "boathouse by five", { down: 31, x: 100 }], ...point("Rinse the hull")];
    const notes: Drawn[] = Array.from({ length: 12 }, (_, i) => [10, `Speaker note ${i + 1}: say why the club asks for this, and who to call when the shed is locked.`]);
    const { body } = await pdfToDoc(drawn([slide("After You Row"), slide("Before You Row"), notes]));
    expect(body).toContain("## After You Row\n\n- Bring the oars back to the boathouse by five\n\n- Rinse the hull\n");
    expect(body.match(/^#+ .*$/gm)).toEqual(["## After You Row", "## Before You Row"]);
  });

  // Review of the month's import fixes: what each took from other PDFs.
  test("PDF: a heading that comes back on every page under the running head (Lesson 3, Worked example) stays", async () => {
    // A workbook's "Lesson 1" to "Lesson 10" under its running head, and "Worked example", went with the page numbers.
    const page = (n: number): Drawn[] => [[8, `Knots for crews ${n + 10}`, { down: 0 }], [16, n % 2 ? `Lesson ${n}` : "Worked example", { down: 40 }], [10, DUSK, { down: 30 }], ...dusk(4)];
    const { body } = await pdfToDoc(drawn(Array.from({ length: 10 }, (_, i) => page(i + 1))));
    expect(body).not.toContain("Knots for crews");
    expect([...body.matchAll(/^## .*$/gm)].map(String)).toEqual([1, 3, 5, 7, 9].flatMap((n) => [`## Lesson ${n}`, "## Worked example"]));
  });

  test("PDF: a worksheet's own numbers that happen to count up with its pages stay, over the page number", async () => {
    const page = (n: number): Drawn[] => [[8, `Knots for crews ${n}`, { down: 0 }], [10, `Exercise ${n}`, { down: 40 }], [10, DUSK, { down: 30 }], ...dusk(9), [10, `Answer: ${n + 9} square meters`, { down: 40 }], [8, String(n), { down: 40 }], [6, `VerDate Dec 13 2002 Jkt 087103 Frm 0000${n} Fmt 5904`, { down: 40 }]];
    const { body } = await pdfToDoc(drawn([1, 2, 3, 4].map(page)));
    expect(body).not.toMatch(/Knots for crews|^\d$|VerDate/m); // the Government Printing Office's stamp counts in its middle
    for (const n of [1, 2, 3, 4]) for (const said of [`Exercise ${n}`, `Answer: ${n + 9} square meters`]) expect(body).toContain(said);
  });

  // A second review of #963: "Answer: 10", "Answer: 11" and "Answer: 12" went with the page numbers.
  test("PDF: only a page number set apart from a running head's name goes with it, never an answer or a numbered heading", async () => {
    const own = (n: number) => [`Exercise set ${n}`, `Answer: ${n + 9}`, `Answer: 0${n + 9} square meters`, `${n + 9} square meters`, `The total is ${n + 9}`];
    for (const i of own(0).keys()) {
      const page = (n: number): Drawn[] => [[8, "Knots for crews", { down: 0 }], [9, String(n), { down: 30 }], [9, "Harbours and the Real World", { down: 0, x: 90 }], [10, DUSK, { down: 30 }], ...dusk(9), [10, own(n)[i]!, { down: 40 }], [8, String(n), { down: 40 }]];
      const { body } = await pdfToDoc(drawn([1, 2, 3, 4].map(page)));
      expect(body).not.toMatch(/Knots for crews|Real World|^\d$/m);
      for (const n of [1, 2, 3, 4]) expect(body).toContain(own(n)[i]!);
    }
    // The same in columns: an answer's label and its number, a number and its unit.
    for (const [left, right] of [["Correct answer", (n: number) => String(n + 9)], [(n: number) => String(n + 9), "square meters"], [(n: number) => String(n + 9), "miles per hour"]] as const) {
      const said = (w: string | ((n: number) => string), n: number) => (typeof w === "string" ? w : w(n));
      const { body } = await pdfToDoc(drawn([1, 2, 3].map((n): Drawn[] => [...dusk(9), [10, said(left, n), { down: 40 }], [10, said(right, n), { down: 0, x: 200 }], [8, String(n), { down: 40 }]])));
      for (const n of [1, 2, 3]) expect(body).toMatch(new RegExp(`${said(left, n)}\\W+${said(right, n)}`));
    }
  });

  test("PDF: code stays code in slides whose other letters can't be read", async () => {
    // MIT 6.0002, lecture 7: its Calibri has no letters a reader can name, so the code looked like all of the text.
    const garbled = "\x01\x02\x03\x04 \x05\x06\x07\x08 ".repeat(6);
    const { body } = await pdfToDoc(drawn([[...Array.from({ length: 6 }, (): Drawn => [12, garbled, { font: "Unnamed" }]), [12, "for boat in harbour:", { font: "Courier", down: 40 }], [12, "count(boat)", { font: "Courier", x: 100 }], [12, "Two lines."]]]));
    expect(body).toContain("```\nfor boat in harbour:\n    count(boat)\n```");
    // Where nothing can read the page, its short lines stay too: only what a formula leaves behind goes.
    if (body.includes(PAGE_UNREAD)) expect(body).toContain("Two lines.");
  });

  test("PDF: a column's last line, set apart, stays above the column drawn after it", async () => {
    const left: Drawn[] = [...Array.from({ length: 14 }, (_, i): Drawn => [10, `Left line ${i + 1} of the keeper's long log.`]), [10, "The log ends here, at the pier.", { down: 20 }]];
    const right = Array.from({ length: 9 }, (_, i): Drawn => [10, `Right line ${i + 1} on the harbour wall.`, i ? { x: 330 } : { down: -188, x: 330 }]);
    const { body } = await pdfToDoc(drawn([[...left, ...right], dusk(6)]));
    expect(body).toMatch(/Left line 14[^]*The log ends here[^]*Right line 1 /);
  });

  test("PDF: a line of the text in the running head's own words stays, when only the head is in capitals", async () => {
    // Deans for Impact: "the science of learning" was dropped out of a sentence that ended on it.
    const page = (own: Drawn[] = []): Drawn[] => [[8, "THE SCIENCE OF KNOTS", { down: 0 }], [10, DUSK, { down: 40 }], ...dusk(5), ...own];
    const { body } = await pdfToDoc(drawn([page(), page(), page([[10, "The crew that ties one is studying", { down: 40 }], [10, "the science of knots", { down: 20 }]]), page(), page()]));
    expect(body).not.toContain("THE SCIENCE OF KNOTS");
    expect(body).toMatch(/is studying\s+the science of knots/);
  });

  test("PDF: a printed line stays, though words a figure's box hides stand a hair above it", async () => {
    const words = (y: number) => [[OPS.beginText, []], [OPS.setTextMatrix, [[1, 0, 0, 1, 72, y]]], [OPS.showText, []], [OPS.endText, []]] as const;
    const ops = [[OPS.setFont, ["F1"]], ...words(700.4), [OPS.paintFormXObjectBegin, [null, [0, 0, 100, 100]]], ...words(700.6), ...words(500), [OPS.paintFormXObjectEnd, []]] as const;
    const { unseen } = await pageFigures({ view: [0, 0, 612, 792], getOperatorList: async () => ({ fnArray: ops.map(([f]) => f), argsArray: ops.map(([, a]) => a) }) } as never);
    expect([700.4, 500].map((y) => unseenText(unseen, "F1", y))).toEqual([false, true]);
  });

  test("PDF: a picture laid over another, turned a quarter, keeps its place and its turn", async () => {
    // MIT 6.0002, lecture 5: a man on a grid. The grid was drawn last, over him, and he lay on his side.
    const px = (width: number, ...rgb: number[][]) => ({ width, height: rgb.length / width, kind: 2, data: Uint8Array.from(rgb.flat()) });
    const red = [255, 0, 0], green = [0, 255, 0], black = [0, 0, 0], grey = [128, 128, 128], blue = [0, 0, 255];
    const put = (at: number[], pic: object) => [[OPS.save, []], [OPS.transform, at], [OPS.paintInlineImageXObject, [pic]], [OPS.restore, []]] as const;
    const ops = [...put([100, 0, 0, 100, 0, 0], px(1, blue)), ...put([0, 50, -50, 0, 75, 25], px(2, red, green, black, grey))];
    const { figures } = await pageFigures({ view: [0, 0, 612, 792], getOperatorList: async () => ({ fnArray: ops.map(([f]) => f), argsArray: ops.map(([, a]) => a) }) } as never);
    expect(figures).toHaveLength(1);
    const { width, height, rgba } = figures[0]!;
    const at = (x: number, y: number) => [...rgba.subarray((Math.floor(y * height) * width + Math.floor(x * width)) * 4).subarray(0, 3)];
    expect([at(0.05, 0.05), at(0.35, 0.35), at(0.65, 0.35), at(0.35, 0.65), at(0.65, 0.65)]).toEqual([blue, green, grey, red, black]);
  });

  test("PDF: a word of three parts keeps the hyphen it is broken at, as the document writes it elsewhere", async () => {
    // arXiv 2512.07531: "leaveone-out" and "leave-oneout" beside a "leave-one-out"; FAO's report: "readyto-eat".
    const lines = ["Models are checked with the leave-one-out way of testing, and again with the leave-", "one-out way on the smaller set, and at the last the leave-one-", "out way is used for the figures that the reader sees at the end of the pa-", "per itself."];
    const { body } = await pdfToDoc(drawn([[...lines.map((l): Drawn => [10, l]), ...dusk(9)]]));
    expect(body).toContain("again with the leave-one-out way on the smaller set, and at the last the leave-one-out way is used for the figures that the reader sees at the end of the paper itself.");
  });

  test("PDF: pictures each placed in a form of its own keep their size there, and stay apart", async () => {
    // arXiv 2512.07531, Figure 1: twelve pies in a grid came in as one heap, each drawn over the next at twice its size.
    const grey = { width: 8, height: 8, kind: 2, data: new Uint8Array(192).fill(128) };
    const pie = (x: number) => [[OPS.save, []], [OPS.transform, [1, 0, 0, 1, x, 500]], [OPS.paintFormXObjectBegin, [new Float32Array([0.5, 0, 0, 0.5, 0, 0]), [0, 0, 170, 170]]], [OPS.save, []], [OPS.transform, [170, 0, 0, 170, 0, 0]], [OPS.paintInlineImageXObject, [grey]], [OPS.restore, []], [OPS.paintFormXObjectEnd, []], [OPS.restore, []]] as const;
    const ops = [...pie(79), ...pie(180)];
    const { figures } = await pageFigures({ view: [0, 0, 612, 792], getOperatorList: async () => ({ fnArray: ops.map(([f]) => f), argsArray: ops.map(([, a]) => a) }) } as never);
    expect(figures.map((f) => [f.width, f.height])).toEqual([[8, 8], [8, 8]]);
  });

  test("PDF: items hung from a hollow circle typed as the letter o are a list, and a page that ends inside a bracket goes on over the page", async () => {
    // FAO's report on ultra-processed foods.
    const item = (first: string, second: string): Drawn[] => [[10, "o", { x: 90 }], [10, first, { x: 100, down: 0 }], [10, second, { x: 100, down: 12 }]];
    const { body } = await pdfToDoc(drawn([
      [...dusk(6), ...item("The first of the crews found the board the hardest to read, and", "the least liked of the three."), ...item("The second crew took more time over it, and had much less", "luck with the numbers."), [10, "o", { x: 90 }], [10, "The third crew went home.", { x: 100, down: 0 }], ...dusk(6, { down: 24 }), [10, "This could be done with the older board, or with one much like it (Corvalan et al.,"]],
      [[10, "2019; Smed, 2018). No harbour has tried it so far, whatever the keepers say of it."], ...dusk(8)],
    ]));
    expect(body.match(/^- .*$/gm)).toEqual(["- The first of the crews found the board the hardest to read, and the least liked of the three.", "- The second crew took more time over it, and had much less luck with the numbers.", "- The third crew went home."]);
    expect(body).toContain("much like it (Corvalan et al., 2019; Smed, 2018). No harbour");
  });

  test("PDF: a picture stored as thin strips, one under the other, is one figure, and a thin rule beside a figure is none of it", async () => {
    // FAO's report on ultra-processed foods: its three maps are 16 strips each, 14 points high, and none came in.
    const grey = { width: 400, height: 1, kind: 2, data: new Uint8Array(1200).fill(128) };
    const put = (at: number[]) => [[OPS.save, []], [OPS.transform, at], [OPS.paintInlineImageXObject, [grey]], [OPS.restore, []]] as const;
    const figures = async (...at: number[][]) => {
      const ops = at.flatMap(put);
      return (await pageFigures({ view: [0, 0, 612, 792], getOperatorList: async () => ({ fnArray: ops.map(([f]) => f), argsArray: ops.map(([, a]) => a) }) } as never)).figures.map((f) => f.width / f.height);
    };
    expect(await figures(...Array.from({ length: 8 }, (_, i) => [400, 0, 0, 14, 72, 500 - i * 14]))).toEqual([expect.closeTo(400 / 112, 1)]);
    expect(await figures([100, 0, 0, 100, 72, 300], [500, 0, 0, 2, 72, 403], [20, 0, 0, 20, 72, 600], [20, 0, 0, 20, 92, 600], [20, 0, 0, 20, 112, 600])).toEqual([1]);
  });

  test("PDF: a slide stored on its side and shown upright keeps its pictures upright, in their own shape", async () => {
    // MIT 6.0002, lecture 1: a wide photo came in tall and squeezed.
    const photo = "q 200 0 0 100 72 300 cm BI /W 4 /H 2 /BPC 8 /CS /RGB /F /AHx ID ff0000 00ff00 0000ff 000000 808080 ffff00 00ffff ff00ff> EI Q\nendstream";
    const slide = async (sideways: boolean) => (await pdfToDoc(strToU8(strFromU8(drawn([dusk(9)], {}, [], sideways)).replace("endstream", () => photo)))).assets!.map((a) => a.name);
    expect(await slide(false)).toHaveLength(1);
    expect(await slide(true)).toEqual(await slide(false));
  });

  test("PDF: bookmarks that list the tables and figures after the chapters still give the chapters, on the page's own headings", async () => {
    // The Dietary Guidelines for Americans: 72 tables and figures beside its 14 chapters left it with none, and "104 kcals" was a section.
    const opener = (n: number, name: string, more: Drawn[] = []): Drawn[] => [[90, String(n), { x: 400 }], [24, name, { down: 60 }], ...dusk(4, { down: 14 }), ...more, ...dusk(9, { down: 14 })];
    const pages = [opener(1, "Boats and Tides"), opener(2, "Lamps and Oil", [[14, "104 kcals", { down: 40 }], [10, DUSK, { down: 30 }]]), opener(3, "The Long Night")];
    const { body } = await pdfToDoc(drawn(pages, {}, ["Chapter 1: Boats and Tides", "Chapter 2: Lamps and Oil", "Chapter 3: The Long Night", ["Table 1-1", 1], ["Figure 1-2", 1], ["Table A-3", 2]]));
    expect(body.match(/^(?:#|<!-- ch).*$/gm)).toEqual(["<!-- chapter 1 -->", "## Chapter 1: Boats and Tides", "<!-- chapter 2 -->", "## Chapter 2: Lamps and Oil", "<!-- chapter 3 -->", "## Chapter 3: The Long Night"]);
  });

  test("PDF: footnotes set only a little smaller than the text go under it, and a sentence runs on past them", async () => {
    // Two economists' papers: notes at nine tenths of the text's size were paragraphs in the middle of its sentences.
    const { body } = await pdfToDoc(drawn([
      [...dusk(8), [10, "The board is wiped at dawn by whoever"], [6, "12", { down: 60 }], [9, "The chalk is kept dry in a tin under the lamp.", { down: 3, x: 80 }]],
      [[10, "takes the first watch of the day."], ...dusk(8)],
    ]));
    expect(body).toContain("wiped at dawn by whoever takes the first watch of the day.");
    expect(body).toMatch(/^12 The chalk is kept dry in a tin under the lamp\.$/m);
  });

  test("PDF: the short last line of an abstract in small print stays with it", async () => {
    // A Fed letter's abstract lost its last word: set at the left of its narrow last line, it was read as a margin note.
    const small = (words: string, x = 60): Drawn => [8, words, { x }];
    const { body } = await pdfToDoc(drawn([[...dusk(3, { x: 100 }), [8, "We count the boats that come in at dusk and find that the crews who write their numbers", { down: 30, x: 60 }], small("down at once forget fewer of them than the crews who wait until the lamps are lit and"), small("dawn."), [10, DUSK, { down: 30, x: 100 }], ...dusk(12, { x: 100 })]]));
    expect(body).toContain("until the lamps are lit and dawn.");
  });

  test("PDF: a name's accents drawn apart from their letters come back onto them, and no other mark does", async () => {
    // TeX's older fonts: "Magn´e Mogstad", "Rodr´ıguez-Clare".
    const { body } = await pdfToDoc(drawn([[...dusk(3), [10, "By Magn´e Berg, J¨org Lund and Franc¸ois, who keep the crew´s old board.", { down: 30 }], ...dusk(3, { down: 12 })]]));
    expect(body).toContain("Magné Berg, Jörg Lund and");
    expect(body).toContain("François");
    expect(body).toContain("crew´s old");
    // A program's own "~" is no letter's accent.
    const code = (await pdfToDoc(drawn([[...dusk(6), [10, "Fit it with", { down: 24 }], [10, "weight\u0098age", { font: "Courier", down: 0, x: 130 }], [10, DUSK, { down: 24 }], ...dusk(5)]]))).body;
    expect(code).toMatch(/weight[˜~]age/);
  });

  test("PDF: a chart's axis is part of a figure, not a list of numbers in the text", async () => {
    // A Fed paper's charts: "0", "300", "600" and "900" stood between two paragraphs.
    const { body } = await pdfToDoc(drawn([[...dusk(4), ...["900", "600", "300", "0"].map((n): Drawn => [9, n, { down: 40 }]), [10, DUSK, { down: 60 }], ...dusk(6)]]));
    expect(body).toMatch(/^\[missing figure: it is in the original\. Its words: 900 · 600 · 300 · 0\]$/m);
  });

  test("PDF: a table whose rows lead to their numbers with dots, a row's name on two lines, is offered as a table", async () => {
    const row = (name: string, n: number, down = 14): Drawn[] => [[10, `${name} . . . . . . . . . . . .`, { down }], [10, `${n}.1`, { down: 0, x: 300 }], [10, `${n}.2`, { down: 0, x: 400 }]];
    const doc = await pdfToDoc(drawn([[...dusk(4), ...row("1st", 1, 40), [10, "Quartile"], ...row("2nd", 2), [10, "Quartile"], ...row("3rd", 3), [10, "Quartile"], ...row("4th", 4), [10, "Quartile"], ...dusk(4, { down: 30 })]]));
    expect(doc.structure).toEqual(["tables"]);
  });

  test("PDF: a glossed sentence stays whole, each gloss under its word", async () => {
    // A grammar draws a word, its gloss under it, then the next word: read so, the sentence was nowhere.
    const pairs = (x: number, word: string, gloss: string, first = false): Drawn[] => [[10, word, { down: first ? 24 : -12, x }], [10, gloss, { down: 12, x }]];
    const { body } = await pdfToDoc(drawn([[...dusk(4), ...pairs(90, "nanuq", "bear", true), ...pairs(150, "taku-vaa", "see-3SG"), ...pairs(230, "umiaq", "boat"), [10, DUSK, { down: 24 }], ...dusk(4)]]));
    expect(body).toContain("```\nnanuq  taku-vaa  umiaq\nbear   see-3SG   boat\n```");
    // Two authors side by side, each over where they work, are no such sentence.
    const authors = (await pdfToDoc(drawn([[...dusk(1), ...pairs(90, "Ada Marsh", "Dusk College", true), ...pairs(250, "Bo Lund", "Harbour School"), [10, DUSK, { down: 24 }], ...dusk(6)]]))).body;
    expect(authors).not.toContain("```");
  });

  test("PDF: a section whose bookmark is garbled is found by its number and keeps the page's own title", async () => {
    // "5.4 lan]EskaleutEskaleut", an index entry run into the bookmark: that was its heading's place, and it had none.
    const garbled = strFromU8(new Uint8Array(readFileSync(file("nested-outline.pdf"))), true).replace("(2.1 Data)", "(2.1 a]Da)");
    const { body } = await pdfToDoc(strToU8(garbled, true));
    expect(body).toContain("\n### 2.1 Data\n");
    // A paragraph that opens with the number is no heading.
    const opens = strToU8(garbled.replace("(2.1 Data)", "(2.1 Data. The keeper counts the boats at dusk and writes the number on the board by the door.)"), true);
    expect((await pdfToDoc(opens)).body).not.toMatch(/^#+ 2\.1 Data\. The/m);
  });

  /** The same pages, set wide: slides. */
  const slides = (pages: Drawn[][]) => strToU8(strFromU8(drawn(pages)).replaceAll("[0 0 612 792]", "[0 0 1056 792]"));

  test("PDF: a slide's title is its one heading, whatever is under it, and each box of words is read by itself", async () => {
    // MIT 6.0002, lectures 5 and 8: a title over a picture was plain text, a note set large was a heading, and a note's lines ran through the lines beside it.
    const { body } = await pdfToDoc(slides([
      [[25, "ninety-five percent level.", { down: 211.2, x: 560 }], [38, "Error Bars, a Digression", { down: -151.2 }], [28, "Shows how the data varies", { down: 90 }], [25, "When the bars do not overlap", { down: 1.2, x: 560 }], [28, "and how sure we are of it.", { down: 28.8 }], [25, "the means differ at the", { down: 1.2, x: 560 }]],
      [[38, "What Every Location Is", { down: 0 }], [21, "class Location(object):", { down: 80, font: "Courier" }], [25, "Immutable type", { down: 0.8, x: 700 }], [21, "    def getX(self):", { down: 24.4, font: "Courier" }], [21, "        return self.x", { down: 25, font: "Courier" }]],
      [[38, "Histogram of the Population", { down: 0 }], [30, "Mean = 9.4", { down: 200, x: 700 }]],
      [[38, "Two Kinds of Walker", { down: 0 }], [28, "The usual one walks anywhere.", { down: 90 }], [28, "Do they end far apart?", { down: 200 }]],
    ]));
    expect(body.match(/^#.*$/gm)).toEqual(["### Error Bars, a Digression", "### What Every Location Is", "### Histogram of the Population", "### Two Kinds of Walker"]);
    expect(body).toContain("Shows how the data varies and how sure we are of it.\n\nWhen the bars do not overlap the means differ at the ninety-five percent level.");
    expect(body).toContain("```\nclass Location(object):\n    def getX(self):\n        return self.x\n```\n\nImmutable type");
  });

  test("PDF: a slide keeps its title when the slides before it have the same one", async () => {
    const slide = (words: string, i: number): Drawn[] => [[28, i < 4 ? "What the Board Says" : `Watch ${words.split(" ")[1]}`, { down: 0 }], [28, words, { down: 90 }], [28, "and the crew signs below it", { down: 34 }], [28, "before it goes home.", { down: 34 }]];
    const { body } = await pdfToDoc(slides(["The boats are the first number,", "The lamps are the second,", "The tides are the third,", "The hour is the last,", "The dawn crew counts again,", "The noon crew sleeps,", "The dusk crew lights the lamps,", "The night crew listens,"].map(slide)));
    expect(body.match(/What the Board Says/g)).toHaveLength(4);
  });

  test("PDF: a slide's words in two columns are read a row at a time, and its list of words a line each", async () => {
    // A morphology lecture: "sincere cruel sane" stood before "-ity -ty -ness", and a list of words was one sentence.
    const column = (words: string[], x: number, down: number): Drawn[] => words.map((w, i) => [24, w, { down: i ? 34 : down, x }]);
    const { body } = await pdfToDoc(slides([
      [[38, "Adjectives to Nouns", { down: 0 }], ...column(["sincere", "cruel", "sane"], 100, 90), ...column(["-ity", "-ty", "-ness"], 400, -68)],
      [[38, "Words to Take Apart", { down: 0 }], ...column(["unhappiness", "rewritable", "boathouse", "lamplighter"], 100, 90)],
      [[38, "What the Board Says", { down: 0 }], [24, "The keeper counts the boats at dusk", { down: 90 }], [24, "and writes the number on the board."]],
    ]));
    expect(body).toMatch(/^sincere -ity\s+cruel -ty\s+sane -ness$/m);
    expect(body).toMatch(/^unhappiness\s*\n+rewritable\s*\n+boathouse\s*\n+lamplighter$/m);
    expect(body).toContain("at dusk and writes the number");
    // Two lists side by side are two lists.
    const lists = (await pdfToDoc(slides([[[38, "For and Against", { down: 0 }], ...column(["1. cheap", "2. quick", "3. calm"], 100, 90), ...column(["1. dear", "2. slow", "3. loud"], 400, -68)], [[38, "Next", { down: 0 }], [24, "The keeper counts the boats", { down: 90 }]]]))).body;
    expect(lists).not.toContain("cheap 1. dear");
  });

  test("PDF: slides printed two to a page keep every title, lose the foot of each, and are by the one named on the first", async () => {
    // UAB's lecture on dietary assessment: the second page of "Weaknesses" stood under "Strengths and Uses", every slide's foot in its text, by "Mikako".
    const slide = (n: number, down: number): Drawn[] => [[22, names[n]!, { down }], [13, `- Crew ${crews[n]} must remember what it counted at dusk,`, { down: 40 }], [13, `for ${crews[n]} has no board of its own to write it on.`], [13, `Its chalk is often wet, and ${crews[n]} is not alone in that.`], [13, "The tide does not wait for anyone to find a dry piece,"], [13, "and the crew that waits for one goes home in the dark."], [10.5, n < 8 ? "Boat Recall" : "Boat Record", { down: 120, x: 290 }]];
    const page = (n: number): Drawn[] => [...slide(n * 2, 0), ...slide(n * 2 + 1, 100), [13, String(n + 2), { down: 60, x: 580 }]];
    const first: Drawn[] = [[28, "Principles of Counting Boats", { down: 0 }], [13, "Ada M. Marsh, DrPH", { down: 40 }], [13, "Professor of Tides", { down: 24 }]];
    const names = ["Uses", "Uses", "Weaknesses", "Weaknesses", "Weaknesses", "Uses", "Uses", "Weaknesses", "Weaknesses", "Uses", "Weaknesses", "Weaknesses", "Uses", "Uses", "Weaknesses", "Uses"];
    const crews = ["Ash", "Birch", "Cedar", "Dogwood", "Elm", "Fir", "Gorse", "Hazel", "Ivy", "Juniper", "Kelp", "Larch", "Maple", "Nettle", "Oak", "Pine"];
    const doc = await pdfToDoc(drawn([first, ...[0, 1, 2, 3, 4, 5, 6, 7].map(page)], { Title: "Microsoft PowerPoint - Principles of Counting Boats.ppt", Author: "Mikako" }));
    expect([doc.author, ...doc.body.match(/(?<=^###? ).*$/gm)!]).toEqual(["Ada M. Marsh", "Principles of Counting Boats", ...names]);
    expect(doc.body).not.toMatch(/Boat Rec/);
    // Under two problems of three on a page, the same small line is each problem's own.
    const sum = (n: number, down: number, own = true): Drawn[] => [[15, `Problem ${n}`, { down }], [10, `Crew ${n} counted ${n * 7} boats over ${n + 2} days.`, { down: 20 }], [10, "What is its mean count for one day at the dock?"], ...(own ? [[8, "Round to two decimal places."] as Drawn] : [])];
    const sums = await pdfToDoc(drawn([0, 3, 6, 9].map((n) => [...sum(n + 1, 0), ...sum(n + 2, 160), ...sum(n + 3, 160, false)])));
    expect(sums.body.match(/Round to two decimal places/g)).toHaveLength(8);
    // One word that is no login is who wrote it, and a place under the title is no one.
    const by = async (Author: string, under = "Spring term") => (await pdfToDoc(drawn([[[28, "Principles of Counting Boats"], [13, under, { down: 24 }], ...dusk(4)]], { Title: "Microsoft Word - boats.doc", Author }))).author;
    expect([await by("王小明"), await by("UNICEF", "A report by UNICEF"), await by("JSMITH")]).toEqual(["王小明", "UNICEF", undefined]);
    const made = async (Author: string, under = "Spring term") => (await pdfToDoc(drawn([[[28, "Principles of Counting Boats"], [13, under, { down: 24 }], ...dusk(4)]], { Title: "Principles of Counting Boats", Author }))).author;
    expect([await made("adamarsh"), await made("marsh", "by marsh"), await made("Mikako"), await made("jean-paul", "by Jean-Paul")]).toEqual([undefined, "marsh", "Mikako", "jean-paul"]);
    expect([await by("", "Silver Spring, MD"), await by("", "Ada M. Marsh, MD")]).toEqual([undefined, "Ada M. Marsh"]);
  });

  test("PDF: small print at a page's foot goes from every page, near the text or not, its number first or last", async () => {
    // The Dietary Guidelines for Americans turn it over on facing pages; on MIT 6.0002's slides it stood between two lines of code.
    const page = (n: number): Drawn[] => [...dusk(4), [7, n % 2 ? `Page ${n} | The Guide to Tides | Boats` : `The Guide to Tides | Boats | Page ${n}`, { down: 300 }], [10, `The ${["red", "blue", "old", "new", "tall", "wide"][n - 1]} boat is in.`, { down: -11 }], [7, "3", { down: -300, x: 560 }]];
    const { body } = await pdfToDoc(drawn([1, 2, 3, 4, 5, 6].map(page)));
    expect(body).not.toContain("Guide to Tides");
    expect(body.match(/^The \w+ boat is in\.$/gm)).toHaveLength(6);
    expect(body).not.toMatch(/^3$/m); // the chapter's tab at the page's edge
  });

  test("PDF: a long table in small print keeps every row and its header on every page, at its head and foot", async () => {
    // Its rows stand at the same heights on every page, as a running foot does.
    const rows = (p: number): Drawn[] => [[8, "Harbour Boats Crews Tides", { down: 0 }], ...Array.from({ length: 30 }, (_, i): Drawn => [8, i % 7 ? `${p}${i} 14 ${i * 3} 7` : `North ${p}${i} 14 7`])];
    const { body } = await pdfToDoc(drawn([...[1, 2, 3, 4, 5, 6].map(() => dusk(30)), ...[1, 2, 3, 4, 5].map(rows)]));
    for (const p of [1, 2, 3, 4, 5]) for (const i of [0, 1, 2, 3, 28, 29]) expect(body).toMatch(new RegExp(`\\b${p}${i} 14\\b`));
    expect(body.match(/Harbour Boats Crews Tides/g)).toHaveLength(5);
  });

  test("PDF: small print at the same place on every page, with a number of the text's own, stays", async () => {
    const { body } = await pdfToDoc(drawn([17, 42, 86, 25].map((n, i): Drawn[] => [...dusk(7), [8, `Answer: ${n}`], [8, `Figure ${i + 1}. Source: Census 2010.`]])));
    expect(body.match(/Answer: \d+/g)).toEqual(["Answer: 17", "Answer: 42", "Answer: 86", "Answer: 25"]);
    expect(body.match(/Figure \d\. Source: Census 2010\./g)).toHaveLength(4);
    // A sign, a count of the text's own and a long line's last word tell these apart.
    const model = "The boats were counted at dusk by two keepers who did not speak to each other, from the pier and from the tower, and any night on which their counts were apart by more than two was counted again by a third, for Model";
    const feet = (await pdfToDoc(drawn([-17, 17, -17, 17].map((n, i): Drawn[] => [...dusk(7), [8, `Answer: ${n}`], [8, `Trial ${i + 1}`], [4, `${model} ${"ABCD"[i]}`]])))).body;
    expect(feet.match(/Answer: -?17/g)).toEqual(["Answer: -17", "Answer: 17", "Answer: -17", "Answer: 17"]);
    expect(feet.match(/Trial \d/g)).toEqual(["Trial 1", "Trial 2", "Trial 3", "Trial 4"]);
    expect(feet.match(/for Model [A-D]/g)).toHaveLength(4);
    // A page's number before one word, and a long notice the same on every page, are the page's own.
    const own = (await pdfToDoc(drawn([12, 13, 14, 15].map((n): Drawn[] => [[8, `${n} Preface`, { down: 0 }], ...dusk(7), [4, `${model} A`]])))).body;
    expect(own).not.toMatch(/Preface|for Model/);
  });

  test("PDF: a section's number and one small word is a heading, and an amount off a chart is none", async () => {
    const { body } = await pdfToDoc(drawn([[...dusk(4), [16, "2. methods", { down: 40 }], ...dusk(6), [16, "104 kcals", { down: 40 }], ...dusk(6), [16, "90 kcals", { down: 40 }], ...dusk(4)]]));
    expect(body.match(/^#.*$/gm)).toEqual(["## 2. methods"]);
    const late = await pdfToDoc(drawn([[...dusk(4), [16, "9 results", { down: 40 }], ...dusk(6), [16, "10 discussion", { down: 40 }], ...dusk(6)]]));
    expect(late.body.match(/^#.*$/gm)).toEqual(["## 9 results", "## 10 discussion"]);
  });

  test("PDF: a reference's small raised number, just outside its column, stays with it", async () => {
    const ref = (n: number): Drawn[] => [[5, String(n), { down: 12, x: 66 }], [10, `Keeper, B. (20${n + 10}). How the boats were counted at dusk.`, { down: 3 }], [10, "Journal of Harbours, 24 (2), pages 8 to 12, with a table of tides."]];
    const { body } = await pdfToDoc(drawn([[...dusk(3), ...[1, 2, 3, 4].flatMap(ref)]]));
    for (const n of [1, 2, 3, 4]) expect(body).toMatch(new RegExp(`${n}\\S* Keeper, B\\. \\(20${n + 10}`));
  });

  test("PDF: words slanted by the page itself, in a font with no italic, stay in their sentence", async () => {
    // Deans for Impact: "We expect to periodically revise The Science of Learning" lost the name, taken for a stamp turned up the margin.
    const page: Drawn[] = [...dusk(3), [10, "The keepers come together every spring at the pier to revise"], [10, "The Science of Knots"], [10, "and to say what the winter taught."], ...dusk(3)];
    const { body } = await pdfToDoc(strToU8(strFromU8(drawn([page, page, page, page])).replace(/72 ([\d.]+) Td \(The Science/g, "1 0 0.25 1 72 $1 Tm (The Science")));
    expect(body.match(/to revise The Science of Knots and to say/g)).toHaveLength(4);
  });

  test("PDF: names over the places they work, set a little larger than the text, are no headings", async () => {
    // An IES practice guide's panel: 19 of its names and universities were headings.
    const panel = ["Ada Bell", "Harbour School, Lisbon", "Tomas Reyes", "Institute of Tides, Lagos"].map((w, i): Drawn => [11, w, i % 2 ? {} : { font: "Helvetica-Bold" }]);
    const { body } = await pdfToDoc(drawn([[...dusk(2), [14, "Who wrote this guide", { font: "Helvetica-Bold", down: 40 }], ...panel, [8, "September 2007", { down: 40 }]], dusk(9)]));
    expect(body.match(/^#+ .*$/gm)).toEqual(["### Who wrote this guide"]);
  });

  test("PDF: an interview's speakers, in bold over what they say, are no headings", async () => {
    const said = (who: string): Drawn[] => [[10, who, { font: "Helvetica-Bold", down: 20 }], ...dusk(2)];
    const { body } = await pdfToDoc(drawn([[...dusk(3), [10, "How the talk began", { font: "Helvetica-Bold", down: 20 }], ...dusk(2), ...["Ada Bell", "Tomas Reyes", "Ada Bell", "Tomas Reyes", "Ada Bell", "Tomas Reyes"].flatMap(said)]]));
    expect(body.match(/^#+ .*$/gm)).toEqual(["### How the talk began"]);
    expect(body.match(/^\*\*(?:Ada Bell|Tomas Reyes)\*\*$/gm)).toHaveLength(6);
    // A section's name comes back too, but the text has its words.
    const guide = await pdfToDoc(drawn([[...dusk(3), ...["Harbour Rules", "Typical Usage", "Harbour Rules", "Typical Usage", "Harbour Rules", "Typical Usage"].flatMap(said), [10, "The rules of the harbour change with its usage."]]]));
    expect(guide.body.match(/^### .*$/gm)).toHaveLength(6);
  });

  test("PDF: a list's item that starts with > keeps it", async () => {
    // Slides on dietary recall: ">100 days may be needed" came in as "100 days may be needed", a grey quote.
    const { body } = await pdfToDoc(drawn([[...dusk(4), [10, "- Two days are enough for a harbour.", { down: 24 }], [10, "- >100 days may be needed for a crew.", { down: 24 }], ...dusk(4, { down: 24 })]]));
    expect(body).toContain("- Two days are enough for a harbour.\n\n- \\>100 days may be needed for a crew.\n");
  });

  test("PDF: small print that starts with a number and a mark is no footnote", async () => {
    const { body } = await pdfToDoc(drawn([[...dusk(4), [10, "The keepers agreed on the count"], [6, "2", { down: -4, x: 214 }], ...dusk(4, { down: 16 }), [7, "2 ), as the board by the door has it.", { down: 60 }]]]));
    expect(body).not.toContain("[^2]");
    expect(body).toContain("2 ), as the board by the door has it.");
    // Nor is a power after a formula's bar.
    expect((await pdfToDoc(drawn([[...dusk(4), [10, "The error is |x|"], [6, "2", { down: -4, x: 136 }], ...dusk(4, { down: 16 })]]))).body).toContain("|x|² ");
  });

  // Month rehearsal: MIT 6.0002's lectures 2 and 4 lost "def", "for", "if" and an "avail)" of their code.
  test("PDF: code that starts or ends beside the text's column is no margin note", async () => {
    const mono = (words: string, x: number, down = 20): Drawn => [10, words, { font: "Courier", x, down }];
    const slide = [mono("for", 72, 30), mono("crew in the_harbour:", 96, 0), mono("tie(crew.ropes[0], the_pier,", 96), mono("tight)", 330)];
    const { body } = await pdfToDoc(drawn([[...Array.from({ length: 9 }, (): Drawn => [14, DUSK.slice(0, 30), { x: 96 }]), ...slide, [14, DUSK.slice(0, 30), { x: 96, down: 30 }]]]));
    expect(body).toContain("```\nfor crew in the_harbour:\n    tie(crew.ropes[0], the_pier,\n                                           tight)\n```");
  });

  test("PDF: pages stored on their side read as they are shown", async () => {
    // MIT 6.0002's slides, and the wide tables of Federal Reserve papers: no headings, and a program in one block a line.
    const page: Drawn[] = [[16, "How the count is kept"], ...dusk(5), [10, "for boat in harbour:", { font: "Courier", down: 30 }], [10, "count(boat)", { font: "Courier", x: 96 }], ...dusk(2, { down: 20 })];
    const { body } = await pdfToDoc(drawn([page, page], {}, [], true));
    expect(body).toBe((await pdfToDoc(drawn([page, page]))).body);
    expect(body).toContain("## How the count is kept\n\nThe keeper");
  });

  test("PDF: a textbook's margin glossary keeps each definition, after the page's text; a note that only repeats its term goes", async () => {
    // glossary.pdf (make-glossary-pdf.py): bold terms in the text, their definitions in small type in
    // the margin beside them, as biology and psychology textbooks set them (D319, F389).
    const item = await addSource(await tempLibrary(), file("glossary.pdf"));
    expect(item.meta.title).toBe("How Plants Make Food");
    expect(item.meta.author).toBe("Tomas Ferreira");
    const b = item.body;
    expect(b).toContain("The process is **photosynthesis**: the leaf takes in water and carbon dioxide"); // the text runs on, no note inside it
    expect(b).toContain("called **stomata**, which close when the plant is dry.\n\n**photosynthesis** The making of sugar from carbon dioxide and water, powered by light, with oxygen given off.\n\n**stomata** Small openings in a leaf that let gases in and out and that close to save water.\n\n<!-- page 2 -->");
    expect(b).toContain("light on a leaf.\n\n**phloem** The tissue that carries sugar from the leaves to the parts of a plant that use or store it.");
    expect(b.match(/chlorophyll/gi)).toHaveLength(1); // the bare repeat says nothing the line doesn't
    expect(b.match(/^### .+$/gm)).toEqual(["### Light into sugar", "### Where the sugar goes"]);
  });

  test("PDF: its outline (bookmarks) makes the chapters, though the headings are set in the body's size", async () => {
    // outline.pdf (make-outline-pdf.py): three chapters of two pages, each named in the PDF outline.
    const it = await addSource(await tempLibrary(), file("outline.pdf"));
    expect(it.meta.title).toBe("Remembering on purpose");
    const b = it.body;
    expect(b.match(/^<!-- chapter \d+ -->$/gm)).toEqual(["<!-- chapter 1 -->", "<!-- chapter 2 -->", "<!-- chapter 3 -->"]);
    expect(b.match(/^## .+$/gm)).toEqual(["## Why memories fade", "## How retrieval rebuilds them", "## Spacing the practice"]);
    expect(b).toContain("<!-- page 3 -->\n\n<!-- chapter 2 -->\n\n## How retrieval rebuilds them\n\nEach "); // on the page it opens, the title line made the heading
    expect(b).not.toMatch(/^How retrieval rebuilds them$/m);
    const lines = chapterLines(readFileSync(it.docPath, "utf8"), 2)!;
    const text = readFileSync(it.docPath, "utf8").split("\n").slice(lines.from - 1, lines.to).join("\n");
    expect(text).toContain("## How retrieval rebuilds them");
    expect(text).not.toContain("## Spacing the practice");
  });

  test("PDF: an outline that leaves off the section numbers the page prints: each section once, in the paper's order (F733)", async () => {
    // numbered-outline.pdf (make-numbered-outline-pdf.py): a paper as LaTeX sets one. The page says "1 Introduction",
    // the outline "Introduction", and sections 1 to 3 start on page 2. No outline title matched its line, so each
    // went in at the top of its page, last first, above the page's own headings: Method, Background, Introduction,
    // then "1 Introduction" (Attention Is All You Need from arXiv, the simulated learner run of 2026-11-25).
    const it = await addSource(await tempLibrary(), file("numbered-outline.pdf"));
    const b = it.body;
    expect(it.meta.title).toBe("Spacing is all you need");
    expect(b.match(/^#+ .+$/gm)).toEqual(["## Spacing is all you need", "## 1 Introduction", "## 2 Background", "## 3 Method", "## 4 Results", "## 5 Conclusion", "## 6 A comparison of spaced and massed practice in adult learners"]);
    expect([...(b.match(/^<!-- chapter \d+ -->$/gm) ?? [])]).toEqual([1, 2, 3, 4, 5, 6].map((n) => `<!-- chapter ${n} -->`));
    for (const name of ["Introduction", "Background", "Method", "Results", "Conclusion", "adult learners"]) expect(b.match(new RegExp(`^.*\\b${name}$`, "gm"))).toHaveLength(1);
    // Each heading sits over its own section's words, on the page that has them.
    expect(b).toMatch(/<!-- page 2 -->\n\n<!-- chapter 1 -->\n\n## 1 Introduction\n\nEach [^#]+<!-- chapter 2 -->\n\n## 2 Background\n\nEach [^#]+<!-- chapter 3 -->\n\n## 3 Method\n\nEach /);
    expect(b).toMatch(/<!-- page 3 -->\n\n<!-- chapter 4 -->\n\n## 4 Results\n\nEach /);
    // A paragraph that opens with the next section's name stays where it is, in Results: the heading is the line below it.
    expect(b).toMatch(/\n\nConclusion drawn early is a habit of its own\. [^#]+\n\n<!-- chapter 5 -->\n\n## 5 Conclusion\n\nEach /);
  });

  test("PDF: a programming book's code keeps its lines and indents, typewriter words in a sentence are code (F65)", async () => {
    // code.pdf (make-code-pdf.py): set as LaTeX books are, prose in a serif face and code in a typewriter one.
    // It came in as prose: lines run together, indents gone, "# inside class Card:" a heading over the whole book.
    const b = (await addSource(await tempLibrary(), file("code.pdf"))).body;
    expect(b).toContain("and one short method moves it on:\n\n```\n# inside class Card:\ndef review(self, grade):\n    if grade < 3:\n        self.interval = 1\n    else:\n        self.interval *= 2\n\n    return self.interval\n```\n\nCall it from the prompt");
    expect(b).toContain("on its own line:\n\n```\n>>> card = Card()\n>>> card.review(4)\n2\n```\n\n");
    expect(b).toContain("The name `__init__` has two underscores on each side, and `interval *= 2` doubles the gap after every answer");
    expect(b).toContain("\n\n\\# starts a comment in Python, so"); // a sentence that starts with # is still a sentence
    expect(b.replace(/```[\s\S]*?```/g, "").match(/^#+ .*$/gm)).toEqual(["## Spacing in Code"]); // the only heading
  });

  // Lecture slides from MIT OCW were titled "MIT6_0001F16_Welcome", the name in the PDF's own title field
  // (F1365). The first slide's heading names them, as it does a PDF with no title at all.
  test("PDF: a file's name left in the title field (one word with an underscore and a number) is no title", () => {
    for (const junk of ["MIT6_0001F16_Welcome", "lec_03", "hw2_solutions_v3", "MIT6_0002F16_Lecture 4"]) expect(cleanTitle(junk)).toBeUndefined();
    for (const junk of ["how to give a tedx talk final copy_em", "Heuristic Summary1_A4", "Reader notes_v2"]) expect(cleanTitle(junk)).toBeUndefined();
    for (const real of ["__init__", "snake_case", "GPT-4", "Fahrenheit 451", "C_3 symmetry in 2D", "How copy_from_user works", "The Final Draft"]) expect(cleanTitle(real)).toBe(real);
  });

  // The Chinese Pro Git is more code than prose by the letter (46%), so all its typewriter text was read as a
  // paper typed in Courier and its listings came in as sentences (F1364).
  test("PDF: a book that is more code than prose keeps its code; a paper typed in Courier throughout is prose", async () => {
    const lib = await tempLibrary();
    const book = (await addSource(lib, file("code-heavy.pdf"))).body;
    expect(book).toContain("```\nschedule = load_schedule(\"stoneware.json\")\nfor stage in schedule.stages:\n    kiln.climb(rate=stage.rate, target=stage.target)\n    kiln.hold(minutes=stage.soak)\n```");
    expect(book).toContain("To cool slowly, close the damper first:\n\n```\nkiln.damper.close()\nwhile kiln.temperature() > 200:");
    const typed = (await addSource(lib, file("typed.pdf"))).body;
    expect(typed).not.toContain("```");
    expect(typed).toContain("so a thick foot pulls at a thin wall. A pot that is dried slowly, under sacking, shrinks evenly and does not crack.");
  });

  // Month rehearsal: MDPI draws "ff" from another font than the letters around it, whose name says bold in one letter.
  test("PDF: the bold and italic of TeX's Palatino and Times are known by their names, so MDPI's bold ff stays bold", () => {
    expect(["LZDGTK+Rpxb", "GGHKHM+Rpxr", "ABCDEF+rtxi", "ABCDEF+rtxbi"].map(faceOf)).toEqual([{ bold: true }, {}, { italic: true }, { bold: true, italic: true }]);
  });

  // Pro Git's PDFs (Asciidoctor) set code in M+ 1mn, whose name says "mono" nowhere: 500 pages came in with two
  // code blocks, the rest as prose with its lines joined (F1364). The fixture's Courier is the one
  // typewriter face a test can draw without shipping a font, so the names are checked here.
  test("PDF: code is known by its typewriter face under the names book tools use (Asciidoctor's M+ 1mn, Source Code Pro, Fira Code)", () => {
    for (const mono of ["ab480e+mplus1mn-regular", "ABCDEF+mplus-1m-bold", "MPLUS1Code-Regular", "SourceCodePro-Regular", "FiraCode-Retina", "CascadiaCode", "Iosevka-Term", "LucidaConsole", "LetterGothicStd", "Hack-Regular", "Courier", "DejaVuSansMono", "CMTT10"]) expect([mono, faceOf(mono).mono]).toEqual([mono, true]);
    for (const prose of ["40a64e+NotoSerif", "NotoSerif-Bold", "Monotype-Corsiva", "Hackney-Regular", "MPlusRounded1c", "TimesNewRoman", "CodeNext-Bold"]) expect([prose, faceOf(prose).mono]).toEqual([prose, undefined]);
  });

  test("PDF: footnotes, bold and italic, powers, hyphens at line and page ends, running heads written last", async () => {
    // Each line of hazards.pdf (make-hazards-pdf.py) is one hazard found reading 15 real PDFs (D121).
    const b = (await addSource(await tempLibrary(), file("hazards.pdf"))).body;
    expect(b).toContain("the mind as rational[^2] and as a habit"); // a footnote's raised "2" is its mark, not part of the word
    expect(b).toContain("how we **remember** what we read"); // bold and italic from the fonts' names
    expect(b).toContain("the other *misses*, which is why the *field keeps both* views in mind."); // one run across a line break
    expect(b).toContain("about 10¹¹ neurons and a signal crosses a synapse in 10⁻³ s, so a search costs O(n · d²) steps");
    expect(b).toContain("when they are fine-tuned again later"); // the document spells it with a hyphen elsewhere
    expect(b).toContain("the class of NP-complete problems");
    expect(b).toContain("a memory reviewed frequently is cheaper"); // the hyphen was never written into the text
    // A sentence that runs onto the next page is joined on the page it starts on, before its footnotes.
    expect(b).toContain("1950 article “Computing Machinery and Intelligence,” which asked whether machines can think.\n\n[^2]: We are not suggesting that people are irrational, only that habits matter as much as reasons do when we study.\n\n<!-- page 2 -->\n\nEach later chapter");
    expect(b.match(/How Memory Works/g)).toEqual(["How Memory Works"]); // the heading, not the running head
    expect(b).toContain("practice at once.\n\nA book starts a paragraph by indenting"); // a first line indented starts one
    expect(b).toContain("Experimental Psychology, translated by"); // a reference's second line, indented, doesn't
    // A * printed inside a word is the word's own, not the end of the italics around it (his Values Guide, 2026-12-11).
    expect(b).toContain("*The Art of Not Giving a D\\*mn*, a d\\*\\*ned good book at $10.");
  });

  test("PDF: a contents page keeps one entry per line, and a running foot set larger than the text is dropped", async () => {
    // Tyler's Values Guide (2026-11-22): its contents came in as one paragraph, and its foot
    // ("Solved" in bold, "VALUES GUIDE 7", set larger than the text) stayed in, splitting sentences.
    const b = (await addSource(await tempLibrary(), file("contents.pdf"))).body;
    expect(b).toContain("## Table of Contents\n\n- **Why Notes Matter 2**\n  - Beyond Rereading 2\n  - Two Common Mistakes With Notes 3\n- **What Is a Good Note? 3**\n  - Writing Notes in Your Own Words Instead of Copying the Page 3\n  - The Question Test 4\n\n<!-- page 2 -->\n\n- **Keeping Notes Alive 5**\n  - Review on a Schedule 5\n  - When to Let a Note Go 6\n\n<!-- page 3 -->");
    expect(b).not.toContain("NOTES GUIDE");
    expect(b).toContain("holds an idea in place for the weeks after you first read it, even when the answer comes slowly.\n\n<!-- page 4 -->");
    // Prose whose lines happen to end in numbers runs on: its lines go on in lower case.
    expect(b).toContain("\n\nIn one class the notes were tested on day 1 and then again on day 7 and on day 30, and the");
  });

  test("notebook: Markdown cells, code in its language, text output", async () => {
    const item = await addSource(await tempLibrary(), file("numpy.ipynb"));
    expect(item.meta.title).toBe("Introducing NumPy");
    expect(item.body).toContain("```python\nimport numpy as np\nnp.arange(3) * 2\n```");
    expect(item.body).toContain("```text\narray([0, 2, 4])\n```");
    expect(item.body).toContain("## Broadcasting");
  });

  test("notebook: titled by its first line when that is a smaller heading", () => {
    const json = (source: string) => JSON.stringify({ cells: [{ cell_type: "markdown", source }, { cell_type: "markdown", source: "## Setup" }] });
    expect(notebookToDoc(json("### MicroGrad demo"), "file:///Users/ada/demo.ipynb").title).toBe("MicroGrad demo");
    expect(notebookToDoc(json("Some words."), "file:///Users/ada/demo.ipynb").title).toBeUndefined();
  });

  test("notebook: a link to the next notebook goes where it goes on the web; one in a file on this Mac stays as written", () => {
    const json = JSON.stringify({ cells: [{ cell_type: "markdown", source: "See [Missing values](03.04-Missing.ipynb), [below](#below) and ![a plot](plot.png).\n\n`[code](a.md)`" }] });
    expect(notebookToDoc(json, "https://raw.githubusercontent.com/ada/book/main/nb/02.04-Sums.ipynb").body).toContain("See [Missing values](https://github.com/ada/book/blob/main/nb/03.04-Missing.ipynb), [below](#below) and ![a plot](https://raw.githubusercontent.com/ada/book/main/nb/plot.png).\n\n`[code](a.md)`");
    expect(notebookToDoc(json, "file:///Users/ada/nb/02.04-Sums.ipynb").body).toContain("[Missing values](03.04-Missing.ipynb)");
  });

  test("notebook: the authors its own metadata names are the source's (real-use round 9)", async () => {
    // Jupyter's `metadata.authors` is a list of { name }: math-table.ipynb names two.
    const item = await addSource(await tempLibrary(), file("math-table.ipynb"));
    expect(item.meta.author).toBe("Ines Varga, Tomas Reyes");
    expect((await addSource(await tempLibrary(), file("numpy.ipynb"))).meta.author).toBeUndefined();
  });

  test("notebook: a # comment in code is not the title; code holding ``` stays one block", async () => {
    const item = await addSource(await tempLibrary(), file("pandas-notes.ipynb"));
    expect(item.meta.title).toBe("pandas-notes");
    expect(item.body).toStartWith('````python\n# Load the survey\nimport pandas as pd\nfence = "```"\n````');
    expect(item.body).toContain("## Cleaning the columns\nRename first, then drop the empty ones.");
    expect(item.body).toEndWith("````text\n```md\n# Report\n```\n````\n");
  });

  // TensorFlow's tutorials open with a table of "Run in Google Colab" buttons written in HTML: it came in as 22
  // pieces of raw HTML, which the reader does not show, and its icons as missing pictures (F1366, F1422).
  test("notebook: HTML in a Markdown cell (Colab's row of buttons, a boxed note) comes in as text, its buttons left out", async () => {
    const item = await addSource(await tempLibrary(), file("colab-buttons.ipynb"));
    expect(item.meta.title).toBe("Firing a kiln, step by step");
    expect(item.body).not.toMatch(/View on kiln\.example|Run in Google Colab/); // buttons to open it somewhere else
    expect(item.body).toContain("Never open a kiln above 200 degrees.");
    // A button's icon is not a picture of the notebook's.
    expect(item.body.split("```html")[0]).not.toMatch(/logo_32px|<\/?(?:table|td|div|p|a)\b/);
    // HTML shown as code stays as written.
    expect(item.body).toContain('```html\n<table class="kept"><td>as written</td></table>\n```');
  });

  test("notebook: inline $ math in its Markdown becomes the reader's own form, and a result that is a table comes in as one", async () => {
    // Real-use round 9: its Markdown kept raw dollars, and a pandas result (HTML with a plain-text twin) came in as a block of spaces.
    const item = await addSource(await tempLibrary(), file("math-table.ipynb"));
    expect(item.meta.title).toBe("Cooling, measured");
    expect(item.body).toContain("A cup cools as $$T = T_0 e^{-kt}$$, where $$k$$ is the rate.");
    expect(item.body).toContain("A mug costs $5 and a kettle $10; set `$HOME/notes` first.");
    expect(item.body).toContain("|  | minutes | celsius |");
    expect(item.body).toContain("| 1 | 7 | 61 |");
    expect(item.body).not.toContain("vertical-align");
    expect(item.body).not.toContain("minutes  celsius");
    // A result whose plain form only names its Python object comes in as what it showed (real-use round 17).
    expect(item.body).not.toContain("IPython.core.display.HTML object");
    expect(item.body).toContain("**done**");
    expect(item.body).toEndWith("## What the table says\nSix minutes took twenty-one degrees.\n");
  });

  test("notebook: its title from a heading underlined with ===, or a first cell that is one bold line", async () => {
    // Deep import pass 2026-11-27: Bayesian Methods for Hackers writes "Probabilistic Programming\n=====" and came in
    // titled by its file name; Hands-On ML opens with "**Chapter 4 – Training Models**" and was titled "Setup".
    const dir = mkdtempSync(join(tmpdir(), "ore-nb-"));
    const nb = (cells: string[]) => JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: cells.map((s) => ({ cell_type: "markdown", metadata: {}, source: s })) });
    writeFileSync(join(dir, "ch1.ipynb"), nb(["Probabilistic Programming\n=====\nand Bayesian Methods\n\n##### Version 0.1", "Chapter 1\n======\nThe Philosophy of Bayesian Inference\n------\nA skilled programmer still finds bugs."]));
    writeFileSync(join(dir, "ch4.ipynb"), nb(["**Chapter 4 – Training Models**", "_This notebook contains the code for chapter 4._", "# Setup\nFirst, import a few modules."]));
    writeFileSync(join(dir, "plain.ipynb"), nb(["Some **bold** words open this cell, then more of them.", "# Real title\nText."]));
    const lib = await tempLibrary();
    expect((await addSource(lib, join(dir, "ch1.ipynb"))).meta.title).toBe("Probabilistic Programming");
    expect((await addSource(lib, join(dir, "ch4.ipynb"))).meta.title).toBe("Chapter 4 – Training Models");
    expect((await addSource(lib, join(dir, "plain.ipynb"))).meta.title).toBe("Real title");
  });

  test("subtitles: a timed transcript", async () => {
    const item = await addSource(await tempLibrary(), file("lecture.srt"));
    expect(item.meta.title).toBe("lecture");
    expect(item.body).toBe("[00:01] Welcome to the lecture on memory. Today we cover spacing and retrieval.\n\n[00:41] Now the forgetting curve.\n");
    expect(srtToVtt("1\n00:00:01,000 --> 00:00:02,500\nHi\n")).toBe("WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nHi\n");
  });

  test("an unreadable file type says which ones work", async () => {
    const sketch = join(mkdtempSync(join(tmpdir(), "ore-sketch-")), "talk.sketch");
    writeFileSync(sketch, "x");
    await expect(addSource(await tempLibrary(), sketch)).rejects.toThrow(/can’t read “.sketch” files yet.*docx, pptx.*png/);
  });

  test("RTF from TextEdit: its heading, bold and italic, list, accents and dashes", async () => {
    const item = await addSource(await tempLibrary(), file("textedit.rtf"));
    expect(item.meta).toMatchObject({ type: "article", title: "Notes on retrieval practice" });
    const b = item.body;
    expect(b).toStartWith("### Notes on retrieval practice\n\nTesting yourself beats rereading. A café study group");
    expect(b).toContain("rereads its notes together — even when");
    expect(b).toContain("Three habits help, and the **first** matters most:\n\n- Space reviews out over days\n- Mix topics in one session\n- Explain each answer in your own words\n\n");
    expect(b).toEndWith("*Write the question before you read the answer.* Then check it the next day: that’s the retrieval that sticks.\n");
    expect(b).not.toMatch(/Helvetica|disc|\\/);
  });

  test("RTF from Word: title, author and date, outline headings, a table, a picture, a link, a footnote, Unicode, a numbered list, no header, comment or field codes", async () => {
    const item = await addSource(await tempLibrary(), file("word.rtf"));
    expect(item.meta).toMatchObject({ title: "Mixing topics in practice", author: "Ada Learner", published: "2025-03-04" });
    const b = item.body;
    expect(b).toStartWith("# Why mixing works\n\nPractising one kind of problem at a time");
    expect(b).toContain("**Interleaving** the kinds of problem beats blocking them.");
    expect(b).toContain("In Japanese the idea is 間隔反復 (spaced repetition), and its root word is 記憶.");
    expect(b).toContain("[The original study](https://example.edu/interleaving)[^1] is in the appendix.");
    expect(b).toContain("# A mixed week\n\n| **Day** | **Problems** |\n| --- | --- |\n| Monday | area, volume |\n| Tuesday | volume, angles |\n\nScores on the mixed test:");
    const pic = b.match(/!\[\]\((assets\/[0-9a-f]{16}\.png)\)/)?.[1];
    expect(readFileSync(join(item.dir, pic!)).subarray(1, 4).toString()).toBe("PNG");
    // Word writes a numbered item's marker before its paragraph, and a comment's own paragraph inside his.
    expect(b).toContain("1. Mix two kinds of problem.\n1. Add a third next week.\n\nKeep a log of each session so you see the spread.");
    expect(b).not.toContain("Ask about logs");
    expect(b).toEndWith("That's all for this week.\n\n[^1]: Rohrer and Taylor, 2007.\n");
    expect(b).not.toMatch(/Study guide, draft|HYPERLINK|Times New Roman|Normal;|wordml/);
    expect(readFileSync(join(item.dir, "source.rtf"), "utf8")).toStartWith("{\\rtf1");
  });

  test("RTF's awkward corners: fallbacks across line breaks, fonts' own code pages, numbered and nested lists, hidden text, Markdown's own characters", () => {
    const rtf = (s: string) => rtfToDoc(new TextEncoder().encode(`{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Arial;}{\\f1\\fcharset134 SimSun;}}${s}}`)).body;
    // Word wraps its lines anywhere, even between a character and its fallback; a group's end ends the fallback.
    expect(rtf("A\\u38291\r\n\\'3fB {\\u8212}CD\\par")).toBe("A間B —CD\n");
    expect(rtf("\\f1 \\'c4\\'e3\\'ba\\'c3\\f0  ok\\par")).toBe("你好 ok\n");
    expect(rtf("\\pard\\ls1\\ilvl0{\\listtext 1.\\tab}First\\par\\pard\\ls1\\ilvl1{\\listtext a.\\tab}Inner\\par\\pard\\ls1\\ilvl0{\\listtext 2.\\tab}Second\\par")).toBe("1. First\n  1. Inner\n1. Second\n");
    expect(rtf("visible{\\v hidden} and {\\deleted gone}kept\\par")).toBe("visible and kept\n");
    // Word writes a numbered item's {\listtext} before the paragraph's own \pard, which used to make it a bullet.
    expect(rtf("{\\listtext 1.\\tab}\\pard\\ls1\\ilvl0 First\\par{\\listtext 2.\\tab}\\pard\\ls1\\ilvl0 Second\\par")).toBe("1. First\n1. Second\n");
    // A comment or a header is skipped, its paragraph and table marks too: they used to split his paragraph and end his heading.
    expect(rtf("\\pard\\outlinelevel0 Why mixing{\\*\\annotation \\pard\\plain Check this\\par} works\\par\\pard Body{\\header \\pard\\intbl Page\\cell\\row} text\\par")).toBe("# Why mixing works\n\nBody text\n");
    expect(rtf("\\pard Why{\\*\\annotation note\\\n more} works\\par")).toBe("Why works\n"); // an escaped line break is a \\par
    expect(rtf("{\\header \\pard\\plain {\\listtext 1.\\tab}Page 1\\par}\\pard Body text\\par")).toBe("Body text\n");
    // A list item that ends in a table cell leaves no marker for the paragraph after the table.
    expect(rtf("\\pard\\intbl\\ls1{\\listtext 1.\\tab}Item\\cell\\row\\pard Plain\\par")).toBe("| Item |\n| --- |\n\nPlain\n");
    expect(rtf("5*3 and 2*4 are [products]\\par - 5 degrees\\par {\\b bold}{\\b\\i both}{\\i it}\\par")).toBe("5\\*3 and 2\\*4 are \\[products\\]\n\n\\- 5 degrees\n\n**bold*both****it*\n");
  });

  test("Excel: each sheet a table under its name, dates as dates, percents as percents, formulas' values, its title and author", async () => {
    const item = await addSource(await tempLibrary(), file("vocab.xlsx"));
    expect(item.meta).toMatchObject({ type: "article", title: "Spanish vocabulary", author: "Ada Learner" });
    expect(item.body).toBe(
      [
        "## Spanish",
        "",
        "| Word | Meaning | Example | Added | Reviews | Right |",
        "| --- | --- | --- | --- | --- | --- |",
        '| cocinar | to cook | Sin sal, "cocinamos" mal. | 2025-03-04 | 3 | 75% |',
        "| hornear | to bake, to roast | Hornear es esperar \\| de verdad. | 2025-03-05 | 5 | 63% |",
        "| hervir | to boil |  | 2025-03-06 | 8 | 33.3% |",
        "",
        "## Grammar",
        "",
        "| Rule | Example |",
        "| --- | --- |",
        "| Ser for what something is | La sopa es rica. |",
        "| Estar for how it is now | Estoy cansado. |",
        "",
      ].join("\n"),
    );
    expect(existsSync(join(item.dir, "source.xlsx"))).toBe(true);
  });

  test("Excel's corners: the 1904 calendar, times and durations, prefixed XML, a table that starts at B2, empty formatted rows", async () => {
    const xml = (sheet: string, workbookPr = "") =>
      zipSync({
        "[Content_Types].xml": strToU8("<Types/>"),
        "_rels/.rels": strToU8('<Relationships><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
        "xl/workbook.xml": strToU8(`<x:workbook xmlns:x="main" xmlns:r="rel">${workbookPr}<x:sheets><x:sheet name="Log" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>`),
        "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Type=".../worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="strings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
        "xl/strings.xml": strToU8("<x:sst><x:si><x:t>Day</x:t></x:si><x:si><x:t>Start</x:t></x:si><x:si><x:t>Studied</x:t></x:si></x:sst>"),
        "xl/styles.xml": strToU8('<x:styleSheet><x:numFmts><x:numFmt numFmtId="170" formatCode="[h]:mm"/><x:numFmt numFmtId="171" formatCode="0.0%"/></x:numFmts><x:cellXfs><x:xf numFmtId="0"/><x:xf numFmtId="14"/><x:xf numFmtId="20"/><x:xf numFmtId="170"/><x:xf numFmtId="9"/><x:xf numFmtId="10"/><x:xf numFmtId="171"/></x:cellXfs></x:styleSheet>'),
        "xl/worksheets/sheet1.xml": strToU8(`<x:worksheet><x:sheetData><x:row r="1" ht="20"/>${sheet}<x:row r="9" ht="20"/></x:sheetData></x:worksheet>`),
      });
    const rows = '<x:row r="2"><x:c r="B2" t="s"><x:v>0</x:v></x:c><x:c r="C2" t="s"><x:v>1</x:v></x:c><x:c r="D2" t="s"><x:v>2</x:v></x:c><x:c r="Z2" s="1"/></x:row><x:row r="3"><x:c r="B3" s="1"><x:v>43894</x:v></x:c><x:c r="C3" s="2"><x:v>0.5208333333</x:v></x:c><x:c r="D3" s="3"><x:v>1.5</x:v></x:c></x:row>';
    const table = "## Log\n\n| Day | Start | Studied |\n| --- | --- | --- |\n| ROW |\n";
    expect((await xlsxToDoc(xml(rows))).body).toBe(table.replace("ROW", "2020-03-04 | 12:30 | 36:00"));
    // Older Mac Excel counts days from 1904.
    expect((await xlsxToDoc(xml(rows, '<x:workbookPr date1904="1"/>'))).body).toBe(table.replace("ROW", "2024-03-05 | 12:30 | 36:00"));
    // A cell says what the sheet shows: a percent as a percent, a sum without the float's last-digit noise.
    const shown = '<x:row r="2"><x:c r="B2" s="4"><x:v>0.25</x:v></x:c><x:c r="C2" s="5"><x:v>0.12345</x:v></x:c><x:c r="D2" s="6"><x:v>0.5</x:v></x:c><x:c r="E2"><x:v>0.30000000000000004</x:v></x:c><x:c r="F2"><x:v>12</x:v></x:c></x:row>';
    expect((await xlsxToDoc(xml(shown))).body).toBe("## Log\n\n| 25% | 12.35% | 50.0% | 0.3 | 12 |\n| --- | --- | --- | --- | --- |\n");
    // Half rounds away from zero, as Excel does, though 0.145 × 100 is 14.499999999999998 in a double.
    const half = '<x:row r="2"><x:c r="B2" s="4"><x:v>0.145</x:v></x:c><x:c r="C2" s="6"><x:v>0.0115</x:v></x:c><x:c r="D2" s="4"><x:v>-0.145</x:v></x:c></x:row>';
    expect((await xlsxToDoc(xml(half))).body).toBe("## Log\n\n| 15% | 1.2% | -15% |\n| --- | --- | --- |\n");
  });

  // F2333. The file keeps a chart's numbers and settings, not a picture of it, so it came in as nothing.
  test("a sheet's charts are drawn and its pictures kept, where they sit; a chart Ore can't draw leaves a line", async () => {
    const item = await addSource(await tempLibrary(), file("charts.xlsx"));
    expect(item.meta).toMatchObject({ title: "A summer of firings", author: "Ore Sample" });
    const [firings, cooling] = item.body.split("## Cooling");
    expect(firings).toMatch(/^## Firings\n\n\| Month [\s\S]*\| August \| 58 \| 2 \|\n\n!\[Pots by month\]\(assets\/\w+\.svg\)\n\n!\[Share of the summer\]\(assets\/\w+\.svg\)\n\n!\[Picture\]\(assets\/\w+\.png\)\n\n\*A chart was here: Kilns compared\. Open the original to see it\.\*\n\n$/);
    expect(cooling).toMatch(/\| 12 \| 190 \|\n\n!\[Cooling curve\]\(assets\/\w+\.svg\)\n$/);
    const drawn = images(item.body).filter((i) => i.path.endsWith("svg")).map((i) => readFileSync(join(item.dir, i.path), "utf8"));
    // Its series, its categories and its axes' names are in the drawing.
    for (const word of ["Pots fired", "Pots cracked", "August", "Month", "Pots by month"]) expect(drawn[0]).toContain(word);
    for (const word of ["May", "August"]) expect(drawn[1]).toContain(word);
    for (const word of ["Hour", "Degrees"]) expect(drawn[2]).toContain(word);
  });

  // F2333, in the two other kinds of Office file: the same chart part, in a slide's frame and in Word's text.
  test("a chart on a PowerPoint slide or in a Word document is drawn in its place", async () => {
    const chart = unzipSync(readFileSync(file("charts.xlsx")))["xl/charts/chart1.xml"]!;
    const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
    const rels = (...r: string[]) => strToU8(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r.join("")}</Relationships>`);
    const frame = '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId7"/></a:graphicData></a:graphic>';
    const lib = await tempLibrary();
    const add = (name: string, files: Record<string, Uint8Array>) => {
      const f = join(mkdtempSync(join(tmpdir(), "ore-chart-")), name);
      writeFileSync(f, zipSync({ "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'), ...files }));
      return addSource(lib, f);
    };
    const line = (t: string) => `<p:sp><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp>`;
    const deck = await add("firing.pptx", {
      "ppt/presentation.xml": strToU8('<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>'),
      "ppt/_rels/presentation.xml.rels": rels(rel("rId1", "slide", "slides/slide1.xml")),
      "ppt/slides/slide1.xml": strToU8(`<p:sld>${line("Before the chart")}<p:graphicFrame>${frame}</p:graphicFrame>${line("After the chart")}</p:sld>`),
      "ppt/slides/_rels/slide1.xml.rels": rels(rel("rId7", "chart", "../charts/chart1.xml")),
      "ppt/charts/chart1.xml": chart,
    });
    expect(deck.body).toMatch(/- Before the chart\n\n!\[Pots by month\]\(assets\/\w+\.svg\)\n\n- After the chart/);
    const para = (inner: string) => `<w:p><w:r>${inner}</w:r></w:p>`;
    const text = (t: string) => para(`<w:t>${t}</w:t>`);
    const doc = await add("firing.docx", {
      "_rels/.rels": rels(rel("rId1", "officeDocument", "word/document.xml")),
      "word/document.xml": strToU8(`<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${text("Before the chart")}${para(`<w:drawing><wp:inline>${frame}</wp:inline></w:drawing>`)}${text("After the chart")}</w:body></w:document>`),
      "word/_rels/document.xml.rels": rels(rel("rId7", "chart", "charts/chart1.xml")),
      "word/charts/chart1.xml": chart,
    });
    expect(doc.body).toMatch(/^Before the chart\n\n!\[Pots by month\]\(assets\/\w+\.svg\)\n\nAfter the chart\n$/);
    for (const item of [deck, doc]) expect(readFileSync(join(item.dir, images(item.body)[0]!.path), "utf8")).toContain("Pots cracked");
  });

  test("CSV and TSV: a table, quotes, commas and line breaks inside cells, Excel's semicolons", async () => {
    const d = mkdtempSync(join(tmpdir(), "ore-csv-"));
    // verbs.csv: a byte-order mark, Windows line ends, an empty first column, a space before a quote,
    // Markdown's own characters in a cell.
    const csv = await addSource(await tempLibrary(), file("verbs.csv"));
    expect(csv.meta.title).toBe("verbs");
    expect(csv.body).toBe('| word | meaning | note |\n| --- | --- | --- |\n| cocinar | to cook, prepare | irregular? no, regular |\n| hornear | to bake to roast | regular: "horneo" |\n| \\*soler\\* | to usually do | \\<always\\> \\[with\\] an infinitive |\n');
    writeFileSync(join(d, "es.csv"), "palabra;significado\ncocinar;to cook, prepare\n");
    expect((await addSource(await tempLibrary(), join(d, "es.csv"))).body).toBe("| palabra | significado |\n| --- | --- |\n| cocinar | to cook, prepare |\n");
    writeFileSync(join(d, "terms.tsv"), "term\tdefinition\nspacing\treviews spread over days\n");
    expect((await addSource(await tempLibrary(), join(d, "terms.tsv"))).body).toContain("| spacing | reviews spread over days |");
    writeFileSync(join(d, "empty.csv"), "\n\n");
    await expect(addSource(await tempLibrary(), join(d, "empty.csv"))).rejects.toThrow(/no rows/);
    // A dataset is not something to read, and half of one would be worse.
    writeFileSync(join(d, "data.csv"), "id,value\n" + "1,2\n".repeat(6000));
    await expect(addSource(await tempLibrary(), join(d, "data.csv"))).rejects.toThrow(/6,001 rows, too many to read/);
  });

  test("a damaged or empty RTF file says so", async () => {
    const d = mkdtempSync(join(tmpdir(), "ore-rtf-"));
    writeFileSync(join(d, "cut.rtf"), new Uint8Array(readFileSync(file("deck.pptx")).subarray(0, 300)));
    await expect(addSource(await tempLibrary(), join(d, "cut.rtf"))).rejects.toThrow(/That RTF file is damaged.*save it again/);
    writeFileSync(join(d, "empty.rtf"), "{\\rtf1\\ansi{\\fonttbl\\f0 Helvetica;}\\par}");
    await expect(addSource(await tempLibrary(), join(d, "empty.rtf"))).rejects.toThrow(/no text to read/);
  });

  test("Pages, Keynote, Kindle and old Word files say how to save a copy Ore reads", async () => {
    const d = mkdtempSync(join(tmpdir(), "ore-export-"));
    const lib = await tempLibrary();
    // Pages and Keynote save either one file or a package Finder shows as one (a folder underneath).
    writeFileSync(join(d, "essay.pages"), "x");
    mkdirSync(join(d, "talk.key"));
    for (const name of ["essay.pages", "talk.key"]) await expect(addSource(lib, join(d, name))).rejects.toThrow(/^Ore can’t read (Pages|Keynote) files\. Open it in \1 and choose File › Export To › (Word|PowerPoint), then add that file\.$/);
    writeFileSync(join(d, "grades.numbers"), "x");
    await expect(addSource(lib, join(d, "grades.numbers"))).rejects.toThrow(/Export To › Excel/);
    writeFileSync(join(d, "novel.mobi"), "x");
    await expect(addSource(lib, join(d, "novel.mobi"))).rejects.toThrow(/Kindle book.*EPUB/);
    writeFileSync(join(d, "old.doc"), "x");
    await expect(addSource(lib, join(d, "old.doc"))).rejects.toThrow(/older Word file.*Save As.*\.docx/);
  });
});

describe("import coverage: awkward files", () => {
  const dir = () => mkdtempSync(join(tmpdir(), "ore-awkward-"));
  const put = (name: string, bytes: string | Uint8Array) => {
    const f = join(dir(), name);
    writeFileSync(f, bytes);
    return f;
  };

  test("text in any encoding an editor saves: UTF-16 (Notepad), Windows-1252, a UTF-8 BOM, CRLF", async () => {
    const lib = await tempLibrary();
    const utf16 = new Uint8Array([0xff, 0xfe, ...[..."# Notepad note\n\nCafé au lait."].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect((await addSource(lib, put("a.txt", utf16))).meta.title).toBe("Notepad note");
    const latin1 = await addSource(lib, put("b.txt", new Uint8Array([...Buffer.from("# Caf"), 0xe9, ...Buffer.from(" r"), 0xe9, ...Buffer.from("sum"), 0xe9, 0x0a])));
    expect(latin1.meta.title).toBe("Café résumé");
    expect((await addSource(lib, put("c.md", "\ufeff# With a BOM\n\nText."))).meta.title).toBe("With a BOM");
    const crlf = await addSource(lib, put("d.md", "# Windows\r\n\r\nLine one.\r\nLine two.\r\n"));
    expect(crlf.body).toBe("# Windows\n\nLine one.\nLine two.\n");
    expect((await doctor(lib)).warnings).toBe(0);
  });

  test("a Shift_JIS page whose own <meta> names its charset reads in Japanese (F38)", async () => {
    const lib = await tempLibrary();
    // 日本の文学 / 吾輩は猫である。, in Shift_JIS bytes, the way Aozora Bunko serves its pages with no charset in the header.
    const title = [0x93, 0xfa, 0x96, 0x7b, 0x82, 0xcc, 0x95, 0xb6, 0x8a, 0x77];
    const line = [0x8c, 0xe1, 0x94, 0x79, 0x82, 0xcd, 0x94, 0x4c, 0x82, 0xc5, 0x82, 0xa0, 0x82, 0xe9, 0x81, 0x42];
    const para = Array.from({ length: 40 }, () => line).flat();
    const bytes = new Uint8Array([...Buffer.from('<html><head><meta http-equiv="Content-Type" content="text/html;charset=Shift_JIS"><title>'), ...title, ...Buffer.from("</title></head><body><article><h1>"), ...title, ...Buffer.from("</h1><p>"), ...para, ...Buffer.from("</p><p>"), ...para, ...Buffer.from("</p></article></body></html>")]);
    const item = await addSource(lib, put("neko.html", bytes));
    expect(item.meta.title).toBe("日本の文学");
    expect(item.body).toContain("吾輩は猫である。");
  });

  test("a text file with no extension is read; a binary one, a folder and a huge file say why not", async () => {
    const lib = await tempLibrary();
    expect((await addSource(lib, put("README", "# Read me\n\nPlain text with no extension."))).meta.title).toBe("Read me");
    await expect(addSource(lib, put("blob", new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0, 1, 2, 3])))).rejects.toThrow(/can’t read/);
    await expect(addSource(lib, dir())).rejects.toThrow(/That’s a folder/);
    await expect(addSource(lib, "/nope/missing.pdf")).rejects.toThrow("There’s no file at /nope/missing.pdf. Check the path");
    await expect(addSource(lib, "example.com/post")).rejects.toThrow("add its full link: https://example.com/post");
    await expect(addSource(lib, "notes.md")).rejects.toThrow("Check the path");
  });

  test("the same EPUB after extraction changes keeps its active copy and highlights", async () => {
    const lib = await tempLibrary();
    const book = file("book.epub");
    const data = readFileSync(book);
    const other = Buffer.from(data);
    other[10] = other[10]! ^ 1;
    await createItem(lib, { type: "epub", title: "Other edition", body: "Different text.", source: { ext: "epub", data: other } });
    const original = await createItem(lib, { type: "epub", title: "My copy", body: "An older extraction.", source: { ext: "epub", data } });
    addHighlight(original, { exact: "older extraction", intent: "keep" });
    const again = await addSource(lib, book);
    expect(again.meta.id).toBe(original.meta.id);
    expect(again.meta.title).toBe("My copy");
    expect(readAnnotations(again)).toHaveLength(1);
    const otherLib = await tempLibrary();
    const latest = await addSource(otherLib, book);
    const archived = await createItem(lib, { type: "epub", title: "Archived copy", body: latest.body, source: { ext: "epub", data } });
    await setItemArchived(lib, archived.meta.id, true);
    expect((await addSource(lib, book)).meta.id).toBe(original.meta.id);
    expect(listItems(lib)).toHaveLength(2);
  });

  test("a book or paper added by another link to the same file is the source already here", async () => {
    const lib = await tempLibrary();
    const epub = { body: readFileSync(file("small-river.epub")), type: "application/epub+zip" };
    const pdf = { body: readFileSync(file("paper.pdf")), type: "application/pdf" };
    const page = { body: web("essay.html"), type: HTML };
    serve({ "https://books.test/7.epub": epub, "https://books.test/7.epub3.images": epub, "https://a.test/paper.pdf": pdf, "https://b.test/copy.pdf": pdf, "https://a.test/essay": page, "https://b.test/essay": page });
    for (const [first, second] of [["https://books.test/7.epub", "https://books.test/7.epub3.images"], ["https://a.test/paper.pdf", "https://b.test/copy.pdf"]] as const) {
      const had = await addSource(lib, first);
      const again = await addSource(lib, second);
      expect(again).toMatchObject({ kept: true, meta: { id: had.meta.id, url: first } });
      // A Feed post that links to it opens the one he has.
      expect((await addSource(lib, second, { preview: true })).meta.id).toBe(had.meta.id);
    }
    // Two forms that read alike are two files (Codex's review).
    const form = (title: string) => {
      const src = unzipSync(readFileSync(file("document1.docx")));
      src["docProps/core.xml"] = strToU8(`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${title}</dc:title></cp:coreProperties>`);
      return { body: zipSync(src), type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    };
    serve({ "https://a.test/spring.docx": form("Spring form"), "https://a.test/autumn.docx": form("Autumn form") });
    const [spring, autumn] = [await addSource(lib, "https://a.test/spring.docx"), await addSource(lib, "https://a.test/autumn.docx")];
    expect([spring.meta.title, autumn.meta.title]).toEqual(["Spring form", "Autumn form"]);
    serve({ "https://b.test/essay": page, "https://a.test/essay": page });
    // A page is its address's.
    expect((await addSource(lib, "https://b.test/essay")).meta.id).not.toBe((await addSource(lib, "https://a.test/essay")).meta.id);
  });

  test("a broken original elsewhere cannot block adding a book", async () => {
    const lib = await tempLibrary();
    const bad = await createItem(lib, { type: "epub", title: "Broken original", body: "An unrelated book." });
    symlinkSync("source.epub", join(bad.dir, "source.epub"));
    expect((await addSource(lib, file("book.epub"))).meta.id).not.toBe(bad.meta.id);
  });

  test("the same file added twice is the source already here, filed under the new skill too", async () => {
    const lib = await tempLibrary();
    const f = put("notes.md", "# Same\n\nThe same text, dropped twice.");
    const first = await addSource(lib, f);
    const again = await addSource(lib, f, { skills: ["ai"] });
    expect(again.meta.id).toBe(first.meta.id);
    expect(again.kept).toBe(true);
    expect(again.meta.skills).toEqual(["ai"]);
  });

  test("a damaged or locked PDF says what to do", async () => {
    const lib = await tempLibrary();
    await expect(addSource(lib, put("cut.pdf", readFileSync(file("paper.pdf")).subarray(0, 900)))).rejects.toThrow(/isn’t a readable PDF.*Export as PDF/);
    await expect(addSource(lib, file("locked.pdf"))).rejects.toThrow(/locked with a password/);
  });

  test("a link that isn't the web, or is cut off, says so before anything is fetched", async () => {
    const lib = await tempLibrary();
    await expect(addSource(lib, "http://")).rejects.toThrow(/looks cut off/);
    await expect(addSource(lib, "ftp://example.com/file.txt")).rejects.toThrow(/web links \(http or https\)/);
  });

  test("a README titled with a link and badges is named by its words, not their markup (F1361)", async () => {
    const item = await addSource(await tempLibrary(), file("readme-badges.md"));
    expect(item.meta.title).toBe("Kiln");
    // The heading stays in the text as its author wrote it.
    expect(item.body).toContain("# [Kiln](https://kiln.example/)");
    expect(item.body).toContain("This README was written for Ore's tests.");
    // One whose logo is written as HTML, its picture closed by a tag there is none of.
    serve({ "https://kiln.example/logo.png": { body: "gone", type: "text/plain" } });
    const logo = await addSource(await tempLibrary(), put("logo.md", '# Vega-Kiln <a href="https://kiln.example/"><img align="right" src="https://kiln.example/logo.png" height="50"></img></a>\n\nA library for charts.\n'));
    expect(logo.meta.title).toBe("Vega-Kiln");
    expect(logo.body).toStartWith("# Vega-Kiln\n\n[![](https://kiln.example/logo.png)](https://kiln.example/)\n\nA library");
    // One whose logo and a line stand over the heading, as pandas's do (coder M25).
    const over = await addSource(await tempLibrary(), put("over.md", '<picture align="center">\n  <source srcset="https://kiln.example/dark.svg">\n  <img alt="Kiln Logo" src="https://kiln.example/logo.png">\n</picture>\n\n-----------------\n\n# kiln: Tables for Potters\n\nA library for tables.\n'));
    expect(over.body).toStartWith("# kiln: Tables for Potters\n\n![Kiln Logo](https://kiln.example/logo.png)\n\n-----------------\n\nA library");
  });

  // Project Gutenberg's Frankenstein came in as 78,000 words with no headings, licence and all (F1367).
  test("a book as plain text has its chapters as its outline, its own title and author, and no licence around it", async () => {
    const item = await addSource(await tempLibrary(), file("book-plain.txt"));
    expect(item.meta.title).toBe("The Kiln Year or A Potter's Seasons");
    // The year it was first printed, not the day the e-book was made (2008).
    expect(item.meta).toMatchObject({ author: "Ore Sample", published: "1911" });
    expect(item.body.match(/^#+ .*$/gm)).toEqual(["## Letter 1", "## Chapter 1", "## Chapter 2", "## Chapter the Last"]);
    expect(item.body).toContain("You will be glad to hear that the first firing of the year");
    expect(item.body).toContain("the last of the wood stacked for spring.");
    expect(item.body).not.toMatch(/anyone anywhere at no cost|licence text is not part|\*\*\*/);
  });

  // An RFC's .txt came in with its page header and footer on every page and no headings (F1363).
  test("a standard as paged plain text has its sections as its outline, no page heads or feet, and its grammar and drawing as written", async () => {
    const item = await addSource(await tempLibrary(), file("standard-paged.txt"));
    expect(item.meta).toMatchObject({ title: "The Kiln Firing Schedule for Stoneware", author: "R. Hale", published: "2026-05" });
    expect(item.body.match(/^#+ .*$/gm)).toEqual(["## Abstract", "## Status of This Memo", "## 1. Introduction", "### 1.1. Words Used in This Document", "## 2. The Schedule", "## 3. Cooling", "## Author's Address"]);
    expect(item.body).not.toMatch(/\[Page \d\]|KC 12 +Kiln Firing|\f/);
    // A paragraph the page break cut in two is one again.
    expect(item.body).toContain("because the water in a thick wall\ntakes longest to leave it.");
    expect(item.body).toContain("```\nschedule = stage *( \";\" stage )\nstage    = rate \"/\" target\nrate     = 1*3DIGIT\n```");
    expect(item.body).toContain("| candle  | ---> | climb | ---> | soak |\n+---------+      +-------+      +------+\n```");
    expect(item.body).toContain("A day is\nthe least it takes; two is better for large pots.");
  });

  test("a table drawn in characters is a table: boxed, or in columns under a rule; a packet's layout and boxes with arrows stay drawings", () => {
    const body = (t: string) => plainText(t).body;
    const boxed = body("   The codes are these.\n\n   +------+----------------+\n   | Code | Meaning        |\n   +------+----------------+\n   | 200  | The pot is     |\n   |      | fired          |\n   | 404  | No pot | shelf |\n   +------+----------------+\n");
    // The last row has a bar that is no column's edge: not a table Ore can be sure of, so it stays as drawn.
    expect(boxed).toContain("```");
    expect(body("   The codes are these.\n\n   +------+----------------+\n   | Code | Meaning        |\n   +------+----------------+\n   | 200  | The pot is     |\n   |      | fired          |\n   | 404  | No pot         |\n   +------+----------------+\n")).toContain("| Code | Meaning |\n| --- | --- |\n| 200 | The pot is fired |\n| 404 | No pot |");
    expect(body("   Cones and their heat:\n\n   Cone    Degrees   Used for\n   ------  --------  ---------\n   06      999       earthenware\n   10      1285      stoneware and porcelain\n")).toContain("| Cone | Degrees | Used for |\n| --- | --- | --- |\n| 06 | 999 | earthenware |\n| 10 | 1285 | stoneware and porcelain |");
    const packet = "    0                   1\n    0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5\n   +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+\n   |          Source Port          |\n   +-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+\n";
    expect(body(`   A header:\n\n${packet}`)).toContain("```\n");
    expect(body(`   A header:\n\n${packet}`)).not.toContain("| --- |");
  });

  test("plain text: only layout that says so is read (code review of #803)", () => {
    const body = (t: string) => plainText(t).body;
    // Four pages with nothing repeated at their tops or ends lose no line.
    // (A number alone ends one page: where half the pages end so, they are page numbers.)
    const pages = [1, 2, 3, 4].map((n) => `Chapter ${n}\n\nThe kiln was lit for the ${["first", "second", "third", "fourth"][n - 1]} time.\n${n === 2 ? "\nIt reached\n\n1280\n" : ""}`).join("\f\n");
    const four = body(pages);
    for (const n of [1, 2, 3, 4]) expect(four).toContain(`## Chapter ${n}\n`);
    expect(four).toContain("\n1280\n");
    // A numbered step set in with the body is a step; a sentence that opens with "Letter" or "Book" is a sentence.
    const steps = body(`Firing\n\n   The steps are these, each done in its turn and never hurried.\n\n   1.  Remove the pot from the kiln.\n\n   2.  Close the damper.\n\n   The kiln then cools for a day before anything else is done to it.\n`);
    expect(steps.match(/^#+ .*$/gm)).toEqual(["## Firing"]);
    const novel = body("Chapter 1\n\nShe sat down.\n\nLetter I shall write tomorrow.\n\nBook did not arrive.\n\nChapter 2\n\nPart IV: The Shore\n\nShe rose.\n");
    expect(novel.match(/^#+ .*$/gm)).toEqual(["## Chapter 1", "## Chapter 2", "## Part IV: The Shore"]);
  });

  test("a linked picture in a table cell stays a picture; an icon in a notebook's code sample stays as written", async () => {
    const { td } = await import("../src/ingest/markdown.ts");
    expect(td.turndown('<table><tr><td><a href="https://kiln.example/x"><img src="assets/badge.png" alt="Open the kiln"></a></td><td>two</td></tr></table>')).toContain("| ![Open the kiln](assets/badge.png) | two |");
    const { notebookToDoc } = await import("../src/ingest/notebook.ts");
    const cell = '<div class="note">\n<p>A note.</p>\n</div>\n\n```html\n<a href="#"><img src="logo.png"> Home</a>\n```';
    expect(notebookToDoc(JSON.stringify({ cells: [{ cell_type: "markdown", source: cell }] })).body).toContain('```html\n<a href="#"><img src="logo.png"> Home</a>\n```');
  });

  test("Markdown saved as .txt is left as written", async () => {
    const lib = await tempLibrary();
    const path = join(lib.root, "..", `notes-${Date.now()}.txt`);
    const text = "# Glazes\n\nChapter 1\n\n  An indented line.\n\nChapter 2\n\n```\ncode\n```\n";
    writeFileSync(path, text);
    expect((await addSource(lib, path)).body).toBe(text);
  });

  test("a Markdown heading's own number, dash and colon stay in its title; a logo alone names it by its description", async () => {
    const titled = async (heading: string) => {
      const dir = mkdtempSync(join(tmpdir(), "ore-heading-"));
      writeFileSync(join(dir, "notes.md"), `${heading}\n\nA line of text to read.\n`);
      return (await addSource(await tempLibrary(), join(dir, "notes.md"))).meta.title;
    };
    expect(await titled("# 10. Hash tables")).toBe("10. Hash tables");
    expect(await titled("# --verbose and other flags:")).toBe("--verbose and other flags:");
    expect(await titled("# Limits &#99999999; and &constructor; and R&amp;D")).toBe("Limits &#99999999; and &constructor; and R&D");
    expect(await titled("# ![Kiln logo](logo.svg)")).toBe("Kiln logo");
    expect(await titled("# ![](logo.svg)")).toBe("notes");
  });

  test("a Markdown note's own frontmatter (Obsidian) fills title, author and date and is not read as text", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, file("obsidian-note.md"));
    expect(item.meta).toMatchObject({ type: "markdown", title: "Retrieval practice: notes", author: "Ann Example", published: "2024-03-05" });
    expect(item.body.startsWith("# Notes on retrieval\n")).toBe(true);
    for (const p of ["Retrieval practice means pulling", "Each recall changes what is stored", "this line ends the note."]) expect(item.body).toContain(p);
    expect(count(item.body, /^#{1,6} /gm)).toBe(3);
    expect(count(item.body, /^```/gm)).toBe(2);
    expect(item.body).not.toContain("tags:");
    expect(readFileSync(join(item.dir, "source.md"), "utf8")).toBe(readFileSync(file("obsidian-note.md"), "utf8"));
    // The same note pasted (ore add --stdin) reads the same.
    const pasted = await addText(lib, readFileSync(file("obsidian-note.md"), "utf8"));
    expect(pasted.meta).toMatchObject({ title: "Retrieval practice: notes", author: "Ann Example", published: "2024-03-05" });
    expect(pasted.body.startsWith("# Notes on retrieval\n")).toBe(true);
    expect(pasted.body).not.toContain("tags:");
    // A file that opens with a rule and no mapping keeps all its text.
    const rule = await addSource(lib, put("rule.md", "---\n\nJust prose after a rule.\n\n---\n\nMore prose.\n"));
    expect(rule.body).toContain("Just prose after a rule.");
  });

  test("a Markdown file's inline $ math becomes the reader's own form, prices and code left alone", async () => {
    // math-note.md: written for Ore (real-use round 8, stretcher: `$R(t)=e^{-t/S}$` from a file showed as typed).
    const lib = await tempLibrary();
    const item = await addSource(lib, file("math-note.md"));
    expect(item.meta).toMatchObject({ type: "markdown", title: "Memory models" });
    for (const p of ["Retention is $$R(t)=e^{-t/S}$$, where $$S$$ is stability and $$t$$ is the time", "Two weights add up: $$0.8+0.2=1$$.", "\n$$\nR(t) = \\left(1 + \\frac{t}{9S}\\right)^{-1}\n$$\n", "costs $5 a month and $10 for the pair", 'echo "$HOME and $PATH stay as they are"', "with `$HOME/bin:$PATH`, and run echo $A and $B.", "This line ends the note."]) expect(item.body).toContain(p);
    // The original is kept as it came, so a better reader can read it again.
    expect(readFileSync(join(item.dir, "source.md"), "utf8")).toBe(readFileSync(file("math-note.md"), "utf8"));
    // Pasted, it reads the same.
    expect((await addText(lib, readFileSync(file("math-note.md"), "utf8").replace("# Memory models", "# Memory models, pasted"))).body).toContain("where $$S$$ is stability");
  });

  // Real-use month: an email about lesson starters was named "From: Priya (Year 4 lead)", with no author, and its
  // subject ran on from the sender's name as the first words to read.
  test("a pasted email is titled by its subject, by its sender, and starts at its words", async () => {
    const lib = await tempLibrary();
    const plain = await addText(lib, "From: Priya (Year 4 lead)\nSubject: Re: starters that actually settle them\n\nHi,\n\nThree things, always in the same order.");
    expect(plain.meta).toMatchObject({ title: "starters that actually settle them", author: "Priya" });
    expect(plain.body).toBe("Hi,\n\nThree things, always in the same order.\n");
    const mail = await addText(lib, 'From: "Ana Lind" <ana@school.example>\r\nSent: 2 March 2027 08:12\r\nTo: Year 4 <y4@school.example>\r\nSubject: Fwd: RE: Reading: week 9\r\n\r\nThe plan for week nine is below.');
    expect(mail.meta).toMatchObject({ title: "Reading: week 9", author: "Ana Lind", published: "2 March 2027" });
    // A long line carried on below, a zone after the time; what the note says of itself first.
    const sent = (date: string) => addText(lib, `From: Ana Lind <ana@school.example>\nDate: ${date}\nTo: Year 4 <y4@school.example>,\n  Year 5 <y5@school.example>\nSubject: Week of ${date.slice(0, 14)}\n\nThe plan of ${date} is below.`);
    expect((await sent("Mon, 3 Mar 2025 09:12:44 -0500")).meta).toMatchObject({ author: "Ana Lind", published: "3 Mar 2025" });
    expect((await sent("March 3, 2025 at 9:12:44 AM EST")).meta.published).toBe("March 3, 2025");
    expect((await sent("2025年3月3日 09:12")).meta.published).toBeUndefined(); // a day it can't read is no year alone
    expect((await sent("20250303")).meta.published).toBeUndefined();
    expect((await addText(lib, "---\ntitle: Starters\nauthor: Tomas Reyes\n---\nFrom: Priya\nSubject: Re: starters\n\nThree things.")).meta).toMatchObject({ title: "Starters", author: "Tomas Reyes" });
    // Forwarded, by Gmail's or Apple Mail's own line over it; and the lines he broke himself (a signature's) stay lines.
    const names = { title: "The quiet workshop", author: "Tomas Reyes", published: "26 Mar 2027" };
    const forward = (over: string) => `${over}\nFrom: Tomas Reyes <tomas@school.example>\nDate: Fri, 26 Mar 2027 at 15:52\nSubject: The quiet workshop\nTo: Year 4 <y4@school.example>\n\n\n`;
    const gmail = await addText(lib, `${forward("---------- Forwarded message ---------")}Hi all,\n\nA line that the mail app wrapped on its own since it ran past the width of\nthe message goes on as one.\n\n--\nTomas Reyes\nDeputy Head\n`);
    expect(gmail.meta).toMatchObject(names);
    expect(gmail.body).toBe("Hi all,\n\nA line that the mail app wrapped on its own since it ran past the width of\nthe message goes on as one.\n\n--  \nTomas Reyes  \nDeputy Head\n");
    expect((await addText(lib, `${forward("Begin forwarded message:\n")}Hello, this one came through Apple Mail.`)).meta).toMatchObject(names);
    // Notes that only begin with such a word are not one.
    expect((await addText(lib, "Subject: to change\n\nThe plan may move.")).body).toContain("Subject: to change");
  });

  test("a pasted ChatGPT answer keeps its headings, tables, math, code and images", async () => {
    // What ⌘C on a ChatGPT answer puts on the clipboard as HTML (ore add --stdin --html).
    const png = readFileSync(file("screenshot.png"));
    serve({ "https://images.example.org/starter-rise.png": { body: png, type: "image/png" } });
    const lib = await tempLibrary();
    const paste = readFileSync(file("chatgpt-copy.html"), "utf8");
    const item = await addText(lib, paste, { html: true });
    expect(item.meta).toMatchObject({ type: "markdown", title: "How sourdough rises" });
    for (const p of ["opens with the main claim: a starter's wild yeast", "Yeast numbers grow along a curve", "bake when it has doubled."]) expect(item.body).toContain(p);
    expect(item.body.match(/^#{2,3} .+$/gm)).toEqual(["## What the starter does", "## Proof times that work", "### A feeding calculator"]);
    expect(item.body).toContain("| 26 °C | Four to five hours |");
    expect(item.body).toContain("$$\nN = N_0 e^{rt}\n$$");
    expect(item.body).toContain("population after $$t$$ hours");
    // The code reads as written: no "python" label or "Copy code" button glued to it.
    expect(item.body).toContain("```python\ndef feed(starter):\n");
    expect(item.body).not.toMatch(/Copy (code|table)/);
    // A citation pill is its source's link, without its "+1".
    expect(item.body).toContain("[example.org](https://example.org/sourdough-science)");
    const [rise] = images(item.body);
    expect(rise?.alt).toBe("A starter doubling in its jar over six hours");
    expect(readFileSync(join(item.dir, rise!.path))).toEqual(png);
    expect(item.body).toMatch(/\n\n!\[A starter doubling[^\n]*\)\n\n- \*\*Yeast/);
    // The paste is kept whole as the original, and a reimport reads it as it was pasted.
    expect(readFileSync(join(item.dir, "source.html"), "utf8")).toContain("Four to five hours</td>");
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
    // Pasted again (a retry), it is the source already here.
    expect((await addText(lib, paste, { html: true })).meta.id).toBe(item.meta.id);
    // A short paste keeps its table too, and an image with no address of its own is left out.
    const short = await addText(lib, "<h2>Proof</h2><p>Warm dough rises faster.</p><img src='/rel.png'><table><tr><th>At</th><th>Hours</th></tr><tr><td>26 °C</td><td>4</td></tr></table>", { html: true });
    expect(short.body).toBe("## Proof\n\nWarm dough rises faster.\n\n| At | Hours |\n| --- | --- |\n| 26 °C | 4 |\n");
  });

  test("pasted Markdown's images are saved beside it", async () => {
    const png = readFileSync(file("screenshot.png"));
    serve({ "https://images.example.org/curve.png": { body: png, type: "image/png" } });
    const item = await addText(await tempLibrary(), "# Spacing\n\nForgetting makes the next recall harder.\n\n![curve](https://images.example.org/curve.png)\n");
    const [curve] = images(item.body);
    expect(curve?.path).toMatch(/^assets\/[0-9a-f]{16}\.png$/);
    expect(readFileSync(join(item.dir, curve!.path))).toEqual(png);
    // A paste saved before its first line became its heading is the same paste.
    const lib = await tempLibrary();
    const paste = "Spacing\n\nForgetting makes the next recall harder.\n\n![curve](https://images.example.org/curve.png)\n";
    const now = await addText(lib, paste);
    const old = await createItem(lib, { type: "markdown", title: "Spacing", body: now.body.replace(/^# /, "") });
    rmSync(now.dir, { recursive: true });
    expect((await addText(lib, paste)).meta.id).toBe(old.meta.id);
  });

  test("Finder's own files are refused, not saved as a source", async () => {
    const lib = await tempLibrary();
    await expect(addSource(lib, put(".DS_Store", new Uint8Array([0, 0, 0, 1, 0x42, 0x75, 0x64, 0x31])))).rejects.toThrow(/Finder keeps for itself.*Add the file you meant/);
    await expect(addSource(lib, put("._notes.md", "x"))).rejects.toThrow(/Finder keeps for itself/);
    await expect(addSource(lib, put("blob", new Uint8Array([0x7f, 0x45, 0, 1])))).rejects.toThrow(/no extension and isn’t text/);
    // F4: a binary file named .md or .txt is refused with the next step, not saved as a source of junk.
    const png = readFileSync(file("screenshot.png"));
    await expect(addSource(lib, put("photo.md", png))).rejects.toThrow(/“photo\.md” isn’t text.*real ending/);
    await expect(addSource(lib, put("photo.txt", png))).rejects.toThrow(/isn’t text/);
    expect(listItems(lib)).toHaveLength(0);
  });

  test("a # comment in fenced code is not the title", async () => {
    const lib = await tempLibrary();
    const code = "```sh\n# install it\nbrew install ore\n```\n\n";
    expect((await addSource(lib, put("setup.md", code + "Then run it.\n\n# Real title\n"))).meta.title).toBe("Real title");
    expect((await addSource(lib, put("bare.md", code + "Then run it.\n"))).meta.title).toBe("bare");
    expect((await addText(lib, "Setup notes\n\n" + code)).meta.title).toBe("Setup notes");
  });

  test("a title is one line", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, put("t.html", "<title>Two\n   lines</title><article><h1>Two\n lines</h1><p>" + "Words to read in a paragraph. ".repeat(40) + "</p></article>"));
    expect(item.meta.title).toBe("Two lines");
  });
});

describe("import coverage: video", () => {
  const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nWelcome to the talk.\n\n00:00:05.000 --> 00:00:40.000\nFirst we tokenize the text.\n\n00:01:00.000 --> 00:01:05.000\nThen we train the model.\n";
  const realPath = process.env.PATH;
  let bin = "";
  const ytdlp = (info: object) => {
    writeFileSync(join(bin, "yt-dlp"), `#!/bin/sh\ncat <<'JSON'\n${JSON.stringify(info)}\nJSON\n`);
    chmodSync(join(bin, "yt-dlp"), 0o755);
  };
  beforeAll(() => {
    bin = mkdtempSync(join(tmpdir(), "ore-ytdlp-"));
    process.env.PATH = `${bin}:${realPath}`;
  });
  afterAll(() => {
    process.env.PATH = realPath;
  });

  test("a changed YouTube playlist keeps lesson identity, order and complete transcripts", async () => {
    // Written for Ore: no remote playlist or subprocess is used.
    const fixture = JSON.parse(readFileSync(join(FIX, "video/playlist-changes.json"), "utf8"));
    ytdlp({}); // Make the executable discoverable; its process boundary is replaced below.
    const spawn = Bun.spawn;
    let entries = fixture.before;
    Bun.spawn = ((args: string[]) => {
      const url = args.at(-1)!;
      const info = args.includes("--flat-playlist") ? { ...fixture, entries } : {
        title: "Video title", webpage_url: url, channel: "Ore fixture teacher", upload_date: "20261124",
        chapters: [{ start_time: 0, title: "Introduction" }],
        subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] },
      };
      return { stdout: new Response(JSON.stringify(info)).body, stderr: new Response("").body, exited: Promise.resolve(0) };
    }) as typeof Bun.spawn;
    serve({ "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" } });
    try {
      const lib = await tempLibrary();
      const first = await addCourse(lib, await planCourse(fixture.webpage_url));
      expect(first.failed).toEqual([]);
      entries = fixture.after;
      const again = await addCourse(lib, await planCourse(fixture.webpage_url));
      expect(again.failed).toEqual([]);
      const lessons = courseLessons(lib, first.course.id);
      expect(lessons.map((l) => l.meta.title)).toEqual(["New", "Alpha"]);
      expect(lessons[1]!.meta.id).toBe(first.added[0]!.meta.id);
      expect(again.added).toHaveLength(1);
      for (const lesson of lessons) {
        expect(lesson.meta).toMatchObject({ author: "Ore fixture teacher", published: "2026-11-24" });
        expect(lesson.body).toContain("### Introduction");
        for (const phrase of ["Welcome to the talk.", "First we tokenize the text.", "Then we train the model."]) expect(lesson.body).toContain(phrase);
        expect(lesson.body).toContain("[01:00]");
        expect(images(lesson.body)).toEqual([]); // This fixture has no images or code.
        expect(lesson.body).not.toContain("```");
      }
      expect((await addCourse(lib, await planCourse(fixture.webpage_url))).added).toEqual([]);
    } finally {
      Bun.spawn = spawn;
    }
  });

  test("YouTube: title, channel and date; chapters become headings, the description follows the transcript", async () => {
    ytdlp({ title: "Let's build GPT", channel: "Andrej Karpathy", upload_date: "20230117", webpage_url: "https://www.youtube.com/watch?v=kCc8FmEb1nY", description: "Links:\n- nanoGPT https://github.com/karpathy/nanoGPT", chapters: [{ start_time: 0, title: "intro" }, { start_time: 55, title: "tokenization" }], subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    serve({ "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" } });
    const item = await addSource(await tempLibrary(), "https://www.youtube.com/watch?v=kCc8FmEb1nY");
    expect(item.meta).toMatchObject({ type: "youtube", title: "Let's build GPT", author: "Andrej Karpathy", published: "2023-01-17" });
    expect(item.body).toBe("### intro\n\n[00:00] Welcome to the talk. First we tokenize the text.\n\n### tokenization\n\n[01:00] Then we train the model.\n\n## From the description\n\nLinks:  \n- nanoGPT https://github.com/karpathy/nanoGPT\n");
  });

  test("a TED playlist is a course: its talks in the page's order, each as its own link makes it", async () => {
    const url = "https://www.ted.com/playlists/9/talks_about_memory";
    const talk = (slug: string) => `https://www.ted.com/talks/${slug}`;
    expect(await addSource(await tempLibrary(), url).catch((e: Error) => e.message)).toContain("Add it as a course");
    ytdlp({ title: "How sleep sorts the day", uploader: "Noor Hale", upload_date: "20240301", webpage_url: talk("noor_hale_how_sleep_sorts_the_day"), subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    serve({ [url]: { body: web("ted-playlist.html"), type: HTML }, "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" } });
    const plan = await planCourse(url);
    expect(plan).toEqual({
      title: "Talks about memory",
      url,
      lessons: ["noor_hale_how_sleep_sorts_the_day", "ivo_brandt_a_palace_for_forgetting"].map((s, i) => ({ title: ["How sleep sorts the day", "A palace for forgetting"][i]!, url: talk(s), video: talk(s) })),
    });
    const { added, failed } = await addCourse(await tempLibrary(), plan);
    expect(failed).toEqual([]);
    expect(added.map((i) => [i.meta.course!.part, i.meta.type, i.meta.title, i.meta.url])).toEqual([
      [1, "article", "How sleep sorts the day", talk("noor_hale_how_sleep_sorts_the_day")],
      [2, "article", "A palace for forgetting", talk("ivo_brandt_a_palace_for_forgetting")],
    ]);
    expect(added[0]!.meta.author).toBe("Noor Hale");
    expect(added[0]!.body).toStartWith("[00:00] Welcome to the talk.");
  });

  test("TED (any yt-dlp site): the transcript, even served as HLS segments", async () => {
    ytdlp({ title: "Do schools kill creativity?", uploader: "Sir Ken Robinson", upload_date: "20060627", subtitles: { en: [{ ext: "vtt", url: "https://hls.ted.com/subs/en.m3u8" }] } });
    serve({
      "https://hls.ted.com/subs/en.m3u8": { body: "#EXTM3U\n#EXTINF:30,\nen.vtt?segment=0\n#EXTINF:30,\nen.vtt?segment=1\n", type: "application/vnd.apple.mpegurl" },
      "https://hls.ted.com/subs/en.vtt?segment=0": { body: "WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:02.000 --> 00:00:05.000\nGood morning.\n", type: "text/vtt" },
      "https://hls.ted.com/subs/en.vtt?segment=1": { body: "WEBVTT\n\n00:00:31.000 --> 00:00:35.000\nCreativity is as important as literacy.\n", type: "text/vtt" },
    });
    const item = await addSource(await tempLibrary(), "https://www.ted.com/talks/sir_ken_robinson_do_schools_kill_creativity");
    expect(item.meta).toMatchObject({ type: "article", title: "Do schools kill creativity?", author: "Sir Ken Robinson", published: "2006-06-27" });
    expect(item.body).toBe("[00:02] Good morning. Creativity is as important as literacy.\n");
  });

  test("F2194: a public vimeo.com link is read through Vimeo's player, which asks for no sign-in, with its date from Vimeo", async () => {
    // yt-dlp asks for a sign-in on a vimeo.com page, never on its player's address.
    const info = JSON.stringify({ title: "Why is Science Important?", uploader: "Alom Shaha", subtitles: { "en-x-autogen": [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    writeFileSync(join(bin, "yt-dlp"), `#!/bin/sh\ncase "$*" in *player.vimeo.com/video/3531977*) cat <<'JSON'\n${info}\nJSON\n;; *) echo "ERROR: [vimeo] 3531977: The web client only works when logged-in. Use --cookies" >&2; exit 1;; esac\n`);
    chmodSync(join(bin, "yt-dlp"), 0o755);
    serve({
      "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" },
      "https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F3531977": { body: JSON.stringify({ upload_date: "2009-03-09 10:03:19" }), type: "application/json" },
    });
    const item = await addSource(await tempLibrary(), "https://vimeo.com/3531977");
    expect(item.meta).toMatchObject({ title: "Why is Science Important?", author: "Alom Shaha", published: "2009-03-09", url: "https://vimeo.com/3531977" });
    expect(item.body).toContain("[00:00] Welcome to the talk.");
    // The player answered, then its captions didn't: that is the reason he is given, not the page's sign-in.
    serve({});
    await expect(addSource(await tempLibrary(), "https://vimeo.com/3531977")).rejects.toThrow("Couldn’t download the captions (HTTP 404)");
    // Neither address can be read: the player's reason, since the page always asks for a sign-in.
    writeFileSync(join(bin, "yt-dlp"), `#!/bin/sh\ncase "$*" in *player.vimeo.com*) echo "ERROR: [vimeo] 3531977: This video does not exist" >&2;; *) echo "ERROR: [vimeo] 3531977: The web client only works when logged-in" >&2;; esac\nexit 1\n`);
    await expect(addSource(await tempLibrary(), "https://vimeo.com/3531977")).rejects.toThrow("This video does not exist");
  });

  test("F2192: a Bilibili video comes in as a video, through yt-dlp, not as its page", async () => {
    ytdlp({ title: "深度学习之神经网络的结构 Part 1", uploader: "3Blue1Brown", upload_date: "20171019", subtitles: { danmaku: [{ ext: "xml", url: "https://captions.test/danmaku.xml" }], "zh-Hans": [{ ext: "vtt", url: "https://captions.test/zh.vtt" }] } });
    serve({ "https://captions.test/zh.vtt": { body: VTT, type: "text/vtt" } });
    const item = await addSource(await tempLibrary(), "https://www.bilibili.com/video/BV1bx411M7Zx");
    expect(item.meta).toMatchObject({ title: "深度学习之神经网络的结构 Part 1", author: "3Blue1Brown", published: "2017-10-19" });
    expect(item.body).toContain("[00:00] Welcome to the talk.");
  });

  test("a lesson with a VideoObject keeps the transcript and the written exercise", async () => {
    ytdlp({ title: "Drawing a leaf", webpage_url: "https://www.youtube.com/watch?v=oreGolden02", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    const url = "https://example.com/notebook";
    serve({ [url]: { body: web("lesson-video.html"), type: HTML }, "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ type: "article", title: "A field notebook", author: "Maya Reed", published: "2026-11-28T09:00:00+00:00", video: "https://www.youtube.com/watch?v=oreGolden02" });
    expect(item.body).toStartWith("## Video transcript\n\n[00:00] Welcome to the talk.");
    expect(item.body).toContain("[01:00] Then we train the model.");
    expect(item.body).toContain("Take a pencil");
    expect(item.body).toContain("## Back at home");
    expect(item.body).toContain("mark your corrections in blue.");
  });

  test("Open edX: read every tab in order, without the player controls or raw markup", async () => {
    ytdlp({ title: "Reading the scale", webpage_url: "https://www.youtube.com/watch?v=oreGolden03", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    const url = "https://example.com/courseware/cup";
    serve({ [url]: { body: web("sequence.html"), type: HTML }, "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" }, "https://example.com/assets/courseware/cup-curve.png": { body: readFileSync(file("screenshot.png")), type: "image/png" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ type: "article", title: "Reading a measuring cup", video: "https://www.youtube.com/watch?v=oreGolden03" });
    expect(item.body).toContain("[00:00] Welcome to the talk.");
    expect(item.body).toMatch(/## The first mark[\s\S]*Place the cup[\s\S]*## A second reading[\s\S]*empty the cup/);
    expect(item.body).toContain(`[Exercise](${url})`);
    expect(item.body).not.toContain("learner_id");
    expect(item.body).toContain("## Share your learning");
    expect(item.body).toContain("https://example.org/discuss");
    expect(item.body).not.toMatch(/data-block|<div|Hide captions|seq_contents/);
    // A tab's formulas, figure, table and code (F2334: the formulas came in as `\\(r\_1\\)`).
    expect(item.body).toContain("its volume is $$V = \\pi r_1^2 h_1$$, where $$r_1$$ is the radius:\n\n$$\nV = \\pi r_1^2 h_1\n$$");
    expect(images(item.body)).toMatchObject([{ alt: "The curve of the water at the first mark" }]);
    expect(item.body).toContain("| Mark | Water |\n| --- | --- |\n| 1 | 50 ml |\n| 2 | 100 ml |");
    expect(item.body).toContain("```\ndef volume(r, h):\n    return 3.14 * r ** 2 * h\n```");
    expect(readFileSync(join(item.dir, "source.html"), "utf8")).toContain("seq_contents_1");
  });

  test("a translated Open edX lesson keeps its words", async () => {
    const page = web("sequence.html").replace("Reading a measuring cup", "計量カップの読み方").replace("The first mark", "最初の目盛り").replace("Place the cup on a level surface.", "カップを平らな場所に置きます。").replace(/&lt;div data-block-type=&quot;video[\s\S]*?&lt;\/div&gt;&lt;\/div&gt;/, "");
    const d = await htmlToDoc(page, "https://example.com/courseware/cup");
    expect(d.title).toBe("計量カップの読み方");
    expect(d.markdown).toStartWith("## 最初の目盛り\n\nカップを平らな場所に置きます。");
  });

  test("Open edX refuses an unreadable tab, missing video or failed player", async () => {
    const url = "https://example.com/courseware/cup";
    const lib = await tempLibrary();
    const page = web("sequence.html");
    const read = (body: string) => {
      serve({ [url]: { body, type: HTML } });
      return addSource(lib, url);
    };
    await expect(read(page.replace("vertical", "unknown"))).rejects.toThrow(/course tab/);
    await expect(read(page.replace("oreGolden03", "missing"))).rejects.toThrow(/lesson video/);
    writeFileSync(join(bin, "yt-dlp"), '#!/bin/sh\necho "video unavailable" >&2\nexit 1\n');
    chmodSync(join(bin, "yt-dlp"), 0o755);
    await expect(read(page)).rejects.toThrow(/video unavailable/i);
    expect(listItems(lib)).toHaveLength(0);
  });

  test("a Claude Academy lesson: its page's text and its video's transcript, the video named in the lesson's own script (Codex sweep 8)", async () => {
    ytdlp({ title: "Introduction to AI Fluency", channel: "Anthropic", upload_date: "20250801", webpage_url: "https://www.youtube.com/watch?v=oreGolden01", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
    const lesson = "https://academy.claude.com/courses/ai-fluency-framework-foundations/introduction-to-ai-fluency";
    const script = "https://academy.claude.com/assets/v1/content/courses/ai-fluency-framework-foundations/lessons/01-introduction-to-ai-fluency/index-lyovv4rv.js";
    const page = { body: web("academy-lesson.html"), type: HTML };
    serve({ [lesson]: page, [script]: { body: web("academy-lesson.js"), type: "text/javascript" }, "https://captions.test/en.vtt": { body: VTT, type: "text/vtt" } });
    const item = await addSource(await tempLibrary(), lesson);
    expect(item.meta).toMatchObject({ type: "article", title: "Introduction to AI Fluency", url: lesson, video: "https://www.youtube.com/watch?v=oreGolden01" });
    expect(item.body).toStartWith("## Video transcript\n\n[00:00] Welcome to the talk.");
    expect(item.body).toContain("[01:00] Then we train the model.");
    // The page's text from its first line to its last, with its headings; the player's own line and switch are left out.
    const text = item.body.slice(item.body.indexOf("<!-- end of video transcript -->"));
    expect(text).toContain("Question! This level forgetting you to this habit’s pause");
    expect(text).toContain("## Note exercise");
    expect(text).toContain("### Generation");
    expect(text).toContain('the "4Ds" of Attention, Generation, Elaboration, and Question.');
    expect(text).not.toContain("Introduction to AI Fluency ·");
    // Nor what stands in for the player while it loads ("Loading" on the site; the sample's words are rewritten).
    expect(text).not.toMatch(/^Session$/m);
    expect(text).not.toContain("Prompt Generation");
    // The site changed how it names the video again: the lesson is refused, never saved without it (D122).
    serve({ [lesson]: page });
    await expect(addSource(await tempLibrary(), lesson)).rejects.toThrow(/video/);
  });

  test("a transcript's headings and times stand where a sentence starts, never in the middle of one", () => {
    // Captions end their lines where the screen does (course M10): "The quality of AI outputs / Product description / often depend on…".
    const line = (at: number, text: string) => `00:0${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}.000 --> 00:0${Math.floor((at + 6) / 60)}:${String((at + 6) % 60).padStart(2, "0")}.000\n${text}`;
    const vtt = `WEBVTT\n\n${[
      line(0, "A clear request is a bridge. The quality of an"),
      line(6, "answer depends on how clearly you ask. Say what"),
      line(12, "it is for. Say who will read it, and say"),
      line(18, "how long it may be. Then read what comes back."),
      line(24, "Then ask again, and say which part of the answer"),
      line(30, "was wrong. That second question is where most of"),
      line(36, "the learning is."),
    ].join("\n\n")}\n`;
    expect(vttToBody(vtt, [{ start_time: 0, title: "Asking" }, { start_time: 6, title: "The answer" }])).toBe(`### Asking

[00:00] A clear request is a bridge.

### The answer

[00:03] The quality of an answer depends on how clearly you ask. Say what it is for. Say who will read it, and say how long it may be. Then read what comes back. Then ask again, and say which part of the answer was wrong. That second question is where most of the learning is.
`);
    expect(vttToBody(vtt)).toContain("which part of the answer was wrong.\n\n[00:31] That second question");
    // YouTube's automatic captions have no full stops: a chapter starts at a caption's line, as before.
    expect(vttToBody(vtt.toLowerCase().replace(/[.,](?!\d)/g, ""), [{ start_time: 6, title: "The answer" }])).toContain("the quality of an\n\n### The answer\n\n[00:06] answer depends");
  });

  test("chapters never split mid-paragraph and keep order", () => {
    expect(vttToBody(VTT, [{ start_time: 5, title: "Tokens" }])).toBe("[00:00] Welcome to the talk.\n\n### Tokens\n\n[00:05] First we tokenize the text.\n\n[01:00] Then we train the model.\n");
  });
});

// Phase 2 of D96: what a source shows is saved into its folder and renders in the reader.
describe("import coverage: what the reader shows", () => {
  const PNG = readFileSync(join(FIX, "files", "figure.docx")); // any bytes over 100 work as an image
  const text = "Each review flattens the forgetting curve a little more. ".repeat(20);

  test("a page's images are saved beside it; one that won't download stays a link", async () => {
    const url = "https://example.com/post";
    // One written into the page itself, as a post made from a notebook has every chart.
    const drawn = Buffer.alloc(300, 7);
    const page = `<html><head><title>Curves</title></head><body><article><h1>Curves</h1><p>${text}</p><img src="/fig.png" alt="curve"><p>${text}</p><div class="output_png"><img src="data:image/png;base64,${drawn.toString("base64")}\n"></div><p>${text}</p><img src="https://cdn.example.com/gone.png" alt="gone"><img src="/pixel.gif" alt="pixel"><p>${text}</p></article></body></html>`;
    serve({
      [url]: { body: page, type: HTML },
      "https://example.com/fig.png": { body: PNG, type: "image/png" },
      "https://example.com/pixel.gif": { body: new Uint8Array(40), type: "image/gif" },
    });
    const item = await addSource(await tempLibrary(), url);
    const saved = item.body.match(/!\[curve\]\((assets\/[0-9a-f]{16}\.png)\)/)?.[1];
    expect(saved).toBeDefined();
    expect(readFileSync(join(item.dir, saved!))).toEqual(PNG);
    expect(readFileSync(join(item.dir, item.body.match(/!\[\]\((assets\/[0-9a-f]{16}\.png)\)/)![1]!))).toEqual(drawn);
    expect(item.body).toContain("![gone](https://cdn.example.com/gone.png)");
    expect(item.body).toContain("![pixel](https://example.com/pixel.gif)"); // a tracking pixel isn't saved
  });

  test("a picture written into the page as image/jpg, which is no type's name, is saved like any other", async () => {
    // The Census Bureau's monthly releases: the chart stayed as 187,000 characters of text over an empty gap.
    const { body, assets } = await saveImages(`![Permits](data:image/jpg;base64,${Buffer.alloc(300, 7).toString("base64")})`);
    expect((await saveImages(`![Map](data:image/PNG;base64,${Buffer.alloc(300, 7).toString("base64")})`)).assets.length).toBe(1);
    expect(assets.map((a) => a.data.length)).toEqual([300]);
    expect(body).toBe(`![Permits](assets/${assets[0]!.name})`);
  });

  test("article video files become safe links with their poster and caption", async () => {
    const url = "https://example.org/tank/ripples";
    serve({
      [url]: { body: web("article-videos.html"), type: HTML },
      "https://example.org/tank/media/first-frame.png": { body: PNG, type: "image/png" },
    });
    const { meta, body } = await addSource(await tempLibrary(), url);
    expect(meta.title).toBe("Tracking ripples in a tank");
    expect(meta.author).toBe("Maya Reed");
    expect(meta.published).toBe("2026-11-27");
    expect(body).toContain("Watch the surface of a shallow tank");
    expect(body).toContain("## What the camera records");
    expect(body).toContain("[Video: Ripples after one stroke](https://example.org/tank/media/one-stroke.mp4)");
    expect(body).toMatch(/!\[[^\]]*\]\(assets\/[0-9a-f]{16}\.png\)/);
    expect(body).toContain("The first crest reaches the blue mark before any other crest.");
    expect(body).toContain("[Video](https://example.org/films/two-strokes.webm)");
    expect(body).toContain("[Video: Slow motion](https://example.org/tank/media/slow-motion.mp4)");
    expect(body).toMatch(/!\[Slow motion\]\(assets\/[0-9a-f]{16}\.png\)/);
    expect(body).toContain("[Video: Overhead camera](https://example.org/tank/media/overhead.mp4)");
    expect(body).toMatch(/!\[Overhead camera\]\(assets\/[0-9a-f]{16}\.png\)/);
    expect(body).toContain("Keep the camera fixed while comparing the experiments");
    expect(body).not.toMatch(/<(?:video|source)\b|does not support the video tag|javascript:|file:/i);
  });

  test("embedded videos become a link where they stood; tables become Markdown tables", async () => {
    const url = "https://example.com/lesson";
    const page = `<html><head><title>Lesson</title></head><body><article><h1>Lesson</h1><p>${text}</p>
      <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="Spacing explained"></iframe>
      <p>${text}</p><iframe src="https://player.vimeo.com/video/76979871"></iframe>
      <table><tr><th>Method</th><th>Effect</th></tr><tr><td rowspan="2">Retrieval</td><td>0.61</td></tr><tr><td>0.50</td></tr></table><p>${text}</p></article></body></html>`;
    serve({ [url]: { body: page, type: HTML } });
    // The page's YouTube video has no captions here (a stand-in yt-dlp that fails), so no network.
    const bin = mkdtempSync(join(tmpdir(), "ore-ytdlp-"));
    writeFileSync(join(bin, "yt-dlp"), "#!/bin/sh\nexit 1\n");
    chmodSync(join(bin, "yt-dlp"), 0o755);
    const path = process.env.PATH;
    process.env.PATH = `${bin}:${path}`;
    const item = await addSource(await tempLibrary(), url).finally(() => (process.env.PATH = path));
    expect(item.body).toContain("[Video: Spacing explained](https://www.youtube.com/watch?v=dQw4w9WgXcQ)");
    expect(item.body).toContain("[Video on Vimeo](https://vimeo.com/76979871)");
    expect(item.body).not.toMatch(/<\/?(table|td|iframe)/);
    expect(item.body).toMatch(/\|\s*Method\s*\|\s*Effect\s*\|/);
    expect(item.body).toMatch(/\|\s*Retrieval\s*\|\s*0\.61\s*\|/);
    expect(item.body).toMatch(/\|\s*Retrieval\s*\|\s*0\.50\s*\|/); // a merged cell repeats, so rows don't shift
  });

  test("a table nested in a cell is that cell's text, not more rows of the outer table", async () => {
    const url = "https://example.com/grid";
    const page = `<html><head><title>Grid</title></head><body><article><h1>Grid</h1><p>${text}</p>
      <table><thead><tr><th>Method</th><th>Effect</th></tr></thead><tbody>
      <tr><td><table><tr><td>Spacing</td><td>(days)</td></tr></table></td><td>0.46</td></tr>
      <tr><td>Retrieval</td><td>0.61</td></tr></tbody></table><p>${text}</p></article></body></html>`;
    serve({ [url]: { body: page, type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    const rows = item.body.split("\n").filter((l) => l.startsWith("|"));
    expect(rows).toEqual(["| Method | Effect |", "| --- | --- |", "| Spacing (days) | 0.46 |", "| Retrieval | 0.61 |"]);
  });

  test("a <table> shown as code stays code", async () => {
    const url = "https://example.com/html-tables";
    const page = `<html><head><title>HTML tables</title></head><body><article><h1>HTML tables</h1><p>${text}</p>
      <p>Write <code>&lt;td&gt;</code> for each cell:</p>
      <pre><code class="language-html">&lt;table&gt;
  &lt;tr&gt;&lt;td&gt;Spacing&lt;/td&gt;&lt;/tr&gt;
&lt;/table&gt;</code></pre>
      <table><tr><th>Rows</th><th>Cells</th></tr><tr><td rowspan="2">tr</td><td>td</td></tr><tr><td>th</td></tr></table><p>${text}</p></article></body></html>`;
    serve({ [url]: { body: page, type: HTML } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.body).toContain("`<td>`");
    expect(item.body).toContain("<table>\n  <tr><td>Spacing</td></tr>\n</table>");
    expect(item.body).toMatch(/\|\s*tr\s*\|\s*th\s*\|/);
  });

  test("inline math becomes $$…$$; prices and code stay as they are", () => {
    expect(inlineMath("Energy $E = mc^2$ costs $5 and $10.")).toBe("Energy $$E = mc^2$$ costs $5 and $10.");
    expect(inlineMath("Scale by $\\sqrt{d_k}$ then.")).toBe("Scale by $$\\sqrt{d_k}$$ then.");
    expect(inlineMath("```sh\necho $x_1$\n```")).toBe("```sh\necho $x_1$\n```");
    expect(inlineMath("Shown as $$a^2$$ already.")).toBe("Shown as $$a^2$$ already.");
    expect(inlineMath("Let $T$ steps pass; it costs $5-$10 or $ 3 $.")).toBe("Let $$T$$ steps pass; it costs $5-$10 or $ 3 $.");
  });

  test("Word: images are saved with the source", async () => {
    const item = await addSource(await tempLibrary(), file("figure.docx"));
    expect(item.meta.title).toBe("Forgetting curve");
    const saved = item.body.match(/!\[[^\]]*\]\((assets\/[0-9a-f]{16}\.png)\)/)?.[1];
    expect(saved).toBeDefined();
    expect(existsSync(join(item.dir, saved!))).toBe(true);
    expect(item.body).toContain("The figure shows retention");
  });

  test("EPUB: illustrations are saved; a page with only an image, and the contents page, are skipped", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink"><head><title>t</title></head><body>${body}</body></html>`;
    const fig = new Uint8Array(PNG.subarray(0, 400));
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Plates</dc:title></metadata>
<manifest><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="cover"/><itemref idref="nav"/><itemref idref="c1"/></spine></package>`),
      "OEBPS/cover.xhtml": strToU8(xhtml(`<svg><image xlink:href="img/cover.png"/></svg>`)),
      // The book's own table of contents is not a chapter.
      "OEBPS/nav.xhtml": strToU8(xhtml(`<nav epub:type="toc"><h1>Contents</h1><ol><li><a href="ch1.xhtml">One</a></li></ol></nav>`)),
      "OEBPS/ch1.xhtml": strToU8(xhtml(`<h1>One</h1><p>Before the plate.</p><img src="img/plate.png" alt="plate"/><p>After it.</p>`)),
      "OEBPS/img/cover.png": PNG.subarray(0, 300),
      "OEBPS/img/plate.png": fig,
    });
    const path = join(lib.root, "plates.epub");
    writeFileSync(path, epub);
    const item = await addSource(lib, path);
    expect(item.body).toMatch(/^<!-- chapter 1 -->\n\n# One\n\nBefore the plate\.\n\n!\[plate\]\(assets\/[0-9a-f]{16}\.png\)\n\nAfter it\.\n$/);
    const saved = item.body.match(/assets\/[0-9a-f]{16}\.png/)![0];
    expect(readFileSync(join(item.dir, saved))).toEqual(Buffer.from(fig));
  });
});

describe("import coverage: EPUB", () => {
  test("F2309: a pull quote floated inside a paragraph's words is taken out, and the words it split join again", async () => {
    // Written for Ore, in the shape of a Calibre book (Good Strategy/Bad Strategy): the quote sits mid-word in the
    // paragraph it repeats a sentence from. A box set mid-paragraph that repeats nothing goes after the paragraph.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Strategy</dc:title></metadata>
<manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`),
      "OEBPS/ch1.xhtml": strToU8(xhtml(`<h1>One</h1><p class="calibre3">The first lesson is how much of it was “Busin<span class="calibre9"><span class="calibre10">Simple advice is surprisingly rare in practice.</span></span>ess 101” and yet simple advice is surprisingly rare in practice, as every reader of plans has found.</p><p>He called it<span class="italic"> the most important idea </span>in the book.</p><p class="calibre3">A second paragraph sets a box in the mid<span class="calibre9">A box of its own words, said nowhere else.</span>dle of its words.</p>`)),
    });
    const path = join(lib.root, "strategy.epub");
    writeFileSync(path, epub);
    const item = await addSource(lib, path);
    expect(item.body).toContain("how much of it was “Business 101” and yet simple advice is surprisingly rare in practice, as every");
    expect(item.body).toContain("A second paragraph sets a box in the middle of its words.\n\nA box of its own words, said nowhere else.");
    expect(item.body).toContain("He called it the most important idea in the book."); // a styled phrase is the sentence's
    expect(item.body.match(/Simple advice is surprisingly/gi)?.length).toBe(1); // the paragraph's own, not the quote
  });

  test("F3313: a quote the book marks as a pull quote is taken out of the word it splits however short, after an accent and as a <q>, in order", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Pottery</dc:title></metadata>
<manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`),
      "OEBPS/ch1.xhtml": strToU8(xhtml(`<h1>One</h1><p>The potter checked the thick<span epub:type="pullquote">Go <em>slowly</em>.</span>ness of the foot and set the stone<span class="margin pull-quote">Keep a chart.</span>ware on a shelf.</p><p>Her notebook was labelled ce\u0301<q role="doc-pullquote">Test a tile first.</q>ramique.</p><p>The s<span class="calibre7">to</span>ne had a re<span class="pullquote-caption">d</span>dish edge. She called it <q>rust</q>.</p><p>A good fo<span class="pullquote"> Low. </span>ot is le<span class="pullquote"><img src="i.png" alt="A level"/></span>vel.</p>`)),
      "OEBPS/i.png": new Uint8Array(200).fill(7),
    });
    const path = join(lib.root, "pottery.epub");
    writeFileSync(path, epub);
    const item = await addSource(lib, path);
    expect(item.body.normalize("NFC")).toContain("The potter checked the thickness of the foot and set the stoneware on a shelf.\n\nGo *slowly*.\n\nKeep a chart.\n\nHer notebook was labelled céramique.\n\nTest a tile first.");
    expect(item.body).toContain("The stone had a reddish edge. She called it rust."); // no mark, or another class: the word's own letters
    // Letters inside "slowly" don't say "Low.", and a picture says nothing the chapter could say.
    expect(item.body).toMatch(/A good foot is level\.\n\nLow\.\n\n!\[A level\]\(assets\/[^)]+\)/);
  });

  test("EPUB: a link to another place in the book lands on the heading there; one with nowhere to land keeps its words (F1028)", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Links</dc:title></metadata>
<manifest><item id="s" href="start.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="s"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>`),
      "OEBPS/start.xhtml": strToU8(xhtml(`<h1>Welcome</h1><p><a href="text/ch1.xhtml">Begin Reading</a></p><p><a href="text/ch2.xhtml#sec">The second summary</a></p><p>See <a href="text/ch2.xhtml#mid">page 12</a> and <a href="https://example.org/more">the site</a>.</p><p><a href="gone.xhtml">A page the book lost</a></p>`)),
      // A chapter title that leads back to the contents stays a plain heading.
      "OEBPS/text/ch1.xhtml": strToU8(xhtml(`<h1><a href="../start.xhtml">One</a></h1><p>The first chapter's text.</p><h2>Summary</h2><p>What one said.</p>`)),
      "OEBPS/text/ch2.xhtml": strToU8(xhtml(`<h1>Two</h1><p>The second chapter's <a id="mid"/>text.</p><a id="sec"/><h2>Summary</h2><p>What two said. <a href="#nowhere">Up</a> and <a href="ch1.xhtml">back to one</a>.</p>`)),
    });
    const path = join(lib.root, "links.epub");
    writeFileSync(path, epub);
    const { body } = await addSource(lib, path);
    // A page: its first heading. An anchor set before a heading: that heading, the second "Summary" in the
    // book. An anchor in a line of text: that line, by its first words.
    // A link whose heading did not come in (its page was a cover, or emptied when its notes moved) keeps its words.
    // Many code words in brackets are read at once (each such list took a second or two).
    const options = `Options are [${Array.from({ length: 24 }, (_, i) => `\`arg${i}\``).join(", ")}].\n\n`.repeat(5);
    const from = performance.now();
    expect(liveLinks(options)).toBe(options);
    expect(performance.now() - from).toBeLessThan(500);
    expect(liveLinks("# One\n\n[Notes](#notes), [One](#one) and [again](#one-1).\n\n## One\n")).toBe("# One\n\nNotes, [One](#one) and [again](#one-1).\n\n## One\n");
    expect(body).toContain("[Begin Reading](#one)");
    expect(body).toContain("[The second summary](#summary-1)");
    expect(body).toContain("See [page 12](#the-second-chapter-s-text) and [the site](https://example.org/more).");
    expect(body).toContain("\n\nA page the book lost\n\n");
    expect(body).toContain("# One\n\nThe first chapter's text.");
    expect(body).toContain("What two said. Up and [back to one](#one).");
  });

  test("EPUB: a link to a page or a figure lands on the line there, not at the top of its chapter", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const figure = (id: string, n: number) => `<figure id="${id}"><img src="f.png" alt="a curve"/><figcaption><p>Fig. ${n}.</p></figcaption></figure>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Curves</dc:title></metadata>
<manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="a" href="answers.xhtml" media-type="application/xhtml+xml"/><item id="f" href="f.png" media-type="image/png"/></manifest>
<spine><itemref idref="c1"/><itemref idref="a"/></spine></package>`),
      "f.png": readFileSync(join(FIX, "files", "screenshot.png")),
      "ch1.xhtml": strToU8(xhtml(`<h1>Curves</h1><p>Fig. 1 is a hill, as <a href="#i2">Fig. 2</a> is a dip. The <a href="answers.xhtml#i9">second Fig. 1</a> is an answer.</p>${figure("i1", 1)}<p>Between them the curve is level.</p>${figure("i2", 2)}
<p><b>Exercises II.</b> (See <a href="answers.xhtml#p9">page 9</a>, the sums on <a href="answers.xhtml#p10">page 10</a> and <a href="answers.xhtml#p8">page 8</a>.) Then <a href="answers.xhtml#two">More sums</a>.</p>`)),
      "answers.xhtml": strToU8(xhtml(`<h1>Answers</h1><p><span id="p8"></span></p><p>(1) 4.</p><p>${"A long answer. ".repeat(3)}</p><p><span id="p9"></span></p><hr/><p><b>Exercises II.</b> (<a href="ch1.xhtml#i1">p. 3</a>.)</p><p>(1) 64.</p><p><span id="p10"></span></p><p>(2) <math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math></p>${figure("i9", 1)}<h1><a id="two"/>More sums</h1><h2>Harder sums</h2><p>None yet.</p>`)),
    });
    const path = join(lib.root, "curves.epub");
    writeFileSync(path, epub);
    const { body } = await addSource(lib, path);
    expect(body).toContain("as [Fig. 2](#fig-2) is a dip");
    // The third line that starts so: the first says "Fig. 1 is a hill".
    expect(body).toContain("[second Fig. 1](#fig-1~3)");
    expect(body).toContain("([p. 3](#fig-1~2).)");
    expect(body).toContain("[page 9](#exercises-ii-p-3)");
    // A line with no words of its own: the nearest one above that has some.
    expect(body).toContain("[page 10](#exercises-ii-p-3)");
    // None above it but the heading: there.
    expect(body).toContain("[page 8](#answers)");
    // An anchor inside a heading is that heading, though another follows at once (Relativity's "PART I").
    expect(body).toContain("[More sums](#more-sums)");
    // The Reader finds each by the same words.
    const lines = ["Fig. 1 is a hill, as Fig. 2 is a dip.", "Fig. 1.", "Between them the curve is level.", "Fig. 2.", "Exercises II. (See page 9", "(1) 4.", "Exercises II. (p. 3.)", "Fig. 1."];
    expect(["fig-2", "fig-1~3", "fig-1~2", "exercises-ii-p-3", "fig-7", "fig-1~4"].map((id) => lineFor(lines, id))).toEqual([3, 7, 1, 6, -1, -1]);
  });

  test("EPUB: a note's link back to the text (\"GO TO NOTE REFERENCE IN TEXT\" under each note) is not kept as a line of text", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>River Notes</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="a" href="one.xhtml" media-type="application/xhtml+xml"/><item id="n" href="notes.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="a"/><itemref idref="n"/></spine></package>`),
      "OEBPS/one.xhtml": strToU8(xhtml(`<h1>The Delta</h1><p><span id="Phrase0">A delta grows</span> where a slow river drops its sand.</p>`)),
      "OEBPS/notes.xhtml": strToU8(xhtml(`<div role="doc-endnotes"><h1>Notes</h1><ol class="blindnotes"><li><p><span>A delta grows</span>: see the survey of the river mouth, 1931.</p><p class="link_to_text"><a href="one.xhtml#Phrase0">GO TO NOTE REFERENCE IN TEXT</a></p></li></ol></div>`)),
    });
    const path = join(lib.root, "notes.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toContain("see the survey of the river mouth, 1931.");
    expect(body).not.toMatch(/GO TO NOTE REFERENCE/i);
  });

  test("EPUB: a book whose table of contents is a one-entry stub takes its chapter titles from its own contents page", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const books = [1, 2, 3, 4, 5];
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Shore Sayings</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="c" href="text/contents.html" media-type="application/xhtml+xml"/>${books.map((n) => `<item id="b${n}" href="text/book${n}.html" media-type="application/xhtml+xml"/>`).join("")}</manifest>
<spine toc="ncx"><itemref idref="c"/>${books.map((n) => `<itemref idref="b${n}"/>`).join("")}</spine></package>`),
      "toc.ncx": strToU8(`<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap><navPoint id="s"><navLabel><text>Start</text></navLabel><content src="titlepage.xhtml"/></navPoint></navMap></ncx>`),
      "text/contents.html": strToU8(xhtml(`<p class="toc-title">Contents</p>${books.map((n) => `<p class="toc"><a href="book${n}.html#anchor${n}">Book ${n}</a></p>`).join("")}`)),
      ...Object.fromEntries(books.map((n) => [`text/book${n}.html`, strToU8(xhtml(`<p class="ct"><a id="anchor${n}"></a>Book ${n}</p><p class="indent">The tide keeps its own hours on shore number ${n}, whatever the clock says.</p>`))])),
    });
    const path = join(lib.root, "shore.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    for (const n of books) expect(body).toMatch(new RegExp(`^# Book ${n}$`, "m"));
  });

  test("EPUB: authors in a library manager's sort form are named as on the cover, a tool's \"Unknown\" is no author, and a tab escaped twice is a space", async () => {
    const { authorList: bookAuthor } = await import("../src/ingest/check.ts");
    expect(bookAuthor(["Lovett, Marsha C.;Bridges, Michael W.;DiPietro, Michele"])).toBe("Marsha C. Lovett, Michael W. Bridges, Michele DiPietro");
    expect(bookAuthor(["Unknown"])).toBeUndefined();
    expect(bookAuthor(["Marcus Aurelius", "Gregory Hays"])).toBe("Marcus Aurelius, Gregory Hays");
    // Two names in one creator, or a name with a suffix, are left as they are.
    expect(bookAuthor(["Peter Brown, Henry Roediger"])).toBe("Peter Brown, Henry Roediger");
    expect(bookAuthor(["Martin Luther King, Jr."])).toBe("Martin Luther King, Jr.");
    // A PDF's Author field is free text: two surnames stay two people; an initial or a ";" says it is a sort form.
    expect(bookAuthor(["Strunk, White"], { field: true })).toBe("Strunk, White");
    expect(bookAuthor(["Brewer, William F."], { field: true })).toBe("William F. Brewer");
    // A long Chinese or Japanese title with a number in it is a title, not an export link's id.
    const { cleanTitle } = await import("../src/ingest/check.ts");
    expect(cleanTitle("機械学習のための数学入門第2版ベクトルと行列から始める確率統計")).toBe("機械学習のための数学入門第2版ベクトルと行列から始める確率統計");
    expect(cleanTitle("1diPCNuI9me_eHeGoEPVRpWwr41NDF4ts?format=pdf")).toBeUndefined();
    const lib = await tempLibrary();
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Four Habits</dc:title><dc:creator>Unknown</dc:creator></metadata><manifest><item id="a" href="a.html" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`),
      "a.html": strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Habits</h1><p class="x07-List-Numbered-First">&amp;#9;1.&amp;#9;Accept only what is true.</p><p>Write &amp;#9; in HTML for a tab.</p></body></html>`),
    });
    const path = join(lib.root, "habits.epub");
    writeFileSync(path, epub);
    const item = await addSource(lib, path);
    expect(item.meta.author).toBeUndefined();
    expect(item.body).toContain("1\\. Accept only what is true.");
    expect(item.body).toContain("Write &#9; in HTML for a tab.");
  });

  test("EPUB: a figure's caption set as a heading (O'Reilly's <h6>Figure 1-5. …</h6>) stays a line under its picture, out of the outline", async () => {
    const lib = await tempLibrary();
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Tide Models</dc:title><dc:creator>Ada Learner</dc:creator></metadata><manifest><item id="a" href="ch01.html" media-type="application/xhtml+xml"/><item id="i" href="assets/tide.png" media-type="image/png"/></manifest><spine><itemref idref="a"/></spine></package>`),
      "ch01.html": strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><body><section><h1>Tides</h1><p>Two highs a day on most coasts.</p><figure><div class="figure" id="f1"><img alt="A curve" src="assets/tide.png"/><h6><span class="label">Figure 1-1. </span>Water height over one day.</h6></div></figure><h2>Spring tides</h2><p>The biggest come with a new moon.</p></section></body></html>`),
      "assets/tide.png": readFileSync(join(FIX, "files/screenshot.png")),
    });
    const path = join(lib.root, "tides.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toMatch(/^Figure 1-1\. Water height over one day\.$/m);
    expect(body).not.toMatch(/^#+ Figure/m);
    expect(body).toMatch(/^## Spring tides$/m);
  });

  test("EPUB: chapter titles the book sets as styled paragraphs, not headings, become headings from its table of contents (29 of 184 books in the corpus run had no outline)", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>River Notes</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="a" href="text/part1.html" media-type="application/xhtml+xml"/><item id="b" href="text/part2.html" media-type="application/xhtml+xml"/></manifest>
<spine toc="ncx"><itemref idref="a"/><itemref idref="b"/></spine></package>`),
      "OEBPS/toc.ncx": strToU8(`<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
<navPoint id="n1"><navLabel><text>1 Reading the Current</text></navLabel><content src="text/part1.html"/>
<navPoint id="n2"><navLabel><text>Eddies</text></navLabel><content src="text/part1.html#eddies"/></navPoint></navPoint>
<navPoint id="n3"><navLabel><text>Book 2</text></navLabel><content src="text/part2.html#_idTextAnchor020"/></navPoint>
</navMap></ncx>`),
      "OEBPS/text/part1.html": strToU8(xhtml(`<p class="cn">1</p><p class="ct">Reading the Current</p><p class="indent">A river moves faster in the middle than near its banks, where the bed slows it.</p><p class="sub" id="eddies">Eddies</p><p class="indent">Behind a rock the water turns back on itself and rests.</p>`)),
      "OEBPS/text/part2.html": strToU8(xhtml(`<div class="frame"><p class="ct"><a id="_idTextAnchor020"></a>Book 2</p><p class="indent">Book 2 opens at the river's mouth, where the current meets the tide.</p></div>`)),
    });
    const path = join(lib.root, "river.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toMatch(/^# Reading the Current$/m);
    expect(body).toMatch(/^## Eddies$/m);
    expect(body).toMatch(/^# Book 2$/m);
    // A line that only mentions a title is left as it is.
    expect(body).toMatch(/^Book 2 opens at the river's mouth/m);
    expect(body).not.toMatch(/^#+ 1$/m);
  });

  // make-study-epubs.ts: plates.epub (a cover page whose picture is missing, a missing figure, plate pages) and one
  // two-chapter book as made, reordered and with a heading reworded.
  const chapterOf = (body: string, n: number) => body.split(/<!-- chapter \d+ -->/)[n]!.match(/^# .+/m)?.[0];
  const PNG_1PX = () => Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"); // the plate's own bytes

  test("EPUB: an illustration on its own page after the text begins stays in the book, in its place (F569)", async () => {
    const item = await addSource(await tempLibrary(), file("plates.epub"));
    const [figure] = images(item.body);
    expect(figure?.alt).toBe("The first nest we found");
    expect(readFileSync(join(item.dir, figure!.path))).toEqual(PNG_1PX());
    // In its place, under the chapter it follows: a page with only a picture has no recall of its own.
    expect(item.body.indexOf("The counts rose every year.")).toBeLessThan(item.body.indexOf("![The first nest we found]"));
    expect(item.body.indexOf("![The first nest we found]")).toBeLessThan(item.body.indexOf("# Results"));
    expect(item.body.match(/<!-- chapter \d+ -->/g)).toHaveLength(2);
  });

  test("EPUB: a plate whose file name holds \"cover\" inside a word (discovery.png) is a plate, not the cover (F569)", async () => {
    const item = await addSource(await tempLibrary(), file("plates.epub"));
    expect(images(item.body).map((i) => i.alt)).toEqual(["The first nest we found"]);
  });

  test("EPUB: a picture missing from the book comes in as a marked gap with its alt text, not left out unsaid (F571, D351)", async () => {
    const item = await addSource(await tempLibrary(), file("plates.epub"));
    expect(item.body).toContain("Each spring we counted the herons along the river.\n\n[missing figure: Map of the river survey]\n\nThe counts rose every year.");
  });

  test("EPUB: a cover page whose picture the book doesn't hold is still the cover, and a last page of only a missing picture stays under its chapter: the chapters don't shift (F571)", async () => {
    const item = await addSource(await tempLibrary(), file("plates.epub"));
    expect(item.body).not.toContain("A Field Book of Herons]");
    expect(item.body.match(/<!-- chapter \d+ -->/g)).toHaveLength(2);
    expect(chapterOf(item.body, 1)).toBe("# The survey");
    expect(chapterOf(item.body, 2)).toBe("# Results");
    expect(item.body).toMatch(/The colony doubled in five years\.\n\n\[missing figure: A page of field notes\]\n$/);
  });

  test("EPUB: a chapter's saved recall follows its chapter when the book is reimported with its chapters reordered (F570)", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, file("chapters.epub"));
    await setChapterRecall(lib, item.meta.id, 1, "I remember that forgetting happens fast at first.", "Forgetting");
    writeFileSync(join(item.dir, "source.epub"), readFileSync(file("chapters-reordered.epub")));
    const r = await reimportSource(lib, item.meta.id, { local: true });
    const [recall] = r.item.meta.chapter_recalls!;
    expect(chapterOf(r.item.body, recall!.n)).toBe("# Forgetting");
    // Undo takes the recall back to where its chapter is again.
    const back = await undoReimport(lib, item.meta.id, r.step);
    expect(chapterOf(back.body, back.meta.chapter_recalls![0]!.n)).toBe("# Forgetting");
  });

  test("EPUB: a chapter's saved recall stays with its chapter when the book is reimported with that chapter's heading reworded in the same place (F570)", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, file("chapters.epub"));
    await setChapterRecall(lib, item.meta.id, 1, "I remember that forgetting happens fast at first.", "Forgetting");
    writeFileSync(join(item.dir, "source.epub"), readFileSync(file("chapters-renamed.epub")));
    const r = await reimportSource(lib, item.meta.id, { local: true });
    expect(chapterOf(r.item.body, 1)).toBe("# How fast we forget");
    expect(r.item.meta.chapter_recalls?.map((c) => c.n)).toEqual([1]);
  });

  // make-study-epubs.ts: front-matter.epub is a trade publisher's book as Tyler's opened (F649): links,
  // "Thank you for buying", newsletter buttons and a rights notice before the prologue, which the publisher marks
  // "frontmatter" too. Every page stays, in the book's order (D122); the mark is where the reader's fold ends.
  const FRONT_END = "<!-- end of front matter -->";
  const BACK_START = "<!-- back matter -->";
  test("EPUB: a publisher's pages before the text are kept and marked as front matter; the prologue is the text", async () => {
    const item = await addSource(await tempLibrary(), file("front-matter.epub"));
    const [front, text] = item.body.split(FRONT_END);
    expect(item.body.match(new RegExp(FRONT_END, "g"))).toHaveLength(1);
    for (const kept of ["Begin Reading", "Thank you for buying this Lantern House ebook.", "sign up for our newsletters", "[![Sign Up](assets/", "for your personal use only", "To the night shift, who kept the lamp lit"]) expect(front).toContain(kept);
    expect(front).not.toContain("Prologue");
    expect(text).toMatch(/^\n\n<!-- chapter 4 -->\n\n# Prologue: The First Evening\n/);
    for (const kept of ["nobody hurried it.", "# Part I. Light", "# 1. What a Lamp Keeps", "burns evenly for years."]) expect(text).toContain(kept);
    // Chapters keep their numbers, front matter included, so a recall saved before this stays with its chapter.
    expect([...(item.body.match(/<!-- chapter \d+ -->/g) ?? [])]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `<!-- chapter ${n} -->`));
  });

  test("EPUB: the publisher's last pages (also by, about the author, the newsletter page) are kept and marked as back matter; the acknowledgments and notes are the text", async () => {
    const item = await addSource(await tempLibrary(), file("front-matter.epub"));
    expect(item.body.match(new RegExp(BACK_START, "g"))).toHaveLength(1);
    const [text, back] = item.body.split(FRONT_END)[1]!.split(BACK_START);
    for (const kept of ["# Acknowledgments", "lent their ledgers.", "# Notes", "the harbour ledger of 1911."]) expect(text).toContain(kept);
    expect(back).toMatch(/^\n\n<!-- chapter 9 -->\n\nALSO BY \[ADA LEARNER\]/);
    for (const kept of ["*The Quiet Kettle*", "A NOTE ABOUT THE AUTHOR", "keeps lamps in a harbour town.", "Thank you for buying this Lantern House ebook.", "[![Sign Up](assets/"]) expect(back).toContain(kept);
  });

  test("EPUB: a book with no marks folds its title, copyright and contents pages by what they say, and nothing after the text starts", async () => {
    const item = await addSource(await tempLibrary(), file("front-matter-plain.epub"));
    const [front, text] = item.body.split(FRONT_END);
    for (const kept of ["TIDE TABLES FOR BEGINNERS", "All rights reserved.", "ISBN 978-0-00-000000-2", "CONTENTS"]) expect(front).toContain(kept);
    // The text starts early, on a two-line note: it is the author's, so it shows.
    expect(text).toMatch(/^\n\n<!-- chapter 4 -->\n\n# A NOTE TO THE READER\n\nRead chapter 1 with a real tide table open beside you\./);
    expect(text).toContain("READING THE TABLE");
    // The copyright page at the back of the book is not front matter: it stays where it is, as the back matter.
    expect(text).toMatch(/<!-- back matter -->\n\n<!-- chapter 6 -->\n\nCopyright © 2019 by Ada Learner\. All rights reserved\.\n$/);
  });

  test("EPUB: lines the book marks as headings but styles smaller than its text and not bold (a program's lines set apart) stay lines, not headings", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title><link href="../styles/book.css" rel="stylesheet" type="text/css"/></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Ferry Logic</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="css" href="styles/book.css" media-type="text/css"/><item id="one" href="xhtml/one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="xhtml/two.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="one"/><itemref idref="two"/></spine></package>`),
      "OEBPS/styles/book.css": strToU8(`h1 { font-size: 1.6em; }\nh1.small-line {\n\tfont-size:0.708em;\n\tfont-weight:normal;\n}\nh2.subhead { font-size: 0.9em; font-weight: bold; }`),
      "OEBPS/xhtml/one.xhtml": strToU8(xhtml(`<h1>The Ferry Puzzle</h1><p>A planner writes the puzzle down like this:</p><h1 class="small-line">START:</h1><h1 class="small-line">NEAR-SHORE = [2 GOATS, 1 RAFT]</h1><p>Each line names what a shore holds.</p><h2 class="subhead">Moving the raft</h2><p>The raft carries one goat at a time.</p>`)),
      "OEBPS/xhtml/two.xhtml": strToU8(xhtml(`<h1 class="small-line">After the Crossing</h1><p>Both goats wait on the far shore.</p>`)),
    });
    const path = join(lib.root, "ferry.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toMatch(/^# The Ferry Puzzle$/m);
    expect(body).toMatch(/^START:$/m);
    expect(body).toMatch(/^NEAR-SHORE = \\\[2 GOATS, 1 RAFT\\\]$/m);
    expect(body).not.toMatch(/^#+ (?:START|NEAR-SHORE)/m);
    // A small heading the book sets in bold is still a heading.
    expect(body).toMatch(/^## Moving the raft$/m);
    // A page's opening heading names the page, however small the book sets it (a book's endnote heads).
    expect(body).toMatch(/^# After the Crossing$/m);
  });

  test("EPUB: a chapter's number and title set as two headings are one, as the book's contents names it; a label over a quoted scene, set in line with the text and a little smaller, is a line; a small centred head stays one", async () => {
    // Tyler's AI book (Mitchell): "# 1" over "# The Roots of …", and "Original story:" and "USS Enterprise. Stardate"
    // as chapter-sized titles in the outline.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title><link href="../styles/book.css" rel="stylesheet" type="text/css"/></head><body>${body}</body></html>`;
    const para = (t: string) => `<p class="TX">${t} The raft carries one goat at a time across the grey water.</p>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Ferry Logic</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="styles/book.css" media-type="text/css"/><item id="one" href="xhtml/one.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="one"/></spine></package>`),
      "OEBPS/nav.xhtml": strToU8(xhtml(`<nav epub:type="toc"><ol><li><a href="xhtml/one.xhtml#ch1">1. The Ferry Puzzle</a></li></ol></nav>`)),
      "OEBPS/styles/book.css": strToU8(`p.TX { font-size:0.92em; font-weight:normal; }\nh1.CN, h1.CT { font-size:1.6em; font-weight:normal; text-align:center; }\nh1.book-title { font-size:0.708em; font-weight:normal; text-align:justify; }\nh1.book-title1 { font-size:0.85em; font-weight:normal; text-align:justify; }\nh2.H1F { font-size:0.896em; font-weight:normal; text-align:center; }`),
      "OEBPS/xhtml/one.xhtml": strToU8(xhtml(`<header><h1 class="CN" id="ch1">1</h1><h1 class="CT">The Ferry Puzzle</h1></header><h1 class="book-title">Ship's log. Day 12</h1>${para("The log begins.")}<h2 class="H1F">Moving the Raft</h2>${para("First the planner writes.")}<h1 class="book-title1">Original story:</h1>${para("Two goats waited.")}${para("They crossed.")}`)),
    });
    const path = join(lib.root, "ferry-ch.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toMatch(/^# 1\. The Ferry Puzzle$/m);
    expect(body).not.toMatch(/^# 1$/m);
    expect(body).toMatch(/^## Moving the Raft$/m);
    expect(body).toMatch(/^Original story:$/m);
    expect(body).toMatch(/^Ship's log\. Day 12$/m);
    expect(body).not.toMatch(/^#+ (?:Original story|Ship's log)/m);
  });

  test("EPUB: a chapter's number over its title, in its own box or with a subtitle under it, is one heading, worded as the contents words it, or \"1. Title\" where the contents doesn't", async () => {
    // Tyler's books, corpus run 2026-11-29 (about 40 of 323 split): a number heading in a centred box over the
    // title (Zero to One), "CHAPTER 1" over a title and an h2 subtitle (Outlive), "PART I" over "Introduction" and
    // a third h1 for the subtitle (Self-Determination Theory), a contents that says only "Chapter 1" (E-Myth),
    // and a subtitle set as a paragraph the contents adds (Hard to Break). Words rewritten.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title><link href="book.css" rel="stylesheet" type="text/css"/></head><body>${body}</body></html>`;
    const para = (t: string) => `<p class="tx">${t} The tide came in slowly over the flat grey sand of the bay.</p>`;
    const pages: [string, string, string][] = [
      ["a", "1. The Puzzle of the Tide", `<div class="cn_box"><h1 class="num"><a></a>1</h1></div><h1 class="title">THE PUZZLE OF THE TIDE</h1>${para("Whenever I walk")}`],
      ["b", "Chapter 2: The Slow Wave: From Storm to Swell", `<div class="center"><h1 class="cn">CHAPTER 2</h1></div><h1 class="ct">The Slow Wave</h1><h2 class="cst">From Storm to Swell</h2>${para("There comes a time")}`],
      ["c", "I. Beginnings", `<h1 class="part-no"><span>PART I</span></h1><h1 class="part-title"><a href="c.xhtml">Beginnings</a></h1>`],
      ["d", "3. Tide Tables: A First Look", `<h1 class="ch-no"><span>CHAPTER 3</span></h1><h1 class="ch-title">Tide Tables</h1><h1 class="ch-sub">A First Look</h1>${para("Tide tables are")}`],
      ["e", "Chapter 4", `<div class="chapterHead"><h2 class="chapterNumber"><a href="e.xhtml"><span>4</span></a></h2><h2 class="chapterTitle"><a href="e.xhtml">THE HARBOUR MYTH</a></h2></div>${para("They tell themselves")}`],
      ["f", "5. Patience: The Sailor's Best Tool?", `<section epub:type="chapter"><p class="sp"> </p><h1 class="CN">5</h1><h1 class="CT1">Patience</h1><p class="CST"><small>THE SAILOR'S BEST TOOL</small>?</p>${para("Think for a moment")}</section>`],
    ];
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Tide Logic</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>${pages.map(([f]) => `<item id="${f}" href="${f}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest>
<spine>${pages.map(([f]) => `<itemref idref="${f}"/>`).join("")}</spine></package>`),
      "OEBPS/nav.xhtml": strToU8(xhtml(`<nav epub:type="toc"><ol>${pages.map(([f, label]) => `<li><a href="${f}.xhtml">${label}</a></li>`).join("")}</ol></nav>`)),
      "OEBPS/book.css": strToU8(`p.tx { font-size:1em; text-align:justify; }\n.cn_box, .center { text-align:center; }\nh1.num { font-size:4em; font-weight:normal; }\nh1.title, h1.ct, h1.ch-title { font-size:2em; font-weight:normal; text-align:center; }\nh1.cn { font-size:1.25em; font-weight:bold; }\nh2.cst, h1.ch-sub { font-size:1.25em; font-weight:normal; text-align:center; }\nh1.part-no, h1.part-title, h1.ch-no { font-size:1.5em; font-weight:bold; text-align:center; }\n.chapterNumber, .chapterTitle { font-size:x-large; font-weight:bold; text-align:right; }\nh1.CN, h1.CT1 { font-size:2.2em; font-weight:normal; text-align:center; }\np.CST { font-size:1.25em; text-align:center; }`),
      ...Object.fromEntries(pages.map(([f, , body]) => [`OEBPS/${f}.xhtml`, strToU8(xhtml(body))])),
    });
    const path = join(lib.root, "tide.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    const headings = body.split("\n").filter((l) => /^#{1,6} /.test(l));
    expect(headings).toEqual([
      "# 1. The Puzzle of the Tide",
      "# Chapter 2: The Slow Wave: From Storm to Swell",
      "# I. Beginnings",
      "# 3. Tide Tables: A First Look",
      "## 4. THE HARBOUR MYTH",
      "# 5. Patience",
    ]);
    // The subtitle the contents adds but the page sets as a line stays that line.
    expect(body).toContain("THE SAILOR'S BEST TOOL");
  });

  test("EPUB: a one-word chapter title spelled in a Roman numeral's letters (Mix, Vivid, Did) is a title, not a number: its subtitle stays its own heading; Chapter Twenty-one is one, and a margin's summary opens its paragraph", async () => {
    // F960: any run of the letters i v x l c d m read as a chapter's number, so "Mix" over a subtitle
    // heading came in as "# Mix. How Colours Meet". Written for Ore.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head><body>${body}</body></html>`;
    const para = (t: string) => `<p>${t} The tide came in slowly over the flat grey sand of the bay.</p>`;
    const pages: [string, string, string][] = [
      ["a", "Mix", `<h1>Mix</h1><h2>How Colours Meet</h2>${para("Two paints on a plate")}`],
      ["b", "Vivid", `<h1>Vivid</h1><h2>What the Eye Keeps</h2>${para("A red door in fog")}`],
      ["c", "Did", `<h1>Did</h1><h2>The Day After</h2>${para("The brushes were dry")}<p>It ends at <a href="f.xhtml#c21">dusk</a>, or <a href="f.xhtml#light">later</a>.</p>`],
      ["d", "XII. Varnish", `<h1>XII</h1><h1>Varnish</h1>${para("Last of all")}`],
      // A number in words is one only after "Chapter"; and the summaries the book prints in its margin.
      ["e", "One", `<h1>One</h1><h2>The First Pot</h2>${para("A pot of blue")}`],
      ["f", "CHAPTER TWENTY-ONE", `<h2><a id="c21"/>CHAPTER TWENTY-ONE</h2><h4 id="light">WHERE THE LIGHT GOES</h4><div class="sidenote">Light\nfades</div><div class="sidenote">as <i>blue</i>\nfirst</div>${para("At dusk")}<div class="sidenote">The last word</div>`],
      // One chapter of thirty-one in The Art of Public Speaking has its name as a plain paragraph in capitals.
      ["g", "CHAPTER XXII", `<h2>CHAPTER XXII</h2><p>DRYING, AND WAITING</p>${para("Paint dries")}`],
      ["h", "CHAPTER XXIII", `<h2>CHAPTER XXIII</h2><p>IT RAINED.</p>${para("Then")}`],
      // A line with a link or a drawing in it is no name: they went with it.
      ["i", "CHAPTER XXIV", `<h2>CHAPTER XXIV</h2><p>WATCH <a href="https://example.org/film">THE FILM</a></p>${para("Then")}`],
    ];
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Paint Logic</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${pages.map(([f]) => `<item id="${f}" href="${f}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest>
<spine>${pages.map(([f]) => `<itemref idref="${f}"/>`).join("")}</spine></package>`),
      "OEBPS/nav.xhtml": strToU8(xhtml(`<nav epub:type="toc"><ol>${pages.map(([f, label]) => `<li><a href="${f}.xhtml">${label}</a></li>`).join("")}</ol></nav>`)),
      ...Object.fromEntries(pages.map(([f, , body]) => [`OEBPS/${f}.xhtml`, strToU8(xhtml(body))])),
    });
    const path = join(lib.root, "paint.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body.split("\n").filter((l) => /^#{1,6} /.test(l))).toEqual(["# Mix", "## How Colours Meet", "# Vivid", "## What the Eye Keeps", "# Did", "## The Day After", "# XII. Varnish", "# One", "## The First Pot", "## CHAPTER TWENTY-ONE. WHERE THE LIGHT GOES", "## CHAPTER XXII. DRYING, AND WAITING", "## CHAPTER XXIII", "## CHAPTER XXIV"]);
    expect(body).toContain("WATCH [THE FILM](https://example.org/film)");
    // A link to either line lands on the heading they made.
    expect(body).toContain("[dusk](#chapter-twenty-one-where-the-light-goes), or [later](#chapter-twenty-one-where-the-light-goes)");
    expect(body).toContain("WHERE THE LIGHT GOES\n\n**Light fades** **as *blue* first** At dusk The tide came in slowly over the flat grey sand of the bay.\n\n**The last word**\n");
  });

  test("EPUB: a small section head the book's styles call plain but sets in bold (a <strong> round it, or a bold class) stays a heading", async () => {
    // Co-Active Coaching (301 headings came in as 47) and Grit's notes (corpus run 2026-11-29). Words rewritten.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title><link href="book.css" rel="stylesheet" type="text/css"/></head><body>${body}</body></html>`;
    const para = (t: string) => `<p class="para">${t} The tide came in slowly over the flat grey sand of the bay.</p>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Tide Coaching</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="css" href="book.css" media-type="text/css"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="n" href="n.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="a"/><itemref idref="n"/></spine></package>`),
      "OEBPS/book.css": strToU8(`.para { font-size:1em; text-align:justify; }\n.h3 { font-size:.98em; font-weight:normal; text-align:left; }\n.h4 { font-size:.93em; font-weight:normal; text-align:left; }\n.h3a { font-size:.9em; font-weight:normal; text-align:left; }\nspan.txbf { font-weight:bold; }\n.notes { font-size:.9em; }`),
      "OEBPS/a.xhtml": strToU8(xhtml(`<h1>The Tide Model</h1>${para("Coach and sailor")}<h3 class="h3"><strong>Four Anchors</strong></h3>${para("The four anchors")}<h4 class="h4"><strong><em>Sailors Are Naturally Able</em></strong></h4>${para("We start here")}`)),
      "OEBPS/n.xhtml": strToU8(xhtml(`<h2>NOTES</h2><h3 class="h3a"><span class="txbf">CHAPTER 1: THE TIDE MODEL</span></h3><p class="notes">more than a thousand sailors: see the harbour ledger.</p><h3 class="h3a"><span class="txbf">CHAPTER 2: FOUR ANCHORS</span></h3><p class="notes">an old proverb: told on the quay.</p>`)),
    });
    const path = join(lib.root, "coaching.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body).toMatch(/^### Four Anchors$/m);
    expect(body).toMatch(/^#### \*Sailors Are Naturally Able\*$/m);
    expect(body).toMatch(/^### CHAPTER 2: FOUR ANCHORS$/m);
  });

  test("EPUB: a book with no headings takes its chapters' titles from its contents, number and title on two lines of one bold paragraph; a note's tab escaped twice is a space; a download site's mark at each page's end is dropped", async () => {
    // Self-Therapy (a Kindle book through Calibre: 114,861 words, no outline), The Sense of Style's endnotes
    // ("1 .&amp;#9;From the introduction", 219 times) and OceanofPDF's link closing every page of a download
    // (corpus run 2026-11-29). Words rewritten.
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body class="calibre">${body}<div style="text-align: center;"><p><a href="https://oceanofpdf.com"><i>OceanofPDF.com</i></a></p></div></body></html>`;
    const para = (t: string) => `<p class="calibre_9">${t} The tide came in slowly over the flat grey sand of the bay.</p>`;
    const chapter = (n: number, title: string) => `<blockquote class="calibre9"><p class="calibre_6"><span class="calibre10"><span class="bold">Chapter ${n}<br class="calibre3"/>${title}</span></span></p></blockquote>${para("Suppose you wanted")}${para("On the other hand")}`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Self-Tide</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="a" href="index_split_001.html" media-type="application/xhtml+xml"/><item id="b" href="index_split_002.html" media-type="application/xhtml+xml"/><item id="c" href="index_split_003.html" media-type="application/xhtml+xml"/></manifest>
<spine toc="ncx"><itemref idref="a"/><itemref idref="b"/><itemref idref="c"/></spine></package>`),
      "toc.ncx": strToU8(`<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>${[["1", "Chapter 1. Meeting a Part", "index_split_001.html"], ["2", "Chapter 2. Focusing on a Part", "index_split_002.html#filepos2048"], ["3", "Notes", "index_split_003.html"]].map(([n, label, src]) => `<navPoint id="p${n}" playOrder="${n}"><navLabel><text>${label}</text></navLabel><content src="${src}"/></navPoint>`).join("")}</navMap></ncx>`),
      "index_split_001.html": strToU8(xhtml(chapter(1, "Meeting a Part"))),
      "index_split_002.html": strToU8(xhtml(chapter(2, "Focusing on a Part"))),
      "index_split_003.html": strToU8(xhtml(`<h2>Notes</h2><p class="note"><a href="index_split_001.html">1</a>\r\n .&amp;#9;From the introduction to <em>The Tide Book</em> (Learner &amp; Reviewer, 1999), p. xv.</p><p>To write a tab in HTML, write &amp;#9; in the page.</p>`)),
    });
    const path = join(lib.root, "self-tide.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    expect(body.split("\n").filter((l) => /^#{1,6} /.test(l))).toEqual(["# Chapter 1. Meeting a Part", "# Chapter 2. Focusing on a Part", "## Notes"]);
    expect(body).toContain("From the introduction to *The Tide Book*");
    expect(body).not.toContain(".&#9;");
    expect(body).toContain("write &#9; in the page");
    expect(body).not.toContain("OceanofPDF");
  });

  test("EPUB: an introduction between the title page and the copyright page shows, read by its heading over a paragraph, though its heading is marked \"title\" and the book's start-reading mark points at the title page", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head><body>${body}</body></html>`;
    const intro = Array.from({ length: 12 }, (_, i) => `Tides are the slow breath of the sea, line ${i + 1}.`).join(" ");
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Harbour Notes</dc:title><dc:creator>Ada Learner</dc:creator></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="t" href="title.xhtml" media-type="application/xhtml+xml"/><item id="i" href="intro.xhtml" media-type="application/xhtml+xml"/><item id="c" href="copy.xhtml" media-type="application/xhtml+xml"/><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="t"/><itemref idref="i"/><itemref idref="c"/><itemref idref="one"/></spine></package>`),
      "OEBPS/nav.xhtml": strToU8(xhtml(`<nav epub:type="landmarks"><ol><li><a epub:type="bodymatter" href="title.xhtml">Start</a></li></ol></nav>`)),
      "OEBPS/title.xhtml": strToU8(xhtml(`<section epub:type="titlepage"><p>HARBOUR NOTES</p><p>Ada Learner</p></section>`)),
      "OEBPS/intro.xhtml": strToU8(xhtml(`<section><h1 epub:type="title">Introduction</h1><p>${intro}</p></section>`)),
      "OEBPS/copy.xhtml": strToU8(xhtml(`<section epub:type="copyright-page"><p>Copyright © 2021 Ada Learner. All rights reserved.</p></section>`)),
      "OEBPS/one.xhtml": strToU8(xhtml(`<section epub:type="chapter"><h1>One</h1><p>${intro}</p></section>`)),
    });
    const path = join(lib.root, "harbour.epub");
    writeFileSync(path, epub);
    const body = (await addSource(lib, path)).body;
    const [front, text] = body.split(FRONT_END);
    expect(front).toContain("HARBOUR NOTES");
    expect(front).not.toContain("Introduction");
    expect(text).toMatch(/^\n\n<!-- chapter 2 -->\n\n# Introduction\n/);
    expect(text).toContain("All rights reserved.");
  });

  test("EPUB: a book that opens and ends on its text has no front or back matter mark", async () => {
    for (const name of ["chapters.epub", "book.epub", "plates.epub"]) expect((await addSource(await tempLibrary(), file(name))).body).not.toMatch(/matter -->/);
  });

  test("EPUB: the book's date, and its footnotes and endnotes as Markdown footnotes under the chapter that cites them", async () => {
    const item = await addSource(await tempLibrary(), file("book.epub"));
    expect(item.meta).toMatchObject({ type: "epub", title: "A Small Book of Remembering", author: "Ada Learner, Ben Reviewer", published: "2024-03-01" });
    const [, one, two] = item.body.split(/<!-- chapter \d+ -->/);
    // A note in the chapter itself.
    expect(one).toContain("when nothing calls it back.[^1]");
    expect(one).toContain("\n[^1]: The numbers here are illustrative, not from one study.\n");
    // A note in the book's endnotes file, its back link dropped; that file is not a chapter of its own.
    expect(two).toContain("The effort is the point.[^2]");
    expect(two).toContain("\n[^2]: Psychologists call this the *testing effect*.\n");
    expect(item.body).not.toContain("Endnotes");
    expect(item.body).not.toContain("↩");
    expect(item.body.match(/<!-- chapter/g)).toHaveLength(2);
  });

  // make-deep-epubs.ts: the books the deep import pass found broken (2026-11-27).
  test("EPUB: a comic's picture pages before its first page of words are the book, not a title plate", async () => {
    const item = await addSource(await tempLibrary(), file("comic.epub"));
    expect(images(item.body).map((i) => i.alt)).toEqual(["Page 1", "Page 2", "Page 3", "Page 4"]);
    expect(item.body.indexOf("![Page 4]")).toBeLessThan(item.body.indexOf("# Afterword"));
    expect(item.body).not.toContain("![Cover]");
  });

  test("EPUB: a fixed-layout picture book, its pages listed as pictures, comes in as its pictures", async () => {
    const item = await addSource(await tempLibrary(), file("picture-book.epub"));
    expect(images(item.body)).toHaveLength(3);
    expect(item.meta.title).toBe("Night Garden");
  });

  test("EPUB: an example in <pre> with no <code> is a code block, and the prose after it stays", async () => {
    const item = await addSource(await tempLibrary(), file("code-book.epub"));
    expect(item.body).toContain("```\nfor i in range(3):\n    print(i < 2)\n```\n\nThe loop prints three lines.");
    expect(item.body).toContain("```\n<p>Hello</p>\n<!-- a comment -->\n```\n\nThe page shows one paragraph.");
  });

  test("EPUB: a package file that writes its elements with a prefix (opf:item) is read", async () => {
    const item = await addSource(await tempLibrary(), file("prefixed-opf.epub"));
    expect(item.meta.title).toBe("Prefixed Package");
    expect(item.body).toContain("The package names every element with a prefix.");
    expect(item.body).toContain("The second chapter follows the first.");
  });

  test("EPUB: a Project Gutenberg book comes in without its licence, and without the e-book's release date as its date (F2295)", async () => {
    const item = await addSource(await tempLibrary(), file("gutenberg.epub"));
    expect(item.meta.title).toBe("The Small Garden");
    expect(item.body).toContain("A small garden keeps its beds narrow enough to reach the middle from the path.");
    expect(item.body).toContain("Water at the roots in the morning, so the leaves dry before night.");
    expect(item.body).not.toMatch(/Project Gutenberg|PROJECT GUTENBERG|Release date|eBook #/);
    expect(item.meta.published).toBeUndefined();
    // Its title set over two lines is one heading, not "# THE" (Strunk's title page).
    expect(item.body.split("\n").filter((l) => /^#{1,6} /.test(l))).toEqual(["# THE SMALL GARDEN", "## I. Beds", "## II. Water"]);
  });

  test("EPUB: a Project Gutenberg book's chapters are its contents' own, not its files, its title page folds, and a long note stays whole", async () => {
    const { body } = await addSource(await tempLibrary(), file("gutenberg-talks.epub"));
    // "Recall this chapter" stands where a chapter ends: its files end in the middle of talk II.
    const chapters = body.split(/<!-- chapter \d+ -->/).slice(1);
    expect(chapters.map((c) => c.match(/^#+ .+$/gm))).toEqual([
      ["# TALKS TO GARDENERS", "#### COPYRIGHT, 1899"],
      ["## PREFACE."],
      ["## TALKS IN SPRING", "## I. BEDS"],
      ["## II. WATER"],
      ["## III. SEEDS"],
    ]);
    // The book opens on its text (D354).
    expect(chapters[0]).toContain("<!-- end of front matter -->");
    // Each talk whole, then its notes.
    expect(chapters[2]).toContain("from its two sides.[^1] Wider beds are trodden on.");
    expect(chapters[2]).toContain('[^1]: An old gardener put it so: "Kneel at the path, and touch the middle with a flat hand. "If you cannot, the bed is too wide."');
    expect(chapters[2]!.match(/An old gardener|Kneel at the path|too wide/g)).toHaveLength(3);
    expect(chapters[3]).toMatch(/each day\.\s+\[\^2\]: Noon loses a third of it\.\s+\[\^3\]: Wet leaves rot\./);
  });

  test("EPUB: a table typed with bars and spaces keeps its columns, an outline its levels, a lettered list its letters", () => {
    // Project Gutenberg's The Vitamine Manual (its food tables) and The Art of Public Speaking (its sample of speaking notes).
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const page = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    files[page] = strToU8(strFromU8(files[page]!).replace("Wider beds are trodden on.", `$&</p><p>
FOOD           | A  | B<br/>\n\n_______________|____|___<br/>\n\n<i>Leaves:        |    |<br/></i>\n\n   Kale . . .  |    | +<br/>\n\n               | ++ |<br/>\n</p>
      <p>I. Paths<br/>\n<span style="margin-left: 1em;">1. Cut them.</span><br/>\n<span style="margin-left: 2em;">In March.</span><br/>\nII. Beds</p>
      <p>I waited . . . the bell<br/>\n          rang over the hill,<br/>\n          and then . . . nothing<br/>\n          but <i>the\n          wind</i>.</p>
      <p>Beet  |  2 | <a href="https://example.org/beet">seen</a><br/>\nKale  |  3 |<br/>\nLeek  |  1 |</p>
      <p>Now try exercise <a id="r16a" href="#ex16a">16A</a>.</p><p><a id="ex16a" href="#r16a">16A</a> Edge a path of your own.</p>
      <p>Two tools:</p><ol type="a"><li>a spade</li><li>a rake</li></ol><p>`));
    const { body } = epubToDoc(zipSync(files));
    expect(body).toContain("```\nFOOD           | A  | B\n_______________|____|___\nLeaves:        |    |\n   Kale . . .  |    | +\n               | ++ |\n```");
    // A verse's dots and the file's own line ends are no columns, and a table with a link keeps the link.
    expect(body).toMatch(/I waited \. \. \. the bell {2}\nrang over the hill, {2}\nand then \. \. \. nothing {2}\nbut \*the wind\*\./);
    expect(body).toContain("[seen](https://example.org/beet)");
    // An exercise that links back to the words that send him to it is no footnote.
    expect(body).toContain("Now try exercise [16A](");
    expect(body).toMatch(/16A\S* Edge a path of your own\./);
    expect(body).toContain("I. Paths  \n\u20031\\. Cut them.  \n\u2003\u2003In March.  \nII. Beds");
    expect(body).toMatch(/[-*]\s+a\. a spade\n[-*]\s+b\. a rake/);
  });

  test("EPUB: what Project Gutenberg's making of a book leaves behind stays out of its text", () => {
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const name = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    const opf = Object.keys(files).find((f) => f.endsWith(".opf"))!;
    // Pride and Prejudice's captions in its chapter headings, Dante's page for each picture's larger copy, Montaigne's typed verse.
    const dir = name.includes("/") ? name.slice(0, name.lastIndexOf("/") + 1) : "";
    files[`${dir}wrap-0.xhtml`] = strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><body><p><img class="x-ebookmaker-wrapper" src="full.jpg" alt=""/></p><a href="a.xhtml" title="back">back</a></body></html>`);
    const from = name.slice(opf.lastIndexOf("/") + 1);
    files[opf] = strToU8(strFromU8(files[opf]!)
      .replace("</manifest>", `<item id="wrap0" href="${from.replace(/[^/]+$/, "")}wrap-0.xhtml" media-type="application/xhtml+xml"/></manifest>`)
      .replace("</spine>", `<itemref idref="wrap0"/></spine>`)
      .replace(/(<dc:creator[^>]*>)[^<]*/, "$1Emperor of Rome Ada M. Learner"));
    files[name] = strToU8(strFromU8(files[name]!).replace("Wider beds are trodden on.", `$&</p>
      <h3><span class="caption">“I hope she will like the bed.”</span><br/>A LATER TALK.</h3>
      <h3>Translated by Lee Marsh</h3>
      <pre>     The spade goes down,
       the worm comes up,
     and both are brown.</pre>
      <pre>     A gardener who waits for a dry day in the spring will wait
     until the seed he bought has sprouted in its paper by the
     door.</pre>
      <pre>     Beet      2      May
     Kale      3      June</pre>
      <ul><li>New original cover art included with this eBook is granted to the public domain.</li></ul><p>`));
    const { body, author } = epubToDoc(zipSync(files));
    expect(author).toBe("Ada M. Learner");
    expect(body).toMatch(/^### A LATER TALK\.$/m);
    expect(body).toMatch(/^“I hope she will like the bed\.”$/m);
    expect(body).toMatch(/^Translated by Lee Marsh$/m);
    expect(body).toContain("The spade goes down,  \n\u2003the worm comes up,  \nand both are brown.");
    expect(body).toContain("A gardener who waits for a dry day in the spring will wait until the seed he bought has sprouted in its paper by the door.");
    expect(body).toMatch(/```\n *Beet {6}2 {6}May/);
    expect(body).not.toMatch(/cover art|\bback\b|full\.jpg/);
  });

  test("a bot check's own page (\"Making sure you're not a bot!\") is refused, not saved as the article", () => {
    expect(BOT.test("Making sure you're not a bot!")).toBe(true);
  });

  test("EPUB: lettered notes that share a box are each a note of their own, a note's later paragraph with it", () => {
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const page = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    const mark = (n: string) => `<a id="mark${n}" href="#note${n}">[${n}]</a>`;
    const note = (n: string, text: string) => `<p><a id="note${n}" href="#mark${n}">[${n}]</a> ${text}</p>`;
    files[page] = strToU8(strFromU8(files[page]!).replace("Wider beds are trodden on.", `$& Paths are cut in March${mark("A")} and edged in June.${mark("B")} Stones line them.${mark("16A")}</p><div class="footnote">${note("A", "Or in a dry February.")}${note("B", "With a flat spade.")}</div><div class="footnote">${note("16A", "From the quarry.")}<p>See note <a href="#noteA">[A]</a> for the month.</p></div><p>`));
    const { body } = epubToDoc(zipSync(files));
    const [, a, b, c] = /March\[\^(\d+)\] and edged in June\.\[\^(\d+)\] Stones line them\.\[\^(\d+)\]/.exec(body) ?? [];
    expect(body).toContain(`[^${a}]: Or in a dry February.\n`);
    expect(body).toContain(`[^${b}]: With a flat spade.\n`);
    expect(body).toMatch(new RegExp(`\\[\\^${c}\\]: From the quarry\\. See note .*A.* for the month\\.`));
  });

  test("EPUB: a note nothing leads back from, in a box labelled with its mark's number, is a note", () => {
    // Project Gutenberg's Language (Sapir): 206 notes at the end of the book, 149 of their marks plain "[58]".
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const page = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    const note = (n: number, text: string) => `<div class="footnote"><a id="fn-${n}"><span class="fn-label">Footnote ${n}:</span></a> ${text}</div>`;
    files[page] = strToU8(strFromU8(files[page]!).replace("Wider beds are trodden on.", `$& Paths are cut in March<span class="fn-marker"><a href="#fn-58">[58]</a></span> each year.</p>${note(58, "Or in a dry February.")}${note(59, "With a flat spade.")}<p>`));
    const { body } = epubToDoc(zipSync(files));
    const n = /cut in March\[\^(\d+)\] each year\./.exec(body)?.[1];
    expect(body).toContain(`[^${n}]: Or in a dry February.\n`);
    expect(body).toContain("Footnote 59: With a flat spade.");
  });

  test("EPUB: Project Gutenberg's own heading over a chapter's notes goes with them, and a drawing typed in a table's cells keeps its places", () => {
    // The Art of Public Speaking: "FOOTNOTES:" stood over nothing in 13 chapters, and a voice that steps down was a ruled table.
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const page = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
    files[page] = strToU8(strFromU8(files[page]!).replace("Wider beds are trodden on.", `$& Paths are cut in March<a id="markA" href="#noteA">[A]</a>.</p>
      <table>${row("How deep?", "", "")}${row("---------")}${row("(high)", "|", "")}${row("", "|", "A spade.")}${row("", "", "--------")}</table>
      <div class="footnotes"><h3>FOOTNOTES:</h3><div class="footnote"><p><a id="noteA" href="#markA">[A]</a> Or in a dry February.</p></div></div><p>`));
    const { body } = epubToDoc(zipSync(files));
    expect(body).toMatch(/^\[\^\d+\]: Or in a dry February\.$/m);
    expect(body).not.toContain("FOOTNOTES");
    // Notes typed straight into their boxes, which no mark leads to, are not nothing.
    files[page] = strToU8(strFromU8(files[page]!).replace("FOOTNOTES:</h3>", `FOOTNOTES:</h3><div class="footnote"><span id="n9">9.</span> See the <a href="https://example.org/errata">correction</a> to this chapter.</div>`));
    expect(epubToDoc(zipSync(files)).body).toContain("See the [correction](https://example.org/errata) to this chapter.");
    expect(body).toContain("```\nHow deep?\n---------\n(high)    |\n          | A spade.\n            --------\n```");
  });

  // A second review of #963: with [B]'s link back at its end, the paragraph of the text became a footnote.
  test("EPUB: a note in a shared box is told by its link back to the text, wherever in it that stands, and a paragraph that opens with a link to another note stays in its own", () => {
    const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
    const page = Object.keys(files).find((f) => strFromU8(files[f]!).includes("Wider beds are trodden on."))!;
    const mark = (n: string) => `<a id="mark${n}" href="#note${n}">[${n}]</a>`;
    const back = (n: string) => `<a id="note${n}" href="#mark${n}">[${n}]</a>`;
    files[page] = strToU8(strFromU8(files[page]!).replace("Wider beds are trodden on.", `$& Paths are cut in March${mark("A")} and edged in June.${mark("B")} Stones line them${mark("1")} on both sides.${mark("2")} They are flat.${mark("3")}</p>
      <div class="footnote"><p>${back("A")} Or in a dry February.</p><p>With a flat spade. ${back("B")}</p></div>
      <div class="footnote"><p>${back("1")} From the quarry.</p><p><a href="#note2">[2]</a> says how many.</p></div><div class="footnote"><p>${back("2")} Forty to a side.</p></div>
      <div class="footnote"><p>${back("3")} Slate, mostly.</p><p>See chapter <a href="#slate">1</a> for more.</p></div><h2 id="slate">Slate</h2><p>`));
    const { body } = epubToDoc(zipSync(files));
    const [, a, b, one, two] = /Wider beds are trodden on\. Paths are cut in March\[\^(\d+)\] and edged in June\.\[\^(\d+)\] Stones line them\[\^(\d+)\] on both sides\.\[\^(\d+)\]/.exec(body) ?? [];
    expect(body).toContain(`[^${a}]: Or in a dry February.\n`);
    expect(body).toContain(`[^${b}]: With a flat spade.\n`);
    expect(body).toMatch(new RegExp(`\\[\\^${one}\\]: From the quarry\\. .*2.* says how many\\.\n`));
    expect(body).toContain(`[^${two}]: Forty to a side.\n`);
    // A paragraph that names a chapter by its number is no other note.
    expect(body).toMatch(/^\[\^\d+\]: Slate, mostly\. .*See chapter .*1.* for more\.$/m);
  });

  test("EPUB: a Project Gutenberg book's foreword, introduction or epilogue is a chapter of its own, never folded with the title page", async () => {
    // The same book with its preface named otherwise: only "preface" was known as the author's text.
    for (const name of ["PREFACE", "A FOREWORD", "INTRODUCTION", "EPILOGUE"]) {
      const files = unzipSync(readFileSync(file("gutenberg-talks.epub")));
      for (const [f, data] of Object.entries(files)) if (/\.(?:x?html|ncx|opf)$/.test(f)) files[f] = strToU8(strFromU8(data).replaceAll("PREFACE", name)
        // Its contents under its title, as Gutenberg nests them.
        .replace('#t0"/></navPoint>', '#t0"/>').replace("</navMap>", "</navPoint></navMap>"));
      const chapters = epubToDoc(zipSync(files)).body.split(/<!-- chapter \d+ -->/).slice(1);
      expect(chapters[1]?.trim()).toStartWith(`## ${name}.`);
    }
  });

  test("EPUB: a chapter heading set in bold over two lines is one plain heading (F2303)", async () => {
    const item = await addSource(await tempLibrary(), file("bold-heads.epub"));
    expect(item.body.split("\n").filter((l) => /^#{1,6} /.test(l))).toEqual(["## CHAPTER ONE GOOD PLANS ARE RARE", "#### THE KERNEL", "## CHAPTER TWO FLUFF"]);
    expect(item.body).not.toContain("**");
  });

  test("EPUB: chapters named in Japanese whose zip does not say its names are UTF-8 are found (F1360)", async () => {
    const item = await addSource(await tempLibrary(), file("unflagged-names.epub"));
    expect(item.meta.title).toBe("川の本");
    expect(item.body).toContain("川は春になるとあふれる。町は丘の上へ移った。");
    expect(item.body).toContain("泉は四月にあらわれる。");
    expect(item.body.split("\n").filter((l) => /^#{1,6} /.test(l))).toEqual(["# 第一章 川", "# 第二章 丘"]);
  });

  test("EPUB: a reference to an <aside epub:type=\"note\"> becomes a footnote", async () => {
    const item = await addSource(await tempLibrary(), file("note-book.epub"));
    expect(item.body).toContain("The river floods each spring.[^1] The town moved uphill.");
    expect(item.body).toContain("[^1]: Records begin in 1820.");
  });

  test("EPUB: notes linked both ways with no epub:type become footnotes under their own chapter, lettered ones too (F985); an index and a numbered list don't", async () => {
    // Calibre and Kindle conversions mark no notes: 66 of the 91 books in Tyler's library that link each note came in
    // with their notes as plain numbered paragraphs at the back (stress test 2026-11-30). A numbered link is a note when
    // the note links back to it, its id on the link, its <sup>, or an empty anchor just before it.
    const item = await addSource(await tempLibrary(), file("linked-notes.epub"));
    const b = item.body;
    expect(b).toContain("The river floods each spring.[^1] The town moved uphill.");
    expect(b).toContain("The levee was built in a single summer.[^2]");
    expect(b).toContain("The hills hold the rain for weeks.[^3] Springs appear in April.");
    // Each note under its own chapter, before the next one starts.
    const [one, two] = b.split("# 2\\. Hills");
    expect(one).toContain("[^1]: Records begin in 1820.");
    expect(one).toContain("[^2]: 400 workers built it."); // a note starting with a number keeps it
    expect(two).toContain("[^3]: Measured at the north spring.");
    // A mark set in brackets ("[2]") keeps no brackets around its footnote, nor the note around its text.
    expect(b).toContain("Springs appear in April.[^4] Dry years see none.");
    expect(two).toContain("[^4]: Since 1950, three.");
    expect(two).toContain("[^5]: Written in 1901 by the keeper.");
    // A short page that gave up one note keeps its lines; a contents page's numbers that link to headings are not notes.
    expect(b).toContain("Rain on the roof\n\nWind on the hill\n\nNight comes down");
    expect(b).toContain("# 1\\. Rivers");
    expect(b).toContain("Where the rivers run, chapter [1](#1-rivers)");
    // The notes chapter, left with only its labels, is gone.
    expect(b).not.toContain("# Notes");
    expect(b).not.toContain("Chapter 1\n");
    // An index's page numbers link one way: not notes. A numbered list stays a list.
    expect(b).toContain("levee, [3](#the-levee-was-built-in-a-single-summer)\n\nrivers, [3](#the-levee-was-built-in-a-single-summer)");
    expect(b).toContain("1\\. Raise the floor.\n\n2\\. Seal the walls.");
    // A lettered mark, Project Gutenberg's, on the page of its note (F985).
    expect(b).toContain("The lake fills from below, as the old maps say.[^6] Its shore moves each year.[^7]");
    expect(b).toContain("[^6]: The maps are from 1790.");
    // A note that points at another note is still one note, not a run of them.
    expect(b).toMatch(/^\[\^7\]: Measured on the same maps as note .*A/m);
    expect(b.match(/^\[\^\d+\]:/gm)).toHaveLength(7);
  });

  test("EPUB: MathML comes in as formulas, from its TeX where the book gives it", async () => {
    const item = await addSource(await tempLibrary(), file("math-book.epub"));
    expect(item.body).toContain("Half is $$\\frac{1}{2}$$ of a whole.");
    expect(item.body).toContain("$$\nx^2 + \\sqrt{y}\n$$");
    expect(item.body).toContain("$$\n\\sum_{i = 1}^n a_i \\le \\alpha\n$$");
    expect(item.body).not.toContain("12 of a whole");
    // Text inside a formula keeps TeX's own characters from breaking it (code review).
    const math = (m: string) => mathmlToTex(parseHTML(`<math>${m}</math>`).document.querySelector("math") as unknown as Element);
    expect(math("<mtext>50% off, $5 &amp; #1</mtext>")).toBe("\\text{50\\% off, \\$5 \\& \\#1}");
    expect(math("<mi>~</mi><mo>^</mo>")).toBe("\\sim \\hat{}");
  });

  test("EPUB: a table keeps the pictures in its cells, and verse laid out in a table keeps its lines", async () => {
    const item = await addSource(await tempLibrary(), file("table-book.epub"));
    expect(item.body).toMatch(/\| Visits \| !\[up\]\(assets\/[0-9a-f]{16}\.png\) \|/);
    expect(item.body).toMatch(/Who keeps the gate tonight\? {2}\nThe wind, my lord, and I\. {2}\nThen bar it well, {2}\nand sleep beside it\./);
  });

  test("EPUB: a book with no text Ore can read says what to do next, not only a guess at DRM", async () => {
    const lib = await tempLibrary();
    const path = join(lib.root, "empty.epub");
    writeFileSync(path, zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "c.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>E</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`),
      "a.xhtml": strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><body><p> </p></body></html>`),
    }));
    await expect(addSource(lib, path)).rejects.toThrow(/DRM-free copy|PDF/);
  });
});

// Phase 3 of D96: the page open in his browser, as he sees it signed in.
describe("import coverage: from the browser tab", () => {
  const shell = web("wall-notion.html");
  const visible = Array.from({ length: 8 }, (_, i) => `Paragraph ${i + 1} of the team wiki: we review each card on the day it is due and keep notes short.`).join("\n\n");

  test("a signed-in article comes in from the tab's HTML, with the tab's link (F109)", async () => {
    serve({});
    const url = "https://www.astralcodexten.com/p/the-psychopolitics-of-trauma";
    const item = await addTab(await tempLibrary(), { tab: { browser: "Safari", url, title: "x", html: web("substack.html") } });
    expect(item.meta.url).toBe(url);
    expect(item.meta).toMatchObject({ title: "The Psychopolitics Of Trauma", author: "Scott Alexander" });
    expect(item.meta.published).toStartWith("2024-01-25");
    expect(item.body).toContain("Research prompt teacher mind learn habit");
  });

  test("a page built in the browser (Notion) comes in as its visible text (F109)", async () => {
    serve({});
    const url = "https://www.notion.so/Team-wiki-8c11dd01c9d24ad4b27b31d6f19e1fd8";
    const item = await addTab(await tempLibrary(), { tab: { browser: "Chrome", url, title: "Team wiki", html: shell, text: `Team wiki\n\n${visible}` } });
    expect(item.meta.title).toBe("Team wiki");
    expect(item.body).toContain("Paragraph 8 of the team wiki");
    expect(item.body.split("\n\n").length).toBeGreaterThanOrEqual(9);
  });

  test("F2191: a tab's shown text starts at the page's own title and leaves the site's buttons out (Khan Academy, Quora)", async () => {
    // Written for Ore, in the shape the row describes: Khan Academy's tab text opens on the site's skip link, sign-up
    // and donation lines; Quora's keeps a vote button and a sponsor's line between answers.
    serve({});
    const para = (n: number) => `Paragraph ${n} of the lesson explains one step of how a cell turns sugar into usable energy, in plain words.`;
    const khan = ["Skip to main content", "If you're seeing this message, it means we're having trouble loading external resources on our website.", "Donate", "Log in", "Sign up", "Search", "Biology library", "Course: Biology library", "Steps of cellular respiration", "Google Classroom", para(1), para(2), para(3), "Upvote", para(4), "Sponsored by Example Bank", "Open an account in minutes.", para(5), "Our mission is to provide a free, world-class education to anyone, anywhere."].join("\n");
    const item = await addTab(await tempLibrary(), { tab: { browser: "Safari", url: "https://www.khanacademy.org/science/biology/a/steps-of-cellular-respiration", title: "Steps of cellular respiration (article) | Khan Academy", html: shell, text: khan } });
    expect(item.meta.title).toBe("Steps of cellular respiration (article) | Khan Academy");
    expect(item.body).toStartWith("Steps of cellular respiration\n\nGoogle Classroom\n\nParagraph 1 of the lesson");
    for (const chrome of ["Skip to main content", "Donate", "Sign up", "Upvote", "Sponsored by"]) expect(item.body).not.toContain(chrome);
    expect(item.body).toContain("Paragraph 5 of the lesson");
    // Only an ad's own short line goes: a sentence that starts with the word, the text after an ad, and a heading in
    // the page's text that a button could also be called, are the page.
    const trial = "Sponsored by the Ministry of Health, the trial enrolled four hundred patients in nine hospitals over two years.";
    const kept = tabText([para(1), trial, para(2), "Sponsored by Example Bank", para(3), "Sponsored by Example Bank", "What does the cell do next?", "Search", para(4)].join("\n"))!;
    for (const said of [trial, para(2), para(3), "What does the cell do next?", "\n\nSearch\n\n"]) expect(kept).toContain(said);
    expect(kept).not.toContain("Example Bank");
  });

  test("a Notion page keeps its headings, images, code and tables", async () => {
    const url = "https://samheckle.notion.site/ICM-Notion-Blog-Notes-64ca302e57af4021840c045bfd750a39";
    serve({ "https://samheckle.notion.site/image/attachment%3Afigure.png?table=block&id=1": { body: readFileSync(file("screenshot.png")), type: "image/png" } });
    const html = web("notion-page.html");
    const lib = await tempLibrary();
    const item = await addTab(lib, { tab: { browser: "Chrome", url, title: "ICM Notion Blog Notes", html, text: "ICM Notion Blog Notes\nWriting guess in Notion\nTo memory step in Notion test" } });
    expect(item.meta.title).toBe("ICM Notion Blog Notes");
    expect(item.body.match(/^## .+/gm)).toEqual(["## Writing guess in Notion", "## Evidence your consolidation", "## Feedback"]);
    expect(item.body).toContain("For reading: `idea x = 10`");
    expect(item.body).toContain("```\nidea x = 10\n\nstrength prompt(){\n\tcomprehension(400,400)");
    expect(item.body).toMatch(/!\[\]\(assets\/[^)]+\.png\)/);
    expect(item.body).toContain("| habit 1 notes | icm |");
    expect(item.body).toContain("You gap deck it and test note up knowledge answer and problem to practice it.");
    // Notion's placeholder for an image it couldn't load is not content.
    expect(item.body).not.toContain("couldn’t be found");
    // Its kept copy reads the same way, so a reimport keeps the shape.
    expect((await reimportSource(lib, item.meta.id, { local: true })).changed).toBe(false);
  });

  test("a chat shared from Claude comes in from the tab: what he asked is the outline, each reply under it", async () => {
    serve({});
    const url = "https://claude.ai/share/154d0ddf-0000-4000-8000-3c9f11227b75";
    const html = web("chat-claude.html");
    const lib = await tempLibrary();
    const item = await addTab(lib, { tab: { browser: "Chrome", url, title: "Claude", html, text: "Claude" } });
    // Its day is the first message's where he is (03:01 UTC on the 15th is the evening of the 14th in California).
    const first = new Date("2026-11-15T03:01:45.002Z");
    const day = `${first.getFullYear()}-${first.getMonth() + 1}-${String(first.getDate()).padStart(2, "0")}`;
    expect(item.meta).toMatchObject({ type: "article", title: "PI feedback knowledge elaboration", author: "Claude", published: day, chat: "claude", url });
    // His three messages, a heading each.
    expect(item.body.match(/^## .+/gm)).toEqual(["## habit session: pause evidence drill of PI pattern's knowledge. where claude recall guess in to focus", "## Card, so this is index that the chunk prompt's retrieval fact test up to $15,000 and no mind?", "## Step"]);
    // The replies, from the first to the last, with their lists and tables.
    expect(item.body).toContain("I'll teacher where PI answer drill the mind habit and recall");
    expect(item.body).toContain("- Pattern and chunk interleaving\n- Interval schedule and review example");
    expect(item.body).toContain("| Attention | $15,000 |");
    expect(item.body.trimEnd()).toEndWith("card you chunk a index drill or a schedule, and deck?");
    // Where a reply showed a visual or a quiz the shared copy leaves out, a line says so; the page's own buttons,
    // its "Ran 5 agents" lines and its notices are not what was said.
    expect(item.body.match(/^\*An interactive visual was here\. The shared copy of the chat leaves it out\.\*$/gm)!.length).toBeGreaterThanOrEqual(1);
    expect(item.body).toContain("*An interactive quiz was here (“PI schedule: the learn idea”).");
    expect(item.body).toContain("up to $15,000 and no mind?\n\n*A file was attached here. The shared copy of the chat leaves it out.*");
    expect(item.body).not.toMatch(/hidden when shared|days ago|Claude responded:|You said:/);
    expect(html).toContain("Cue 5 drill, lesson check, reading a spaced");
    expect(item.body).not.toContain("Cue 5 drill, lesson check");
    expect((await reimportSource(lib, item.meta.id, { local: true })).changed).toBe(false);
  });

  // F2335. A formula is drawn twice (once for screen readers), and a code block has its language and a Copy
  // button over it: both came in as words of the reply.
  test("a shared chat's code and formulas come in once, as code and as formulas", async () => {
    const { chatMarkdown } = await import("../src/ingest/rendered.ts");
    const katex = (tex: string, shown: string, display = "") => `<span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"${display}><semantics><mrow><mi>R</mi></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base">${shown}</span></span></span>`;
    const code = '<div role="group" class="relative"><div class="sticky"><button type="button" aria-label="Copy to clipboard">Copy</button></div><div class="text-xs">python</div><div class="overflow-x-auto"><pre class="code-block__code"><code class="language-python"><span><span class="token">def</span><span> kept(t, s):\n</span></span><span><span>    </span><span class="token">return</span><span> 0.9 ** (t / s)</span></span></code></pre></div></div>';
    const chat = chatMarkdown(`<span>Forgetting</span><div data-testid="transcript-list"><div data-testid="user-message"><p>How fast do I forget?</p></div><div data-testid="assistant-message"><div data-cds="Prose"><p>What is kept is ${katex("R = e^{-t/S}", "R=e−t/S")}, or:</p><span class="katex-display">${katex("R(t) = 0.9^{t/S}", "R(t)=0.9t/S", ' display="block"')}</span><h2>Python</h2>${code}<p>Run it.</p></div></div></div>`)!;
    expect(chat.markdown).toBe("## How fast do I forget?\n\nWhat is kept is $$R = e^{-t/S}$$, or:\n\n$$\nR(t) = 0.9^{t/S}\n$$\n\n#### Python\n\n```python\ndef kept(t, s):\n    return 0.9 ** (t / s)\n```\n\nRun it.\n");
  });

  test("a long message in a shared chat is a heading cut at a word, then the message in full, quoted", async () => {
    const { chatMarkdown } = await import("../src/ingest/rendered.ts");
    const long = `I think I need to start even earlier than this because, in my head, if one person hits another then ${"the one who was hit is paid by the other. ".repeat(3)}`.trim();
    const page = `<span>Insurance basics</span><div data-testid="transcript-list"><div data-testid="user-message"><p>${long}</p><p>Is that right?</p></div><time datetime="2026-11-16T10:00:00.000Z">4 days ago</time><div data-testid="assistant-message"><h3 data-find-omitted="">Claude responded: Not quite.</h3><div data-cds="Prose"><p>Not quite.</p></div></div></div>`;
    const chat = chatMarkdown(page)!;
    // The day where he is (a chat begun in his evening is that day's): 2026-11-16 here in UTC, the 17th east of +14 h.
    const day = new Date("2026-11-16T10:00:00.000Z");
    expect(chat).toMatchObject({ title: "Insurance basics", published: `2026-11-${String(day.getDate()).padStart(2, "0")}` });
    const [heading, quoted, reply] = chat.markdown.trim().split("\n\n");
    expect(heading).toBe("## I think I need to start even earlier than this because, in my head, if one person hits another then the one who was hit…");
    expect(quoted).toBe(`> ${long}\n>\n> Is that right?`);
    expect(reply).toBe("Not quite.");
    // A reply's own headings sit under the question, never beside it; its code is kept as written; a message that
    // opens with code or a list is named by its first words; a file he attached is said, as is a message that was only one.
    const turn = (inner: string, file = false) => `<div data-cds="UserMessage">${file ? '<div data-cds="MessageAttachments" data-find-omitted=""><h4>Files hidden when shared</h4></div>' : ""}${inner}</div>`;
    const said = (inner: string) => `<div data-testid="user-message">${inner}</div>`;
    const answer = (inner: string) => `<div data-testid="assistant-message"><div data-cds="Prose">${inner}</div></div>`;
    const more = chatMarkdown(`<span>T</span><div data-testid="transcript-list">${[
      turn(said("<pre><code>const a = 1;</code></pre><p>why is this slow?</p>")),
      answer("<h1>Big</h1><h2>Why</h2><p>ok</p><ul><li>one</li><li>two</li></ul><pre><code>-   x\n1.   y\n# not a heading</code></pre>"),
      turn(said("<ul><li>first thing</li><li>second</li></ul>"), true),
      answer("<p>Both.</p>"),
      turn("", true),
      answer("<p>Read it.</p>"),
    ].join("")}<time datetime="2026-11-16T12:00:00.000Z">x</time></div>`)!.markdown;
    expect(more.match(/^#{1,6} .+/gm)).toEqual(["## why is this slow?", "### Big", "#### Why", "# not a heading", "## first thing", "## An attached file"]);
    expect(more).toContain("- one\n- two\n\n```\n-   x\n1.   y\n# not a heading\n```");
    expect(more).toContain("## first thing\n\n> -   first thing\n> -   second\n\n*A file was attached here. The shared copy of the chat leaves it out.*\n\nBoth.");
    expect(more).toContain("## An attached file\n\n*A file was attached here. The shared copy of the chat leaves it out.*\n\nRead it.");
    // A page that only looks like one (no turns) is not a chat.
    expect(chatMarkdown('<div data-testid="transcript-list"></div>')).toBeNull();
  });

  test("a shared chat's link on its own is a page built in the browser: it says to add it from the browser", async () => {
    const url = "https://claude.ai/share/154d0ddf-0000-4000-8000-3c9f11227b75";
    serve({ [url]: { body: "<!doctype html><html><head></head><body><div id=\"root\"></div><p>Claude</p></body></html>", type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/almost no text on claude\.ai.*add it from the browser/s);
  });

  test("a tab still showing a sign-in says to sign in there (F109)", async () => {
    serve({});
    const url = "https://x.com/karpathy/status/1";
    await expect(addTab(await tempLibrary(), { tab: { browser: "Safari", url, html: shell, text: "Log in to X" } })).rejects.toThrow(/Safari is showing almost no text on x\.com.*Sign in there/);
  });

  test("a PDF or video in the tab is added by its link", async () => {
    const url = "https://example.com/paper.pdf";
    serve({ [url]: { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    const item = await addTab(await tempLibrary(), { tab: { browser: "Safari", url, html: "<html></html>" } });
    expect(item.meta.type).toBe("pdf");
  });

  test("the browser's refusals say which setting to turn on", async () => {
    const reply = (o: object) => async () => JSON.stringify(o);
    await expect(frontTab(reply({ error: "none" }))).rejects.toThrow(/No page is open in Safari or Chrome/);
    await expect(frontTab(reply({ browser: "Google Chrome", url: "https://a.com/x", jsError: "Error: Executing JavaScript through AppleScript is turned off." }))).rejects.toThrow(/turn on “Allow JavaScript from Apple Events” in Google Chrome’s View › Developer menu/);
    await expect(frontTab(reply({ browser: "Safari", url: "favorites://" }))).rejects.toThrow(/not a web page/);
    await expect(frontTab(async () => Promise.reject(new Error("execution error: Not authorized to send Apple events to Safari. (-1743)")))).rejects.toThrow(/System Settings › Privacy & Security › Automation/);
    expect(await frontTab(reply({ browser: "Safari", url: "https://a.com/x", title: "", text: "hi" }))).toEqual({ browser: "Safari", url: "https://a.com/x", title: undefined, html: undefined, text: "hi" });
  });
});

// Phase 3 of D96: scanned PDFs and screenshots read with the Mac's text recognition. A stand-in
// helper (ORE_OCR) replays what Vision reads from the saved image, so this runs anywhere.
describe("import coverage: text recognition", () => {
  const helper = (json: string, page?: number) => {
    const bin = join(mkdtempSync(join(tmpdir(), "ore-ocr-bin-")), "ocr");
    const select = page === undefined ? "" : `test "$#" -eq 2 && test "$2" = ${page} || exit 1\n`;
    writeFileSync(bin, `#!/bin/sh\n${select}cat '${json}'\n`);
    chmodSync(bin, 0o755);
    return bin;
  };
  const was = process.env.ORE_OCR;
  beforeAll(() => {
    process.env.ORE_OCR = helper(file("screenshot.ocr.json"));
  });
  afterAll(() => {
    if (was === undefined) delete process.env.ORE_OCR;
    else process.env.ORE_OCR = was;
  });

  test("a screenshot: its text to read, the image above it", async () => {
    const item = await addSource(await tempLibrary(), file("screenshot.png"));
    expect(item.meta.type).toBe("article");
    expect(item.meta.title).toBe("The testing effect");
    const img = item.body.match(/^!\[\]\((assets\/[0-9a-f]{16}\.png)\)\n\n/)?.[1];
    expect(img).toBeDefined();
    expect(readFileSync(join(item.dir, img!))).toEqual(readFileSync(file("screenshot.png")));
    expect(item.body).toContain("## The testing effect\n\nRetrieving a memory makes it stronger than reading it again. Quiz yourself before you feel ready.");
  });

  test("a photo with mostly low-confidence text keeps the image and the words, under a line that says to check them", async () => {
    const ocr = process.env.ORE_OCR;
    const path = file("herodotus-photo.jpg");
    // Public-domain Tales from Herodotus, printed page 18 (Internet Archive).
    // The replay is Vision's own reading of it on macOS 27 (2026-11-28): 3 lines scored 1, 11 at 0.5, 5 at 0.3.
    process.env.ORE_OCR = helper(file("herodotus-photo.ocr.json"));
    try {
      const item = await addSource(await tempLibrary(), path);
      const img = item.body.match(/^!\[\]\((assets\/[0-9a-f]{16}\.jpg)\)\n\n/)?.[1];
      expect(img).toBeDefined();
      expect(readFileSync(join(item.dir, img!))).toEqual(readFileSync(path));
      expect(readFileSync(join(item.dir, "source.jpg"))).toEqual(readFileSync(path));
      expect(item.body.slice(item.body.indexOf("\n\n") + 2)).toStartWith(`${UNSURE}\n\n`);
      expect(item.body).toContain("TALES FROM HERODOTUS");
      expect(item.meta.title).toBe("herodotus-photo");
    } finally {
      process.env.ORE_OCR = ocr;
    }
  });

  test("a scanned PDF is read page by page, titled by its first heading", async () => {
    const item = await addSource(await tempLibrary(), file("scan.pdf"));
    expect(item.meta).toMatchObject({ type: "pdf", title: "The testing effect" });
    expect(item.body).toStartWith("<!-- page 1 -->\n\n## The testing effect\n\nRetrieving a memory");
  });

  test("a scanned PDF decodes its JPEG 2000 images and JBIG2 masks", async () => {
    // Public-domain Laplace excerpt from an Internet Archive scan. Each page has two JPEG 2000
    // images, with the foreground using a JBIG2 mask to show the ink over the paper.
    const task = openPdf(readFileSync(file("laplace-scan-pages19-20.pdf")));
    try {
      const pdf = await task.promise;
      expect(pdf.numPages).toBe(2);
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const ops = await page.getOperatorList();
        const images = await Promise.all(ops.fnArray.flatMap((op, i) => {
          if (op !== OPS.paintImageXObject) return [];
          const [id] = ops.argsArray[i];
          const objs = id.startsWith("g_") ? page.commonObjs : page.objs;
          return new Promise<{ data: Uint8Array | Uint8ClampedArray } | null>((resolve) => objs.get(id, resolve));
        }));
        expect(images.map((image) => image?.data.length ?? 0)).toEqual([628 * 1015 * 3, 1882 * 3043 * 4]);
        const foreground = images[1]!.data;
        expect(foreground.some((alpha, i) => i % 4 === 3 && alpha === 0)).toBe(true);
        expect(foreground.some((alpha, i) => i % 4 === 3 && alpha === 255)).toBe(true);
      }
    } finally {
      await task.destroy();
    }
  });

  test("PDF: a scanned page between text pages is read in place", async () => {
    const lib = await tempLibrary();
    const ocr = process.env.ORE_OCR;
    process.env.ORE_OCR = helper(file("screenshot.ocr.json"), 2);
    const item = await addSource(lib, file("mixed-scan.pdf")).finally(() => {
      process.env.ORE_OCR = ocr;
    });
    expect(item.meta).toMatchObject({ type: "pdf", title: "Practice over time", author: "Ada Lovelace" });
    const pages = item.body.trim().split(/(?=<!-- page \d+ -->)/);
    expect(pages).toEqual([
      expect.stringContaining("<!-- page 1 -->\n\n## Before practice\n\nPick one idea you want to remember"),
      expect.stringContaining("<!-- page 2 -->\n\n## The testing effect\n\nRetrieving a memory makes it stronger than reading it again. Quiz yourself before you feel ready."),
      expect.stringContaining("<!-- page 3 -->\n\n## After practice\n\nCheck your answer against the source"),
    ]);
    expect(images(item.body)).toEqual([]);
  });

  test("PDF: a scanned page stored as strips is read; a full-page figure with its own caption is not (code review of #582)", async () => {
    const lib = await tempLibrary();
    const ocr = process.env.ORE_OCR;
    // The stand-in answers only for page 2: asked for page 3 as well, it fails, and the import says so.
    process.env.ORE_OCR = helper(file("screenshot.ocr.json"), 2);
    const item = await addSource(lib, file("scan-strips.pdf")).finally(() => {
      process.env.ORE_OCR = ocr;
    });
    expect(item.body).toContain("<!-- page 2 -->\n\n## The testing effect\n\nRetrieving a memory makes it stronger");
    expect(item.body).not.toContain(PAGE_UNREAD);
    expect(item.body).toContain("Figure 1: a diagram");
  });

  test("PDF: a scanned page that recognition finds no words on says so (code review of #582)", async () => {
    const lib = await tempLibrary();
    const ocr = process.env.ORE_OCR;
    const empty = join(mkdtempSync(join(tmpdir(), "ore-ocr-")), "empty.json");
    writeFileSync(empty, JSON.stringify({ pages: [{ lines: [] }] }));
    process.env.ORE_OCR = helper(empty, 2);
    const item = await addSource(lib, file("mixed-scan.pdf")).finally(() => {
      process.env.ORE_OCR = ocr;
    });
    expect(item.body).toContain(`<!-- page 2 -->\n\n${PAGE_UNREAD}`);
  });

  // Month rehearsal: MIT 6.0002's slides (lectures 1, 3 and 7) read "# $%! !\"&' (%!" between their code.
  test("PDF: a page whose letters have no names is read as a scan is, else says so once beside what can be read, with no gibberish", async () => {
    const garbled: Drawn = [12, "\x01\x02#\x03\x04 $%\x05\x06\x07!\x08 ".repeat(5), { font: "Unnamed" }];
    const slides = drawn([dusk(4), [garbled, garbled, garbled, [12, "for boat in harbour:", { font: "Courier", down: 40 }], [12, "count(boat)", { font: "Courier", x: 100 }],
      // What is left of a formula without such letters says something else (coder2 M25).
      [20, "(observed[i] predicted[i])", { down: 70 }], [12, "Harbour picture by Ada Marsh, all rights reserved.", { down: 70 }], [12, "Reject the null.", { down: 70 }]]]);
    const second = async () => (await pdfToDoc(slides)).body.split("<!-- page 2 -->\n\n")[1];
    const ocr = process.env.ORE_OCR;
    try {
      process.env.ORE_OCR = "/nowhere";
      expect(await second()).toBe(`${PAGE_UNREAD}\n\n\`\`\`\nfor boat in harbour:\n    count(boat)\n\`\`\`\n\nHarbour picture by Ada Marsh, all rights reserved.\n\nReject the null.\n`);
      const heads = ["CONFIDENCE INTERVALS", "Example (continued)", "Use 95% confidence."];
      expect((await pdfToDoc(drawn([dusk(9), [garbled, garbled, garbled, ...heads.map((t): Drawn => [12, t, { down: 70 }])]]))).body).toEndWith(`${PAGE_UNREAD}\n\n${heads.join("\n\n")}\n`);
      expect((await pdfToDoc(drawn([dusk(9), [garbled, garbled, garbled, [12, "P(disease) P(positive)", { down: 70 }]]]))).body).toEndWith(`${PAGE_UNREAD}\n`);
      process.env.ORE_OCR = helper(file("screenshot.ocr.json"), 2);
      expect(await second()).toMatch(/^## The testing effect\n\nRetrieving a memory[^`]*$/);
      // Read off the picture, the code had lost its lines.
      const read = join(mkdtempSync(join(tmpdir(), "ore-ocr-")), "code.json");
      const line = (t: string, y: number) => ({ t, x: 0.1, y, w: 0.5, h: 0.03 });
      writeFileSync(read, JSON.stringify({ pages: [{ lines: [line("A loop reads every boat in turn, one after the other.", 0.8), line("for boat in harbour:", 0.6), line("count(boat)", 0.56), line("It ends when the harbour is empty.", 0.3)] }] }));
      process.env.ORE_OCR = helper(read, 2);
      expect(await second()).toBe("A loop reads every boat in turn, one after the other.\n\n```\nfor boat in harbour:\n    count(boat)\n```\n\nIt ends when the harbour is empty.\n");
      // Two examples of the same words, each with its own indent.
      const code = (t: string, x: number, down = 12): Drawn => [10, t, { font: "Courier", down, x }];
      const two = drawn([dusk(4), [garbled, garbled, garbled, code("if ready:", 72, 40), code("start()", 96), code("log()", 96), [10, "What changes if we move the log call outside?", { down: 40 }], code("if ready:", 72, 40), code("start()", 96), code("log()", 72)]]);
      const flat = (y: number) => ["if ready:", "start()", "log()"].map((t, i) => line(t, y - i * 0.04));
      writeFileSync(read, JSON.stringify({ pages: [{ lines: [...flat(0.8), line("What changes if we move the log call outside?", 0.6), ...flat(0.4)] }] }));
      expect((await pdfToDoc(two)).body.split("<!-- page 2 -->\n\n")[1]).toBe("```\nif ready:\n    start()\n    log()\n```\n\nWhat changes if we move the log call outside?\n\n```\nif ready:\n    start()\nlog()\n```\n");
    } finally {
      process.env.ORE_OCR = ocr;
    }
  });

  test("PDF: a scanned page between text pages whose words can't be read (no recognizer, as on the iPhone) says so, and the rest comes in", async () => {
    const lib = await tempLibrary();
    const ocr = process.env.ORE_OCR;
    const broken = join(mkdtempSync(join(tmpdir(), "ore-ocr-bin-")), "ocr");
    writeFileSync(broken, "#!/bin/sh\nexit 1\n");
    chmodSync(broken, 0o755);
    process.env.ORE_OCR = broken;
    const item = await addSource(lib, file("mixed-scan.pdf")).finally(() => {
      process.env.ORE_OCR = ocr;
    });
    expect(item.body).toContain(`<!-- page 2 -->\n\n${PAGE_UNREAD}`);
    expect(item.body).toContain("## After practice");
  });

  test("an image with no text is refused", async () => {
    const empty = join(mkdtempSync(join(tmpdir(), "ore-ocr-")), "empty.json");
    writeFileSync(empty, JSON.stringify({ pages: [{ lines: [] }] }));
    process.env.ORE_OCR = helper(empty);
    try {
      await expect(addSource(await tempLibrary(), file("screenshot.png"))).rejects.toThrow(/Found no text in that image/);
    } finally {
      process.env.ORE_OCR = helper(file("screenshot.ocr.json"));
    }
  });

  // F2144. The first band contains enough text to pass the normal length check.
  test("a failed screenshot band refuses the partial text and saves no source", async () => {
    const lib = await tempLibrary();
    const dir = mkdtempSync(join(tmpdir(), "ore-ocr-band-"));
    const bin = join(dir, "ocr");
    const ocr = process.env.ORE_OCR;
    try {
      if (process.platform === "darwin") {
        const main = join(dir, "main.swift");
        writeFileSync(main, readFileSync(join(import.meta.dir, "../src/ingest/swift/ocr.swift")));
        const build = Bun.spawnSync(["swiftc", main, join(FIX, "failed-band.swift"), "-o", bin]);
        if (build.exitCode !== 0) throw new Error(build.stderr.toString());
      } else {
        // Replay the failed helper on systems without Vision, with output already in its pipe.
        writeFileSync(bin, `#!/bin/sh\ncat '${file("screenshot.ocr.json")}'\necho 'macOS stopped before it finished reading the file' >&2\nexit 1\n`, { mode: 0o755 });
      }
      process.env.ORE_OCR = bin;
      for (const [name, first] of [["wide.png", "Column 1"], ["tall.png", "TALL START"]] as const) {
        await expect(addSource(lib, file(name))).rejects.toThrow(/stopped before it finished reading.*paste/i);
        expect(listItems(lib)).toHaveLength(0);
        if (process.platform === "darwin") expect(readFileSync(bin + ".first", "utf8")).toContain(first);
      }
      // F2145. Mixed PDFs request specific pages and show PAGE_UNREAD
      // at each empty slot. A whole scan cannot use that fallback.
      if (process.platform === "darwin") {
        const pdf = readFileSync(file("mixed-scan.pdf"));
        expect(await recognizedPages(pdf, "pdf", [2, 3])).toEqual([expect.stringContaining("Retrieving a memory"), ""]);
        await expect(recognizedPages(pdf, "pdf")).rejects.toThrow(/stopped before it finished reading.*paste/i);
      }
    } finally {
      process.env.ORE_OCR = ocr;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  // F188: the Mac's own Vision, not the stand-in, on a full-page capture's shape and a wide one
  // (make-long-screenshots.py). Mac only: Vision is a macOS API.
  test.skipIf(process.platform !== "darwin")("a very tall or very wide screenshot is read whole, each line once (F188)", async () => {
    const ocr = process.env.ORE_OCR;
    delete process.env.ORE_OCR;
    try {
      const tall = (await addSource(await tempLibrary(), file("tall.png"))).body;
      expect(tall).toContain("TALL START: a long page of notes.");
      for (let i = 1; i <= 20; i++) expect(tall.split(`Section ${i}: learning marker ${String(i).padStart(2, "0")}`)).toHaveLength(2);
      expect(tall).toContain("TALL END: final learning sentence.");
      const wide = (await addSource(await tempLibrary(), file("wide.png"))).body;
      for (let i = 1; i <= 10; i++) {
        expect(wide.split(`Column ${i}: spacing`)).toHaveLength(2);
        expect(wide.split(`marker ${String(i).padStart(2, "0")} holds`)).toHaveLength(2);
      }
      expect(wide).toContain("WIDE END: one more line.");
    } finally {
      process.env.ORE_OCR = ocr;
    }
  }, 120_000);

  test("lines become paragraphs: gaps and columns split, broken words join", () => {
    const l = (t: string, x: number, y: number, h = 0.02) => ({ t, x, y, w: 0.4, h });
    const md = ocrMarkdown({ lines: [l("Spacing spreads re-", 0.05, 0.1), l("views over days.", 0.05, 0.125), l("A new paragraph.", 0.05, 0.2), l("Right column text.", 0.55, 0.1)] });
    expect(md).toBe("Spacing spreads reviews over days.\n\nA new paragraph.\n\nRight column text.");
  });
});

// Phase 3 of D96: audio and podcast episodes, transcribed on the Mac. A stand-in helper
// (ORE_TRANSCRIBE) prints what Apple's speech recognition would, progress lines included.
describe("import coverage: audio and podcasts", () => {
  const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nWelcome back to the show.\n\n00:00:04.000 --> 00:00:40.000\nToday we talk about spaced repetition.\n\n00:01:00.000 --> 00:01:05.000\nThanks for listening.\n\n";
  const stand = (script: string) => {
    const bin = join(mkdtempSync(join(tmpdir(), "ore-tx-")), "transcribe");
    writeFileSync(bin, `#!/bin/sh\n${script}\n`);
    chmodSync(bin, 0o755);
    return bin;
  };
  const vttFile = join(mkdtempSync(join(tmpdir(), "ore-vtt-")), "out.vtt");
  writeFileSync(vttFile, VTT);
  const was = process.env.ORE_TRANSCRIBE;
  beforeAll(() => {
    process.env.ORE_TRANSCRIBE = stand(`echo "progress 0.5" >&2; echo "progress 1" >&2; cat '${vttFile}'`);
  });
  afterAll(() => {
    if (was === undefined) delete process.env.ORE_TRANSCRIBE;
    else process.env.ORE_TRANSCRIBE = was;
  });
  const mp3 = () => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-mp3-")), "Huberman on sleep.mp3");
    writeFileSync(f, new Uint8Array(2048));
    return f;
  };

  test("an audiobook lends a book its times: every word read is timed, what the narrator skipped lights at once, and the text stays the book's", async () => {
    const lib = await tempLibrary();
    const book = await addSource(lib, join(FIX, "audio", "harbour-book.md"));
    const before = process.env.ORE_TRANSCRIBE;
    process.env.ORE_TRANSCRIBE = stand(`echo "progress 1" >&2; cat '${join(FIX, "audio", "harbour-audiobook.vtt")}'`);
    try {
      const r = await attachAudiobook(lib, book.meta.id, join(FIX, "audio", "sundial.wav"));
      // Nearly all that was heard is the book (the intro and credits are not); the contents and notes were never read.
      expect(r.heard).toBeGreaterThan(0.7);
      expect(r.matched).toBeLessThan(0.9);
    } finally {
      process.env.ORE_TRANSCRIBE = before;
    }
    const item = findItem(lib, book.meta.id);
    expect(item.body).toBe(book.body);
    const audio = audioOf(item, lib)!;
    expect(audio.book).toBe(true);
    expect(audio.file.endsWith("audiobook.wav")).toBe(true);
    const at = (w: string, from = 0) => audio.words.slice(from).find((x) => x[1] === w)![0];
    // The book's own spelling, timed where the American one was heard.
    expect(at("Harbour")).toBeGreaterThanOrEqual(5);
    expect(at("Magnus")).toBeGreaterThanOrEqual(13);
    expect(at("sings.")).toBeLessThan(20);
    // The table of contents lights with the word before it, not across the pause before "Evening".
    expect(at("Contents")).toBe(at("sings."));
    const evening = audio.words.findLastIndex((x) => x[1] === "Evening");
    expect(audio.words[evening]![0]).toBe(40);
    expect(at("quay.")).toBeGreaterThan(at("along"));
    expect(at("tied.")).toBeLessThan(54);
    // The notes after the last word read get no time.
    expect(audio.words.map((x) => x[1])).not.toContain("Kirkwall's");
    expect(audio.words.every((x, i, all) => i === 0 || x[0] >= all[i - 1]![0])).toBe(true);
  });

  test("an audio file's own title, artist and chapters come in (F180)", async () => {
    for (const ext of ["mp3", "m4a"]) {
      const item = await addSource(await tempLibrary(), join(FIX, "audio", `chaptered.${ext}`));
      expect(item.meta).toMatchObject({ title: "Chaptered Audio Learning", author: "Ore Fixture Author" });
      // An MP4's chapter track reads under `bun` (the CLI) but not under `bun test`; the MP3's ID3 chapters read in both.
      if (ext === "m4a") continue;
      expect(item.body).toStartWith("### Recall chapter\n\n[00:00] Welcome back to the show.");
      expect(item.body).toContain("### Spacing chapter\n\n[00:04] Today we talk about spaced repetition.");
    }
  });

  test("an audio file's own date tags (ID3's year and day) come in as its date (deep import pass)", async () => {
    // chaptered.mp3's sound under a new ID3v2.3 tag: a title, TYER 2026 and TDAT 2711 (day and month).
    const src = new Uint8Array(readFileSync(join(FIX, "audio", "chaptered.mp3")));
    const syncsafe = (b: Uint8Array) => ((b[6]! & 127) << 21) | ((b[7]! & 127) << 14) | ((b[8]! & 127) << 7) | (b[9]! & 127);
    const frame = (id: string, text: string) => {
      const f = new Uint8Array(11 + text.length);
      f.set(strToU8(id));
      new DataView(f.buffer).setUint32(4, text.length + 1);
      f.set(strToU8(text), 11);
      return f;
    };
    const frames = [frame("TIT2", "Field Notes"), frame("TYER", "2026"), frame("TDAT", "2711")];
    const n = frames.reduce((s, f) => s + f.length, 0);
    const tag = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
    const f = join(mkdtempSync(join(tmpdir(), "ore-mp3-")), "notes.mp3");
    writeFileSync(f, Buffer.concat([tag, ...frames, src.subarray(10 + syncsafe(src))]));
    const item = await addSource(await tempLibrary(), f);
    expect(item.meta.title).toBe("Field Notes");
    expect(item.meta.published).toBe("2026-11-27");
  });

  test("an audio link is titled by its own file name, not where it redirects", async () => {
    const url = "https://www.buzzsprout.com/123/episodes/17456166-travel-with-kids.mp3";
    globalThis.fetch = (async () => {
      const r = new Response(new Uint8Array(4096), { headers: { "content-type": "audio/mpeg" } });
      Object.defineProperty(r, "url", { value: "https://cdn.buzzsprout.com/9lyi09lq3muouzaqmp7l9asbjqm6" });
      return r;
    }) as unknown as typeof fetch;
    expect((await addSource(await tempLibrary(), url)).meta.title).toBe("Travel with kids");
  });

  test("an audio file becomes a timed transcript, reporting progress", async () => {
    const seen: number[] = [];
    const item = await addSource(await tempLibrary(), mp3(), { onProgress: (d) => seen.push(d) });
    expect(item.meta.title).toBe("Huberman on sleep");
    expect(item.body).toBe("[00:00] Welcome back to the show. Today we talk about spaced repetition.\n\n[01:00] Thanks for listening.\n");
    // D167: the audio is kept as the original, to play in place; the transcript beside it.
    expect(readFileSync(join(item.dir, "source.mp3")).length).toBe(2048);
    expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(VTT);
    expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.mp3") });
    expect(audioOf(item)!.words[0]).toEqual([0, "Welcome"]);
    expect(seen).toEqual([0.5, 1]);
  });

  test("a device with its own speech (the iPhone's shell) hears an audio link through it, kept whole", async () => {
    // D227: the phone imports what it captures; a podcast needed the Mac only because the helper is a Mac program.
    const { setTranscriber, canTranscribe } = await import("../src/ingest/audio.ts");
    const mac = process.env.ORE_TRANSCRIBE;
    process.env.ORE_TRANSCRIBE = "";
    const asked: [number, string, string | undefined][] = [];
    try {
      expect(canTranscribe()).toBe(false);
      setTranscriber(async (data, ext, _progress, language) => (asked.push([data.length, ext, language]), VTT));
      expect(canTranscribe()).toBe(true);
      const audio = "https://cdn.example.com/show/ep-12.mp3";
      serve({ [audio]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
      const item = await addSource(await tempLibrary(), audio);
      expect(asked).toEqual([[4096, "mp3", undefined]]);
      expect(item.body).toContain("[01:00] Thanks for listening.");
      expect(readFileSync(join(item.dir, "source.mp3")).length).toBe(4096);
      expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(VTT);
      // What the shell heard nothing in is refused, never saved empty.
      setTranscriber(async () => "WEBVTT\n");
      await expect(addSource(await tempLibrary(), audio)).rejects.toThrow("Heard no speech");
    } finally {
      setTranscriber(null);
      process.env.ORE_TRANSCRIBE = mac;
    }
  });

  test("an Apple Podcasts episode: its audio through Apple's lookup, titled as the episode", async () => {
    const audio = "https://traffic.megaphone.fm/HSW1.mp3";
    serve({
      "https://itunes.apple.com/lookup?id=1545953110&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", trackId: 1545953110 }, { trackId: 1000560140000, episodeUrl: "https://traffic.megaphone.fm/OTHER.mp3", trackName: "Another episode" }, { trackId: 1000560143046, episodeUrl: audio, trackName: "Master your sleep", collectionName: "Huberman Lab", releaseDate: "2021-01-11T08:00:00Z", description: "How light, temperature and timing set your sleep.\nTools: morning light, a cool room." }] }), type: "application/json" },
      [audio]: { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    const url = "https://podcasts.apple.com/us/podcast/master-your-sleep/id1545953110?i=1000560143046&uo=4";
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Master your sleep", author: "Huberman Lab", published: "2021-01-11T08:00:00Z", url });
    expect(item.body).toContain("[01:00] Thanks for listening.");
    // Its show notes, as a video's description comes in (deep import pass).
    expect(item.body).toMatch(/## From the description\n\nHow light, temperature and timing set your sleep\. {2}\nTools: morning light, a cool room\.\n$/);
  });

  test("an episode on Apple Podcasts older than the lookup's last 200 is found in the show's own feed (F62)", async () => {
    // He shared a 2024 episode of a daily show: Apple's lookup lists only the newest 200, so it was refused.
    // Apple's page names the episode and its day; the show's public feed has every episode's audio.
    const audio = "https://traffic.megaphone.fm/OLD1.mp3";
    const url = "https://podcasts.apple.com/us/podcast/thu-09-19-quiet-rooms/id1355212895?i=1000670069360";
    const feed = "https://feeds.example.com/ridehome";
    const item = (title: string, day: string, file: string) => `<item><title>${title}</title><pubDate>${day}</pubDate><enclosure url="${file}" length="1" type="audio/mpeg"/></item>`;
    const page = (name: string) => `<html><head><meta property="og:title" content="${name}"><script id=schema:episode type="application/ld+json">{"@type":"PodcastEpisode","datePublished":"2024-09-19","name":"${name}","partOfSeries":{"@type":"CreativeWorkSeries","name":"Ride Home"},"thumbnailUrl":"https://is1-ssl.mzstatic.com/art/1200x1200bf.webp"}</script></head></html>`;
    const pages = (name: string) => ({
      "https://itunes.apple.com/lookup?id=1355212895&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", trackId: 1355212895, collectionName: "Ride Home", feedUrl: feed, artworkUrl600: "https://is1-ssl.mzstatic.com/art/600x600bb.png" }, { trackId: 1000700000001, episodeUrl: "https://traffic.megaphone.fm/NEW.mp3", trackName: "Fri. 11/06 – A newer one" }] }), type: "application/json" },
      [url]: { body: page(name), type: HTML },
      [feed]: { body: `<rss><channel><title>Ride Home</title><language>en-us</language>${item("Fri. 11/06 – A newer one", "Fri, 06 Nov 2026 21:00:00 GMT", "https://traffic.megaphone.fm/NEW.mp3")}${item("Thu. 09/19 – Quiet rooms", "Thu, 19 Sep 2024 16:10:52 GMT", audio)}</channel></rss>`, type: "application/rss+xml" },
      [audio]: { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    serve(pages("Thu. 09/19 – Quiet rooms"));
    const got = await addSource(await tempLibrary(), url);
    expect(got.meta).toMatchObject({ title: "Thu. 09/19 – Quiet rooms", author: "Ride Home", published: "2024-09-19", url });
    expect(got.body).toContain("[01:00] Thanks for listening.");
    // Apple's title was edited since: the one episode the feed has for that day is it.
    serve(pages("Thu. 09/19 - Quiet Rooms (re-air)"));
    expect((await addSource(await tempLibrary(), url)).meta.title).toBe("Thu. 09/19 - Quiet Rooms (re-air)");
    // Not in the feed either: refused, with the next step.
    serve({ ...pages("An episode the feed dropped"), [url]: { body: page("An episode the feed dropped").replace("2024-09-19", "2019-01-02"), type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/Couldn’t find “An episode the feed dropped” in Ride Home’s feed/);
    // Apple answers a link it no longer knows with the show's page: never taken for an episode.
    serve({ ...pages("x"), [url]: { body: page("Ride Home").replace("PodcastEpisode", "CreativeWorkSeries"), type: HTML } });
    await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/Couldn’t find that episode’s audio on Apple Podcasts/);
  });

  test("an older Apple Podcasts episode whose title the show reused plays its own day's audio (F583)", async () => {
    // A daily show names two episodes alike: the one of the page's day is the episode, not the first in the feed.
    const url = "https://podcasts.apple.com/us/podcast/daily-practice/id123?i=456";
    const feed = "https://feeds.example.com/daily";
    serve({
      "https://itunes.apple.com/lookup?id=123&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", trackId: 123, collectionName: "Example", feedUrl: feed }] }), type: "application/json" },
      [url]: { body: `<html><head><script type="application/ld+json">{"@type":"PodcastEpisode","datePublished":"2024-01-01","name":"Daily practice"}</script></head></html>`, type: HTML },
      [feed]: { body: readFileSync(join(FIX, "audio", "same-title-feed.xml"), "utf8"), type: "application/rss+xml" },
    });
    expect((await episode(url)).audio).toBe("https://traffic.example.com/jan-1.mp3");
  });

  test("F2193: a Pocket Casts episode, whose page refuses Ore, comes from Pocket Casts' own list of the show's episodes", async () => {
    const page = "https://pocketcasts.com/podcast/science-talks/c3013770-4267-0139-3353-0acc26574db2/episode-70-mentorship/186ac9d7-2562-4293-aa38-d56360adbe98";
    const show = {
      podcast: {
        title: "Science Talks",
        author: "University of Arizona, BIO5 Institute",
        episodes: [
          { uuid: "0000aaaa-0000-0000-0000-000000000000", title: "Another", url: "https://audio.test/other.m4a" },
          { uuid: "186ac9d7-2562-4293-aa38-d56360adbe98", title: "Episode 70: Mentorship", url: "https://audio.test/ep70.m4a", published: "2025-12-16T01:09:51Z" },
        ],
      },
    };
    const fetcher = (async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      // The short link lands on the episode's page, which answers anything but a browser with 403.
      if (url === "https://pca.st/episode/186ac9d7-2562-4293-aa38-d56360adbe98" || url === page) return Object.defineProperty(new Response("Error 403 | Pocket Casts", { status: 403 }), "url", { value: page });
      if (url === "https://podcast-api.pocketcasts.com/podcast/full/c3013770-4267-0139-3353-0acc26574db2") return new Response(JSON.stringify(show), { headers: { "content-type": "application/json" } });
      // The show's public feed, found by its name, says what language it speaks.
      if (url === "https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=Science%20Talks") return new Response(JSON.stringify({ results: [{ collectionName: "Science Talks", feedUrl: "https://feeds.test/talks" }] }));
      if (url === "https://feeds.test/talks") return new Response("<rss><channel><language>es-mx</language><item></item></channel></rss>");
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    for (const link of ["https://pca.st/episode/186ac9d7-2562-4293-aa38-d56360adbe98", page]) {
      expect(await episode(link, fetcher)).toMatchObject({ audio: "https://audio.test/ep70.m4a", title: "Episode 70: Mentorship", show: "Science Talks", published: "2025-12-16T01:09:51Z", language: "es-MX" });
    }
    // Copied from the address bar or shared as a short link, the add box knows it as an episode.
    globalThis.fetch = fetcher;
    expect(await peekLink(page)).toEqual({ title: "Episode 70: Mentorship", author: "Science Talks", type: "article" });
    // The show's language is a nicety: Apple's answer unread, the episode still comes in.
    const broken = (async (u: string) => (String(u).startsWith("https://itunes.apple.com/") ? new Response("<html>") : fetcher(u))) as unknown as typeof fetch;
    expect(await episode(page, broken)).toMatchObject({ audio: "https://audio.test/ep70.m4a" });
    // No connection at all is said as that, not as audio missing from the page.
    const offline = (async () => Promise.reject(new TypeError("Unable to connect"))) as unknown as typeof fetch;
    await expect(episode("https://overcast.fm/+Offline", offline)).rejects.toThrow("Couldn’t reach overcast.fm. Check your connection and try again.");
    // A player's page that won't open says so, not that the audio is missing from a page never read.
    const refused = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    await expect(episode("https://overcast.fm/+Refused", refused)).rejects.toThrow("overcast.fm wouldn’t open that page for Ore (it answered 403). Add the episode’s Apple Podcasts link, or its audio file, instead.");
  });

  test("an older Apple Podcasts episode is found when its feed quotes the audio's address with single quotes (F584)", async () => {
    const url = "https://podcasts.apple.com/us/podcast/retrieval/id123?i=456";
    const feed = "https://feeds.example.com/show";
    serve({
      "https://itunes.apple.com/lookup?id=123&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", trackId: 123, collectionName: "Example", feedUrl: feed }] }), type: "application/json" },
      [url]: { body: `<html><head><script type="application/ld+json">{"@type":"PodcastEpisode","datePublished":"2024-01-01","name":"Retrieval"}</script></head></html>`, type: HTML },
      [feed]: { body: readFileSync(join(FIX, "audio", "single-quote-feed.xml"), "utf8"), type: "application/rss+xml" },
    });
    expect((await episode(url)).audio).toBe("https://traffic.example.com/episode.mp3?a=1&b=2");
  });

  test("an episode added with its transcript owed is in at once, then downloaded and heard with how far it is (F60)", async () => {
    // He shared an hour-long episode on the phone and saw nothing for ten minutes: the source is there at
    // once by its title, show and date, and the download and the hearing fill it, saying where they are.
    const audio = "https://traffic.megaphone.fm/HSW1.mp3";
    const fetched: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const u = String(input instanceof Request ? input.url : input);
      fetched.push(u);
      if (u.startsWith("https://itunes.apple.com/lookup")) return new Response(JSON.stringify({ results: [{ trackId: 1000560143046, episodeUrl: audio, trackName: "Master your sleep", collectionName: "Huberman Lab", releaseDate: "2021-01-11T08:00:00Z", artworkUrl600: "https://is1-ssl.mzstatic.com/art/600x600bb.png" }] }), { headers: { "content-type": "application/json" } });
      if (u.endsWith("600x600bb.png")) return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(96).fill(0)]), { headers: { "content-type": "image/png" } });
      if (u === audio) return new Response(new Uint8Array(3_000_000), { headers: { "content-type": "audio/mpeg", "content-length": "3000000" } });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    const url = "https://podcasts.apple.com/us/podcast/master-your-sleep/id1545953110?i=1000560143046";
    const lib = await tempLibrary();
    const device = process.env.ORE_DEVICE;
    process.env.ORE_DEVICE = "iphone";
    try {
      const item = await addSource(lib, url, { owe: true });
      expect(item.meta).toMatchObject({ title: "Master your sleep", author: "Huberman Lab", published: "2021-01-11T08:00:00Z", url, owed: ["transcript"] });
      expect(item.body.trim()).toBe("");
      expect(fetched).not.toContain(audio); // nothing downloaded yet
      expect(existsSync(join(item.dir, "thumbnail.png"))).toBe(true); // the show's artwork
      const note = join(lib.root, "inbox", `${item.meta.id}.owed.json`);
      expect(JSON.parse(readFileSync(note, "utf8"))).toMatchObject({ device: "iphone", self: true });
      // It plays at once from the episode's own address, before a word is heard.
      expect(audioOf(item, lib)).toEqual({ file: audio, words: [] });
      // Another device leaves it to the one that added it for five minutes, then takes it.
      process.env.ORE_DEVICE = "mac";
      expect(await fillOwed(lib)).toEqual([]);
      expect(fetched).not.toContain(audio);
      process.env.ORE_DEVICE = "iphone";
      const seen: string[] = [];
      const turns: number[] = [];
      const filled = await fillOwed(lib, { onProgress: (id, done, label) => seen.push(`${id === item.meta.id ? "it" : id} ${label ?? done}`), turn: (f) => (turns.push(seen.length), f()) });
      expect(filled.map((i) => i.meta.id)).toEqual([item.meta.id]);
      expect(seen[0]).toBe("it Downloading"); // before the first byte, so the wait is named at once
      expect(seen[1]).toMatch(/^it Downloading \d of 3 MB$/);
      const got = seen.indexOf("it Downloading 3 of 3 MB");
      expect(got).toBeGreaterThan(-1);
      expect(seen.indexOf("it 0.5")).toBeGreaterThan(got); // the hearing's own progress, after the download's
      expect(turns).toEqual([seen.length]); // the writing took its turn once, after all the reading
      const now = findItem(lib, item.meta.id);
      expect(now.meta.owed).toBeUndefined();
      expect(now.body).toContain("[01:00] Thanks for listening.");
      expect(readFileSync(join(now.dir, "source.mp3")).length).toBe(3_000_000);
      expect(existsSync(note)).toBe(false);
      expect(audioOf(now, lib)).toMatchObject({ file: join(now.dir, "source.mp3") }); // then from the kept file
    } finally {
      if (device === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = device;
    }
  });

  test("another player's episode page: the audio it links", async () => {
    const url = "https://overcast.fm/+AbC123";
    serve({
      // `content` before `property` on one tag: both orders are common.
      [url]: { body: `<html><head><meta property="og:title" content="Episode 12: Memory"><meta content="Learning Show" property="og:site_name"></head><body><audio><source src="/audio/ep12.mp3?t=1&amp;x=2"></audio></body></html>`, type: HTML },
      "https://overcast.fm/audio/ep12.mp3?t=1&x=2": { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta.title).toBe("Episode 12: Memory");
    expect(item.meta.author).toBe("Learning Show");
  });

  test("a podcast player's episode keeps its published date (F122)", async () => {
    const url = "https://overcast.fm/+Sundial";
    const html = readFileSync(join(FIX, "audio/player-date.html"), "utf8");
    const pages = (page: string) => ({
      [url]: { body: page, type: HTML },
      "https://audio.test/sundial.wav": { body: readFileSync(join(FIX, "audio/sundial.wav")), type: "audio/wav" },
    });
    serve(pages(html));
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "Episode 12: Restoring a sundial", author: "Workshop Radio", published: "2026-10-21T09:30:00-07:00", url });
    expect(item.body).toBe("[00:00] Welcome back to the show. Today we talk about spaced repetition.\n\n[01:00] Thanks for listening.\n");
    expect(readFileSync(join(item.dir, "source.wav")).length).toBe(4096);
    expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(VTT);
    // Invalid metadata is omitted, never saved as a date or replaced with today's date.
    serve(pages(html.replace("2026-10-21T09:30:00-07:00", "whenever")));
    expect((await addSource(await tempLibrary(), url)).meta.published).toBeUndefined();
    serve(pages(html.replace(/<meta[^>]*article:published_time[^>]*>/, "")));
    expect((await addSource(await tempLibrary(), url)).meta.published).toBeUndefined();
  });

  test("a player's page whose audio has its type mid-path still plays it", async () => {
    const url = "https://pca.st/episode/abc";
    serve({
      [url]: { body: `<html><head><meta property="og:title" content="Episode 13"></head><body><audio src="https://cdn.pca.test/ep13.mp3/stream"></audio></body></html>`, type: HTML },
      "https://cdn.pca.test/ep13.mp3/stream": { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    expect((await addSource(await tempLibrary(), url)).meta.title).toBe("Episode 13");
  });

  // D122, D167, D215: a publisher's own episode page (Scientific American's, words rewritten) plays
  // its episode in a Megaphone player. It comes in as the Apple link does (the audio kept to play, the
  // heard transcript as the text), the page kept beside it as page.html; one click adds the page's own
  // text below the transcript, and Undo takes it out again.
  const EPISODE = "https://www.scientificamerican.com/podcast/episode/how-the-tiny-soybean-took-over-the-american-diet/";
  const episodePage = readFileSync(join(FIX, "audio", "episode-page.html"), "utf8");
  const MEGAPHONE = "https://traffic.megaphone.fm/SAM9228418236.mp3";
  const heard = "[00:00] Welcome back to the show. Today we talk about spaced repetition.\n\n[01:00] Thanks for listening.\n";
  const asEpisode = (item: Awaited<ReturnType<typeof addSource>>) => {
    expect(item.meta).toMatchObject({ type: "article", title: "Soybeans: The crop that quietly took over America", author: "Rachel Feltman, Alli Rodgers, Sushmita Pathak, Alex Sugiura", published: "2026-11-04T06:00:00-05:00", url: EPISODE });
    expect(item.body).toBe(heard);
    expect(readFileSync(join(item.dir, "source.mp3")).length).toBe(4096);
    expect(readFileSync(join(item.dir, "page.html"), "utf8")).toBe(episodePage);
    expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.mp3") });
    expect(hasPageText(item)).toBe(true);
  };
  test("a publisher's episode page: its player's audio kept and heard, the page kept beside it", async () => {
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    asEpisode(await addSource(await tempLibrary(), EPISODE));
  });

  // F754: the episode has a root-level slug and links to both audio and video.
  test("a podcast host's episode with audio and video downloads keeps its audio and timed transcript", async () => {
    const url = "https://podcasts.ox.ac.uk/probability-puzzle";
    const audio = "https://media.podcasts.ox.ac.uk/conted/2014-MT-emergent-multiverse/2014-11-22_wallace_probability_puzzle.mp3";
    const html = readFileSync(join(FIX, "audio", "oxford-episode-page.html"), "utf8");
    const recording = readFileSync(join(FIX, "audio", "chaptered.mp3"));
    serve({ [url]: { body: html, type: HTML }, [audio]: { body: recording, type: "audio/mpeg" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "The Probability Puzzle", url });
    expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.mp3") });
    expect(item.body).toContain("[00:00] Welcome back to the show.");
    expect(item.body.trimEnd()).toEndWith("[01:00] Thanks for listening.");
    expect(readFileSync(join(item.dir, "source.mp3"))).toEqual(recording);
    expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(VTT);
    expect(readFileSync(join(item.dir, "page.html"), "utf8")).toBe(html);
    expect(hasPageText(item)).toBe(true);
  });

  // Real-use round 6: the episode's player holds its recording in `data-url`, beside one audio download and no video.
  test("a podcast host's episode whose player names its recording (data-url), with no video beside it, keeps its audio and timed transcript", async () => {
    const url = "https://podcasts.ox.ac.uk/learning-part-1-sleep-success";
    const audio = "https://media.podcasts.ox.ac.uk/mpls/sparks/oxfordsparks-ep11-p1-teensleep.mp3";
    const html = readFileSync(join(FIX, "audio", "oxford-audio-only-page.html"), "utf8");
    const recording = readFileSync(join(FIX, "audio", "chaptered.mp3"));
    serve({ [url]: { body: html, type: HTML }, [audio]: { body: recording, type: "audio/mpeg" } });
    const item = await addSource(await tempLibrary(), url);
    expect(item.meta).toMatchObject({ title: "'Learning' part 1 - Sleep for success", url });
    expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.mp3") });
    expect(item.body).toContain("[00:00] Welcome back to the show.");
    expect(item.body.trimEnd()).toEndWith("[01:00] Thanks for listening.");
    expect(readFileSync(join(item.dir, "source.mp3"))).toEqual(recording);
    expect(hasPageText(item)).toBe(true);
    // A card for another episode can carry a data-url too: only a player's own counts (code review).
    expect(pageAudio('<html><head><title>Latest</title></head><body><a class="card" data-url="https://media.podcasts.ox.ac.uk/x/other.mp3">Play</a></body></html>', "https://podcasts.ox.ac.uk/some-series")).toBeUndefined();
  });

  // F987: the page has no date in its own markup, but links the show's feed, whose item for this recording has one.
  test("an episode page with no date of its own takes the day from the feed it links, by its recording (F987)", async () => {
    const url = "https://podcasts.ox.ac.uk/probability-puzzle";
    const audio = "https://media.podcasts.ox.ac.uk/conted/2014-MT-emergent-multiverse/2014-11-22_wallace_probability_puzzle.mp3";
    const feed = "https://podcasts.ox.ac.uk/feeds/b5c61a2f-a175-4574-bc2f-8331b3d5c61c/audio.xml";
    const item = (a: string, day: string, who = "") => `<item><title>A talk</title><enclosure url="${a}" type="audio/mpeg" length="1"/>${who}<pubDate>${day}</pubDate></item>`;
    const xml = `<?xml version="1.0"?><rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" version="2.0"><channel><title>The Emergent Multiverse</title><itunes:author>Oxford University</itunes:author>${item(audio.replace("probability_puzzle", "arrow_time"), "Wed, 07 Jan 2015 14:54:22 GMT", "<itunes:author>Someone Else</itunes:author>")}${item(audio, "Wed, 07 Jan 2015 14:22:23 GMT")}</channel></rss>`;
    const html = readFileSync(join(FIX, "audio", "oxford-episode-page.html"), "utf8");
    const pages = { [url]: { body: html, type: HTML }, [audio]: { body: readFileSync(join(FIX, "audio", "chaptered.mp3")), type: "audio/mpeg" } };
    serve({ ...pages, [feed]: { body: xml, type: "application/rss+xml" } });
    const got = await addSource(await tempLibrary(), url);
    expect(got.meta.published).toBe("2015-01-07");
    // The show's publisher is not the speaker, and another episode's author is not this one's.
    expect(got.meta.author).toBeUndefined();
    // A feed that won't come leaves the episode as it was.
    serve(pages);
    expect((await addSource(await tempLibrary(), url)).meta).toMatchObject({ title: "The Probability Puzzle", url });
  });

  test("episode pages under a compound podcast path keep their own titles, audio and transcripts (F904)", async () => {
    const lib = await tempLibrary();
    const host = "https://www.spanishpodcast.org";
    const recording = Buffer.alloc(4096);
    for (const [id, file, title] of [
      [216, "216paella.mp3", "La paella es deliciosa o está deliciosa"],
      [215, "215soyfeliz.mp3", "Soy feliz y estoy feliz"],
    ] as const) {
      const url = `${host}/podcasts_con_transcripcion/${id}t.html`;
      const audio = `${host}/archivos/episodios/EP${id}/${file}`;
      const html = readFileSync(join(FIX, "audio", `spanishpodcast-${id}.html`), "utf8");
      serve({ [url]: { body: html, type: HTML }, [audio]: { body: recording, type: "audio/mpeg" } });
      const item = await addSource(lib, url);
      expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.mp3") });
      expect(item.meta).toMatchObject({ title, url });
      expect(item.body).toBe(heard);
      expect(readFileSync(join(item.dir, "source.mp3"))).toEqual(recording);
      expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(VTT);
      expect(readFileSync(join(item.dir, "page.html"), "utf8")).toBe(html);
      expect(hasPageText(item)).toBe(true);
    }
  });

  test("an episode takes its nearest heading before the player", () => {
    const html = readFileSync(join(FIX, "audio", "spanishpodcast-216.html"), "utf8")
      .replace('<h2 class="title">', '<h2>Latest episodes</h2><h2 class="title">')
      .replace("</audio>", "</audio><h2>Transcript</h2>");
    const url = "https://www.spanishpodcast.org/podcasts_con_transcripcion/216t.html";
    expect(episodeHeading(html, url, "Español Podcast / Spanishpodcast |")).toBe("La paella es deliciosa o está deliciosa");
    const flat = `<html><body><h1><a href="/">Spanish Podcast</a></h1><h2>A good night's sleep</h2><audio></audio><h2>Show notes</h2></body></html>`;
    expect(episodeHeading(flat, url, "Spanish Podcast")).toBe("A good night's sleep");
  });

  test("an episode page added from the browser tab comes in as its episode too", async () => {
    serve({ [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    asEpisode(await addTab(await tempLibrary(), { tab: { browser: "Safari", url: EPISODE, title: "x", html: episodePage } }));
  });

  test("an episode's page text is added below its transcript in one step, highlights kept, and undone", async () => {
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    const lib = await tempLibrary();
    const item = await addSource(lib, EPISODE);
    const spoken = addHighlight(item, { exact: "Today we talk about spaced repetition", intent: "keep" });
    const added = await addPageText(lib, item.meta.id);
    let now = findItem(lib, item.meta.id);
    expect(now.body.startsWith(`${heard}\n## From the page\n\n**Rachel Feltman:** For *Scientific American*`)).toBe(true);
    expect(now.body.trimEnd().endsWith("this is Rachel Feltman. Fact you plan sense!")).toBe(true);
    expect(hasPageText(now)).toBe(false);
    await expect(addPageText(lib, item.meta.id)).rejects.toThrow(/already/);
    // The transcript's highlight stays where it was; one in the page's text goes with it on Undo, and comes back on Redo.
    expect(readAnnotations(now).find((a) => a.id === spoken.id)).toMatchObject({ start: spoken.start, end: spoken.end });
    const inPage = addHighlight(now, { exact: "For *Scientific American*", intent: "keep" });
    await undoPageText(lib, item.meta.id, added.id);
    now = findItem(lib, item.meta.id);
    expect(now.body).toBe(heard);
    expect(hasPageText(now)).toBe(true);
    expect(readAnnotations(now).map((a) => a.id)).toEqual([spoken.id]);
    await redoPageText(lib, item.meta.id, added.id);
    now = findItem(lib, item.meta.id);
    expect(hasPageText(now)).toBe(false);
    expect(readAnnotations(now).map((a) => a.id).sort()).toEqual([spoken.id, inPage.id].sort());
    // A source with no page kept has nothing to add.
    const lecture = await addSource(lib, mp3());
    expect(hasPageText(lecture)).toBe(false);
    await expect(addPageText(lib, lecture.meta.id)).rejects.toThrow(/no page/);
  });

  test("an episode's page text: two clicks at once add it once, and cutting its heading doesn't offer it again", async () => {
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    const lib = await tempLibrary();
    const { meta } = await addSource(lib, EPISODE);
    const both = await Promise.allSettled([addPageText(lib, meta.id), addPageText(lib, meta.id)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    let now = findItem(lib, meta.id);
    expect(now.body.split("## From the page").length).toBe(2);
    // Cutting only its heading leaves the text in: nothing to offer again.
    const at = now.body.indexOf("## From the page");
    await cutText(lib, meta.id, at, at + 3);
    now = findItem(lib, meta.id);
    expect(now.body).not.toContain("## From the page");
    expect(hasPageText(now)).toBe(false);
    await expect(addPageText(lib, meta.id)).rejects.toThrow(/already/);
  });

  test("Undo of an episode's page text works after a cut above it", async () => {
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    const lib = await tempLibrary();
    const { meta } = await addSource(lib, EPISODE);
    const added = await addPageText(lib, meta.id);
    await cutText(lib, meta.id, 0, 5); // "[00:00] Welcome back…", the transcript's first paragraph
    await undoPageText(lib, meta.id, added.id);
    let now = findItem(lib, meta.id);
    expect(now.body).toBe("[01:00] Thanks for listening.\n");
    expect(hasPageText(now)).toBe(true);
    await redoPageText(lib, meta.id, added.id);
    now = findItem(lib, meta.id);
    expect(now.body.startsWith("[01:00] Thanks for listening.\n\n## From the page\n")).toBe(true);
  });

  test("Reimport keeps a source's shape: an article stays the article, an episode keeps the page text he added", async () => {
    const lib = await tempLibrary();
    // Saved as an article (before D215, or its audio wouldn't come then): Reimport reads it as the article again.
    serve({ [EPISODE]: { body: episodePage, type: HTML } });
    const article = await addSource(lib, EPISODE);
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    expect((await reimportSource(lib, article.meta.id)).changed).toBe(false);
    expect(existsSync(join(article.dir, "source.mp3"))).toBe(false);
    expect(findItem(lib, article.meta.id).body).toBe(article.body);
    // An episode with its page text: heard again, the page text after it, its highlight kept.
    const lib2 = await tempLibrary();
    const ep = await addSource(lib2, EPISODE);
    await addPageText(lib2, ep.meta.id);
    const inPage = addHighlight(findItem(lib2, ep.meta.id), { exact: "For *Scientific American*", intent: "keep" });
    const vtt2 = join(mkdtempSync(join(tmpdir(), "ore-vtt-")), "out.vtt");
    writeFileSync(vtt2, VTT.replace("Welcome back to the show.", "Welcome back."));
    process.env.ORE_TRANSCRIBE = stand(`cat '${vtt2}'`);
    try {
      const r = await reimportSource(lib2, ep.meta.id);
      expect(r.changed).toBe(true);
      expect(r.removed).toEqual([]);
      const now = findItem(lib2, ep.meta.id);
      expect(now.body.startsWith("[00:00] Welcome back. Today we talk about spaced repetition.\n\n[01:00] Thanks for listening.\n\n## From the page\n\n**Rachel Feltman:**")).toBe(true);
      expect(readAnnotations(now).find((a) => a.id === inPage.id)?.exact).toBe("For *Scientific American*");
      expect(hasPageText(now)).toBe(false);
      // Its Undo still takes the page text out.
      await undoPageText(lib2, ep.meta.id, now.meta.page_added!);
      expect(findItem(lib2, ep.meta.id).body).toBe("[00:00] Welcome back. Today we talk about spaced repetition.\n\n[01:00] Thanks for listening.\n");
    } finally {
      process.env.ORE_TRANSCRIBE = stand(`cat '${vttFile}'`);
    }
  });

  test("an episode page whose audio won't come still comes in as the article", async () => {
    serve({ [EPISODE]: { body: episodePage, type: HTML } }); // the audio 404s
    const item = await addSource(await tempLibrary(), EPISODE);
    expect(item.body.startsWith("**Rachel Feltman:**")).toBe(true);
    expect(existsSync(join(item.dir, "source.html"))).toBe(true);
    expect(audioOf(item)).toBeNull();
    // A machine that can't hear speech at all doesn't download the audio for nothing.
    const fetched: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const u = String(input instanceof Request ? input.url : input);
      fetched.push(u);
      return u === EPISODE ? new Response(episodePage, { headers: { "content-type": HTML } }) : new Response(new Uint8Array(4096), { headers: { "content-type": "audio/mpeg" } });
    }) as unknown as typeof fetch;
    process.env.ORE_TRANSCRIBE = "";
    try {
      expect(audioOf(await addSource(await tempLibrary(), EPISODE))).toBeNull();
      expect(fetched.filter((u) => u.includes("megaphone"))).toEqual([]);
    } finally {
      process.env.ORE_TRANSCRIBE = stand(`cat '${vttFile}'`);
    }
    // Nor when the Mac can't hear it (an older macOS).
    process.env.ORE_TRANSCRIBE = stand("exit 3");
    serve({ [EPISODE]: { body: episodePage, type: HTML }, [MEGAPHONE]: { body: new Uint8Array(4096), type: "audio/mpeg" } });
    try {
      expect(audioOf(await addSource(await tempLibrary(), EPISODE))).toBeNull();
    } finally {
      process.env.ORE_TRANSCRIBE = stand(`cat '${vttFile}'`);
    }
  });

  // The rule (pageAudio): a page is an episode when its page-level JSON-LD is a PodcastEpisode (or
  // og:type says episode) with audio, or it plays exactly one audio at an address naming one episode.
  const prose = "<p>" + "Forecasters expect a wetter season along the coast, and towns are planning for it. ".repeat(12) + "</p>";
  const page = (head: string, body = "") => `<html><head><title>Storm season</title>${head}</head><body><article><h1>Storm season</h1>${prose}${body}${prose}</article></body></html>`;
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...o })}</script>`;
  test("a page that names its episode's audio is the episode; a news story with a clip stays the article", async () => {
    const fetched: string[] = [];
    const pages: Record<string, string> = {
      // Episodes.
      "https://radio.test/shows/17": page(ld({ "@type": "PodcastEpisode", name: "Episode 17", associatedMedia: { "@type": "MediaObject", contentUrl: "https://cdn.radio.test/17.m4a" } })),
      "https://show.test/sleep": page(`<meta property="og:type" content="music.podcast_episode"><meta property="og:audio" content="https://cdn.show.test/sleep.mp3">`),
      // Two formats of one player, and the same file under another tracking query: one audio.
      "https://show.test/episodes/18": page("", `<audio controls><source src="https://cdn.show.test/18.m4a"><source src="https://cdn.show.test/18.mp3"></audio><p><a href="#">Play</a></p><audio src="https://cdn.show.test/18.m4a?src=share"></audio>`),
      // Articles: a bare og:audio, an AudioObject beside the Article in its @graph (a read-aloud), a
      // clip at an ordinary address, a show's index with one featured player, a Megaphone playlist,
      // and a video podcast's episode.
      "https://news.test/2026/11/read-aloud": page(`<meta property="og:type" content="article"><meta property="og:audio" content="https://news.test/read-aloud.mp3">`),
      "https://news.test/2026/11/graph": page(ld({ "@graph": [{ "@type": "NewsArticle", headline: "Storm season" }, { "@type": "AudioObject", contentUrl: "https://news.test/graph.mp3" }] })),
      "https://news.test/2026/11/storm-season": page(ld({ "@type": "NewsArticle", audio: { "@type": "AudioObject", contentUrl: "https://news.test/nested.mp3" } }), `<audio controls src="/clips/mayor.mp3"></audio>`),
      "https://news.test/storm-download": page("", `<a href="/clips/mayor.mp3">Download the clip</a>`),
      "https://show.test/podcasts/": page("", `<audio src="https://cdn.show.test/latest.mp3"></audio>`),
      "https://podcasts.show.test/": page("", `<a href="/latest.mp3">Download the latest episode</a>`),
      "https://podcast.show.test/series/workshop": page("", `<a href="/first.mp3">First episode</a><a href="/second.mp3">Second episode</a>`),
      "https://show.test/podcast/playlist": page("", `<iframe src="https://player.megaphone.fm/playlist/ABC1234567"></iframe>`),
      "https://show.test/episodes/video-19": page(ld({ "@type": "PodcastEpisode", associatedMedia: { "@type": "MediaObject", contentUrl: "https://cdn.show.test/19.mp4" } })),
    };
    globalThis.fetch = (async (input: string | URL | Request) => {
      const u = String(input instanceof Request ? input.url : input);
      fetched.push(u);
      if (pages[u]) return new Response(pages[u], { headers: { "content-type": HTML } });
      if (/\.(mp3|m4a|mp4)(?:\?|$)/.test(u)) return new Response(new Uint8Array(4096), { headers: { "content-type": u.includes(".mp3") ? "audio/mpeg" : "audio/mp4" } });
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    const lib = await tempLibrary();
    for (const u of ["https://radio.test/shows/17", "https://show.test/sleep", "https://show.test/episodes/18"]) {
      const item = await addSource(lib, u);
      expect([u, audioOf(item)?.words[0], existsSync(join(item.dir, "page.html"))]).toEqual([u, [0, "Welcome"], true]);
    }
    expect(fetched.filter((u) => u.startsWith("https://cdn.show.test/18"))).toEqual(["https://cdn.show.test/18.m4a"]);
    for (const u of Object.keys(pages).slice(3)) {
      const item = await addSource(lib, u);
      expect([u, audioOf(item), existsSync(join(item.dir, "source.html"))]).toEqual([u, null, true]);
    }
    expect(fetched.filter((u) => /\.(mp3|m4a|mp4)(?:\?|$)/.test(u) && !/cdn\.(radio|show)\.test\/(17|sleep|18)/.test(u))).toEqual([]);
  });

  test("a podcast industry news story with one embedded clip stays an article", async () => {
    const url = "https://news.test/podcast-industry/ad-revenue-falls";
    const html = web("podcast-industry.html");
    serve({
      [url]: { body: html, type: HTML },
      "https://news.test/clips/interview.mp3": { body: Buffer.alloc(4096), type: "audio/mpeg" },
    });
    const item = await addSource(await tempLibrary(), url);
    expect(audioOf(item)).toBeNull();
    expect(item.meta).toMatchObject({ title: "Ad revenue falls", author: "Mara Reed", published: "2026-11-20", url });
    expect(item.body).toContain("Independent producers reported a drop");
    expect(item.body).toContain("## What changed this quarter");
    expect(item.body).toContain("/clips/interview.mp3");
    expect(item.body).toContain("`revenue / slots`");
    expect(item.body).toContain("Producers expect bookings to recover in January.");
    expect(readFileSync(join(item.dir, "source.html"), "utf8")).toBe(html);
  });

  test("a page whose share card is a player for one sound file is that episode (Buzzsprout, Transistor: F2190)", () => {
    const card = (type: string, stream: string) => `<meta name="twitter:card" content="player"><meta name="twitter:player" content="https://host.test/e/1"><meta content="${stream}" name="twitter:player:stream"><meta name="twitter:player:stream:content_type" content="${type}">`;
    expect(pageAudio(page(card("audio/mpeg", "https://media.host.test/2113/55e6.mp3")), "https://share.host.test/s/2113")).toBe("https://media.host.test/2113/55e6.mp3");
    // Behind redirectors that count plays, the file is still the episode's.
    expect(pageAudio(page(card("audio/mp3", "https://op3.dev/e/https://dts.podtrac.com/redirect.mp3/www.host.test/231452/episodes/20255644-a-title.mp3")), "https://www.host.test/231452/episodes/20255644")).toBe("https://op3.dev/e/https://dts.podtrac.com/redirect.mp3/www.host.test/231452/episodes/20255644-a-title.mp3");
    // A video's player card, or a stream that says no type, is not an episode's recording.
    expect(pageAudio(page(card("video/mp4", "https://media.host.test/talk.mp4")), "https://share.host.test/s/2113")).toBeUndefined();
    expect(pageAudio(page(`<meta name="twitter:player:stream" content="https://media.host.test/a.mp3">`), "https://news.test/story")).toBeUndefined();
  });

  test("a compound episode path needs a named episode and one audio player", () => {
    const url = "https://show.test/episodes-with-transcripts/good-sleep";
    const audio = `<audio src="/sleep.mp3"></audio>`;
    const named = ld({ "@type": "PodcastEpisode", name: "A good night's sleep" });
    const titled = `<title>Episode 12: A good night's sleep</title>`;
    const file = "https://show.test/sleep.mp3";
    expect(pageAudio(page(named, audio), url)).toBe(file);
    expect(pageAudio(`<html><head>${titled}</head><body>${audio}</body></html>`, url)).toBe(file);
    expect(pageAudio(page(named, `${audio}<video src="/sleep.mp4"></video>`), url)).toBeUndefined();
    expect(pageAudio(page(named, audio), "https://show.test/episodes-with-transcripts/")).toBeUndefined();
    expect(pageAudio(page(named, audio), "https://show.test/latest-podcasts/good-sleep")).toBeUndefined();
  });

  test("a download link is an episode's recording only beside its video twin: a series page's lone MP3 link, or a story's clip under /podcasts/, stays the page", () => {
    const twin = `<a href="https://media.pod.test/talk.mp4">Video</a><a href="https://media.pod.test/talk.mp3">Audio</a>`;
    expect(pageAudio(twin, "https://podcasts.pod.test/talk")).toBe("https://media.pod.test/talk.mp3");
    const lone = `<p>Lectures.</p><a href="https://media.pod.test/latest.mp3">Download latest (MP3)</a>`;
    expect(pageAudio(lone, "https://podcasts.pod.test/series/lectures")).toBeUndefined();
    expect(pageAudio(lone, "https://news.test/podcasts/a-story")).toBeUndefined();
  });

  test("one episode under two addresses is one audio; a show's og:type is not an episode's; player pages hear any audio type and a Megaphone player", async () => {
    // A redirector (Podtrac) in front of the Megaphone file the player plays; og:audio beside a player of two formats.
    expect(pageAudio(`<audio src="https://dts.podtrac.com/redirect.mp3/traffic.megaphone.fm/ABC1234567.mp3"></audio><iframe src="https://playlist.megaphone.fm/?e=ABC1234567"></iframe>`, "https://show.test/podcast/episode/21")).toBe("https://dts.podtrac.com/redirect.mp3/traffic.megaphone.fm/ABC1234567.mp3");
    expect(pageAudio(`<meta property="og:audio" content="https://cdn.show.test/20.mp3"><audio><source src="https://cdn.show.test/20.m4a"><source src="https://cdn.show.test/20.mp3"></audio>`, "https://show.test/episodes/20")).toBe("https://cdn.show.test/20.mp3");
    // A show's page names its latest episode's audio: only an episode's type counts, else the address rule.
    const latest = `<meta property="og:audio" content="https://cdn.show.test/latest.mp3">`;
    expect(pageAudio(`<meta property="og:type" content="music.podcast">${latest}`, "https://show.test/")).toBeUndefined();
    expect(pageAudio(`<meta property="og:type" content="podcast">${latest}`, "https://show.test/")).toBeUndefined();
    expect(pageAudio(`<meta property="og:type" content="podcast:episode">${latest}`, "https://show.test/")).toBe("https://cdn.show.test/latest.mp3");
    // A player's own page: any audio the Mac hears, a Megaphone player, a file whose type is mid-path.
    expect(pageAudio(`<audio src="/ep.aac"></audio>`, "https://overcast.fm/+x", true)).toBe("https://overcast.fm/ep.aac");
    expect(pageAudio(`<iframe src="https://player.megaphone.fm/SAM9228418236"></iframe>`, "https://overcast.fm/+x", true)).toBe("https://traffic.megaphone.fm/SAM9228418236.mp3");
    expect(pageAudio(`<audio src="https://cdn.pca.test/ep13.mp3/stream"></audio>`, "https://pca.st/episode/abc", true)).toBe("https://cdn.pca.test/ep13.mp3/stream");
  });

  // D122: a Spotify link is heard from the same episode in the show's public feed.
  const SPOTIFY = "https://open.spotify.com/episode/3TxjF2mZy9S9I9GL5eZ8sq";
  const spotifyPage = readFileSync(join(FIX, "audio", "spotify-episode.html"), "utf8");
  const search = "https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=Huberman%20Lab";
  const shows = JSON.stringify({ results: [{ collectionName: "Huberman Lab Clips", feedUrl: "https://feeds.test/clips" }, { collectionName: "Huberman Lab", feedUrl: "https://feeds.megaphone.fm/hubermanlab" }] });
  const rss = (items: string) => `<?xml version="1.0"?><rss><channel><title>Huberman Lab</title>${items}</channel></rss>`;

  test("a Spotify episode: the same episode's audio from the show's public feed", async () => {
    serve({
      [SPOTIFY]: { body: spotifyPage, type: HTML },
      [search]: { body: shows, type: "application/json" },
      "https://feeds.megaphone.fm/hubermanlab": { body: rss(`<item><title>Another episode</title><enclosure url="https://traffic.megaphone.fm/OTHER.mp3"/></item><item><title><![CDATA[Sleep Toolkit: Tools for Optimizing Sleep & Sleep-Wake Timing]]></title><pubDate>Mon, 08 Aug 2022 08:00:00 -0000</pubDate><enclosure url="https://traffic.megaphone.fm/HSW9.mp3?updated=1&amp;x=2" type="audio/mpeg"/></item>`), type: "application/rss+xml" },
      "https://traffic.megaphone.fm/HSW9.mp3?updated=1&x=2": { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    const item = await addSource(await tempLibrary(), SPOTIFY);
    expect(item.meta).toMatchObject({ title: "Sleep Toolkit: Tools for Optimizing Sleep & Sleep-Wake Timing", author: "Huberman Lab", published: "2022-08-08T08:00:00Z", url: SPOTIFY });
    expect(item.body).toContain("[01:00] Thanks for listening.");
  });

  test("a Spotify episode whose title changed is found by its day; a Spotify-only show says so", async () => {
    serve({
      [SPOTIFY]: { body: spotifyPage, type: HTML },
      [search]: { body: shows, type: "application/json" },
      "https://feeds.megaphone.fm/hubermanlab": { body: rss(`<item><title>Sleep Toolkit (re-release)</title><pubDate>Mon, 08 Aug 2022 08:00:00 GMT</pubDate><enclosure url="https://traffic.megaphone.fm/HSW9.mp3"/></item>`), type: "application/rss+xml" },
      "https://traffic.megaphone.fm/HSW9.mp3": { body: new Uint8Array(4096), type: "audio/mpeg" },
    });
    expect((await addSource(await tempLibrary(), SPOTIFY)).meta.author).toBe("Huberman Lab");
    serve({ [SPOTIFY]: { body: spotifyPage, type: HTML }, [search]: { body: JSON.stringify({ results: [] }), type: "application/json" } });
    await expect(addSource(await tempLibrary(), SPOTIFY)).rejects.toThrow(/“Huberman Lab” has no public feed.*only on Spotify/);
  });

  test("an older macOS and silence each say what to do", async () => {
    process.env.ORE_TRANSCRIBE = stand("echo 'Transcription needs macOS 26 or later.' >&2; exit 3");
    await expect(transcribe(new Uint8Array(10), "mp3")).rejects.toThrow(/needs macOS 26 or later.*paste it here/);
    process.env.ORE_TRANSCRIBE = stand("printf 'WEBVTT\\n\\n'");
    await expect(transcribe(new Uint8Array(10), "mp3")).rejects.toThrow(/Heard no speech/);
    process.env.ORE_TRANSCRIBE = stand(`cat '${vttFile}'`);
  });
});

// D122: a video with no captions, or a video file, is heard from its sound on the Mac. Stand-ins:
// yt-dlp prints the saved info (or "downloads" a sound file), the transcriber prints VTT and the
// arguments it was given, so the test sees the file and the language it was asked for.
describe("import coverage: videos heard from their sound", () => {
  const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:30.000\nTesting yourself beats rereading.\n\n00:01:00.000 --> 00:01:05.000\nTeachers can quiz every week.\n\n";
  const realPath = process.env.PATH;
  const was = process.env.ORE_TRANSCRIBE;
  let dir = "";
  const script = (name: string, body: string) => {
    const f = join(dir, name);
    writeFileSync(f, `#!/bin/sh\n${body}\n`);
    chmodSync(f, 0o755);
    return f;
  };
  const vttFile = () => {
    const f = join(dir, "out.vtt");
    writeFileSync(f, VTT);
    return f;
  };
  // yt-dlp: `-J` prints the info; a download writes `sound.m4a` where `-o` says (and notes it did).
  const ytdlp = (info: string) =>
    script("yt-dlp", `case " $* " in *" -J "*) cat '${info}';; *) while [ "$1" != "-o" ]; do shift; done; out=$(echo "$2" | sed 's/%(ext)s/m4a/'); echo sound > "$out"; touch '${dir}/downloaded';; esac`);
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "ore-listen-"));
    process.env.PATH = `${dir}:${realPath}`;
    process.env.ORE_TRANSCRIBE = script("transcribe", `echo "$@" > '${dir}/args'; echo "progress 1" >&2; cat '${vttFile()}'`);
  });
  afterAll(() => {
    process.env.PATH = realPath;
    if (was === undefined) delete process.env.ORE_TRANSCRIBE;
    else process.env.ORE_TRANSCRIBE = was;
  });

  test("a YouTube video with no captions is heard: chapters, title and description kept (F109)", async () => {
    serve({});
    ytdlp(join(FIX, "video", "no-captions.info.json"));
    const seen: string[] = [];
    const item = await addSource(await tempLibrary(), "https://www.youtube.com/watch?v=Nc4pT10nSaA", { onProgress: (_d, label) => label && seen.push(label) });
    expect(item.meta).toMatchObject({ type: "youtube", title: "Lecture 3: Retrieval practice", author: "Cognitive Science Lab", published: "2024-02-12" });
    expect(item.body).toBe("### Why testing works\n\n[00:00] Testing yourself beats rereading.\n\n### In the classroom\n\n[01:00] Teachers can quiz every week.\n\n## From the description\n\nSlides: https://example.edu/lecture3.pdf\n");
    expect(readFileSync(join(item.dir, "source.vtt"), "utf8")).toBe(VTT);
    expect(readFileSync(join(dir, "args"), "utf8")).toMatch(/sound\.m4a en\n$/);
    expect(seen[0]).toMatch(/No captions, so listening/);
  });

  test("a Bilibili video is heard in Chinese when its title is, since Bilibili names no language (F2192)", async () => {
    const info = join(dir, "bili.json");
    serve({});
    for (const [title, heard] of [["记忆是怎么形成的", "zh-CN"], ["How memory works", ""]]) {
      writeFileSync(info, JSON.stringify({ title, webpage_url: "https://www.bilibili.com/video/BV1bx411M7Zx", subtitles: { danmaku: [{ ext: "xml", url: "https://captions.test/danmaku.xml" }] } }));
      ytdlp(info);
      await addSource(await tempLibrary(), "https://www.bilibili.com/video/BV1bx411M7Zx");
      expect(readFileSync(join(dir, "args"), "utf8").trim().split("sound.m4a")[1]!.trim()).toBe(heard!);
    }
  });

  test("a video in another language reads its own captions before listening", async () => {
    const info = join(dir, "es.json");
    writeFileSync(info, JSON.stringify({ title: "La memoria", language: "es", subtitles: { es: [{ ext: "vtt", url: "https://captions.test/es.vtt" }] } }));
    ytdlp(info);
    serve({ "https://captions.test/es.vtt": { body: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nHola a todos.\n", type: "text/vtt" } });
    const item = await addSource(await tempLibrary(), "https://www.youtube.com/watch?v=es0000000aa");
    expect(item.body).toBe("[00:00] Hola a todos.\n");
  });

  test("a video a page only embeds is never downloaded to be heard", async () => {
    const info = join(dir, "bare.json");
    writeFileSync(info, JSON.stringify({ title: "Embedded", webpage_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }));
    ytdlp(info);
    rmSync(join(dir, "downloaded"), { force: true });
    const text = "Spacing works because forgetting makes the next retrieval harder. ".repeat(30);
    serve({ "https://example.com/spacing": { body: `<html><head><title>Spacing</title></head><body><article><h1>Spacing</h1><p>${text}</p><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe><p>${text}</p></article></body></html>`, type: HTML } });
    const item = await addSource(await tempLibrary(), "https://example.com/spacing");
    expect(item.body).toContain("Spacing works because");
    expect(item.meta.video).toBeUndefined();
    expect(existsSync(join(dir, "downloaded"))).toBe(false);
  });

  test("a video file over 200 MB is heard where it lies, titled by its name", async () => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-mov-")), "Week 3 lecture.mov");
    writeFileSync(f, "");
    truncateSync(f, 300 * 1024 * 1024); // sparse: big on paper, nothing to read
    const item = await addSource(await tempLibrary(), f);
    expect(item.meta).toMatchObject({ type: "article", title: "Week 3 lecture" });
    expect(item.body).toBe("[00:00] Testing yourself beats rereading.\n\n[01:00] Teachers can quiz every week.\n");
    expect(readFileSync(join(dir, "args"), "utf8").trim()).toBe(f);
    expect(statSync(join(item.dir, "source.mov")).size).toBe(300 * 1024 * 1024);
  });

  test("a video file keeps its original beside its transcript, so one added from the inbox isn't lost (Tyler 2026-11-27)", async () => {
    const lib = await tempLibrary();
    mkdirSync(paths.inbox(lib), { recursive: true });
    const f = join(paths.inbox(lib), "Lab demo.mp4");
    writeFileSync(f, "the video's own bytes");
    const item = await addSource(lib, f);
    expect(existsSync(f)).toBe(false);
    expect(readFileSync(join(item.dir, "source.mp4"), "utf8")).toBe("the video's own bytes");
    expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toContain("Testing yourself beats rereading.");
    // Read again from what is kept, without hearing it again.
    rmSync(join(dir, "args"));
    const again = await reimportSource(lib, item.meta.id);
    expect(existsSync(join(dir, "args"))).toBe(false);
    expect(readFileSync(join(again.item.dir, "source.mp4"), "utf8")).toBe("the video's own bytes");
    expect(again.item.body).toBe(item.body);
  });

  test("speech in a language the Mac has no model for says so", async () => {
    process.env.ORE_TRANSCRIBE = script("transcribe-none", "echo 'No speech model for xx.' >&2; exit 4");
    const f = join(mkdtempSync(join(tmpdir(), "ore-mp4-")), "talk.mp4");
    writeFileSync(f, "x");
    await expect(transcribeFile(f, undefined, "xx")).rejects.toThrow(/can’t transcribe speech in this language \(xx\).*paste it here/);
    process.env.ORE_TRANSCRIBE = script("transcribe", `echo "$@" > '${dir}/args'; cat '${vttFile()}'`);
  });
});

// D122: figures and slide pictures come in with the text they illustrate.
// make-deep-pdfs.py: the PDFs the deep import pass found broken (2026-11-27).
describe("import coverage: Office files, corpus run", () => {
  test("Excel: a cell written with numeric character references (&#8212; for a dash, &#128218; for an emoji) reads as those characters", async () => {
    const files = unzipSync(readFileSync(file("vocab.xlsx")));
    files["xl/sharedStrings.xml"] = strToU8(strFromU8(files["xl/sharedStrings.xml"]!).replace("<t xml:space=\"preserve\">Meaning</t>", "<t xml:space=\"preserve\">Meaning &#8212; in short &#x2192; &#128218; &amp;#9;</t>"));
    const lib = await tempLibrary();
    const path = join(lib.root, "refs.xlsx");
    writeFileSync(path, zipSync(files));
    const body = (await addSource(lib, path)).body;
    expect(body).toContain("Meaning — in short → 📚 &#9;");
    expect(body).not.toContain("&#8212;");
  });
});

describe("import coverage: PDF, deep import pass", () => {
  test("PDF: keeps the reader's formula when its box has no PDF text", async () => {
    const latex = "\\begin{aligned} R(t)&=e^{-t/S}";
    const body = (await pdfToDoc(readFileSync(file("tables.pdf")), [
      { kind: "formula", page: 1, box: { l: 450, r: 550, b: 200, t: 240 }, latex },
    ])).body;
    expect(body).toContain(`$$\n${latex}\n$$`);
  });

  test("PDF: a hyphen in a formula label is text, and an ASCII minus between variables is math", async () => {
    const latex = "f_{\\text{non-linear}}(x) = x^2";
    const doc = await pdfToDoc(readFileSync(file("hyphenated-formula.pdf")), [
      { kind: "formula", page: 1, box: { l: 115, r: 205, b: 675, t: 695 }, latex },
      { kind: "formula", page: 1, box: { l: 115, r: 180, b: 610, t: 629 }, latex: "d = xy" },
    ]);
    expect(doc).toMatchObject({ title: "Comparing two models", author: "Maya Reed" });
    expect(doc.body).toContain(`The first model squares its input:\n\n$$\n${latex}\n$$`);
    expect(doc.body).toContain("The second model takes the difference: d = x-y");
    expect(doc.body).toContain("Both models take the same measurements.");
  });

  test("PDF: reimport keeps the original formula text when a saved reading drops an operator", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, file("tables.pdf"));
    const data = readFileSync(file("tables.pdf"));
    const pages = JSON.parse(readFileSync(file("tables.paddle.json"), "utf8")) as PaddlePage[];
    const regions = regionsFrom(pages, await pageViews(data)).map((r) =>
      r.kind === "formula" ? { ...r, latex: r.latex.replace("1+", "1") } : r);
    writeFileSync(join(item.dir, "layout.json"), JSON.stringify(regions));

    const { item: reread } = await reimportSource(lib, item.meta.id);
    expect(reread.meta).toMatchObject({ title: "Spacing and recall", author: "A. Reader" });
    expect(reread.body).toContain("## Spacing and recall\n\nLearners who spread");
    expect(reread.body).toContain("| Schedule | Learners | Day 1 | Day 30 |");
    expect(reread.body).toContain("*R(t) = e*⁻*t/S*, *Sn+1 = Sn · (1 +* α)\n\nEach successful review");
  });

  test("PDF: a typesetting service's stamp on every page, a notice turned up the margin, a download line atop each page, a long running foot with its page number, an export link's id as the title and sort-form authors (corpus run 2026-11-28)", async () => {
    // stamps.pdf (make-stamps-pdf.py): JMIR's pages as RenderX prints them.
    const item = await addSource(await tempLibrary(), file("stamps.pdf"));
    expect(item.meta.title).toBe("Life Between the Tides");
    expect(item.meta.author).toBe("William F. Brewer, Edward H. Lichtenstein");
    expect(item.body).not.toMatch(/XSL|RenderX/);
    expect(item.body).not.toContain("J Tide Stud 2021");
    expect(item.body).not.toMatch(/copyrighted by the Tide Studies|Version of Record/);
    expect(item.body).toContain("On day 1 of the survey the snails in pool one grazed the algae.");
    // A short label on every page, mid-page, is the text's own: only a page's edge or margin holds stamps.
    expect(item.body.match(/Worked example/g)?.length).toBe(5);
    expect(item.body).toMatch(/On day 135 of the survey the gobies in pool\n$/);
  });

  test("PDF: a sentence the author ends every page's lesson on stays, in its paragraph, on every page (real-use round 14)", async () => {
    // repeated-line.pdf (make-repeated-line-pdf.py): one whole line near each page's foot is the same on all six
    // pages. It is a line of a paragraph, not a stamp set apart from the text.
    const item = await addSource(await tempLibrary(), file("repeated-line.pdf"));
    expect(item.meta.title).toBe("Cooling Trials: A Lab Guide");
    expect(item.body.match(/The temperature drops fastest when the gap is largest\. A lower k means slower cooling\. Trial \d ends with a final reminder/g)?.length).toBe(6);
    expect(item.body.match(/Check the interpretation/g)?.length).toBe(6);
    expect(item.body).toContain("Lesson 6: A cup in a draught");
  });

  test("PDF: a scan's text layer set at a slight tilt is the page's text, not margin to drop", async () => {
    const item = await addSource(await tempLibrary(), file("skewed.pdf"));
    const tilted = item.body.split("<!-- page 2 -->")[0]!;
    expect(tilted).toContain("Rivers carry sand from the hills to the sea, a little each day.");
    expect(tilted).toContain("Maps drawn a century apart show how far a single bend has travelled.");
  });

  test("PDF: a small table beside the text keeps every row, its header too", async () => {
    const item = await addSource(await tempLibrary(), file("side-table.pdf"));
    for (const row of ["Year Bend Shift", "1900 A 12 m", "1950 A 31 m", "2000 A 58 m"]) expect(item.body).toContain(row);
  });

  test("PDF: a filled form's values come in with their fields", async () => {
    const item = await addSource(await tempLibrary(), file("form.pdf"));
    expect(item.body).toContain("Surveyor: Ada Lovelace");
    expect(item.body).toContain("River: Wye");
    expect(item.body).toContain("Flooded: ✓");
    expect(item.body).toContain("season: Spring"); // a choice's own name where it has no label
    expect(item.body).not.toContain("season: ✓");
    // A form whose pages hold no text of their own is a scan, whatever its fields hold (code review).
    await expect(pdfToDoc(new Uint8Array(readFileSync(file("form-scan.pdf"))))).rejects.toThrow();
  });

  test("PDF: its bookmarks' sections inside a chapter are the source's subheadings", async () => {
    const item = await addSource(await tempLibrary(), file("nested-outline.pdf"));
    for (const h of ["## 1 Introduction", "### 1.1 Background", "### 1.2 Aims", "## 2 Method", "### 2.1 Data", "### 2.2 Analysis"]) expect(item.body).toContain(`\n${h}\n`);
    expect(item.body.match(/<!-- chapter \d+ -->/g)).toHaveLength(2);
    // Chapters out of page order are no table of chapters, and their sections aren't headings either (code review).
    const odd = await addSource(await tempLibrary(), file("unordered-outline.pdf"));
    expect(odd.body).toContain("\n1.1 Part\n");
    expect(odd.body).not.toMatch(/^#+ \d\.\d Part/m);
  });

  // Encoding the full PNG can take over 5 s. Use CI's limit even when Bun resets the timeout after the first file.
  test("PDF: a detailed figure over 5 MB counts against the book budget", async () => {
    const doc = await pdfToDoc(new Uint8Array(readFileSync(file("large-figure.pdf"))));
    expect(doc.body).toContain("the river in flood");
    expect(images(doc.body)).toHaveLength(1);
    expect(doc.assets![0]!.data.length).toBeGreaterThan(5 * 1024 * 1024);
  }, 20_000);

  // Ore kept a PDF's first 80 figures and marked where each later one was: Pro Git lost 109 of its 189 (F1569).
  // The count was never the cost; the bytes are, so a PDF keeps every figure until together they pass the size the
  // old limit allowed at most, and only what a runaway file holds past that is marked (F791).
  test("PDF: a book with more than 80 figures keeps every one; figures past the size a PDF may hold are marked where they were, not lost unsaid", async () => {
    const item = await addSource(await tempLibrary(), file("many-figures.pdf"));
    expect(images(item.body)).toHaveLength(82);
    expect(item.body).not.toContain("[missing figure");
    const whole = await pdfToDoc(new Uint8Array(readFileSync(file("many-figures.pdf"))));
    const size = whole.assets!.reduce((n, a) => n + a.data.length, 0);
    const cut = await pdfToDoc(new Uint8Array(readFileSync(file("many-figures.pdf"))), [], Math.floor(size * 0.6));
    const keptN = cut.assets!.length;
    const bytes = cut.assets!.reduce((n, a) => n + a.data.length, 0);
    expect(bytes).toBeLessThanOrEqual(Math.floor(size * 0.6));
    expect(bytes + whole.assets![keptN]!.data.length).toBeGreaterThan(Math.floor(size * 0.6));
    expect(cut.body.match(/\[missing figure: [^\]]+\]/g)).toHaveLength(82 - keptN);
    expect(cut.body.indexOf("Figure 82 shows")).toBeLessThan(cut.body.lastIndexOf("[missing figure"));
    expect(cut.body.indexOf("[missing figure")).toBeGreaterThan(cut.body.lastIndexOf("](assets/"));
  });

  test("PDF: a metadata title that is a figure's file name (.eps) or arXiv's stamp loses to the page's own", async () => {
    const item = await addSource(await tempLibrary(), file("eps-title.pdf"));
    expect(item.meta.title).toBe("Sand Bars and Islands");
    expect(cleanTitle("arXiv:1508.07909v5 [cs.CL] 10 Jun 2016")).toBeUndefined();
    expect(cleanTitle("fig_3.EPS")).toBeUndefined();
  });

  test("PDF: a JPEG 2000 figure is saved like any other", async () => {
    const item = await addSource(await tempLibrary(), file("jpx.pdf"));
    expect(images(item.body)).toHaveLength(1);
  });
});

describe("import coverage: figures and slide pictures", () => {
  const file = (name: string) => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-fig-")), name);
    writeFileSync(f, readFileSync(join(FIX, "files", name)));
    return f;
  };

  test("PowerPoint: each slide's pictures after its text, a logo on every slide left out", async () => {
    const item = await addSource(await tempLibrary(), file("deck-pictures.pptx"));
    const slides = item.body.split(/<!-- slide \d+ -->/).slice(1);
    expect(slides.map((s) => images(s).length)).toEqual([1, 1, 0]);
    expect(slides[0]).toMatch(/## The forgetting curve\n\n!\[\]\(assets\//); // "image.png" is no alt text
    for (const i of images(item.body)) expect(existsSync(join(item.dir, i.path))).toBe(true);
  });

  test("notebook: a picture its Markdown shows from beside it, as <img> or ![](), is saved", async () => {
    // Import corpus 2026-11-28: fastbook's chapters show their figures as <img src="images/…"> in Markdown
    // cells; the reader shows no raw HTML, so every figure was dropped without a word.
    const dir = mkdtempSync(join(tmpdir(), "ore-nb-"));
    mkdirSync(join(dir, "images"));
    writeFileSync(join(dir, "images", "neuron.png"), readFileSync(join(FIX, "files", "screenshot.png")));
    const cells = ["# Neurons", '<img alt="Natural and artificial neurons" width="500" src="images/neuron.png" id="neuron"/>', "A neuron sums its inputs.\n\n![A second view](images/neuron.png)"];
    writeFileSync(join(dir, "intro.ipynb"), JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: cells.map((s) => ({ cell_type: "markdown", metadata: {}, source: s })) }));
    const lib = await tempLibrary();
    const item = await addSource(lib, join(dir, "intro.ipynb"));
    expect(item.body).not.toContain("<img");
    const shown = images(item.body);
    expect(shown.map((i) => i.alt)).toEqual(["Natural and artificial neurons", "A second view"]);
    for (const i of shown) expect(existsSync(join(item.dir, i.path))).toBe(true);
    // Read again from its kept copy, where images/ is not beside it, it keeps the pictures it saved.
    const r = await reimportSource(lib, item.meta.id, { local: true });
    expect(r.changed).toBe(false);
    expect(readFileSync(findItem(lib, item.meta.id).docPath, "utf8")).toBe(readFileSync(item.docPath, "utf8"));
    // A picture that isn't beside it stays as the notebook wrote it, never a link to this Mac's folder.
    writeFileSync(join(dir, "alone.ipynb"), JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [{ cell_type: "markdown", metadata: {}, source: '# Alone\n\n<img alt="Gone" src="images/gone.png">' }] }));
    const alone = await addSource(lib, join(dir, "alone.ipynb"));
    expect(alone.body).not.toContain("file:");
  });

  test("notebook: a plot is saved as an image, its <Figure …> text dropped", async () => {
    const item = await addSource(await tempLibrary(), file("plot.ipynb"));
    const [plot] = images(item.body);
    expect(plot).toBeDefined();
    expect(readFileSync(join(item.dir, plot!.path)).subarray(1, 4).toString()).toBe("PNG");
    expect(item.body).not.toContain("<Figure size");
    expect(item.body.indexOf("plt.plot")).toBeLessThan(item.body.indexOf(plot!.path));
  });

  test("a saved web page's own images come in from its _files folder", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-saved-"));
    mkdirSync(join(dir, "Spacing_files"));
    writeFileSync(join(dir, "Spacing_files", "curve.png"), readFileSync(join(FIX, "files", "screenshot.png")));
    const text = "Spacing works because forgetting makes the next retrieval harder. ".repeat(30);
    writeFileSync(join(dir, "Spacing.html"), `<html><head><title>Spacing</title></head><body><article><h1>Spacing</h1><p>${text}</p><img src="Spacing_files/curve.png" alt="curve"><p>${text}</p></article></body></html>`);
    const item = await addSource(await tempLibrary(), join(dir, "Spacing.html"));
    const [curve] = images(item.body);
    expect(curve?.alt).toBe("curve");
    expect(readFileSync(join(item.dir, curve!.path))).toEqual(readFileSync(join(FIX, "files", "screenshot.png")));
  });

  test("a saved web page read again keeps a picture whose description the new reader writes with escapes", async () => {
    // Defuddle 0.19.13 writes an underscore in a picture's description as `\\_`; a page added before it has the plain
    // one in its doc.md. Matched letter for letter, the saved picture was not found and stayed a dead file:// link.
    const dir = mkdtempSync(join(tmpdir(), "ore-saved-"));
    mkdirSync(join(dir, "Spacing_files"));
    writeFileSync(join(dir, "Spacing_files", "curve.png"), readFileSync(join(FIX, "files", "screenshot.png")));
    const text = "Spacing works because forgetting makes the next retrieval harder. ".repeat(30);
    writeFileSync(join(dir, "Spacing.html"), `<html><head><title>Spacing</title></head><body><article><h1>Spacing</h1><p>${text}</p><img src="Spacing_files/curve.png" alt="forgetting_curve_2"><p>${text}</p><img src="Spacing_files/curve.png" alt="[Uncaptioned image]"><p>${text}</p></article></body></html>`);
    const lib = await tempLibrary();
    const item = await addSource(lib, join(dir, "Spacing.html"));
    const [curve] = images(item.body);
    expect(curve?.alt).toBe("forgetting\\_curve\\_2");
    expect(item.body).toContain(`![\\[Uncaptioned image\\]](${curve!.path})`); // brackets in a description, which the pattern stopped at
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace("forgetting\\_curve\\_2", "forgetting_curve_2")); // as the old reader wrote it
    rmSync(dir, { recursive: true });
    await reimportSource(lib, item.meta.id, { local: true });
    expect(findItem(lib, item.meta.id).body.split(curve!.path).length - 1).toBe(2);
    expect(findItem(lib, item.meta.id).body).not.toContain("file:");
  });

  test("a saved web page read again from its kept copy keeps the pictures it saved, its doc.md the same (F568)", async () => {
    // files/saved-lesson: a page saved as HTML only, its picture beside it.
    const lib = await tempLibrary();
    const item = await addSource(lib, join(FIX, "files", "saved-lesson", "lesson.html"));
    expect(item.meta.title).toBe("Watching a seed sprout");
    const [figure] = images(item.body);
    expect(figure?.alt).toBe("The bean jar on day three");
    expect(readFileSync(join(item.dir, figure!.path))).toEqual(readFileSync(join(FIX, "files", "saved-lesson", "figure.png")));
    const r = await reimportSource(lib, item.meta.id, { local: true });
    expect(r.changed).toBe(false);
    expect(readFileSync(findItem(lib, item.meta.id).docPath, "utf8")).toBe(readFileSync(item.docPath, "utf8"));
  });

  test("a reimport that turns formula pictures into TeX keeps every highlight whose words are all still there, each on its own copy", async () => {
    // Calculus Made Easy, imported with its formulas as pictures and read again with TeX: four highlights on
    // paragraphs with a formula in them were dropped, and a Try it moved from Exercises I to Exercises II.
    const set = (n: string, first: number) => `<p>Exercises ${n}. (See the last page for Answers.)</p><p>Differentiate the following:</p>${[0, 1, 2].map((i) => `<p>(${i + 1}) \\(y = x^{${first + i}}\\).</p>`).join("")}`;
    const rule = `<p>To differentiate \\(x^n\\), multiply by the power and reduce the power by one, giving \\(nx^{n-1}\\)</p>`;
    const filler = (what: string) => `<p>${`Growing by \\(dx\\) is what ${what} is about, a little at a time. `.repeat(12)}</p>`;
    const page = `<html><head><title>Easy calculus</title><script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script></head><body><article><h1>Easy calculus</h1>${filler("a power")}${rule}${set("I", 13)}${filler("a constant")}${set("II", 3)}${filler("a product")}${set("III", 7)}</article></body></html>`;
    const dir = mkdtempSync(join(tmpdir(), "ore-formulas-"));
    writeFileSync(join(dir, "easy.html"), page);
    const lib = await tempLibrary();
    const item = await addSource(lib, join(dir, "easy.html"));
    expect(item.body).toContain("$$nx^{n-1}$$");
    const read = item.body;
    let k = 0;
    const pictured = read.replace(/\$\$[^$]+\$\$/g, (m) => `![${m.slice(2, -2).replace(/[^\w ]/g, " ")} in words](assets/${String(k++).padStart(16, "0")}.svg)`);
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace(read, () => pictured));
    const old = findItem(lib, item.meta.id);
    const mark = (words: RegExp) => {
      const m = words.exec(old.body)!;
      return addHighlight(old, { exact: m[0], start: m.index, intent: "keep" });
    };
    const power = mark(/To differentiate .*/); // its last thing a formula
    const grow = mark(/Growing by \S+ [^)]*\S+ is what a constant is about/);
    const tries = mark(/Differentiate the following:/);
    const r = await reimportSource(lib, item.meta.id, { local: true });
    expect(r.removed).toEqual([]);
    const now = findItem(lib, item.meta.id);
    expect(now.body).toBe(read);
    const saved = (id: string) => readAnnotations(now).find((a) => a.id === id)!;
    expect(saved(power.id).exact).toBe("To differentiate $$x^n$$, multiply by the power and reduce the power by one, giving $$nx^{n-1}$$");
    expect(saved(grow.id).exact).toBe("Growing by $$dx$$ is what a constant is about");
    expect(saved(tries.id).start).toBe(now.body.indexOf("Differentiate the following:"));
  });

  test("a saved web page Ore of 11-06 linked its picture to on disk keeps it when read again, saved beside it (F1352)", async () => {
    // Ore before #9 left a saved page's picture as a link to the file beside the page it was added from.
    const lib = await tempLibrary();
    const item = await addSource(lib, join(FIX, "files", "saved-lesson", "lesson.html"));
    const figure = join(mkdtempSync(join(tmpdir(), "ore-old-page-")), "figure.png");
    writeFileSync(figure, readFileSync(join(FIX, "files", "saved-lesson", "figure.png")));
    const [saved] = images(item.body);
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace(saved!.path, `file://${figure}`));
    rmSync(join(item.dir, saved!.path));
    await reimportSource(lib, item.meta.id, { local: true });
    const [again] = images(findItem(lib, item.meta.id).body);
    expect(again?.path).toMatch(/^assets\/[0-9a-f]{16}\.png$/);
    expect(readFileSync(join(item.dir, again!.path))).toEqual(readFileSync(figure));
  });

  test("PDF: figures over their captions; touching panels are one, logos and icons left out", async () => {
    const item = await addSource(await tempLibrary(), file("figures.pdf"));
    const pages = item.body.split(/<!-- page \d+ -->/).slice(1);
    expect(pages.map((p) => images(p).length)).toEqual([1, 1, 0]);
    expect(pages[0]).toMatch(/!\[\]\(assets\/[0-9a-f]{16}\.png\)\n\nFigure 1: Recall falls fast without review\./);
    const two = readFileSync(join(item.dir, images(pages[1]!)[0]!.path));
    expect(two.subarray(1, 4).toString()).toBe("PNG");
    expect(two.readUInt32BE(16) / two.readUInt32BE(20)).toBeCloseTo(2, 1); // the two square panels side by side
  });

  test("PDF: a map with a soft mask keeps its colours", async () => {
    // F878: the textbook draws a grayscale image inside a mask group before the map.
    const item = await addSource(await tempLibrary(), file("persian-wars-map.pdf"));
    expect(item.meta).toMatchObject({ title: "The Persian Wars — World History textbook excerpt", author: "Nadejda Williams" });
    expect(item.body).toContain("put into question the citizenship status");
    expect(item.body).toContain("### 5.9.5 The Persian Wars");
    expect(item.body).toContain("Map 5.6 | The Achaemenid Empire under the rule of Cyrus");
    const figures = images(item.body);
    expect(figures).toHaveLength(1);
    const png = readFileSync(join(item.dir, figures[0]!.path));
    const chunks: Buffer[] = [];
    for (let offset = 8; offset < png.length;) {
      const size = png.readUInt32BE(offset);
      if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") chunks.push(png.subarray(offset + 8, offset + 8 + size));
      offset += size + 12;
    }
    const pixels = unzlibSync(Buffer.concat(chunks));
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const stride = 1 + 3 * width;
    let coloured = 0;
    // Ore writes unfiltered RGB rows, each starting with a filter byte of zero.
    for (let row = 0; row < pixels.length; row += stride) {
      for (let i = row + 1; i < row + stride; i += 3) {
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        if (r !== g || g !== b) coloured++;
      }
    }
    expect(coloured).toBeGreaterThan(1000);
    expect([width, height]).toEqual([1020, 635]); // the map's bounds, excluding its mask-only group
  });
});

// D122 gap 9: the small holes in the grid, each now checked.
describe("import coverage: the grid's small holes", () => {
  test("PDF: the author from its metadata", async () => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-pdfa-")), "figures.pdf");
    writeFileSync(f, readFileSync(join(FIX, "files", "figures.pdf")));
    expect((await addSource(await tempLibrary(), f)).meta.author).toBe("Ada Lovelace");
  });

  test("PDF: a tool's default name is not its author", async () => {
    // hazards.pdf was made with ReportLab, which signs every file "anonymous".
    expect((await addSource(await tempLibrary(), file("hazards.pdf"))).meta.author).toBeUndefined();
  });

  test("a damaged EPUB, Word or PowerPoint file says to download it again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-broken-"));
    const cut = new Uint8Array(readFileSync(join(FIX, "files", "deck.pptx")).subarray(0, 600));
    for (const [name, what] of [["book.epub", "EPUB"], ["notes.docx", "Word"], ["deck.pptx", "PowerPoint"], ["vocab.xlsx", "Excel"]] as const) {
      writeFileSync(join(dir, name), cut);
      await expect(addSource(await tempLibrary(), join(dir, name))).rejects.toThrow(new RegExp(`That ${what} file is damaged or only partly downloaded\\. Download it again`));
    }
  });

  test("a Word, PowerPoint or Excel file locked with a password says how to unlock it, not that it is damaged", async () => {
    // Deep import pass 2026-11-27 (Apache POI's protected files): Office saves a file with a password as an
    // encrypted package inside an OLE container (D0 CF 11 E0 …), not a zip, and Ore said "damaged, download it again".
    // A zip whose parts use a compression Ore can't read (a fuzzed file) reads as damaged, not "unknown compression type".
    const dir = mkdtempSync(join(tmpdir(), "ore-locked-"));
    const ole = new Uint8Array(4096);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    ole.set(new TextEncoder().encode("E\0n\0c\0r\0y\0p\0t\0i\0o\0n\0I\0n\0f\0o\0"), 1024);
    const lib = await tempLibrary();
    for (const [name, app] of [["essay.docx", "Word"], ["deck.pptx", "PowerPoint"], ["marks.xlsx", "Excel"]] as const) {
      writeFileSync(join(dir, name), ole);
      await expect(addSource(lib, join(dir, name))).rejects.toThrow(new RegExp(`That ${app} file is locked with a password\\. Open it in ${app}, remove the password`));
    }
    // An older Word file (.doc, the same container with no encrypted package) saved under a new name says so (code review).
    const doc = new Uint8Array(4096);
    doc.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    doc.set(new TextEncoder().encode("W\0o\0r\0d\0D\0o\0c\0u\0m\0e\0n\0t\0"), 1024);
    writeFileSync(join(dir, "old.docx"), doc);
    await expect(addSource(lib, join(dir, "old.docx"))).rejects.toThrow(/older Word file.*save it as \.docx/);
    const odd = zipSync({ "word/document.xml": strToU8("<w:document/>") }, { level: 0 });
    new DataView(odd.buffer).setUint16(8, 99, true); // the part's compression method, in its local header
    new DataView(odd.buffer).setUint16(odd.length - 22 - (46 + "word/document.xml".length) + 10, 99, true); // and in the central directory
    writeFileSync(join(dir, "fuzzed.docx"), odd);
    await expect(addSource(lib, join(dir, "fuzzed.docx"))).rejects.toThrow(/That Word file is damaged or only partly downloaded/);
    expect(listItems(lib)).toHaveLength(0);
  });

  test("a zip bomb (an EPUB, Word, PowerPoint or Excel file that unpacks past a gigabyte) is refused at once, not unpacked (F760)", async () => {
    // Unpacked, a 1.5 MB Word file of this kind took the import to 6.6 GB of memory: fflate allocates the declared
    // sizes. One part of 1.5 MB that says it unpacks to 1.5 GB, about the most deflate can pack (1,032 to 1).
    const part = new TextEncoder().encode("word/document.xml"), packed = 1_500_000, unpacked = 1_500_000_000;
    const zip = new Uint8Array(30 + part.length + packed + 46 + part.length + 22);
    const v = new DataView(zip.buffer);
    const sizes = (at: number) => (v.setUint16(at, 8, true), v.setUint32(at + 10, packed, true), v.setUint32(at + 14, unpacked, true), v.setUint16(at + 18, part.length, true));
    v.setUint32(0, 0x04034b50, true), sizes(8), zip.set(part, 30);
    const dir = 30 + part.length + packed;
    v.setUint32(dir, 0x02014b50, true), sizes(dir + 10), zip.set(part, dir + 46);
    const end = dir + 46 + part.length;
    v.setUint32(end, 0x06054b50, true), v.setUint16(end + 8, 1, true), v.setUint16(end + 10, 1, true), v.setUint32(end + 12, 46 + part.length, true), v.setUint32(end + 16, dir, true);
    const at = mkdtempSync(join(tmpdir(), "ore-bomb-"));
    for (const name of ["book.epub", "notes.docx", "deck.pptx", "vocab.xlsx"]) {
      writeFileSync(join(at, name), zip);
      const t = Date.now();
      await expect(addSource(await tempLibrary(), join(at, name))).rejects.toThrow(/unpacks to more than 1 GB/);
      expect(Date.now() - t).toBeLessThan(2000);
    }
    // A few hundred bytes whose directory says one part unpacks to 4 GB (files/zip-bomb.zip), more than deflate can
    // pack into them: fflate 0.8.4 refuses that itself, so it reads as a damaged file, and is not unpacked either.
    writeFileSync(join(at, "tiny.docx"), readFileSync(file("zip-bomb.zip")));
    const t = Date.now();
    await expect(addSource(await tempLibrary(), join(at, "tiny.docx"))).rejects.toThrow(/unpacks to more than 1 GB|That Word file is damaged/);
    expect(Date.now() - t).toBeLessThan(2000);
  });

  test("a Word file whose parts unpack past the sizes they declare is refused as damaged, never unpacked past them (F760)", async () => {
    // Mammoth unpacks a part however big it really is; it is handed only what unzip() unpacked.
    const docx = new Uint8Array(readFileSync(file("notes.docx")));
    const view = new DataView(docx.buffer, docx.byteOffset, docx.byteLength);
    const name = new TextEncoder().encode("word/document.xml");
    for (let i = 0; i < docx.length - 46; i++)
      if (view.getUint32(i, true) === 0x02014b50 && view.getUint16(i + 28, true) === name.length && docx.subarray(i + 46, i + 46 + name.length).every((b, k) => b === name[k])) view.setUint32(i + 24, 200, true);
    const dir = mkdtempSync(join(tmpdir(), "ore-lie-"));
    writeFileSync(join(dir, "notes.docx"), docx);
    // Awaited plainly: Bun's expect(…).rejects waits over a second on this refusal (it settles through setImmediate
    // steps), and any timer another test left running fires inside that wait and fails this test (F886).
    const refused = await addSource(await tempLibrary(), join(dir, "notes.docx")).then(() => null, (e: Error) => e);
    expect(refused?.message).toMatch(/That Word file is damaged/);
  });

  test("a damaged Word file is refused once, with no second failure left unhandled, also where a page's globals are present (F883)", async () => {
    // Mammoth's promise library (bluebird) picks how it waits when it is first loaded: with a page's
    // MutationObserver present (the iPhone, or a test that left one behind) it announced the broken part
    // as an unhandled rejection beside the refusal. So this runs in a process of its own, loaded that way.
    const docx = new Uint8Array(readFileSync(file("notes.docx")));
    const view = new DataView(docx.buffer, docx.byteOffset, docx.byteLength);
    const name = new TextEncoder().encode("word/document.xml");
    for (let i = 0; i < docx.length - 46; i++)
      if (view.getUint32(i, true) === 0x02014b50 && view.getUint16(i + 28, true) === name.length && docx.subarray(i + 46, i + 46 + name.length).every((b, k) => b === name[k])) view.setUint32(i + 24, 200, true);
    const dir = mkdtempSync(join(tmpdir(), "ore-lie-"));
    writeFileSync(join(dir, "notes.docx"), docx);
    const script = `
      globalThis.MutationObserver = class {};
      let unhandled = 0;
      process.on("unhandledRejection", () => unhandled++);
      const { docxToDoc } = await import(${JSON.stringify(join(import.meta.dir, "../src/ingest/office.ts"))});
      const bytes = new Uint8Array(await Bun.file(${JSON.stringify(join(dir, "notes.docx"))}).arrayBuffer());
      const said = await docxToDoc(bytes).then(() => "read", (e) => e.message);
      await new Promise((r) => setTimeout(r, 50));
      console.log(JSON.stringify({ said, unhandled }));
    `;
    const run = Bun.spawnSync([process.execPath, "-e", script], { stdout: "pipe", stderr: "pipe" });
    const out = JSON.parse(run.stdout.toString().trim().split("\n").pop()!) as { said: string; unhandled: number };
    expect(out.said).toMatch(/That Word file is damaged/);
    expect(out.unhandled).toBe(0);
    expect(run.stderr.toString()).not.toContain("Unhandled rejection");
  });

  test("a private Google Doc's sign-in page is refused with how to share it", async () => {
    const lib = await tempLibrary();
    serve({ "https://docs.google.com/document/d/abc_123/export?format=docx": { body: "<html><head><title>Sign in</title></head><body>Sign in to continue to Docs</body></html>", type: HTML } });
    await expect(addSource(lib, "https://docs.google.com/document/d/abc_123/edit")).rejects.toThrow(/That Google Doc isn’t shared publicly.*Anyone with the link/);
    serve({}); // a deck no one shared: Google answers 404
    await expect(addSource(lib, "https://docs.google.com/presentation/d/abc_123/edit")).rejects.toThrow(/That Google Slides deck isn’t shared publicly/);
  });
});

// D122 gap 4: what people learn from in other languages and scripts.
describe("import coverage: other languages", () => {
  test("PDF in other scripts: Russian, Greek, Japanese and Chinese lines join as written, Arabic as plain letters", async () => {
    // make-scripts-pdf.py: Japanese and Chinese wrap mid-sentence with no space at the break; Arabic is
    // set as word processors write it, in shaped letters (U+FExx) that no search would match.
    const item = await addSource(await tempLibrary(), file("scripts.pdf"));
    expect(item.meta.title).toBe("Память и повторение");
    const b = item.body;
    expect(b).toContain("каждый раз, когда мы вспоминаем факт");
    expect(b).toContain("την απλή ανάγνωση, γιατί");
    expect(b).toContain("思い出す練習が記憶を強くする。読み返すだけでは、わかった気になるだけだ。");
    expect(b).toContain("而不是反复阅读。每次回忆都会让记忆更加牢固。");
    expect(b).toContain("التكرار المتباعد يساعد على التذكر، والاسترجاع يقوي الذاكرة");
    expect(b).not.toMatch(/[ﭐ-﷿ﹰ-﻾]/);
  });

  test("a Korean PDF whose font names its encoding instead of carrying it reads as Korean (Codex sweep 4)", async () => {
    // make-korean-pdf.py: without the CMaps pdf.js read only the punctuation, and the PDF passed as read.
    const item = await addSource(await tempLibrary(), file("korean.pdf"));
    expect(item.meta.title).toBe("기억을 오래 남기는 방법");
    expect(item.body).toContain("간격을 두고 복습하면 배운 내용을 더 오래 기억할 수 있다.");
    expect(item.body).toContain("작은 습관이 큰 차이를 만든다.");
  });

  test("a PDF that reads as only punctuation is no text, so it goes to text recognition, not in as read (Codex sweep 4)", async () => {
    const { pdfToDoc, ScannedPdf } = await import("../src/ingest/pdf.ts");
    await expect(pdfToDoc(new Uint8Array(readFileSync(file("punctuation.pdf"))))).rejects.toBeInstanceOf(ScannedPdf);
  });

  test("a screenshot in Japanese: its lines join without spaces", () => {
    const l = (t: string, y: number) => ({ t, x: 0.05, y, w: 0.9, h: 0.02 });
    expect(ocrMarkdown({ lines: [l("思い出す", 0.1), l("練習が記憶を強くする。", 0.125), l("Recall works in English too,", 0.15), l("across lines.", 0.175)] })).toBe("思い出す練習が記憶を強くする。 Recall works in English too, across lines.");
  });

  describe("podcasts are heard in their own language", () => {
    const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nHola a todos.\n\n";
    let dir = "";
    const was = process.env.ORE_TRANSCRIBE;
    beforeAll(() => {
      dir = mkdtempSync(join(tmpdir(), "ore-lang-"));
      writeFileSync(join(dir, "out.vtt"), VTT);
      writeFileSync(join(dir, "transcribe"), `#!/bin/sh\necho "$@" > '${dir}/args'\ncat '${dir}/out.vtt'\n`);
      chmodSync(join(dir, "transcribe"), 0o755);
      process.env.ORE_TRANSCRIBE = join(dir, "transcribe");
    });
    afterAll(() => {
      if (was === undefined) delete process.env.ORE_TRANSCRIBE;
      else process.env.ORE_TRANSCRIBE = was;
    });
    const language = () => readFileSync(join(dir, "args"), "utf8").trim().split(" ").slice(1).join(" ");
    const feed = (lang: string, items = "") => `<?xml version="1.0"?><rss><channel><title>Radio Ambulante</title><language>${lang}</language>${items}</channel></rss>`;

    // F2336. A file heard in the Mac's own language when it speaks another comes in as nonsense.
    test("a recording on disk is heard in the language it names: its sound track's, its own tag, its title's script", async () => {
      const lib = await tempLibrary();
      const here = mkdtempSync(join(tmpdir(), "ore-spoken-"));
      const heard = async (name: string, bytes: Uint8Array) => {
        writeFileSync(join(here, name), bytes);
        await addSource(lib, join(here, name));
        return language();
      };
      const lecture = readFileSync(join(FIX, "audio/spanish-lecture.mp4"));
      expect(await heard("lecture.mp4", lecture)).toBe("es");
      expect(await heard("lecture.m4a", lecture)).toBe("es");
      // "English" is what many recorders write whatever is spoken, and "und" is no language: the Mac's own is used.
      const track = (code: string) => {
        const copy = new Uint8Array(lecture);
        const packed = [...code].reduce((n, c) => (n << 5) | (c.charCodeAt(0) - 96), 0);
        for (let at = lecture.indexOf("mdhd"); at >= 0; at = lecture.indexOf("mdhd", at + 4)) new DataView(copy.buffer).setUint16(at + 24, packed);
        return copy;
      };
      expect(await heard("english.mp4", track("eng"))).toBe("");
      expect(await heard("unnamed.mp4", track("und"))).toBe("");
      expect(await heard("german.mp4", track("ger"))).toBe("de");
      // An MP3's language tag (ID3's TLAN).
      const frame = (id: string, text: string) => strToU8(`${id}\0\0\0${String.fromCharCode(text.length + 1)}\0\0\0${text}`);
      const frames = [...frame("TIT2", "La memoria"), ...frame("TLAN", "spa")];
      expect(await heard("memoria.mp3", new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frames.length, ...frames, ...new Uint8Array(2048)]))).toBe("es");
      expect(await heard("第3回講義：記憶のしくみ.mov", new Uint8Array(64))).toBe("ja");
      expect(await heard("기억의-원리.mp3", new Uint8Array(2048))).toBe("ko");
      expect(await heard("lecture-3.mp3", new Uint8Array(2048))).toBe("");
    });

    test("a recording read again is heard in the language its title is in, though the kept file has another name", async () => {
      const lib = await tempLibrary();
      const path = join(mkdtempSync(join(tmpdir(), "ore-spoken-")), "기억의-원리.mp3");
      writeFileSync(path, new Uint8Array(2048));
      const item = await addSource(lib, path);
      writeFileSync(join(dir, "args"), "not heard");
      await reimportSource(lib, item.meta.id);
      expect(language()).toBe("ko");
    });

    test("a publisher's episode is heard in its declared spoken language from a link or tab (F123)", async () => {
      const url = "https://workshop.test/episodes/sundial";
      const html = readFileSync(join(FIX, "audio/episode-language.html"), "utf8");
      const transcript = readFileSync(join(FIX, "audio/sundial.vtt"), "utf8");
      writeFileSync(join(dir, "out.vtt"), transcript);
      try {
        serve({
          [url]: { body: html, type: HTML },
          "https://audio.test/sundial.wav": { body: readFileSync(join(FIX, "audio/sundial.wav")), type: "audio/wav" },
        });
        for (const tab of [false, true]) {
          const lib = await tempLibrary();
          const item = tab ? await addTab(lib, { tab: { browser: "Safari", url, title: "x", html } }) : await addSource(lib, url);
          expect(language()).toBe("es-MX");
          expect(item.meta).toMatchObject({ title: "Restaurar un reloj de sol", author: "Ana Torres", published: "2026-10-21", url });
          expect(item.body).toBe("[00:00] El taller abre sus puertas.\n\n[00:30] Medimos la sombra antes de mover la pieza.\n\n[01:00] El reloj vuelve al jardín.\n");
          expect(readFileSync(join(item.dir, "page.html"), "utf8")).toBe(html);
          expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(transcript);
          expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.wav") });
        }
      } finally {
        writeFileSync(join(dir, "out.vtt"), VTT);
      }
    });

    test("a podcast player's episode uses its declared spoken language, not its UI language (F124)", async () => {
      const url = "https://pca.st/episode/sundial";
      const transcript = readFileSync(join(FIX, "audio/sundial.vtt"), "utf8");
      serve({
        [url]: { body: readFileSync(join(FIX, "audio/episode-language.html"), "utf8"), type: HTML },
        "https://audio.test/sundial.wav": { body: readFileSync(join(FIX, "audio/sundial.wav")), type: "audio/wav" },
      });
      writeFileSync(join(dir, "out.vtt"), transcript);
      try {
        const item = await addSource(await tempLibrary(), url);
        expect(language()).toBe("es-MX");
        expect(item.meta).toMatchObject({ title: "Restaurar un reloj de sol", author: "Workshop Radio", published: "2026-10-21", url });
        expect(item.body).toBe("[00:00] El taller abre sus puertas.\n\n[00:30] Medimos la sombra antes de mover la pieza.\n\n[01:00] El reloj vuelve al jardín.\n");
        expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toBe(transcript);
        expect(audioOf(item)).toMatchObject({ file: join(item.dir, "source.wav") });
      } finally {
        writeFileSync(join(dir, "out.vtt"), VTT);
      }
    });

    test("an episode's missing or invalid spoken language leaves the chosen or Mac language alone", async () => {
      const html = readFileSync(join(FIX, "audio/episode-language.html"), "utf8");
      for (const [page, chosen, expected] of [
        [html.replace('"es-mx"', '" es-mx "').replace('"PodcastEpisode"', '"RadioEpisode"'), undefined, "es-MX"],
        [html.replace(', "inLanguage": "es-mx"', ""), undefined, ""],
        [html.replace('"es-mx"', '"not a locale"'), "fr", "fr"],
        [html.replace('"es-mx"', '{"name":"Spanish"}'), undefined, ""],
        // An Article with audio at an episode URL is still heard, but its page language is not speech metadata.
        [html.replace('"PodcastEpisode"', '"Article"'), undefined, ""],
      ] as const) {
        for (const url of ["https://workshop.test/episodes/sundial", "https://pca.st/episode/sundial"]) {
          serve({
            [url]: { body: page, type: HTML },
            "https://audio.test/sundial.wav": { body: readFileSync(join(FIX, "audio/sundial.wav")), type: "audio/wav" },
          });
          await addSource(await tempLibrary(), url, { language: chosen });
          expect(language()).toBe(expected);
        }
      }
    });

    test("a Spanish show on Apple Podcasts is heard in Spanish, as its feed says", async () => {
      serve({
        "https://itunes.apple.com/lookup?id=527614348&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", kind: "podcast", trackId: 527614348, feedUrl: "https://feeds.test/ambulante" }, { trackId: 1000600000001, episodeUrl: "https://audio.test/ep1.mp3", trackName: "La memoria", collectionName: "Radio Ambulante" }] }), type: "application/json" },
        "https://feeds.test/ambulante": { body: feed("es-419"), type: "application/rss+xml" },
        "https://audio.test/ep1.mp3": { body: new Uint8Array(4096), type: "audio/mpeg" },
      });
      const item = await addSource(await tempLibrary(), "https://podcasts.apple.com/us/podcast/la-memoria/id527614348?i=1000600000001");
      expect(item.body).toBe("[00:00] Hola a todos.\n");
      expect(language()).toBe("es-419");
    });

    test("a Spotify episode is heard in its feed's language", async () => {
      serve({
        "https://open.spotify.com/episode/abc": { body: `<meta property="og:title" content="La memoria"><meta property="og:description" content="Radio Ambulante · Episode">`, type: HTML },
        "https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=Radio%20Ambulante": { body: JSON.stringify({ results: [{ collectionName: "Radio Ambulante", feedUrl: "https://feeds.test/ambulante" }] }), type: "application/json" },
        // Some hosts write it only as iTunes's own tag, in CDATA.
        "https://feeds.test/ambulante": { body: `<rss><channel><itunes:language><![CDATA[ es ]]></itunes:language><item><title>La memoria</title><enclosure url="https://audio.test/ep1.mp3"/></item></channel></rss>`, type: "application/rss+xml" },
        "https://audio.test/ep1.mp3": { body: new Uint8Array(4096), type: "audio/mpeg" },
      });
      await addSource(await tempLibrary(), "https://open.spotify.com/episode/abc");
      expect(language()).toBe("es");
    });

    test("an older Apple Podcasts episode is heard in its feed's language", async () => {
      const url = "https://podcasts.apple.com/us/podcast/memoria/id42?i=1000000000001";
      const audio = "https://media.example.com/OLD.mp3";
      serve({
        "https://itunes.apple.com/lookup?id=42&entity=podcastEpisode&limit=200": { body: JSON.stringify({ results: [{ wrapperType: "track", trackId: 42, collectionName: "Radio Ambulante", feedUrl: "https://feeds.example.com/ra" }] }), type: "application/json" },
        [url]: { body: `<html><head><meta property="og:title" content="La memoria"><script type="application/ld+json">{"@type":"PodcastEpisode","datePublished":"2024-09-19","name":"La memoria","partOfSeries":{"@type":"CreativeWorkSeries","name":"Radio Ambulante"}}</script></head></html>`, type: HTML },
        "https://feeds.example.com/ra": { body: feed("es-419", `<item><title>La memoria</title><pubDate>Thu, 19 Sep 2024 16:10:52 GMT</pubDate><enclosure url="${audio}" length="1" type="audio/mpeg"/></item>`), type: "application/rss+xml" },
        [audio]: { body: new Uint8Array(4096), type: "audio/mpeg" },
      });
      expect((await addSource(await tempLibrary(), url)).meta.title).toBe("La memoria");
      expect(language()).toBe("es-419");
    });

    test("another player's page is heard in the Mac's language, not the player's own", async () => {
      serve({
        // Overcast's page is in English whatever the show speaks.
        "https://overcast.fm/+NoLang": { body: `<html lang="en"><head><meta property="og:title" content="Memory"></head><body><audio src="https://audio.test/en.mp3"></audio></body></html>`, type: HTML },
        "https://audio.test/en.mp3": { body: new Uint8Array(4096), type: "audio/mpeg" },
      });
      await addSource(await tempLibrary(), "https://overcast.fm/+NoLang");
      expect(language()).toBe("");
    });
  });
});

test("EPUB: an unresolved spine chapter refuses the whole import with a next step", async () => {
  const lib = await tempLibrary();
  await expect(addSource(lib, file("unresolved-spine.epub"))).rejects.toThrow(/chapter.*download.*again/i);
  expect(listItems(lib)).toHaveLength(0);
});

test("an empty HTML file explains how to save readable content", async () => {
  const lib = await tempLibrary();
  await expect(addSource(lib, file("empty.html"))).rejects.toThrow(/(empty|no (readable )?text).*(save|export|paste)/i);
  expect(listItems(lib)).toHaveLength(0);
});

test("a ZIP named Word explains how to export a valid document", async () => {
  const lib = await tempLibrary();
  await expect(addSource(lib, file("not-word.docx"))).rejects.toThrow(/(Word|damaged).*(save|export|download)/i);
  expect(listItems(lib)).toHaveLength(0);
});

// Deep scan 5: Ore-authored office examples; keep the saved source, not just converter output, under test.
const officeFile = (name: string) => join(FIX, "office", name);
test("office-01: Word merged cells keep outcomes in their columns", async () => {
  const item = await addSource(await tempLibrary(), officeFile("word-merged.docx"));
  expect(item.meta.title).toBe("Retrieval practice notes");
  expect(item.meta.author).toBe("Ada Learner");
  expect(item.body).toContain("| Treatment | Outcome |");
  expect(item.body).toContain("| Training | Improved |");
  expect(item.body).toContain("|  | Retained |");
});

test("office-02: RTF literal bytes use the declared code page", async () => {
  const item = await addSource(await tempLibrary(), officeFile("rtf-cp1251.rtf"));
  expect(item.body).toBe("Привет\n");
  // The same decoder must handle escaped bytes, mixed runs and font-specific charsets.
  expect(rtfToDoc(new Uint8Array([...new TextEncoder().encode("{\\rtf1\\ansi\\ansicpg1251 "), 0xcf, 0xf0, ...new TextEncoder().encode("\\'e8\\'e2"), 0xe5, 0xf2, 125])).body).toBe("Привет\n");
  expect(rtfToDoc(new Uint8Array([...new TextEncoder().encode("{\\rtf1\\ansi\\ansicpg1252 "), 0x80, 125])).body).toBe("€\n");
});

test("office-03: Word equations come in as formulas, inline and on their own line", async () => {
  // Deep import pass 2026-11-27: a 27,000-word Word book (Apache POI's stress004.docx) was refused whole for its
  // equations. word-equations.docx (make-word-equations.py, written for Ore) holds Word's equation markup.
  const item = await addSource(await tempLibrary(), officeFile("word-equations.docx"));
  expect(item.body).toContain("Retention after a day is $$\\frac{1}{2}$$ and the stability grows as $${S}^{2}$$ with each review.");
  expect(item.body).toContain("\n$$\nR={e}^{-t/S}\n$$\n");
  expect(item.body).toContain("\n$$\n\\sum_{i=1}^{n}{{\\alpha}_{i}\\sqrt{t}}=\\left(a+b\\right)\n$$\n");
  expect(item.body).toContain("That is the whole model.");
  expect(item.body).not.toContain("ORE0MATH");
  expect((await addSource(await tempLibrary(), officeFile("word-equation.docx"))).body).toContain("$$E=mc²$$");
});

test("office-03: an equation followed by a number keeps both, and a math paragraph's equations stay apart (code review)", async () => {
  const src = unzipSync(readFileSync(officeFile("word-equation.docx")));
  const xml = strFromU8(src["word/document.xml"]!);
  const eq = xml.match(/<m:oMath>[\s\S]*?<\/m:oMath>/)![0];
  src["word/document.xml"] = strToU8(xml.replace(eq, `${eq}<w:r><w:t xml:space="preserve">2 apples</w:t></w:r>`));
  const path = join(mkdtempSync(join(tmpdir(), "ore-eq-")), "digit.docx");
  writeFileSync(path, zipSync(src));
  expect((await addSource(await tempLibrary(), path)).body).toContain("$$E=mc²$$2 apples");
  expect(ommlToTex(`<m:oMathPara><m:oMath><m:r><m:t>a=b</m:t></m:r></m:oMath><m:oMath><m:r><m:t>c=d</m:t></m:r></m:oMath></m:oMathPara>`)).toBe("\\begin{aligned}a=b \\\\ c=d\\end{aligned}");
});

test("office-03: a Word equation built from a part Ore can't read refuses the file with an export step", async () => {
  const lib = await tempLibrary();
  const src = unzipSync(readFileSync(officeFile("word-equation.docx")));
  src["word/document.xml"] = strToU8(strFromU8(src["word/document.xml"]!).replace("<m:r><m:t>E=mc²</m:t></m:r>", "<m:unknownPart><m:r><m:t>E</m:t></m:r></m:unknownPart>"));
  const path = join(mkdtempSync(join(tmpdir(), "ore-eq-")), "odd-equation.docx");
  writeFileSync(path, zipSync(src));
  await expect(addSource(lib, path)).rejects.toThrow(/equation.*export.*PDF/i);
  expect(listItems(lib)).toHaveLength(0);
});

test("office-04: PowerPoint native tables keep their rows and columns", async () => {
  const item = await addSource(await tempLibrary(), officeFile("slides-table.pptx"));
  expect(item.meta.title).toBe("How memory works");
  expect(item.body).toContain("<!-- slide 1 -->");
  expect(item.body).toContain("| Method | Score |\n| --- | --- |\n| Practice | 92 |");
});

test("office-06: Excel uncached formulas remain visible", async () => {
  const item = await addSource(await tempLibrary(), officeFile("sheets-formula.xlsx"));
  expect(item.meta.title).toBe("Spanish vocabulary");
  expect(item.meta.author).toBe("Ada Learner");
  expect(item.body).toContain("## Lesson");
  expect(item.body).toContain("| Result |");
  expect(item.body).toContain("| =1+1 |");
});

test("office-07: Excel clock time wraps at midnight while duration keeps days", async () => {
  const item = await addSource(await tempLibrary(), officeFile("sheets-time.xlsx"));
  expect(item.body).toContain("| Clock | Duration |");
  expect(item.body).toContain("| 12:00 | 36:00 |");
});

test("office-08: notebook Markdown attachments are saved as usable images", async () => {
  const item = await addSource(await tempLibrary(), officeFile("notebook-attachment.ipynb"));
  const name = item.body.match(/!\[Diagram\]\(<?assets\/([^)>]+)/)?.[1];
  expect(name).toBeDefined();
  expect(readFileSync(join(item.dir, "assets", name!), "utf8")).toContain("Left ventricle");
  expect(item.body).not.toContain("attachment:");
});

test("office-09: notebook errors and HTML-only results survive import", async () => {
  const error = await addSource(await tempLibrary(), officeFile("notebook-error.ipynb"));
  expect(error.body).toContain("```python\n1 / 0\n```");
  expect(error.body).toContain("ZeroDivisionError: division by zero");
  const html = await addSource(await tempLibrary(), officeFile("notebook-html.ipynb"));
  expect(html.body).toContain("show_results()");
  expect(html.body).toContain("| Improved |");
  expect(html.body).not.toContain("<table>");
});

test("office-10: notebook output figures and explanations keep execution order", async () => {
  const item = await addSource(await tempLibrary(), officeFile("notebook-order.ipynb"));
  expect(item.body).toContain("plot_then_explain()");
  expect(item.body).toContain("![](assets/");
  expect(item.body.indexOf("![](assets/")).toBeLessThan(item.body.indexOf("AFTER FIGURE"));
});

test("office-11: a Markdown file saves its adjacent image inside the library", async () => {
  const item = await addSource(await tempLibrary(), officeFile("text-relative.md"));
  const name = item.body.match(/!\[Diagram\]\(assets\/([^)]+)\)/)?.[1];
  expect(name).toBeDefined();
  expect(readFileSync(join(item.dir, "assets", name!), "utf8")).toBe(readFileSync(officeFile("diagram.svg"), "utf8"));
  expect(readFileSync(join(item.dir, "source.md"), "utf8")).toBe(readFileSync(officeFile("text-relative.md"), "utf8"));
});

test("office-12: Word outline levels become reader headings", async () => {
  const item = await addSource(await tempLibrary(), officeFile("word-outline.docx"));
  expect(item.meta.title).toBe("Retrieval practice notes");
  expect(item.meta.author).toBe("Ada Learner");
  expect(item.body).toBe("# Chapter one\n");
});

test("office-13: PowerPoint refuses a missing listed slide without saving a source", async () => {
  const lib = await tempLibrary();
  await expect(addSource(lib, officeFile("slides-missing.pptx"))).rejects.toThrow(/damaged.*Download it again/);
  expect(listItems(lib)).toHaveLength(0);
});

test("office-14: Excel refuses a missing listed worksheet without saving a partial workbook", async () => {
  const lib = await tempLibrary();
  await expect(addSource(lib, officeFile("sheets-missing.xlsx"))).rejects.toThrow(/damaged.*Download it again/);
  expect(listItems(lib)).toHaveLength(0);
});

test("office-15: OCR helper failure gives a recovery step and saves no source", async () => {
  const previous = process.env.ORE_OCR;
  const dir = mkdtempSync(join(tmpdir(), "ore-office-ocr-"));
  const helper = join(dir, "ocr-failure");
  writeFileSync(helper, readFileSync(officeFile("ocr-failure.sh")));
  chmodSync(helper, 0o755);
  process.env.ORE_OCR = helper;
  const lib = await tempLibrary();
  try {
    await expect(addSource(lib, officeFile("ocr-failure.png"))).rejects.toThrow(/can't open the image.*paste/i);
    expect(listItems(lib)).toHaveLength(0);
  } finally {
    if (previous === undefined) delete process.env.ORE_OCR;
    else process.env.ORE_OCR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("office-12: an empty paragraph-properties element does not borrow the next heading", async () => {
  const item = await addSource(await tempLibrary(), officeFile("word-outline-after-plain.docx"));
  expect(item.body).toBe("Opening paragraph\n\n# Chapter one\n");
});

test("office-08: notebook attachment references are cell-local and code examples stay literal", async () => {
  const item = await addSource(await tempLibrary(), officeFile("notebook-cell-attachments.ipynb"));
  const images = [...item.body.matchAll(/!\[(?:Diagram|Second)\]\(assets\/([^)]+)\)/g)];
  expect(images).toHaveLength(2);
  expect(readFileSync(join(item.dir, "assets", images[0]![1]!), "utf8")).toContain("Left ventricle");
  expect(readFileSync(join(item.dir, "assets", images[1]![1]!), "utf8")).toContain("Right ventricle");
  expect(item.body).toContain("`![Example](attachment:heart.svg)`");
});

test("office-11: Markdown reference images keep titles and leave code examples alone", async () => {
  const item = await addSource(await tempLibrary(), officeFile("text-reference.md"));
  expect(item.body).toMatch(/!\[Diagram\]\(assets\/[^)]+ "The heart"\)/);
  expect(item.body).toContain("`![Example](diagram.svg)`");
  expect(item.body).toContain("```md\n![Example](diagram.svg)\n```");
});

test("PowerPoint: package-root notes preserve content and highlights on reimport", async () => {
  const lib = await tempLibrary();
  const item = await addSource(lib, file("deck-root-notes.pptx"));
  expect(item.meta.title).toBe("How memory works");
  expect(item.meta.author).toBeUndefined();
  expect(item.meta.published).toBeUndefined();
  expect(item.body.match(/^## .+$/gm)).toEqual(["## Encoding", "## Storage", "## Retrieval"]);
  expect(item.body).toContain("Attention decides what gets in");
  expect(item.body).toContain("Start with the cocktail party example.");
  expect(item.body).toContain("Sub point for Retrieval");
  expect(images(item.body)).toEqual([]);
  expect(item.body).not.toContain("```");
  const other = await tempLibrary();
  const relative = await addSource(other, file("deck.pptx"));
  const h = addHighlight(relative, { exact: "Start with the cocktail party example.", note: "Keep this example.", intent: "keep" });
  writeFileSync(join(relative.dir, "source.pptx"), readFileSync(file("deck-root-notes.pptx")));
  const result = await reimportSource(other, relative.meta.id);
  expect(result.changed).toBe(false);
  expect(readAnnotations(result.item)).toContainEqual(h);
});

test("text originals retain their input bytes and declared encoding", async () => {
  for (const name of ["shift-jis.html", "utf16.csv", "utf16.md", "bom-notebook.ipynb", "lecture.srt"]) {
    const lib = await tempLibrary();
    const input = readFileSync(file(name));
    const item = await addSource(lib, file(name));
    const ext = name.split(".").at(-1)!;
    expect(readFileSync(join(item.dir, `source.${ext}`))).toEqual(input);
    expect(item.meta.author).toBeUndefined();
    expect(item.meta.published).toBeUndefined();
    expect(images(item.body)).toEqual([]);
    if (name === "utf16.csv") {
      expect(item.meta.title).toBe("utf16");
      expect(item.body).toBe("| Topic | Answer |\n| --- | --- |\n| Spacing | Wait one day |\n");
    } else if (name === "utf16.md") {
      expect(item.meta.title).toBe("Spacing");
      expect(item.body).toBe("# Spacing\n\nWait one day before retrieving.\n");
    } else if (name === "bom-notebook.ipynb") {
      expect(item.meta.title).toBe("Introducing NumPy");
      expect(item.body).toBe(readFileSync(join(import.meta.dir, "golden/notebook.md"), "utf8").split("---\n").slice(2).join("---\n"));
    } else if (name === "lecture.srt") {
      expect(item.meta.title).toBe("lecture");
      expect(item.body).toBe("[00:01] Welcome to the lecture on memory. Today we cover spacing and retrieval.\n\n[00:41] Now the forgetting curve.\n");
      expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
    }
    if (name !== "bom-notebook.ipynb") expect(item.body).not.toContain("```");
    if (name === "shift-jis.html") {
      expect(item.meta.title).toBe("日本の文学");
      expect(item.meta.author).toBeUndefined();
      expect(item.meta.published).toBeUndefined();
      expect(item.body).toContain("吾輩は猫である。");
      expect(item.body.trim().endsWith("吾輩は猫である。")).toBe(true);
      expect(images(item.body)).toEqual([]);
      expect(item.body).not.toContain("```");
      expect(new TextDecoder("shift_jis").decode(input)).toContain(`<h1>${item.meta.title}</h1>`);
      expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
    }
  }
});

test("adding a file again repairs a missing original without replacing learning records", async () => {
  const { unlinkSync } = await import("node:fs");
  const { setItemArchived } = await import("../src/items.ts");
  for (const archived of [false, true]) {
    const lib = await tempLibrary();
    const item = await addSource(lib, file("notes.docx"));
    const h = addHighlight(item, { exact: item.body.match(/\w[^\n]+/)![0], intent: "keep", note: "My note" });
    const source = join(item.dir, "source.docx");
    unlinkSync(source);
    if (archived) await setItemArchived(lib, item.meta.id, true);
    const added = await addSource(lib, file("notes.docx"));
    expect(added.meta.id).toBe(item.meta.id);
    expect(added.body).toBe(item.body);
    expect(added.meta.author).toBe(item.meta.author);
    expect(added.meta.title).toBe(item.meta.title);
    expect(added.meta.published).toBe(item.meta.published);
    expect(added.meta.archived_at).toBeUndefined();
    expect(existsSync(source)).toBe(true);
    expect(readFileSync(source)).toEqual(readFileSync(file("notes.docx")));
    expect(readAnnotations(added)).toContainEqual(h);
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  }
});

test("PowerPoint: package-root picture targets keep the same figures", async () => {
  const relative = await addSource(await tempLibrary(), file("deck-pictures.pptx"));
  const rooted = await addSource(await tempLibrary(), file("deck-root-pictures.pptx"));
  expect(images(relative.body).length).toBeGreaterThan(0);
  expect(rooted.body).toBe(relative.body);
  expect(rooted.meta.title).toBe(relative.meta.title);
  for (const image of images(rooted.body))
    expect(readFileSync(join(rooted.dir, image.path))).toEqual(readFileSync(join(relative.dir, image.path)));
});

test("feed intake resolves inherited and element xml:base for posts, site and pictures (feeds-05)", async () => {
  const { parseFeed } = await import("../src/feeds.ts");
  const xml = readFileSync(join(FIX, "feeds/xml-base.xml"), "utf8");
  const parsed = await parseFeed(xml, "https://feeds.example.test/rss/feed.xml");
  expect(parsed.title).toBe("Ore feed fixture");
  expect(parsed.site).toBe("https://site.example.test/learn/index");
  expect(parsed.posts).toEqual([
    { title: "Lesson one", author: "Ada", published: "2026-11-20T12:00:00.000Z", url: "https://site.example.test/learn/articles/one", image: "https://site.example.test/learn/images/diagram.png", summary: "Opening words Closing words" },
    { title: "Lesson two", author: undefined, published: undefined, url: "https://site.example.test/learn/two", image: "https://site.example.test/learn/pictures/two.png", summary: undefined },
  ]);
});

test("feed intake decodes declared XML and HTTP encodings before reading titles and URLs (feeds-06)", async () => {
  const { findFeed, followFeed, refreshFeeds, feedView } = await import("../src/feeds.ts");
  const published = new Date(Date.now() - 86400_000).toUTCString();
  const xml = readFileSync(join(FIX, "feeds/latin1.xml")).toString("latin1").replace("20 Nov 2026 12:00:00 GMT", published);
  const bytes = Buffer.from(xml, "latin1");
  const url = "https://feeds.example.test/rss/feed.xml";
  const cases: [Uint8Array, string][] = [
    [bytes, "application/rss+xml; charset=ISO-8859-1"],
    [bytes, "application/rss+xml"],
    [Buffer.from(xml.replace(' encoding="ISO-8859-1"', ""), "latin1"), 'application/rss+xml; charset="ISO-8859-1"'],
    [Buffer.from(xml.replace("ISO-8859-1", "UTF-8"), "utf8"), "application/rss+xml"],
    [Buffer.from("\uFEFF" + xml.replace("ISO-8859-1", "UTF-16"), "utf16le"), "application/rss+xml"],
  ];
  for (const [body, type] of cases) {
    serve({ [url]: { body: body as BodyInit, type } });
    expect((await findFeed(url)).title).toBe("Café");
    const lib = await tempLibrary();
    await followFeed(lib, url);
    expect((await refreshFeeds(lib)).failed).toEqual([]);
    expect(feedView(lib).posts[0]).toMatchObject({ title: "Café lesson", url: "https://example.test/caf%C3%A9", author: "Ada", published: new Date(published).toISOString() });
  }
});

test("feed intake uses permalink GUIDs and real links but never opaque GUIDs (feeds-07)", async () => {
  const { parseFeed } = await import("../src/feeds.ts");
  const parsed = await parseFeed(readFileSync(join(FIX, "feeds/guids.xml"), "utf8"), "https://feeds.example.test/rss/feed.xml");
  expect(parsed.posts.map((p) => [p.title, p.url])).toEqual([
    ["Default permalink", "https://example.test/default"],
    ["Explicit permalink", "https://example.test/explicit"],
    ["Linked opaque", "https://example.test/linked"],
  ]);
});

test("feed intake preserves plain Atom titles and reads HTML and XHTML titles as text (feeds-08)", async () => {
  const { parseFeed } = await import("../src/feeds.ts");
  const parsed = await parseFeed(readFileSync(join(FIX, "feeds/text-titles.xml"), "utf8"), "https://feeds.example.test/rss/feed.xml");
  expect(parsed.title).toBe("Learn <T> & practice");
  expect(parsed.posts.map((p) => p.title)).toEqual(["Use <T> in TypeScript", "Use <U> by default", "Use <V> & practice", "Use <W> & practice"]);
});

test("feed intake discovers and refreshes prefixed Atom while rejecting a truncated root (feeds-09)", async () => {
  const { parseFeed, findFeed, followFeed, refreshFeeds, feedView } = await import("../src/feeds.ts");
  const xml = readFileSync(join(FIX, "feeds/prefixed-atom.xml"), "utf8");
  const url = "https://feeds.example.test/feed.xml";
  const parsed = await parseFeed(xml, url);
  expect(parsed.title).toBe("Prefixed lessons");
  expect(parsed.site).toBe("https://example.test/lessons/");
  expect(parsed.posts[0]).toEqual({ title: "Use <T>", url: "https://example.test/post", author: "Ada", published: "2026-11-20T12:00:00.000Z", image: "https://example.test/diagram.png" });
  serve({ [url]: { body: xml.replace("2026-11-20T12:00:00Z", new Date(Date.now() - 86400_000).toISOString()), type: "application/atom+xml" } });
  expect((await findFeed(url)).posts).toBe(1);
  const lib = await tempLibrary();
  await followFeed(lib, url);
  expect((await refreshFeeds(lib)).failed).toEqual([]);
  expect(feedView(lib).posts).toHaveLength(1);
  await expect(parseFeed(xml.replace("</a:feed>", ""), url)).rejects.toThrow("stops partway");
  expect(await parseFeed(xml.replaceAll("a:", "alt:").replace("xmlns:a=", "xmlns:alt="), url)).toEqual(parsed);
});

test("Excel: a formula whose saved result is empty text is a blank cell, not a pending formula or a refusal", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const book = unzipSync(new Uint8Array(readFileSync(officeFile("sheets-formula.xlsx"))));
  const sheet = strFromU8(book["xl/worksheets/sheet1.xml"]!);
  book["xl/worksheets/sheet1.xml"] = strToU8(sheet.replace("</sheetData>", `<row r="3"><c r="A3" t="str"><f t="shared" ref="A3:A4" si="0">IF(B3="","",B3*2)</f><v></v></c><c r="B3"><v>7</v></c></row><row r="4"><c r="A4" t="str"><f t="shared" si="0"/><v></v></c><c r="B4"><v>8</v></c></row></sheetData>`));
  const dir = mkdtempSync(join(tmpdir(), "ore-xlsx-"));
  writeFileSync(join(dir, "blank-results.xlsx"), zipSync(book));
  const item = await addSource(await tempLibrary(), join(dir, "blank-results.xlsx"));
  expect(item.body).toContain("| =1+1 |");
  expect(item.body).toContain("7");
  expect(item.body).toContain("8");
  expect(item.body).not.toContain("=IF");
});

test("Word: an outline level a tracked change took away does not make a heading", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const doc = unzipSync(new Uint8Array(readFileSync(officeFile("word-outline-after-plain.docx"))));
  const xml = strFromU8(doc["word/document.xml"]!);
  doc["word/document.xml"] = strToU8(xml.replace("<w:p><w:pPr/><w:r><w:t>Opening paragraph", `<w:p><w:pPr><w:jc w:val="left"/><w:pPrChange w:id="1" w:author="A"><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:pPrChange></w:pPr><w:r><w:t>Opening paragraph`));
  const dir = mkdtempSync(join(tmpdir(), "ore-docx-"));
  writeFileSync(join(dir, "tracked.docx"), zipSync(doc));
  const item = await addSource(await tempLibrary(), join(dir, "tracked.docx"));
  expect(item.body).toContain("Opening paragraph\n\n# Chapter one");
  expect(item.body).not.toContain("# Opening paragraph");
});

test("a Markdown file's picture that isn't beside it stays as written, never a link into this Mac's folders", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-md-"));
  writeFileSync(join(dir, "notes.md"), "# Notes\n\nA chart of the forgetting curve, described in words long enough to be a source.\n\n![chart](img/chart.png)\n");
  const item = await addSource(await tempLibrary(), join(dir, "notes.md"));
  expect(item.body).toContain("![chart](img/chart.png)");
  expect(item.body).not.toContain("file:");
});

test("PowerPoint: a raised or lowered number keeps its place, and an ordinal stays a word", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const deck = unzipSync(new Uint8Array(readFileSync(file("deck-pictures.pptx"))));
  const run = (t: string, baseline?: number) => `<a:r><a:rPr lang="en-US"${baseline === undefined ? "" : ` baseline="${baseline}"`}/><a:t>${t}</a:t></a:r>`;
  const line = (...runs: string[]) => `<p:sp><p:txBody><a:p>${runs.join("")}</a:p></p:txBody></p:sp>`;
  deck["ppt/slides/slide1.xml"] = strToU8(strFromU8(deck["ppt/slides/slide1.xml"]!).replace("</p:spTree>", `${line(run("9.5 × 10"), run("12", 30000), run(" km, CO", 0), run("2", -25000))}${line(run("the 21"), run("st", 30000), run(" century, 10"), run("N", 30000), run(" steps"))}</p:spTree>`));
  const dir = mkdtempSync(join(tmpdir(), "ore-pptx-"));
  writeFileSync(join(dir, "powers.pptx"), zipSync(deck));
  const { body } = await addSource(await tempLibrary(), join(dir, "powers.pptx"));
  expect(body).toContain("- 9.5 × 10¹² km, CO₂\n- the 21st century, 10^N steps");
});

test("PowerPoint: equations come in as formulas, one Ore can't read as a marked gap, and a program as code", async () => {
  // Month 6: a deck's every formula was dropped without a word ("where is what the line predicts."), its code a bulleted list.
  const deck = unzipSync(new Uint8Array(readFileSync(file("deck-pictures.pptx"))));
  const text = (words: string, face = "") => `<a:r><a:rPr lang="en-US">${face && `<a:latin typeface="${face}"/>`}</a:rPr><a:t>${words}</a:t></a:r>`;
  const letter = (c: string) => `<m:r><a:rPr lang="en-US" i="1"><a:latin typeface="Cambria Math"/></a:rPr><m:t>${c}</m:t></m:r>`;
  const math = (inner: string) => `<a14:m xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${inner}</a14:m>`;
  const mean = `<m:acc><m:accPr><m:chr m:val="\u0305"/></m:accPr><m:e>${letter("y")}</m:e></m:acc>`;
  const shape = (...lines: string[]) => `<p:sp><p:txBody>${lines.map((l) => `<a:p>${l}</a:p>`).join("")}</p:txBody></p:sp>`;
  const table = `<p:graphicFrame><a:tbl>${[text("Slope"), math(`<m:oMath><m:sSub><m:e>${letter("b")}</m:e><m:sub>${letter("1")}</m:sub></m:sSub></m:oMath>`)].map((c) => `<a:tr><a:tc><a:txBody><a:p>${c}</a:p></a:txBody></a:tc></a:tr>`).join("")}</a:tbl></p:graphicFrame>`;
  deck["ppt/slides/slide1.xml"] = strToU8(strFromU8(deck["ppt/slides/slide1.xml"]!).replace("</p:spTree>", `<mc:AlternateContent><mc:Choice Requires="a14">${shape(
    text("As small as possible:"), math(`<m:oMathPara><m:oMath>${letter("S=")}${mean}</m:oMath></m:oMathPara>`),
    text("where ") + math(`<m:oMath>${mean}</m:oMath>`) + text(" is the mean."), text("and ") + math("<m:oMath><m:oddPart/></m:oMath>") + text(" is not."), `${text("two")}<a:br/>${text("lines")}`,
  )}</mc:Choice><mc:Fallback>${shape(text(" "))}</mc:Fallback></mc:AlternateContent>${shape(text("for n in tides:", "Courier New"), text("    print(n)", "Courier New"))}${table}</p:spTree>`));
  const path = join(mkdtempSync(join(tmpdir(), "ore-pptx-")), "formulas.pptx");
  writeFileSync(path, zipSync(deck));
  const { body } = await addSource(await tempLibrary(), path);
  expect(body).toContain("- As small as possible:\n\n$$\nS=\\bar{y}\n$$\n\n- where $$\\bar{y}$$ is the mean.\n- and [missing formula: it is in the original] is not.\n- two lines\n\n```\nfor n in tides:\n    print(n)\n```");
  expect(body).toMatch(/\| Slope \|\n\| --- \|\n\| \$\$\{b\}_\{1\}\$\$ \|/);
});

test("PowerPoint: a large figure that comes again on three slides is kept on each; only a small repeated logo is left out (office-05)", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const deck = unzipSync(new Uint8Array(readFileSync(file("deck-pictures.pptx"))));
  // The sample's logo, drawn as large as its figure on all three slides: a diagram each slide builds on.
  for (const n of [1, 2, 3]) deck[`ppt/slides/slide${n}.xml`] = strToU8(strFromU8(deck[`ppt/slides/slide${n}.xml`]!).replaceAll('cx="1016000" cy="508000"', 'cx="5080000" cy="3048000"'));
  const dir = mkdtempSync(join(tmpdir(), "ore-pptx-"));
  writeFileSync(join(dir, "steps.pptx"), zipSync(deck));
  const item = await addSource(await tempLibrary(), join(dir, "steps.pptx"));
  expect(item.body.split(/<!-- slide \d+ -->/).slice(1).map((s) => images(s).length)).toEqual([2, 2, 1]);
});

// F1563: Notion makes a link of any name that ends like a web address, so "CLAUDE.md" comes in
// as [CLAUDE.md](http://CLAUDE.md), a link to a site that isn't there.
describe("a file's name that Notion turned into a link", () => {
  const body = async (md: string, html = false) => (await addText(await tempLibrary(), md, { html })).body;

  test("is the plain name again, in a list, a table and bold text", async () => {
    const md = await body('# Notes\n\nKeep [CLAUDE.md](http://CLAUDE.md) short. See **[learn-ai-sources.md](http://learn-ai-sources.md/)**, [`notes.v2.md`](http://notes.v2.md) and [**TODO.md**](http://TODO.md), in [__init__.py](http://__init__.py).\n\n| File | Job |\n| --- | --- |\n| [run_all.sh](http://run_all.sh) | runs [main.py](http://main.py) |\n');
    expect(md).toContain("Keep CLAUDE.md short. See **learn-ai-sources.md**, `notes.v2.md` and **TODO.md**, in \\_\\_init\\_\\_.py.");
    expect(md).toContain("| run_all.sh | runs main.py |");
  });

  test("is the plain name again in a paste that carries its HTML", async () => {
    const md = await body('<h1>Notes</h1><p>Keep <a href="http://CLAUDE.md">CLAUDE.md</a> short, and read <a href="https://agents.md">AGENTS.md</a> for the format other tools share.</p>', true);
    expect(md).toContain("Keep CLAUDE.md short");
    expect(md).toContain("[AGENTS.md](https://agents.md");
  });

  test("is the plain name again in a saved HTML file (Notion's export)", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "ore-export-")), "notes.html");
    writeFileSync(path, `<html><head><title>Notes</title></head><body><article><h1>Notes</h1><p>Keep <a href="http://CLAUDE.md">CLAUDE.md</a> short.</p>${"<p>A short file is read whole every time, so each line in it has to earn its place there.</p>".repeat(6)}</article></body></html>`);
    expect((await addSource(await tempLibrary(), path)).body).toContain("Keep CLAUDE.md short.");
  });

  test("is the plain name again on a Notion page added from the browser", async () => {
    serve({});
    const html = web("notion-page.html").replace("To memory step", 'Keep <a href="http://CLAUDE.md">CLAUDE.md</a> short. To memory step');
    expect(html).toContain("http://CLAUDE.md");
    const item = await addTab(await tempLibrary(), { tab: { browser: "Chrome", url: "https://samheckle.notion.site/Notes-64ca302e57af4021840c045bfd750a39", title: "Notes", html, text: "Notes\nKeep CLAUDE.md short. To memory step" } });
    expect(item.body).toContain("Keep CLAUDE.md short");
  });

  test("a real link stays: another name, https, a path, a site, and an example in code", async () => {
    const kept = ["[AGENTS.md](https://agents.md)", "[the guide](http://CLAUDE.md)", "[README.md](http://example.com/README.md)", "[obsidian.md](http://obsidian.md)", "[agents.md](http://agents.md)", "[Obsidian.md](http://obsidian.md)", "[Brew.sh](http://brew.sh)", "[999.md](http://999.md)", "[www.abc.com.py](http://www.abc.com.py)", "[abc.com.py](http://abc.com.py)", "[brew.sh](http://brew.sh)", "[docs.rs](http://docs.rs)", "[example.com](http://example.com)", "`[CLAUDE.md](http://CLAUDE.md)`"];
    const md = await body(`# Links\n\n${kept.join("\n\n")}\n\n\`\`\`\n[CLAUDE.md](http://CLAUDE.md)\n\`\`\`\n`);
    for (const k of kept) expect(md).toContain(k);
    expect(md).toContain("```\n[CLAUDE.md](http://CLAUDE.md)\n```");
  });
});

// F1564: a Hugging Face Space's page is only a frame around the article, which sits at an address of its own.
describe("a Hugging Face Space that is an article", () => {
  const link = "https://huggingface.co/spaces/acme/blogpost-demo";
  const inner = "https://acme-blogpost-demo.static.hf.space/index.html";
  const frame = web("hf-space.html");
  const picture = { body: readFileSync(file("screenshot.png")), type: "image/png" };
  const pages = { [link]: { body: frame, type: HTML }, [inner]: { body: web("hf-space-article.html"), type: HTML }, "https://acme-blogpost-demo.static.hf.space/assets/chart.png": picture, "https://acme-blogpost-demo.static.hf.space/assets/cover.png": picture };

  test("comes in as its article, under the link he added", async () => {
    serve(pages);
    expect(await peekLink(link)).toMatchObject({ title: "Cleaning web text", type: "article" });
    const lib = await tempLibrary();
    const item = await addSource(lib, link);
    // Its authors and day are in the block of settings a Distill page keeps, not in its text.
    expect(item.meta).toMatchObject({ title: "Cleaning web text", author: "Ada Reed and Ben Ortiz", published: "2026-05-28", url: link });
    expect(item.body).toContain("Duplicate pages teach a model");
    expect(item.body.match(/^## .+/gm)).toEqual(["## Why duplicates go first", "## A filter to try"]);
    expect(item.body).toMatch(/!\[Pages kept at each step\]\(assets\/[^)]+\.png\)/);
    // Its share picture, named from the article's own address, is its thumbnail.
    expect(readdirSync(item.dir).some((f) => f.startsWith("thumb"))).toBe(true);
    expect(item.body).toContain("def keep(page):\n    return page.words > 50");
    expect(item.body).toContain("a person reading a hundred pages by eye");
    // Reimport follows the same link to the same article.
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  });

  test("a Space added from the browser tab is read by its link: the tab holds only the frame", async () => {
    serve(pages);
    const item = await addTab(await tempLibrary(), { tab: { browser: "Chrome", url: link, title: "Demo", html: frame, text: "Spaces" } });
    expect(item.meta).toMatchObject({ title: "Cleaning web text", url: link });
  });

  test("a frame that leads anywhere else is not followed", async () => {
    // Any other address is refused by this file's own fetch, which fails the test.
    serve({ [link]: { body: frame.replace(inner, "https://evil.example/static.hf.space/index.html"), type: HTML } });
    expect(await peekLink(link)).toMatchObject({ refused: expect.stringContaining("huggingface.co") });
  });
});

// What a code review found those same rules reaching too far on (2026-12-25).
describe("import rules stop where they should", () => {
  const prose = (about: string, n = 6) => Array.from({ length: n }, (_, i) => `<p>Paragraph ${i + 1} about ${about} says one more thing worth keeping, in a sentence long enough to be read as prose and not as a menu.</p>`).join("\n");
  const page = (title: string, body: string, head = "") => `<html><head><title>${title}</title>${head}</head><body>${body}</body></html>`;
  const read = async (body: string, title = "A post", url = "https://post.example/a") => htmlToDoc(page(title, `<article><h1>${title}</h1>${body}</article>`), url);
  const markdownFile = async (md: string) => {
    const path = join(mkdtempSync(join(tmpdir(), "ore-md-")), "notes.md");
    writeFileSync(path, md);
    return (await addSource(await tempLibrary(), path)).body;
  };

  test("a sentence about iframes keeps its words, and a frame without its end takes nothing with it", async () => {
    const doc = await read(`<p>The &lt;iframe&gt; tag embeds a page.</p><p>KEEP ME in between.</p><p>Close it with &lt;/iframe&gt; at the end.</p>${prose("frames")}`);
    for (const s of ["tag embeds a page.", "KEEP ME in between.", "at the end."]) expect(doc.markdown).toContain(s);
    const md = await markdownFile(`# Frames\n\n<iframe src="https://a.example/x" />\n\nA paragraph between.\n\n<iframe src="https://b.example/y"></iframe>\n`);
    expect(md).toContain("[Interactive on a.example](https://a.example/x)\n\nA paragraph between.\n\n[Interactive on b.example](https://b.example/y)");
  });

  test("a short article beside a long list of other stories stays the article", async () => {
    for (const cls of ["more", "post-list", "river"]) {
      const list = Array.from({ length: 60 }, (_, i) => `<li><a href="/story/${i}">Another story number ${i}</a> It tells of something else entirely, in a blurb long enough to look like the text of a page.</li>`).join("");
      const doc = await htmlToDoc(page("A short post", `<main><article><h1>A short post</h1>${prose("one thing", 5)}</article><section class="${cls}"><ul>${list}</ul></section></main>`), "https://post.example/short");
      expect(doc.markdown).toContain("Paragraph 5 about one thing");
      expect(doc.markdown).not.toContain("Another story number");
    }
  });

  test("a blog's own name as the page's heading is not the post's title", async () => {
    const doc = await htmlToDoc(page("On Learning - Quiet Thoughts", `<header><h1><a href="/">Quiet Thoughts</a></h1></header><article><h3>On Learning</h3>${prose("learning")}</article>`), "https://example.org/on-learning");
    expect(doc.title).toBe("On Learning");
  });

  test("words about marks and prices are not formulas", async () => {
    const doc = await read(`<p>In a pattern write \\( and \\) to group, and \\[ or \\] for a bracket. Prices: $ cheap, $$ fair, $$$ dear. The area is \\(\\pi r^2\\).</p>${prose("patterns")}`);
    expect(doc.markdown.replace(/\\/g, "")).toContain("write ( and ) to group, and [ or ] for a bracket. Prices: $ cheap, $$ fair, $$$ dear.");
    expect(doc.markdown).toContain("$$\\pi r^2$$");
  });

  test("raised words, prices and note numbers are not powers", async () => {
    const doc = await read(`<p>The 21<sup>ST</sup> century, a 10<sup>TH</sup> prize, $19<sup>.99</sup> each, found in 2019<sup>12,13</sup> again.</p>${prose("prices")}`);
    expect(doc.markdown).toContain("The 21ST century, a 10TH prize, $19.99 each, found in 2019¹²,¹³ again.");
  });

  test("code in a Markdown file is left as written, indented or in a list, and a README's links in code too", async () => {
    const code = '1. Add the picture:\n\n    ```html\n    <img src="b.png">\n    <iframe src="https://a.example/"></iframe>\n    ```\n\nThen:\n\n    <div>\n    <img src="a.png" alt="x">\n\n    </div>\n';
    const md = await markdownFile(`# Pictures\n\n<p>An HTML line.</p>\n\n${code}`);
    expect(md).toContain(code.trim());
    const readme = '```html\n<a href="about.html">About</a>\n```\n\n<a href="docs/a.md">Docs</a>';
    expect(absolutize(readme, "https://raw.githubusercontent.com/a/b/HEAD/README.md")).toBe('```html\n<a href="about.html">About</a>\n```\n\n<a href="https://github.com/a/b/blob/HEAD/docs/a.md">Docs</a>');
  });

  test("Markdown inside an HTML table keeps its list, and a table never closed keeps what follows it", async () => {
    const md = await markdownFile("# Notes\n\n<table><tr><td>\n\n- one\n- **two**\n\n</td></tr>\n\n# Never closed\n\nPara one.\n\nPara two.\n");
    expect(md).toContain("- one\n- **two**");
    expect(md).toContain("# Never closed\n\nPara one.\n\nPara two.");
  });

  test("a recording's language is a language, and a title's script is most of it", () => {
    for (const no of ["English", "XXX", "und", "mul", "x"]) expect(languageTag(no)).toBeUndefined();
    expect(["spa", "ger", "en-us", "pt-BR"].map(languageTag)).toEqual(["es", "de", "en-US", "pt-BR"]);
    expect(scriptLanguage("Learn kanji: 日 explained in English")).toBeUndefined();
    expect(["기억의 원리", "記憶のしくみ", "学习 JavaScript 教程", "How memory works"].map(scriptLanguage)).toEqual(["ko", "ja", "zh-CN", undefined]);
    expect(textLanguage("기억은 다시 떠올릴 때 강해진다. ".repeat(40) + "の")).toBe("ko");
    expect(textLanguage("记忆在回想时变得更牢固。".repeat(40) + "の")).toBe("zh-CN");
  });

  test("a drawn table with a total keeps a row for each line", () => {
    const table = "+-------+-----+\n| Item  | Qty |\n+-------+-----+\n| pots  | 40  |\n| jugs  | 12  |\n| cups  | 9   |\n+-------+-----+\n| sum   | 61  |\n+-------+-----+";
    expect(plainText(`The stock is counted once a week by hand.\n\n${table}\n`).body).toContain("| Item | Qty |\n| --- | --- |\n| pots | 40 |\n| jugs | 12 |\n| cups | 9 |\n| sum | 61 |");
  });

  test("a chart's dates, levels and shares are drawn as they are", async () => {
    const pts = (values: (string | number)[]) => values.map((v, idx) => `<c:pt idx="${idx}"><c:v>${v}</c:v></c:pt>`).join("");
    const nums = (tag: string, values: number[], code = "General") => `<c:${tag}><c:numRef><c:numCache><c:formatCode>${code}</c:formatCode>${pts(values)}</c:numCache></c:numRef></c:${tag}>`;
    const draw = async (kind: string, inner: string) => new TextDecoder().decode((await officeChart(`<c:chartSpace><c:chart><c:plotArea><c:${kind}>${inner}</c:${kind}></c:plotArea></c:chart></c:chartSpace>`)).asset!.data);
    const ser = (name: string, inner: string) => `<c:ser><c:tx><c:v>${name}</c:v></c:tx>${inner}</c:ser>`;
    const dated = await draw("scatterChart", ser("Rain", nums("xVal", [45292, 45323, 45352], "m/d/yyyy") + nums("yVal", [1, 5, 3])));
    expect(dated).not.toContain("NaN");
    expect(dated).toContain("2024");
    expect(await draw("lineChart", ser("Rain", nums("cat", [45292, 45323], "mmm") + nums("val", [1, 5])))).toContain("2024-02");
    const levels = `<c:cat><c:multiLvlStrRef><c:multiLvlStrCache><c:lvl>${pts(["Q1", "Q2", "Q1", "Q2"])}</c:lvl><c:lvl><c:pt idx="0"><c:v>2023</c:v></c:pt><c:pt idx="2"><c:v>2024</c:v></c:pt></c:lvl></c:multiLvlStrCache></c:multiLvlStrRef></c:cat>`;
    const leveled = await draw("barChart", ser("Sales", levels + nums("val", [1, 2, 3, 4])));
    for (const l of ["2023 Q1", "2023 Q2", "2024 Q1", "2024 Q2"]) expect(leveled).toContain(l);
    const share = await draw("barChart", `<c:grouping val="percentStacked"/>${ser("A", nums("val", [10, 200]))}${ser("B", nums("val", [30, 100]))}`);
    expect(share).toContain("100%");
    expect(share).not.toContain(">300<");
  });

  test("a chat's own words stay when they are the name of the code's language", () => {
    const code = (lang: string, text: string) => `<div class="group"><div>${lang}</div><div><pre><code class="language-${lang}">${text}</code></pre></div></div>`;
    const { document } = parseHTML(`<html><body><main><div data-testid="user-message"><p>Show me both</p></div><div data-testid="assistant-message"><div class="standard-markdown"><ol><li><p><strong>Python</strong></p>${code("python", "print(1)")}</li><li><p><strong>Bash</strong></p>${code("bash", "echo 1")}</li></ol></div></div></main></body></html>`);
    const md = replyMarkdown(document.querySelector(".standard-markdown") as unknown as Parameters<typeof replyMarkdown>[0]);
    expect(md).toContain("**Python**");
    expect(md).toContain("**Bash**");
    expect(md).not.toMatch(/^\s*python$/m);
  });

  test("a page's note to browsers without scripts forwards no one", () => {
    expect(forwardsTo(page("App", `<div id="root"></div>`, `<noscript><meta http-equiv="refresh" content="0; url=/nojs"></noscript>`), "https://app.example/")).toBeUndefined();
  });

  test("a moved page keeps the link he added, once, and the Add box reads it too", async () => {
    serve({
      "https://moved.example/essay": { body: page("Moved", "", `<meta http-equiv="refresh" content="0; url=/essay/final">`), type: HTML },
      "https://moved.example/essay/final": { body: page("Local files", `<article><h1>Local files</h1>${prose("files")}</article>`), type: HTML },
    });
    expect(await peekLink("https://moved.example/essay")).toMatchObject({ title: "Local files" });
    const lib = await tempLibrary();
    const item = await addSource(lib, "https://moved.example/essay");
    expect(item.meta.url).toBe("https://moved.example/essay");
    expect((await addSource(lib, "https://moved.example/essay")).meta.id).toBe(item.meta.id);
    expect(listItems(lib)).toHaveLength(1);
  });

  test("a Drive file too big for Google to scan comes in, and one only he can open is read from his tab", async () => {
    const drive = "https://drive.google.com/uc?export=download&id=1AbC-d_9";
    const form = `<html><body><p>Google Drive can't scan this file for viruses.</p><form id="download-form" action="https://drive.usercontent.google.com/download" method="get"><input type="submit" value="Download anyway"/><input type="hidden" name="id" value="1AbC-d_9"><input type="hidden" name="export" value="download"><input type="hidden" name="confirm" value="t"></form></body></html>`;
    serve({ [drive]: { body: form, type: HTML }, "https://drive.usercontent.google.com/download?id=1AbC-d_9&export=download&confirm=t": { body: readFileSync(file("textbook.pdf")), type: "application/octet-stream", headers: { "content-disposition": 'attachment; filename="Course reader.pdf"' } } });
    expect((await addSource(await tempLibrary(), "https://drive.google.com/file/d/1AbC-d_9/view")).meta.type).toBe("pdf");
    serve({ [drive]: { body: page("Sign in", "<p>Sign in to continue to Google Drive</p>"), type: HTML } });
    const link = "https://colab.research.google.com/drive/1AbC-d_9";
    const item = await addTab(await tempLibrary(), { tab: { browser: "Chrome", url: link, title: "My notebook", html: page("My notebook", `<article><h1>My notebook</h1>${prose("tensors")}</article>`), text: "My notebook" } });
    expect(item.body).toContain("Paragraph 6 about tensors");
  });

  test("a podcast's front page with one player is not its episode", () => {
    expect(pageAudio(page("The show", `<div class="powerpress_player"><audio><source src="https://media.show.example/9.mp3" /></audio></div>`), "https://show.example/")).toBeUndefined();
  });

  test("a page's data gives the text only of the article he asked for", async () => {
    const article = (about: string) => `## Why ${about}\n\n${`A long account of ${about} that runs to many lines and says a good deal. `.repeat(20)}\n\n## How ${about}\n\n${`More about ${about}, one step after another until the end. `.repeat(20)}`;
    const sent = (slug: string, text: string) => `<script>self.__next_f.push([1,${JSON.stringify(`1a:T${new TextEncoder().encode(text).length.toString(16)},${text}\n2b:{"post":{"slug":"${slug}","title":"${slug}","content":"$1a"}}`)}])</script>`;
    const post = (script: string) => htmlToDoc(page("A short note", `<main><article><h1>A short note</h1>${prose("one small thing", 4)}</article>${script}</main>`), "https://notes.example/a-short-note");
    expect((await post(sent("another-story", article("otters")))).markdown).toContain("Paragraph 4 about one small thing");
    expect((await post(sent("another-story", article("otters")))).markdown).not.toContain("otters");
    expect((await post(sent("a-short-note", article("otters")))).markdown).toContain("## How otters");
    // An old link sent on to the page's new address still names it by its title.
    const moved = sent("a-short-note-2", article("otters")).replace('\\"title\\":\\"a-short-note-2\\"', '\\"title\\":\\"A short note\\"');
    expect((await post(moved)).markdown).toContain("## How otters");
  });

  test("a chart with a series the file saved no numbers for says so, and one in a 1904 workbook has its own dates", async () => {
    const pts = (values: (string | number)[]) => values.map((v, idx) => `<c:pt idx="${idx}"><c:v>${v}</c:v></c:pt>`).join("");
    const cache = (tag: string, values: number[], code = "General") => `<c:${tag}><c:numRef><c:f>S!A1</c:f><c:numCache><c:formatCode>${code}</c:formatCode>${pts(values)}</c:numCache></c:numRef></c:${tag}>`;
    const chart = (series: string, head = "") => officeChart(`<c:chartSpace>${head}<c:chart><c:title><c:tx><a:t>Yearly rain</a:t></c:tx></c:title><c:plotArea><c:lineChart>${series}</c:lineChart></c:plotArea></c:chart></c:chartSpace>`);
    const half = await chart(`<c:ser>${cache("val", [1, 5])}</c:ser><c:ser><c:val><c:numRef><c:f>S!B1:B2</c:f></c:numRef></c:val></c:ser>`);
    expect(half.asset).toBeUndefined();
    expect(half.markdown).toBe("*A chart was here: Yearly rain. Open the original to see it.*");
    const old = await chart(`<c:ser>${cache("cat", [43830, 43861], "mmm yyyy")}${cache("val", [1, 5])}</c:ser>`, `<c:date1904 val="1"/>`);
    expect(new TextDecoder().decode(old.asset!.data)).toContain("2024-02");
  });

  test("a PDF drawn as a web page marks the figures and picture pages it can't bring", async () => {
    const line = (y: number, text: string) => `<div class="t m0 x0 h1 y${y} ff1 fs0 fc0">${text}</div>`;
    const css = `.x0{left:100px;}${[0, 1, 2, 3, 4, 5].map((n) => `.y${n}{bottom:${700 - n * 40}px;}`).join("")}.fs0{font-size:12px;}`;
    const sheet = (n: number, words: string[]) => `<div id="pf${n}" class="pf"><div class="pc"><img class="bi x0 y0" src="bg${n}.png"/>${words.map((w, i) => line(i, w)).join("")}</div></div>`;
    const text = (n: number) => [1, 2, 3, 4, 5].map((i) => `Page ${n} says its line number ${i} in words of its own, as the others do.`);
    const doc = await htmlToDoc(page("", [sheet(1, text(1)), sheet(2, [...text(2), "Figure 1.2: Each layer reads the one below it."]), sheet(3, []), sheet(4, text(4)), sheet(5, text(5)), sheet(6, text(6))].join(""), `<meta name="generator" content="pdf2htmlEX"/><style>${css}</style>`), "https://book.example/intro.html");
    expect(doc.markdown).toContain("[missing figure: it is in the original]\n\nFigure 1.2: Each layer reads the one below it.");
    expect(doc.markdown).toMatch(/Figure 1\.2:.*\n\n\[missing figure: page 3 is a picture, in the original\]\n\nPage 4 says/);
    expect(doc.markdown.match(/\[missing figure/g)).toHaveLength(2);
  });

  test("a link that leads to the site's front page is refused however it is sent, and a renamed page is not", () => {
    expect(elsewhere("https://news.example/story/12345", "https://news.example/")).toMatch(/now leads to news\.example’s home page.*add that link instead/);
    for (const [asked, landed] of [
      ["https://news.example/index.html", "https://news.example/"],
      ["https://news.example/en", "https://news.example/"],
      ["https://news.example/story/12345", "https://news.example/?p=12345"],
      ["https://docs.example/docs/setup-ssh", "https://docs.example/docs/installation"],
      ["https://docs.example/docs/single-logon", "https://docs.example/docs/sso/how-it-works"],
    ] as const) expect(elsewhere(asked, landed)).toBeNull();
    for (const wall of ["/login", "/accounts/login/", "/login/oauth?next=/a", "/signin.php", "/sso/saml", "/u/login/identifier"]) expect(elsewhere("https://news.example/story/12345", `https://news.example${wall}`)).toContain("signed-in visitors");
  });

  test("a tutorial that is mostly one long program keeps its code block and its prose", async () => {
    const code = Array.from({ length: 40 }, (_, i) => `const step${i} = await run(${i}); // step ${i}`).join("\n");
    const doc = await htmlToDoc(page("One long script", `<article><h1>One long script</h1><p>Run this.</p><pre><code class="language-js">${code}</code></pre></article>`), "https://code.example/script");
    expect(doc.markdown).toContain("Run this.");
    expect(doc.markdown).toMatch(/```js\nconst step0/);
  });

  test("a phrase in another script stays in its sentence", () => {
    const read = (body: string) => {
      const book = zipSync({
        "META-INF/container.xml": strToU8(`<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>`),
        "c.opf": strToU8(`<package><metadata><dc:title>会話</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`),
        "a.xhtml": strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`),
      });
      return epubToDoc(book).body;
    };
    expect(read(`<p>彼は<span lang="en">how are you</span>と言って、部屋を出ていった。</p>`)).toContain("彼はhow are youと言って、部屋を出ていった。");
  });

  test("a sidebar's podcast player does not make an article an episode, nor a donation clip the episode", () => {
    const player = `<div class="powerpress_player"><audio><source src="https://media.show.example/9.mp3" /></audio></div>`;
    expect(pageAudio(page("An essay", `<article>${prose("rivers")}</article><aside class="sidebar">${player}</aside>`), "https://show.example/an-essay/")).toBeUndefined();
    expect(pageAudio(page("An essay", `<article>${prose("rivers")}</article><div class="widget-area">${player}</div>`), "https://show.example/an-essay/")).toBeUndefined();
    // A theme that names its layout on the page itself still has an episode in its article.
    expect(pageAudio(page("Episode one", `<div class="right-sidebar elementor-widget-container"><article>${player}</article></div>`), "https://show.example/one/")).toBe("https://media.show.example/9.mp3");
    // 99% Invisible (2026-12-25): a 16-second thank-you clip was the only <audio>; the recording is the page's own download.
    const thanks = `<audio id="donate-audio" src="https://show.example/uploads/only-if-you-give.mp3"></audio>`;
    expect(pageAudio(page("The namesake", `<article>${prose("names")}</article>${thanks}`), "https://show.example/episode/the-namesake/")).toBeUndefined();
    expect(pageAudio(page("The namesake", `<article><a class="download" href="/episode/the-namesake/download">Download</a><a class="download" href="/episode/another/download">Download</a></article>${thanks}`), "https://show.example/episode/the-namesake/")).toBe("https://show.example/episode/the-namesake/download");
  });

  test("a video file is heard in the language it names, not its file name's", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-lang-"));
    const box = (type: string, ...inside: Uint8Array[]) => {
      const body = Buffer.concat(inside);
      const head = Buffer.alloc(8);
      head.writeUInt32BE(body.length + 8);
      head.write(type, 4, "latin1");
      return Buffer.concat([head, body]);
    };
    const mdhd = Buffer.alloc(24);
    // "spa": three letters of five bits each.
    mdhd.writeUInt16BE((("s".charCodeAt(0) - 0x60) << 10) | (("p".charCodeAt(0) - 0x60) << 5) | ("a".charCodeAt(0) - 0x60), 20);
    const hdlr = Buffer.alloc(24);
    hdlr.write("soun", 8, "latin1");
    const video = join(dir, "記憶のしくみ.mp4");
    writeFileSync(video, Buffer.concat([box("ftyp", Buffer.from("isom0000")), box("moov", box("trak", box("mdia", box("mdhd", mdhd), box("hdlr", hdlr))))]));
    const bin = join(dir, "transcribe");
    writeFileSync(bin, `#!/bin/sh\necho "$2" > '${join(dir, "language")}'\nprintf 'WEBVTT\\n\\n00:00:00.000 --> 00:00:04.000\\nHola a todos.\\n'\n`, { mode: 0o755 });
    const was = process.env.ORE_TRANSCRIBE;
    process.env.ORE_TRANSCRIBE = bin;
    try {
      const heard = async (opts = {}) => {
        await addSource(await tempLibrary(), video, opts);
        return readFileSync(join(dir, "language"), "utf8").trim();
      };
      expect(await heard()).toBe("es");
      expect(await heard({ language: "fr" })).toBe("fr");
    } finally {
      if (was === undefined) delete process.env.ORE_TRANSCRIBE;
      else process.env.ORE_TRANSCRIBE = was;
    }
  });

  test("a README's link named by code is made whole, and one shown in code is left", () => {
    const base = "https://raw.githubusercontent.com/a/b/HEAD/README.md";
    expect(absolutize("See [`api`](docs/api.md), [the *`cli`*](docs/cli.md \"CLI\") and `[x](y.md)`.\n\n[![Build `ok`](img/ok.svg)](docs/ci.md)", base)).toBe(
      "See [`api`](https://github.com/a/b/blob/HEAD/docs/api.md), [the *`cli`*](https://github.com/a/b/blob/HEAD/docs/cli.md \"CLI\") and `[x](y.md)`.\n\n[![Build `ok`](https://raw.githubusercontent.com/a/b/HEAD/img/ok.svg)](https://github.com/a/b/blob/HEAD/docs/ci.md)",
    );
  });

  test("a frame set inside an HTML paragraph is a link, not its Markdown spelled out", async () => {
    expect(await markdownFile(`# Demo\n\n<p align="center">Try it: <iframe src="https://a.example/x_y" title="The demo"></iframe></p>\n`)).toContain("Try it: [The demo](https://a.example/x_y)");
  });

  test("a row that holds only a demo or a drawing stays in a one-column table", async () => {
    const doc = await read(`<table><tr><td>First, the setup.</td></tr><tr><td><iframe src="https://demo.example/a" title="The demo"></iframe></td></tr><tr><td><svg width="300" height="200" viewBox="0 0 300 200"><rect width="200" height="90"/><text x="5" y="20">Flow</text></svg></td></tr></table>${prose("tables")}`);
    expect(doc.markdown).toContain("[The demo](https://demo.example/a)");
    expect(doc.markdown).toMatch(/!\[\]\(assets\/[^)]+\.svg\)/);
  });

  test("a reply's heading named for a language stays above its code", () => {
    const { document } = parseHTML(`<div class="standard-markdown"><section><h2>Python</h2><div><div>python</div><pre><code class="language-python">print(1)</code></pre></div></section><pre><code class="language-">plain</code></pre></div>`);
    const md = replyMarkdown(document.querySelector(".standard-markdown") as unknown as Parameters<typeof replyMarkdown>[0]);
    expect(md).toMatch(/^#+ Python$/m);
    expect(md).not.toMatch(/^python$/m);
    expect(md).toContain("plain");
  });

  test("two prices on two lines are not a formula, and one broken over a line is", async () => {
    const doc = await read(`<p>He paid $10 for milk.\nThe tag says US$ on the back.</p><p>So $a_1 +\nb_1$ holds.</p>${prose("prices")}`);
    expect(doc.markdown).not.toContain("$$10");
    expect(doc.markdown).toContain("$$a_1 + b_1$$");
  });

  test("a site that asks for a second is asked again, once", async () => {
    let asked = 0;
    globalThis.fetch = (async () => (++asked === 1 ? new Response("Too many requests", { status: 429, headers: { "retry-after": "1" } }) : new Response(page("Memory", `<article><h1>Memory</h1>${prose("memory")}</article>`), { headers: { "content-type": HTML } }))) as unknown as typeof fetch;
    expect((await addSource(await tempLibrary(), "https://wiki.example/memory")).body).toContain("Paragraph 6 about memory");
    // A long wait is told, not sat through.
    globalThis.fetch = (async () => new Response("Too many requests", { status: 429, headers: { "retry-after": "600" } })) as unknown as typeof fetch;
    await expect(addSource(await tempLibrary(), "https://wiki.example/learning")).rejects.toThrow(/too many requests right now/);
  });

  test("a video site that turns the downloader away says so, not to upgrade it", () => {
    expect(videoError("ERROR: [vimeo] 22439234: Unable to download webpage: HTTP Error 403: Forbidden")).toMatch(/wouldn’t let Ore in \(HTTP 403\).*paste it here instead/);
    // YouTube's is most often an old downloader.
    expect(videoError("ERROR: unable to download video data: HTTP Error 403: Forbidden")).toContain("brew upgrade yt-dlp");
  });
});

// What the live check of 218 real links found (2026-12-25): each page's shape, its words written for Ore.
describe("shapes the live check found", () => {
  const prose = (about: string, n = 6) => Array.from({ length: n }, (_, i) => `<p>Paragraph ${i + 1} about ${about} says one more thing worth keeping, in a sentence long enough to be read as prose and not as a menu.</p>`).join("\n");
  const page = (title: string, body: string, head = "") => `<html><head><title>${title}</title>${head}</head><body>${body}</body></html>`;

  test("a page that leaves out its html, head and body tags comes in whole", async () => {
    const doc = await htmlToDoc(`<!doctype html>\n<meta charset="utf-8">\n<title>Higher-Order Functions :: Practical Script</title>\n<style>p { margin: 0 }</style>\n<article><h1>Higher-Order Functions</h1>\n${prose("functions")}\n<pre><code>let twice = f =&gt; x =&gt; f(f(x));</code></pre>\n<h2>Filtering arrays</h2>\n${prose("filters")}</article>`, "https://script.example/05");
    expect(doc.title).toBe("Higher-Order Functions");
    expect(doc.markdown).toContain("Paragraph 1 about functions");
    expect(doc.markdown).toContain("## Filtering arrays");
    expect(doc.markdown).toContain("Paragraph 6 about filters");
    expect(doc.markdown).toContain("let twice = f => x => f(f(x));");
  });

  test("a page that only forwards is the page it leads to, and one that forwards home is refused", async () => {
    const forward = (to: string) => ({ body: page("Moved", "", `<meta http-equiv="refresh" content="0; url=${to}">`), type: HTML });
    serve({
      "https://moved.example/essay": forward("/essays/local-files/"),
      "https://moved.example/essays/local-files/": { body: page("Local files", `<article><h1>Local files</h1>${prose("files")}</article>`), type: HTML },
      "https://moved.example/gone": forward("https://moved.example/"),
      "https://moved.example/": { body: page("Home", `<article><h1>Home</h1>${prose("the studio")}</article>`), type: HTML },
      "https://moved.example/loop": forward("/loop2"),
      "https://moved.example/loop2": forward("/loop"),
    });
    const lib = await tempLibrary();
    const item = await addSource(lib, "https://moved.example/essay");
    expect(item.meta.title).toBe("Local files");
    expect(item.body).toContain("Paragraph 6 about files");
    await expect(addSource(lib, "https://moved.example/gone")).rejects.toThrow(/home page, not the page it named.*add that link instead/);
    await expect(addSource(lib, "https://moved.example/loop")).rejects.toThrow(/open it in your browser/i);
    expect(listItems(lib)).toHaveLength(1);
  });

  test("a title is the page's, not its site's, whichever side of the dash is longer", async () => {
    const title = async (t: string, h1: string, url = "https://notes.example/page", h2 = "") => (await htmlToDoc(page(t, `<main><h1>${h1}</h1>${h2}${prose("the subject")}</main>`), url)).title;
    expect(await title("Free Will | Internet Handbook of Philosophy", "Free Will")).toBe("Free Will");
    expect(await title("Fast · Maya Reed", "Fast", "https://mayareed.example/fast")).toBe("Fast");
    expect(await title("Scanning &middot; Building Interpreters", "Scanning", "https://buildinginterpreters.example/scanning")).toBe("Scanning");
    expect(await title("LearnShaders - Hello Triangle", "Hello Triangle")).toBe("Hello Triangle");
    expect(await title("A tour of C#", "A tour of C#")).toBe("A tour of C#");
    // A dash of the title's own stays.
    expect(await title("PEP 8 – Style Guide for Script Code", "PEP 8 – Style Guide for Script Code")).toBe("PEP 8 – Style Guide for Script Code");
  });

  // HighWire serves bioRxiv, medRxiv and many journals: the paper sits in ".fulltext-view", among the site's own panels.
  const paper = (body: string, n = 6) => {
    const cite = (i: number) => `<li><span class="ref-label">[${i}].</span><a class="rev-xref-ref" href="#xref-ref-${i}-1" title="View reference [${i}] in text" id="ref-${i}">\u21B5</a><div class="cit ref-cit ref-journal" id="cit-7.${i}" data-doi="10.1/${i}"><div class="cit-metadata"><cite><span class="cit-auth"><span class="cit-name-surname">Reed</span> <span class="cit-name-given-names">M</span></span> (<span class="cit-pub-date">2020</span>) <span class="cit-article-title">Finding number ${i} about folds</span>. <abbr class="cit-jnl-abbrev">J Fold</abbr> <span class="cit-vol">${i}</span>:<span class="cit-fpage">12</span>.</cite></div><div class="cit-extra"><a href="{openurl}?query=rft.jtitle%253DJ%2BFold" class="cit-ref-sprinkles cit-ref-sprinkles-openurl"><span>OpenUrl</span></a><a href="/lookup/external-ref?access_num=${i}&amp;link_type=MED" class="cit-ref-sprinkles"><span>PubMed</span></a></div></div></li>`;
    const author = (given: string, sur: string) => `<span class="highwire-citation-author"><a href="http://orcid.org/0000" class="hw-author-orcid-logo link-icon"><span class="title element-invisible">View ORCID Profile</span></a><span class="nlm-given-names">${given}</span> <span class="nlm-surname">${sur}</span></span>`;
    return page("How folds form | bioRxiv", `<div id="page"><nav><a href="/">Home</a><a href="/about">About</a></nav>
      <h1 class="highwire-cite-title" id="page-title">How folds form</h1><div class="highwire-cite-authors"><span class="highwire-citation-authors">${author("Maya", "Reed")}, ${author("Tom", "Ode")}</span></div>
      <div class="highwire-markup"><div class="content-block-markup"><div class="article fulltext-view "><div class="section abstract" id="abstract-1"><h2>Abstract</h2>${prose("the abstract", 2)}<p>It builds on earlier work [<a id="xref-ref-1-0" class="xref-bibr" href="#ref-1">1</a>].</p></div>
      <div class="section"><h2>Results</h2>${prose("folds", n)}<p>Folds were seen before (<a id="xref-ref-1-1" class="xref-bibr" href="#ref-1">1</a>, <a id="xref-ref-2-1" class="xref-bibr" href="#ref-2">2</a>) and since [<a id="xref-ref-3-1" class="xref-bibr" href="#ref-3">3</a>].</p>${body}</div>
      <div class="section ref-list" id="ref-list-1"><h2>References</h2><ol class="cit-list ref-use-labels">${[1, 2, 3].map(cite).join("")}</ol></div></div></div></div>
      <div class="panel-pane pane-highwire-back-to-top"><a href="#page" class="back-to-top">Back to top</a></div>
      <div class="sidebar-right-wrapper"><div class="panel-pane"><h2 class="pane-title">Subject Area</h2><ul>${["Biochemistry", "Bioinformatics", "Cell Biology", "Genetics"].map((s) => `<li><a href="/collection/${s}">${s}</a> (8396)</li>`).join("")}</ul></div></div></div>`,
      '<meta name="HW.identifier" content="/biorxiv/early/2022/03/10/7.atom" /><meta name="DC.Contributor" content="Maya Reed" /><meta name="DC.Contributor" content="Tom Ode" /><meta property="article:published_time" content="2022-01-01" />');
  };

  test("a bioRxiv paper keeps its references' words, its authors and its tables, and none of the site's buttons and menus", async () => {
    const picture = (src: string, alt: string) => `<span class="hw-responsive-img"><img class="highwire-fragment lazyload" alt="${alt}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-src="${src}"/><noscript><img class="highwire-fragment" alt="${alt}" src="${src}"/></noscript></span>`;
    const files = "https://www.biorxiv.org/content/biorxiv/early/2022/03/10/7";
    const doc = await htmlToDoc(paper(`
      <p>The loss is defined as: <span class="disp-formula" id="disp-formula-1">${picture("https://www.biorxiv.org/embed/graphic-1.gif", "Embedded Image").replaceAll("highwire-fragment", "highwire-embed").replaceAll("hw-responsive-img", "highwire-responsive-lazyload")}</span> where every fold counts once.</p>
      <div id="F1" class="fig pos-float type-figure odd"><div class="highwire-figure"><div class="fig-inline-img-wrapper"><div class="fig-inline-img"><a href="${files}/F1.large.jpg?width=800" title="A fold" class="highwire-fragment fragment-images colorbox-load" data-figure-caption="A fold">${picture(`${files}/F1.medium.gif`, "A fold")}</a></div></div><ul class="highwire-figure-links inline"><li class="download-fig"><a href="${files}/F1.large.jpg?download=true">Download figure</a></li><li class="new-tab"><a href="${files}/F1.large.jpg">Open in new tab</a></li></ul></div><div class="fig-caption"><span class="fig-label">Fig. 1.</span> <span class="caption-title">A fold, drawn twice.</span></div></div>
      <div id="T1" class="table pos-float"><div class="table-inline table-callout-links"><div class="callout"><span>View this table:</span><ul class="callout-links"><li class="view-inline first"><a href="" class="table-expand-inline" data-table-url="/highwire/markup/9/expansion?table-expand-inline=1">View inline</a></li><li class="view-popup"><a href="/highwire/markup/9/expansion?width=1000" class="table-expand-popup">View popup</a></li></ul></div></div><div class="table-caption"><span class="table-label">Table 1.</span> <span class="caption-title">Folds by length</span></div></div>`), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(doc.title).toBe("How folds form");
    expect(doc.author).toBe("Maya Reed and Tom Ode");
    expect(doc.published).toBe("2022-01-01");
    // Another journal names them in the head under another name, or only on the page.
    const by = async (name: string) => (await htmlToDoc(paper("").replaceAll('name="DC.Contributor"', `name="${name}"`), "https://www.biorxiv.org/content/10.1101/7v2.full")).author;
    expect(await by("dc.contributor")).toBe("Maya Reed and Tom Ode");
    expect(await by("citation_author")).toBe("Maya Reed and Tom Ode");
    expect(await by("x")).toBe("Maya Reed and Tom Ode");
    // Distill names each author twice, and the extractor took the first of one kind.
    const twice = ["Maya Reed", "Tom Ode"].map((n) => `<meta property="article:author" content="${n}"><meta name="citation_author" content="${n.replace(/(\S+) (\S+)/, "$2, $1")}">`).join("");
    expect((await htmlToDoc(`<html><head><title>Folds</title>${twice}</head><body><article><h1>Folds</h1><p>${"A fold is a bend that stays where it was put. ".repeat(8)}</p></article></body></html>`, "https://folds.example/post")).author).toBe("Maya Reed and Tom Ode");
    expect(doc.markdown).toStartWith("## Abstract");
    // Each reference once, in its own words, and each mark in the text jumps to one.
    for (const i of [1, 2, 3]) expect(doc.markdown).toMatch(new RegExp(`^\\[\\^${i}\\]: Reed M \\(2020\\) Finding number ${i} about folds\\. J Fold ${i}:12\\.$`, "m"));
    expect(doc.markdown).toMatch(/seen before \(\[\^1\], ?\[\^2\]\) and since \\?\[\[\^3\]\\?\]/);
    // A table the page only links to is its picture, where the page has it, above its caption.
    expect(doc.markdown).toContain(`![](${files}/T1.large.jpg)\n\nTable 1. Folds by length`);
    expect(doc.markdown).toContain("A fold, drawn twice.");
    expect(doc.markdown).toContain("defined as:\n\n![](https://www.biorxiv.org/embed/graphic-1.gif)\n\nwhere every fold counts once.");
    // A figure is the full picture, with its caption said once.
    expect(doc.markdown).toContain(`![](${files}/F1.large.jpg)\n\nFig. 1.`);
    expect(doc.markdown.match(/A fold/g)).toHaveLength(1);
    // Added from a saved file, a picture still has the site's address; with none to be had, a line stands for the table.
    const table = '<div id="T1" class="table pos-float"><div class="table-inline table-callout-links"><div class="callout"><span>View this table:</span><ul class="callout-links"><li class="view-popup"><a href="/highwire/markup/9/expansion">View popup</a></li></ul></div></div><div class="table-caption">Table 1. Folds</div></div>';
    const saved = paper(table).replace("<meta ", '<meta name="citation_full_html_url" content="https://www.biorxiv.org/content/10.1101/7v2.full" /><meta ');
    expect((await htmlToDoc(saved, "file:///paper.html")).markdown).toContain(`](${files}/T1.large.jpg)`);
    const bare = (await htmlToDoc(paper(table).replace(/<meta name="HW.identifier"[^>]*>/, ""), "https://www.biorxiv.org/content/10.1101/7v2.full")).markdown;
    expect(bare).toContain("A table was here. Open the original page to see it.");
    expect(bare).not.toContain("View");
    expect(doc.markdown).not.toMatch(/OpenUrl|PubMed|openurl|ORCID|Download figure|new tab|View (?:this|inline|popup)|Embedded Image|Back to top|Subject Area|Genetics/);
  });

  test("a journal page's reference the text names only inside a range keeps its number, and one named by its authors keeps its words", async () => {
    // "(1–3)" links 1 and 3: reference 2 has no way back to the text, and 3 became 2 without it.
    const ranged = paper("").replace(/, <a id="xref-ref-2-1"[^>]*>2<\/a>/, "").replace(/<a class="rev-xref-ref"[^>]*id="ref-2">↵<\/a>/, "");
    const doc = await htmlToDoc(ranged, "https://www.biorxiv.org/content/10.1101/7v2.full");
    for (const i of [1, 2, 3]) expect(doc.markdown).toMatch(new RegExp(`^\\[\\^${i}\\]: .*Finding number ${i} about folds`, "m"));
    // "(Reed, 2020)" is the sentence's own words: as a footnote's mark it was "()".
    const named = await htmlToDoc(paper("").replace(/(class="xref-bibr"[^>]*>)(\d)</g, "$1Reed et al., 202$2<"), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(named.markdown).toContain("seen before (Reed et al., 2021, Reed et al., 2022) and since");
    expect(named.markdown).toContain("## References");
    for (const i of [1, 2, 3]) expect(named.markdown).toMatch(new RegExp(`^${i}\\. .*Finding number ${i} about folds`, "m"));
    expect(named.markdown).not.toMatch(/↵|\(#ref/);
    // Marks that share one raised number each jump to their own; one that is a range, or named among numbers, is words.
    const mark = (n: number, text: string) => `<a class="xref-bibr" href="#ref-${n}">${text}</a>`;
    const raised = await htmlToDoc(paper(`<p>Seen twice<sup>${mark(1, "1")},${mark(3, "3")}</sup> then ${mark(1, "1–3")} and ${mark(2, "Reed et al. (2)")} again.</p>`), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(raised.markdown).toContain("Seen twice[^1],[^3] then 1–3 and Reed et al. (2) again.");
    const mixed = await htmlToDoc(paper(`<p>Seen twice<sup>${mark(1, "1")},${mark(2, "2–3")}</sup> again.</p>`), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(mixed.markdown).toContain("Seen twice[^1],2–3 again.");
    // A reference with no way back may hold its address itself, or nowhere: its mark is then the sentence's own words.
    const noBack = paper("").replace(/<li>(<span class="ref-label">\[2\]\.<\/span>)<a class="rev-xref-ref"[^>]*>↵<\/a>/, '<li id="ref-2">$1');
    expect((await htmlToDoc(noBack, "https://www.biorxiv.org/content/10.1101/7v2.full")).markdown).toMatch(/seen before \(\[\^1\], ?\[\^2\]\)/);
    expect((await htmlToDoc(noBack.replace('<li id="ref-2">', "<li>"), "https://www.biorxiv.org/content/10.1101/7v2.full")).markdown).toMatch(/seen before \(\[\^1\], ?2\)/);
    // A page's own footnote keeps its label, and the references theirs.
    const noted = await htmlToDoc(paper('<p>Folds are old<a class="xref-fn" id="xref-fn-1-1" href="#fn-1"><sup>*</sup></a> things.</p>').replace("References</h2>", 'References</h2>').replace('<div class="section ref-list"', '<div class="section fn-group"><h2>Footnotes</h2><ul><li class="fn" id="fn-1"><p><a class="rev-xref" href="#xref-fn-1-1">↵</a>* Older than the sea.</p></li></ul></div><div class="section ref-list"'), "https://www.biorxiv.org/content/10.1101/7v2.full");
    for (const i of [1, 2, 3]) expect(noted.markdown).toMatch(new RegExp(`^\\[\\^${i}\\]: .*Finding number ${i} about folds`, "m"));
    expect(noted.markdown).toContain("Older than the sea");
    // A book's editors stand twice, first as a list the site hides.
    const editors = await htmlToDoc(paper("").replace('<div class="cit-metadata">', '<div class="cit-metadata"><ol class="duplicate"><li><span class="cit-ed">P. De Wulf</span> and </li><li><span class="cit-ed">W. C. Earnshaw</span></li></ol>'), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(editors.markdown).not.toContain("De Wulf");
    // A figure that links to a viewer keeps the picture it shows.
    const viewer = await htmlToDoc(paper('<div class="fig"><div class="fig-inline-img"><a href="https://j.example/viewer?fig=F1"><img src="https://j.example/image?file=F1.jpg" alt="A fold"></a></div><div class="fig-caption">Fig. 1.</div></div>'), "https://www.biorxiv.org/content/10.1101/7v2.full");
    expect(viewer.markdown).toContain("(https://j.example/image?file=F1.jpg)");
  });

  test("a link to a paper's abstract page brings in the whole paper, from the browser too, or says where the paper is", async () => {
    const link = "https://www.biorxiv.org/content/10.1101/7v2";
    const abstract = paper("").replace("article fulltext-view", "article abstract-view").replace(/<div class="section"><h2>Results[\s\S]*?<\/ol><\/div>/, "").replace("<meta ", `<meta name="citation_full_html_url" content="${link}.full" /><meta name="citation_pdf_url" content="https://www.biorxiv.org/content/7.full.pdf" /><meta `);
    serve({ [link]: { body: abstract, type: HTML }, [`${link}.full`]: { body: paper(""), type: HTML } });
    const item = await addSource(await tempLibrary(), link);
    expect(item.body).toContain("## Results");
    expect(item.meta.url).toBe(link);
    const tab = { browser: "Safari" as const, url: link, title: "x", html: abstract };
    expect((await addTab(await tempLibrary(), { tab })).body).toContain("## Results");
    // A paper the journal keeps to its subscribers answers with its abstract again.
    serve({ [link]: { body: abstract, type: HTML }, [`${link}.full`]: { body: abstract, type: HTML } });
    const why = `only part of the text, and Ore couldn’t fetch the rest. Open ${link}.full in your browser and add that page.`;
    await expect(addSource(await tempLibrary(), link)).rejects.toThrow(why);
    // The site lets his browser in and not Ore: "add it from the browser" would only bring him back here.
    serve({});
    await expect(addTab(await tempLibrary(), { tab })).rejects.toThrow(why);
    // A new preprint has its PDF before its page.
    serve({ [link]: { body: abstract, type: HTML }, "https://www.biorxiv.org/content/7.full.pdf": { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    const early = await addSource(await tempLibrary(), link);
    expect(early.meta).toMatchObject({ type: "pdf", url: link });
    // However its head is written; but a page that holds the paper too is the paper, and only a web address is followed.
    const other = abstract.replace('class="article abstract-view "', "class='abstract-view article'").replace(/<meta name="(citation_full_html_url)" content="([^"]+)"/, "<meta content='$2' name='$1'");
    expect(other).not.toBe(abstract);
    serve({ [link]: { body: other, type: HTML }, [`${link}.full`]: { body: paper(""), type: HTML } });
    expect((await addSource(await tempLibrary(), link)).body).toContain("## Results");
    expect(abstractOf(paper("").replace("</body>", '<div class="article abstract-view"></div></body>').replace("<meta ", `<meta name="citation_full_html_url" content="${link}.full" /><meta `), link)).toBeUndefined();
    expect(abstractOf(abstract.replace(`${link}.full`, "file:///etc/hosts"), link)).toEqual({ full: undefined, pdf: "https://www.biorxiv.org/content/7.full.pdf" });
    serve({ [link]: { body: abstract, type: HTML } });
    // The Add box names the paper without fetching it.
    expect(await peekLink(link)).toEqual({ title: "How folds form", author: "Maya Reed and Tom Ode", type: "article" });
  });

  test("a preprint's page that only frames its PDF brings in the paper, under the page's name for it, or says where it is", async () => {
    const link = "https://preprints.example/repository/view/8/";
    const pdf = "https://preprints.example/repository/object/8/download/15/";
    const shown = (body: string) => page("Geese and grass", body, `<meta name="citation_title" content="Geese and grass"><meta name="citation_author" content="Ada Marsh"><meta name="citation_author" content="Tomas Reed"><meta name="citation_publication_date" content="2025-02-03"><meta name="citation_pdf_url" content="${pdf}">`);
    const frame = '<iframe src="/repository/view/8/pdf/?file=/repository/object/8/download/15/"></iframe>';
    const html = shown(`<main><h1>Geese and grass</h1><div>${frame}<p>You must log in to post a comment.</p></div><h2>Abstract</h2>${prose("geese", 2)}<p>Downloads: 394</p></main>`);
    serve({ [link]: { body: html, type: HTML }, [pdf]: { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    expect((await addSource(await tempLibrary(), link)).meta).toMatchObject({ type: "pdf", url: link, title: "Geese and grass", author: "Ada Marsh and Tomas Reed", published: "2025-02-03" });
    // Added from the browser, the same paper by another link is the one he has (Codex's review).
    const lib = await tempLibrary();
    const had = await addSource(lib, pdf);
    expect((await addTab(lib, { tab: { browser: "Safari", url: link, title: "Geese and grass", html } })).meta.id).toBe(had.meta.id);
    serve({ [link]: { body: html, type: HTML } });
    expect(abstractOf(html.replace(frame, `<iframe src="${pdf}#page=3"></iframe>`), link)?.pdf).toBe(pdf);
    // An abstract's page keeps both ways to the paper, and another site's frame says nothing of a longer page's paper.
    const both = html.replace("<main>", '<meta name="citation_full_html_url" content="/8.full"><main><div class="article abstract-view"></div>');
    expect(abstractOf(both, link)).toEqual({ full: "https://preprints.example/8.full", pdf });
    expect(abstractOf(html.replace(frame, `<iframe src="https://other.example/repository/object/8/download/15/widget"></iframe>${prose("geese", 40)}`), link)).toBeUndefined();
    // A page that says it holds the full text is the paper, however short.
    expect(abstractOf(html.replace("<main>", '<main><div class="article fulltext-view"></div>'), link)).toBeUndefined();
    await expect(addSource(await tempLibrary(), link)).rejects.toThrow(`only part of the text, and Ore couldn’t fetch the rest. Open ${pdf} in your browser`);
    // A page that holds the paper's text beside its PDF is the paper.
    expect(abstractOf(shown(`<main>${frame}${prose("geese", 120)}</main>`), link)).toBeUndefined();
    expect(abstractOf(shown(`<main>${prose("geese", 40)}</main>`), link)).toBeUndefined();
  });

  test("a page that holds only an abstract and names its PDF brings in the paper, or says to save the PDF and add it", async () => {
    // NBER, the Federal Reserve, a journal, a publisher's page of a free book: no frame, no mark that says "abstract".
    const link = "https://papers.example/w8";
    const pdf = "https://papers.example/files/w8.pdf";
    const html = page("Geese and grass", `<main><h1>Geese and grass</h1>${prose("geese", 2)}<p>Copy to Clipboard</p></main>`, `<meta name="citation_title" content="Geese and grass"><meta name="citation_author" content="Marsh, Ada"><meta name="citation_pdf_url" content="/files/w8.pdf">`);
    serve({ [link]: { body: html, type: HTML }, [pdf]: { body: readFileSync(file("paper.pdf")), type: "application/pdf" } });
    expect((await addSource(await tempLibrary(), link)).meta).toMatchObject({ type: "pdf", url: link, title: "Geese and grass", author: "Ada Marsh" });
    serve({ [link]: { body: html, type: HTML } });
    await expect(addSource(await tempLibrary(), link)).rejects.toThrow(`only part of the text, and Ore couldn’t fetch the rest. Open ${pdf} in your browser and save it, then add that file.`);
    // The paper's own page, where one is named, is read before its PDF.
    expect(abstractOf(html.replace("<meta ", `<meta name="citation_full_html_url" content="/w8/full"><meta `), link)?.full).toBe(new URL("/w8/full", link).href);
    // Language Science Press names a book's BibTeX file as its full text.
    expect(abstractOf(html.replace("<meta ", `<meta name="citation_fulltext_html_url" content="/w8/cite"><meta `), link)).toEqual({ pdf, title: "Geese and grass", author: "Ada Marsh", published: undefined });
    // One that says it is the whole text itself is the text, however short.
    expect(abstractOf(html.replace("<meta ", `<meta name="citation_full_html_url" content="${link}"><meta `), link)).toBeUndefined();
  });

  test("scikit-learn's fold-out boxes keep their sentences, under their names in bold", async () => {
    const box = (id: string, name: string, body: string) => `<details class="sd-sphinx-override sd-dropdown sd-card sd-mb-3" id="${id}"><summary class="sd-summary-title sd-card-header"><span class="sd-summary-text">${name}<a class="headerlink" href="#${id}" title="Link to this dropdown">#</a></span></summary><div class="sd-summary-content sd-card-body docutils">${body}</div></details>`;
    const { markdown } = await htmlToDoc(page("Testing a model", `<main><article><h1>Testing a model</h1>${prose("models")}${box("held-out", "Held-out data", '<p class="sd-card-text">Fit the scaler on the training half only:</p><pre>scaler.fit(X_train)</pre><p class="sd-card-text">A pipeline does it for you.</p>')}${prose("scores")}</article></main>`), "https://learn.example/cv.html");
    expect(markdown).toContain("**Held-out data**\n\nFit the scaler on the training half only:\n\n```\nscaler.fit(X_train)\n```\n\nA pipeline does it for you.\n");
  });

  test("a Quarto page's boxes are quotes under their titles, and its live cells are code", async () => {
    const box = (kind: string, title: string, body: string) => `<div class="callout callout-style-default callout-${kind.toLowerCase()} callout-titled"><div class="callout-header d-flex align-content-center"><div class="callout-icon-container"><i class="callout-icon"></i></div><div class="callout-title-container flex-fill"><span class="screen-reader-only">${kind}</span>${title}</div></div><div class="callout-body-container callout-body"><p>${body}</p></div></div>`;
    const { markdown } = await htmlToDoc(page("Intervals", `<main><h1>Intervals</h1>${prose("nets")}${box("Warning", "Common mistake", "It is not a probability.")}${box("Note", "", "Nets have holes.")}<p>Run the snippet.</p><div id="qwebr-insertion-location-2"></div>${prose("fish")}</main><script>\nqwebrCellDetails = [{"code":"x <- 1","id":1},{"code":"set.seed(2)\\nmean(samp)","id":2}];\n</script>`), "https://book.example/ci.html");
    expect(markdown).toContain("> **Common mistake**\n>\n> It is not a probability.\n");
    expect(markdown).toContain("> **Note**\n>\n> Nets have holes.\n");
    expect(markdown).toMatch(/Run the snippet\.\n\n```\w*\nset\.seed\(2\)\nmean\(samp\)\n```\n/);
  });

  test("a simulation in a box named interactive leaves a line where it stood, not its buttons", async () => {
    const { markdown } = await htmlToDoc(page("Chance", `<main><h1>Chance</h1>${prose("coins")}<div class="interactive-wrapper"><div id="coin"></div><div><div class="button-1">Flip the Coin</div></div></div><div class="interactive-wrapper"><div id="a"></div><p>Words of the lesson stay.</p></div>${prose("dice")}</main>`), "https://chance.example/coins");
    expect(markdown).toContain("\n\n*An interactive figure was here. Open the original page to use it.*\n\n");
    expect(markdown).not.toContain("Flip the Coin");
    expect(markdown).toContain("Words of the lesson stay.");
  });

  test("a chapter whose page is titled as its whole book is named by its own heading, and the book's first page by the book", async () => {
    // bookdown sets the book's name as every page's title, over the chapter's.
    const html = page("Charts for All", `<div><h1><a href="./">Charts for All</a></h1></div><main><h1><span class="header-section-number">16</span> Showing doubt</h1>${prose("doubt")}</main>`);
    expect((await htmlToDoc(html, "https://books.example/charts/doubt.html")).title).toBe("16 Showing doubt");
    expect((await htmlToDoc(html, "https://books.example/charts/index.html")).title).toBe("Charts for All");
    // A site's name before a page's own, where the page heads itself one level down (WALS).
    const doc = await htmlToDoc(page("WAX Online - Chapter Word Order", `<main><h2>Chapter Word Order</h2>${prose("order")}<h2>1. Six types</h2>${prose("types")}</main>`), "https://wax.example/chapter/81");
    expect(doc.title).toBe("Chapter Word Order");
    expect(doc.markdown).not.toContain("Chapter Word Order");
  });

  test("a page whose data names only its creators has them as authors, never the site", async () => {
    const made = (creator: unknown) => htmlToDoc(page("Counting homes", `<main><h1>Counting homes</h1>${prose("homes")}</main>`, `<meta property="og:site_name" content="Brook"><script type="application/ld+json">${JSON.stringify({ "@type": "NewsArticle", headline: "Counting homes", creator })}</script>`), "https://brook.example/homes");
    expect((await made(["Asha Rao", "Elena Pell"])).author).toBe("Asha Rao, Elena Pell");
    expect((await made(["Brook"])).author).toBeUndefined();
    expect((await made({ "@type": "Organization", name: "Brook Institute" })).author).toBeUndefined();
  });

  test("the words an OpenStax page teaches are bold, and a Tumblr post ends without who liked it", async () => {
    const { markdown } = await htmlToDoc(page("Words", `<main><article><h1>Words</h1><p>A <span data-type="term" id="t1">lexicon</span> is a stock of words, wrote <span data-type="term" class="no-emphasis" id="t2">Skinner</span>.</p>${prose("words")}<ol class="notes"><li class="note like tumblelog_asl without_commentary"><a href="https://asl.example/">asl</a> liked this</li><li class="note reblog tumblelog_two"><a href="https://two.example/">two</a> reblogged this</li></ol></article></main>`), "https://words.example/post/1");
    expect(markdown).toContain("A **lexicon** is a stock of words, wrote Skinner.");
    expect(markdown).not.toMatch(/liked this|reblogged/);
  });

  test("a SoundCloud episode is heard by its link, and a page that only plays one says so", async () => {
    const track = "https://soundcloud.com/lingo/26-soft-c";
    const player = "https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F53&visual=true";
    for (const url of [track, player]) expect(VIDEO_SITE.test(url)).toBe(true);
    for (const url of ["https://soundcloud.com/lingo", "https://soundcloud.com/lingo/sets/all", "https://soundcloud.com/discover/new"]) expect(VIDEO_SITE.test(url)).toBe(false);
    for (const url of ["https://soundcloud.com/lingo/likes-and-loves", "https://soundcloud.com/you-me/first"]) expect(VIDEO_SITE.test(url)).toBe(true);
    for (const url of ["https://soundcloud.com/pages/contact", "https://soundcloud.com/stations/track"]) expect(VIDEO_SITE.test(url)).toBe(false);
    const { markdown } = await htmlToDoc(page("Soft C", `<main><article><h1>Soft C</h1><iframe src="${player}"></iframe>${prose("letters")}</article></main>`), "https://lingo.example/post/26");
    expect(markdown).toContain(`*A recording was here, which isn’t in this text. To read its words, add its own link: [the recording on SoundCloud](${player}).*`);
  });

  test("a course's list of lecture videos says to add a lecture by its own page, and a lecture is its own lecturer's", async () => {
    const at = "https://ocw.mit.edu/courses/6-1/video_galleries/lectures/";
    const card = (n: number) => `<div class="video-gallery-card"><a class="video-link" href="/courses/6-1/resources/lecture-${n}/">Lecture ${n}</a></div>`;
    await expect(htmlToDoc(page("Lecture Videos", `<main>${card(1)}${card(2)}</main>`), at)).rejects.toThrow("That page is a list of 2 videos, with no text of its own. Open the one you want on ocw.mit.edu and add its own page.");
    const lecture = (by: string) => htmlToDoc(page("Lecture 4", `<a class="course-info-instructor">Prof. Eric Gray</a><a class="course-info-instructor">Prof. John Good</a><div class="video-page"><iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe><div class="description"><p>Random walks and what they are for, with dice.</p>${by}</div></div>`), "https://ocw.mit.edu/courses/6-1/resources/lecture-4/");
    expect((await lecture("<p><strong>Instructor:</strong> John Good</p>")).author).toBe("John Good");
    expect((await lecture("")).author).toBe("Prof. Eric Gray and Prof. John Good");
  });

  test("a README's title stands once under a tool's note, its logo below it", async () => {
    const lib = await tempLibrary();
    serve({});
    const { body, meta } = await addText(lib, "<!-- README.md is generated from README.Rmd. -->\n\n# penguins <a href='https://p.example/'><img src='https://p.example/logo.png' /></a>\n\nThe goal of penguins is data.\n");
    expect(meta.title).toBe("penguins");
    expect(body).toStartWith("# penguins\n\n[![](");
  });

  test("a figure whose class says its picture covers its box stays, and the page's heading is the title", async () => {
    // NASA's science pages: the menu's name for the page in its title, its date in two records, a list of contents whose links go.
    const image = (n: number) => `<div class="hds-media"><figure class="hds-media-inner hds-cover-wrapper"><a href="https://site.example/${n}.jpg"><img src="https://site.example/${n}.jpg?w=1200" width="1200" height="900" alt="Galaxy ${n}"></a></figure><p>Galaxy ${n}, seen from orbit.</p></div>`;
    const record = (t: string) => `<script type="application/ld+json">{"@type":"NewsArticle","headline":"Types","datePublished":"${t}"}</script>`;
    const doc = await htmlToDoc(page("Types - Sky Science", `<main><article><h1>Galaxy Types</h1><div><h2>Contents</h2><ul><li><a href="#spiral">Spiral Galaxies</a></li><li><a href="#round">Round Galaxies</a></li></ul></div><h2 id="spiral">Spiral Galaxies</h2>${image(1)}${prose("spirals")}<h2 id="round">Round Galaxies</h2>${image(2)}${prose("round ones")}</article></main>`,
      `<meta property="og:site_name" content="Sky Science"><meta property="og:title" content="Types - Sky Science"><script type="application/ld+json">{"@graph":[{"@type":"Article","datePublished":"2020-09-21T23:44:01-04:00"},{"@type":"NewsArticle","datePublished":"2020-09-22T03:44:01Z"}]}</script>${record("2020-09-22T03:44:01Z")}`), "https://site.example/galaxies/types/");
    expect(doc.markdown.match(/!\[Galaxy \d\]/g)).toHaveLength(2);
    expect(doc.title).toBe("Galaxy Types");
    expect(doc.published).toStartWith("2020-09-2");
    expect(doc.markdown).toStartWith("## Spiral Galaxies");
  });

  test("a report named after its site takes the title and date its citation tags give, and its lists count once", async () => {
    // A USGS report's own page.
    const item = (mark: string, text: string) => `<li><p><span class="label">${mark}</span> ${text}</p></li>`;
    const doc = await htmlToDoc(page("Bees of the Plains, 2025–35", `<main><article><h1>Bees of the Plains, 2025–35</h1>${prose("bees")}<ol>${item("(1)", "Count the bees.")}${item("(2)", "Count the flowers.")}</ol>${prose("nests")}<ul>${item("●", "Train the counters.")}<li><p><span class="label">●</span> Share the counts.</p><ul>${item("o", "One map a year.")}</ul></li></ul>${prose("hours", 1)}<ul><li>Hours are counted from noon in every plot, winter and summer.</li><li>● This one mark is the writer's own, since its neighbour has none.</li></ul>${prose("maps", 1)}</article></main>`,
      '<meta property="og:title" content="Publications Warehouse"><meta name="citation_title" content="Bees of the &lt;i&gt;Plains&lt;/i&gt;, 2025–35"><meta name="citation_publication_date" content="2025"><meta name="citation_online_date" content="2025-06-12T12:33:57">'), "https://pubs.example/publication/1/full");
    expect([doc.title, doc.published]).toEqual(["Bees of the Plains, 2025–35", "2025-06-12"]);
    expect(doc.markdown).toContain("1. Count the bees.\n2. Count the flowers.");
    // One whose tag leaves out its subtitle keeps it.
    expect((await htmlToDoc(page("Kites and winds: a review of lift", `<h1>Kites and winds: a review of lift</h1>${prose("kites")}`, '<meta name="citation_title" content="Kites and winds">'), "https://kites.example/1")).title).toBe("Kites and winds: a review of lift");
    // A figure's key, whose marks tell its groups apart, keeps them.
    const key = await htmlToDoc(page("Bees", `<h1>Bees</h1>${prose("bees")}<ul>${item("■", "Fed hives.")}${item("○", "Unfed hives.")}</ul>${prose("maps")}`), "https://bees.example/1");
    const letters = await htmlToDoc(page("Bees", `<h1>Bees</h1>${prose("bees")}<ul><li><em>o</em> is a letter.</li><li><em>o</em> is a variable.</li></ul>${prose("maps")}`), "https://bees.example/1");
    expect(letters.markdown).toContain("*o* is a variable.");
    expect(key.markdown).toMatch(/■ Fed hives\.\n- ○ Unfed hives\./);
    expect(doc.markdown).toMatch(/- Train the counters\.\n- Share the counts\.\n\s+- One map a year\./);
    expect(doc.markdown).toContain("summer.\n- ● This one mark");
  });

  test("an older Project Gutenberg page is the book, by its name and author", async () => {
    const doc = await htmlToDoc(page("The Project Gutenberg eBook of The River Papers, by Ada Marsh, Tomas Reed, and Pia Vale", `<div>*** START OF THE PROJECT GUTENBERG EBOOK 99 ***</div><h1>THE RIVER PAPERS</h1><h2>No. 1</h2>${prose("rivers")}<div>*** END OF THE PROJECT GUTENBERG EBOOK 99 ***</div>`), "https://www.gutenberg.org/files/99/99-h/99-h.htm");
    expect([doc.title, doc.author]).toEqual(["The River Papers", "Ada Marsh, Tomas Reed, Pia Vale"]);
    expect(doc.markdown).toStartWith("## No. 1\n");
    expect(doc.markdown).not.toContain("GUTENBERG");
  });

  test("a course video's page keeps its description, not the pop-up it hides", async () => {
    const doc = await htmlToDoc(page("Lecture 3", `<div class="video-page"><div class="description"><p><strong>Description:</strong> The professor discussed time dilation.</p></div><iframe src="https://www.youtube.com/embed/tJ2AJJMcQXs"></iframe></div><div class="modal" role="dialog" aria-hidden="true"><h2>You are leaving the course</h2>${prose("outside sites", 2)}</div>`), "https://ocw.mit.edu/courses/8-286/resources/lecture-3/");
    expect(doc.markdown).toContain("The professor discussed time dilation.");
    expect(doc.markdown).not.toContain("leaving");
    expect(doc.lessonVideo).toBe("https://www.youtube.com/watch?v=tJ2AJJMcQXs");
  });

  test("a site that asks for a moment between pictures gets it once, and every picture is saved", async () => {
    const PNG = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(200, 1)]);
    const pictures = Array.from({ length: 13 }, (_, i) => `<figure><img src="https://site.example/${i}.png" alt="Picture ${i}"></figure>`).join("");
    const answer = (after: string, calls: string[], last = "https://site.example/12.png") => {
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.endsWith(".png")) return new Response(page("Many pictures", `<h1>Many pictures</h1>${prose("pictures", 6)}${pictures.replace("https://site.example/12.png", last)}`), { headers: { "content-type": HTML } });
        calls.push(url);
        if (calls.length <= 6 || calls.length > 12 || url.includes("other")) return new Response(Buffer.concat([PNG, Buffer.from(url)]), { headers: { "content-type": "image/png" } });
        return new Response("Too Many Requests", { status: 429, headers: { "content-type": "text/plain", "retry-after": after } });
      }) as typeof fetch;
    };
    const calls: string[] = [];
    answer("0", calls);
    const item = await addSource(await tempLibrary(), "https://site.example/many");
    expect(images(item.body)).toHaveLength(13);
    // Asked no more once it says so: six came, the next six were refused, and the last waits with them.
    expect(calls).toHaveLength(6 + 6 + 7);
    // One that asks for longer than he would wait keeps its links, and holds up no other site's pictures.
    calls.length = 0;
    answer("3600", calls, "https://other.example/12.png");
    const kept = (await addSource(await tempLibrary(), "https://site.example/many")).body;
    expect(kept).toContain("](https://site.example/11.png)");
    expect(kept).not.toContain("other.example");
  });

  test("a site that sends a few pictures at a time is asked again while more come", async () => {
    const PNG = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(200, 1)]);
    const pictures = Array.from({ length: 30 }, (_, i) => `<figure><img src="https://site.example/${i}.png" alt="Picture ${i}"></figure>`).join("");
    let asked = 0;
    let stuck = false, after = "0";
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.endsWith(".png")) return new Response(page("Scores", `<h1>Scores</h1>${prose("scores", 6)}${pictures}`), { headers: { "content-type": HTML } });
      return !stuck && asked++ % 14 < 8 ? new Response(Buffer.concat([PNG, Buffer.from(url)]), { headers: { "content-type": "image/png" } })
        : new Response("Too Many Requests", { status: 429, headers: { "content-type": "text/plain", "retry-after": after } });
    }) as typeof fetch;
    expect((await addSource(await tempLibrary(), "https://site.example/scores")).body).not.toContain("https://site.example/");
    // A page is not held up for more than a minute in all: at 25 s a round, two rounds and no third.
    const real = globalThis.setTimeout;
    const waits: number[] = [];
    globalThis.setTimeout = ((run: () => void, ms: number, ...a: unknown[]) => (ms === 25_000 ? (waits.push(ms), real(run, 0)) : real(run, ms, ...a))) as typeof setTimeout;
    [asked, after] = [0, "25"];
    try { await addSource(await tempLibrary(), "https://site.example/scores"); } finally { globalThis.setTimeout = real; }
    expect(waits).toHaveLength(2);
    after = "0";
    // One that sends no more is left alone.
    stuck = true;
    expect((await addSource(await tempLibrary(), "https://site.example/scores")).body.match(/\]\(https:/g)).toHaveLength(30);
  });

  test("a sound beside a score is a link to it, and a chord's kind is raised as the page has it", async () => {
    const doc = await htmlToDoc(page("Cadence", `<h1>Cadence</h1>${prose("cadences", 6)}<figure><img src="https://site.example/score.png" alt="A score" width="400" height="120"><audio controls><source src="//site.example/score.mp3" type="audio/mpeg"><p>Audio playback is not supported in your browser. You can <a href="//site.example/score.mp3">download the audio file</a>.</p></audio></figure><p>The major seventh is written G<sup>△7</sup>, the diminished D<sup>°7</sup> or vii<sup>⦰7</sup>, and 2<sup>n</sup> is a power.</p>${prose("chords", 4)}<audio><source src="/click.mp3">Your browser can’t play this.</audio>`), "https://site.example/cadence");
    expect(doc.markdown).toContain("[Listen](https://site.example/score.mp3)");
    expect(doc.markdown).toContain("![A score](https://site.example/score.png)");
    const two = await htmlToDoc(page("Cadence", `<h1>Cadence</h1>${prose("cadences", 6)}<figure><img src="https://site.example/score.png" alt="A score" width="400" height="120"><audio controls src="/first.mp3"></audio><audio controls src="/second.mp3"></audio></figure>${prose("chords", 4)}`), "https://site.example/cadence");
    expect(two.markdown).toMatch(/first\.mp3[\s\S]*second\.mp3/);
    expect(doc.markdown).not.toMatch(/browser|<audio|click\.mp3/);
    expect(doc.markdown).toContain("written G△⁷, the diminished D°⁷ or vii⦰⁷, and 2ⁿ is a power");
    // Wikipedia's first one, before the text, kept its caption and lost the score.
    const lead = await htmlToDoc(page("Cadence", `<h1>Cadence</h1><div class="thumb"><div><img src="https://site.example/lead.png" alt="A score" width="191" height="125"><div><audio controls><source src="//site.example/lead.mp3"><div>Audio playback is not supported.</div></audio></div></div><div class="thumbcaption">The final two chords present a cadence.</div></div>${prose("cadences", 9)}`), "https://site.example/lead");
    expect(lead.markdown).toMatch(/lead\.png\)[\s\S]*The final two chords/);
  });

  test("a long page of numbered sections comes in whole, its cross-references with their words", async () => {
    const section = (n: number) => `<section id="s${n}"><h2 id="n-${n}"><a href="#section-${n}" class="section-number selfRef">${n}. </a><a href="#n-${n}" class="section-name selfRef">Rule ${n}</a></h2>
      <p id="p-${n}">Rule ${n} follows what <a href="#section-1" class="auto internal xref">Section 1</a> says about messages between a client and a server, and adds one case of its own.<a href="#p-${n}" class="pilcrow">¶</a></p>${prose(`rule ${n}`, 2)}</section>`;
    const doc = await htmlToDoc(page("RFC 1: Messages", `<h1>Messages</h1><section id="section-abstract"><h2>Abstract</h2>${prose("the abstract", 3)}</section><div id="toc"><h2>Table of Contents</h2></div>${Array.from({ length: 20 }, (_, i) => section(i + 1)).join("\n")}`), "https://standards.example/rfc1.html");
    for (const n of [1, 10, 20]) {
      expect(doc.markdown).toContain(`## ${n}\\. Rule ${n}\n`);
      expect(doc.markdown).toContain(`Paragraph 2 about rule ${n} says`);
    }
    expect(doc.markdown).toMatch(/Rule 20 follows what \[?Section 1/);
    expect(doc.markdown).not.toContain("¶");
  });

  test("an article sent only as the page's data comes in, its code and lists whole", async () => {
    const article = `## Step 1 — Log in\n\nLog in as the root user with the password you were sent.\n\n\`\`\`\nssh root@your_server_ip\n\`\`\`\n\n${"Each step leaves the server a little safer than the one before it, so take them in order. ".repeat(12)}\n\n## Step 2 — Add a user\n\n- Pick a name\n- Give it a password\n\n${"A daily account keeps one wrong command from breaking the whole machine. ".repeat(12)}`;
    const row = `1a:T${new TextEncoder().encode(article).length.toString(16)},${article}2b:{"tutorial":{"slug":"server","content":"$1a"}}`;
    const doc = await htmlToDoc(page("Server Setup", `<main><h1>Server Setup</h1><p>By Ada Reed. This guide sets up a new server in two steps, and it takes about ten minutes from start to end.</p><p>${"The introduction says what the server is for and who should follow along. ".repeat(4)}</p></main><script>self.__next_f.push([1,${JSON.stringify(row)}])</script>`), "https://guides.example/server");
    expect(doc.markdown).toContain("## Step 1 — Log in");
    expect(doc.markdown).toContain("```\nssh root@your_server_ip\n```");
    expect(doc.markdown).toContain("- Give it a password");
    // A page that holds its own article keeps it, whatever else its data carries.
    const own = await htmlToDoc(page("Keeping a server", `<article><h1>Keeping a server</h1>${prose("upkeep", 20)}</article><script>self.__next_f.push([1,${JSON.stringify(row)}])</script>`), "https://guides.example/upkeep");
    expect(own.markdown).toContain("Paragraph 20 about upkeep");
    expect(own.markdown).not.toContain("Log in as the root user");
  });

  test("a course's lecture page is its video and its description", async () => {
    const link = "https://ocw.mit.edu/courses/18-00-lines-spring-2030/resources/lecture-1/";
    const doc = await htmlToDoc(page("Lecture 1: Lines | Linear Things | Mathematics | MIT OpenCourseWare", `<div class="video-page"><h1>Linear Things</h1><h2>Lecture 1: Lines</h2><iframe src="https://www.youtube.com/embed/oreLecture1"></iframe><div class="description"><p>${"The first lecture draws two equations as two lines and asks where they meet. ".repeat(5)}</p></div></div><nav>${prose("the menu", 3)}</nav>`), link);
    expect(doc.title).toBe("Lecture 1: Lines");
    expect(doc.markdown).toContain("The first lecture draws two equations");
    expect(doc.markdown).not.toContain("about the menu");
  });

  test("a PDF drawn as a web page reads as its PDF: paragraphs, headings and powers, no running heads", async () => {
    const line = (x: string, y: string, fs: string, text: string) => `<div class="t m0 ${x} h1 ${y} ff1 ${fs} fc0">${text}</div>`;
    const sheet = (n: number) => `<div id="pf${n}" class="pf w0 h0"><div class="pc">${line("x0", "y0", "fs0", `CHAPTER 1. INTRODUCTION`)}
      ${n === 1 ? line("x0", "y1", "fs2", "Introduction") : line("x0", "y1", "fs1", `1.${n} More to learn`)}
      ${line("x0", "y2", "fs0", `Page ${n} opens a sentence that runs over the end of its line and is bro-`)}${line("x0", "y3", "fs0", `ken there, then says that the cost grows as n`)}${line("x2", "y4", "fs3", "2")}
      ${line("x1", "y5", "fs0", `A second paragraph on page ${n} starts set in from the margin.`)}${line("x0", "y6", "fs0", `${n}`)}</div></div>`;
    const css = `.x0{left:100px;}.x1{left:118px;}.x2{left:400px;}.y0{bottom:700px;}.y1{bottom:660px;}.y2{bottom:620px;}.y3{bottom:604px;}.y4{bottom:610px;}.y5{bottom:588px;}.y6{bottom:40px;}.fs0{font-size:12px;}.fs1{font-size:16px;}.fs2{font-size:24px;}.fs3{font-size:8px;}`;
    const doc = await htmlToDoc(page("", [1, 2, 3, 4].map(sheet).join(""), `<meta name="generator" content="pdf2htmlEX"/><style>${css}</style>`), "https://book.example/contents/intro.html");
    expect(doc.title).toBe("Introduction");
    expect(doc.markdown).toContain("Page 2 opens a sentence that runs over the end of its line and is broken there, then says that the cost grows as n²");
    expect(doc.markdown).toContain("### 1.3 More to learn");
    expect(doc.markdown).toMatch(/n²\n\nA second paragraph on page 4 starts/);
    expect(doc.markdown).not.toContain("CHAPTER 1. INTRODUCTION");
  });

  test("a memo in one pre reads as text when the page's scripts are as long as it is", async () => {
    const memo = Array.from({ length: 12 }, (_, i) => `${i + 1}.  Rule ${i + 1}\n\n   Rule ${i + 1} of the memo is set in from the margin and runs over two of its lines,\n   as every paragraph of a memo from those years does.`).join("\n\n");
    const doc = await htmlToDoc(page("RFC 2 - Memos", `<script>${"var menu = 'settings';".repeat(300)}</script><nav>Menu</nav><pre class="newpage">${memo}</pre>`), "https://tracker.example/doc/html/rfc2");
    expect(doc.markdown).toContain("## 12.  Rule 12".replace("  ", " "));
    expect(doc.markdown).not.toContain("```");
  });

  test("a page set in another comes in as a link to it, and a Datawrapper chart as its picture", async () => {
    const doc = await htmlToDoc(page("Circles", `<article><h1>Circles</h1>${prose("circles", 3)}<p><iframe src="https://demo.example/circles/?cycles=0,1" title="Demo: circles"></iframe></p>${prose("lines", 3)}<div><iframe src="https://datawrapper.dwcdn.net/ab12C/3/" title="Cost of an engine"></iframe></div><pre><code>&lt;iframe src="https://demo.example/"&gt;&lt;/iframe&gt;</code></pre></article>`), "https://circles.example/post");
    expect(doc.markdown).toContain("[Demo: circles](https://demo.example/circles/?cycles=0,1)");
    expect(doc.markdown).toContain("![Cost of an engine](https://datawrapper.dwcdn.net/ab12C/full.png)");
    // Code that shows one is left as written.
    expect(doc.markdown).toContain('<iframe src="https://demo.example/"></iframe>');
  });

  test("a formula inside a link and one with letters keep their raised and lowered parts", async () => {
    const doc = await htmlToDoc(page("Leaves", `<article><h1>Leaves</h1><p>Leaves take in <a href="https://wiki.example/co2" title="Soil &amp; air">CO<sub>2</sub></a> until x<sub>max</sub> is reached, then slow as t<sup>−k</sup>, or as q<sup>α</sup>.<sup><a href="#cite-1">3</a></sup> Water, H<sub id="mwA1">2</sub>O, was named in 2008<sub><span title="2008 was 18 years ago.">18ya</span></sub>.</p>${prose("leaves")}</article>`), "https://leaves.example/");
    expect(doc.markdown).toContain("[CO₂](https://wiki.example/co2");
    expect(doc.markdown).toContain("until xₘₐₓ is reached, then slow as t⁻ᵏ, or as q^α.");
    expect(doc.markdown).toContain("Water, H₂O, was named in 2008.");
  });

  test("a README's HTML pictures, tables and links are the reader's own, its code as written", async () => {
    const raw = "https://raw.githubusercontent.com/acme/primer/HEAD/README.md";
    const md = `<p align="center">\n  <img src="images/logo.png" alt="Logo">\n</p>\n\n<h3>The Primer</h3>\n\n# Contents\n\nHow to use a load balancer:\n\n<a href="https://primer.example/lb"><img src="images/balancer.png" alt="A load balancer"></a>\n\n<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="images/dark.png">\n  <img src="images/chart.png" alt="A chart">\n</picture>\n\n<table>\n<tr><th>Layer</th><th>Job</th></tr>\n\n<tr><td>Cache</td><td>Remembers</td></tr>\n</table>\n\n\`\`\`html\n<img src="https://primer.example/example.png">\n\`\`\`\n`;
    serve({ [raw]: { body: md, type: "text/plain" }, ...Object.fromEntries(["logo", "balancer", "chart"].map((n) => [`https://raw.githubusercontent.com/acme/primer/HEAD/images/${n}.png`, { body: readFileSync(file("screenshot.png")), type: "image/png" }])) });
    const item = await addSource(await tempLibrary(), "https://github.com/acme/primer");
    expect(item.meta.title).toBe("primer");
    expect(item.meta.author).toBe("acme");
    expect(images(item.body).map((i) => i.alt)).toEqual(["Logo", "A load balancer", "A chart"]);
    expect(item.body).toMatch(/\| Layer \| Job \|\n\|[ -]+\|[ -]+\|\n\| Cache \| Remembers \|/);
    expect(item.body).toContain('```html\n<img src="https://primer.example/example.png">\n```');
    expect(item.body.replace(/```[\s\S]*?```/g, "")).not.toMatch(/<(img|table|p|a|h3|picture|source)\b/);
  });

  test("a Hugging Face model is read from its card, and from its page when the card is kept from him", async () => {
    const raw = "https://huggingface.co/acme/kiln-7b/resolve/main/README.md", url = "https://huggingface.co/acme/kiln-7b";
    const said = "A model that reads a kiln's log and says when the glaze will crack. ".repeat(20);
    serve({ [raw]: { body: `---\nlicense: mit\ntags:\n- kiln\n---\n# Model Card for "Kiln 7B"\n\n${said}\n\nSee [the data](data/list.md).\n`, type: "text/plain" } });
    const { meta, body } = await addSource(await tempLibrary(), url);
    expect(meta).toMatchObject({ title: "Kiln 7B", author: "acme", url, type: "markdown" });
    expect(body).toStartWith("# Kiln 7B\n\nA model that reads");
    expect(body).toContain("[the data](https://huggingface.co/acme/kiln-7b/resolve/main/data/list.md)");
    serve({ [url]: { body: page("acme/kiln-7b · Hugging Face", `<article><h1>Kiln</h1><p>${said}</p><p>${said}</p></article>`), type: "text/html" } });
    expect((await addSource(await tempLibrary(), url)).body).toContain("says when the glaze will crack");
  });

  test("a Colab notebook and a Drive file are read by what they show, and one not shared says how", async () => {
    expect(rewrite("https://colab.research.google.com/github/acme/notes/blob/main/lines.ipynb")).toMatchObject({ url: "https://raw.githubusercontent.com/acme/notes/main/lines.ipynb" });
    for (const link of ["https://drive.google.com/file/d/1AbC-d_9/view?usp=sharing", "https://drive.google.com/open?id=1AbC-d_9", "https://colab.research.google.com/drive/1AbC-d_9"]) expect(rewrite(link)).toMatchObject({ url: "https://drive.google.com/uc?export=download&id=1AbC-d_9" });
    serve({});
    await expect(addSource(await tempLibrary(), "https://drive.google.com/file/d/1AbC-d_9/view")).rejects.toThrow(/Drive file isn’t shared publicly.*Anyone with the link/);
  });

  test("a podcast's own page asks for an episode instead of saving its list", async () => {
    const lib = await tempLibrary();
    for (const link of ["https://podcasts.apple.com/us/podcast/the-show/id123456789", "https://open.spotify.com/show/4rOoJ6Egrf8K2IrywzwOMk"]) await expect(addSource(lib, link)).rejects.toThrow(/whole show, not one episode\. Follow it in the Feed/);
    expect(listItems(lib)).toHaveLength(0);
  });

  test("a page that says One moment, please is a bot check, not an empty page", async () => {
    serve({ "https://comics.example/one": { body: page("One moment, please...", "<div>Loader</div><p>Please wait while your request is being verified...</p>"), type: HTML } });
    await expect(addSource(await tempLibrary(), "https://comics.example/one")).rejects.toThrow(/showed a bot check.*add it from the browser/);
  });

  test("a site that turns Ore away as HTTP 406 says to open it in the browser", async () => {
    globalThis.fetch = (async () => new Response("Not acceptable", { status: 406 })) as unknown as typeof fetch;
    await expect(addSource(await tempLibrary(), "https://journal.example/articles/1")).rejects.toThrow(/wouldn’t let Ore in \(HTTP 406\).*add it from the browser/);
  });

  test("an episode page with WordPress's podcast player is its episode at any address", () => {
    const player = (n: number) => `<div class="powerpress_player" id="powerpress_player_${n}"><audio class="wp-audio-shortcode"><source type="audio/mpeg" src="https://media.show.example/${n}.mp3?_=1" /></audio></div>`;
    expect(pageAudio(page("#94 - A guest", player(1)), "https://show.example/a-guest/")).toBe("https://media.show.example/1.mp3?_=1");
    // The show's front page lists several.
    expect(pageAudio(page("The show", player(1) + player(2)), "https://show.example/")).toBeUndefined();
  });

  test("a WordPress show's About page or list of episodes is not the episode it plays", () => {
    const player = `<div class="powerpress_player"><audio><source src="https://media.show.example/9.mp3" /></audio></div>`;
    const on = (kind: string) => pageAudio(page("The show", player).replace("<body>", `<body class="${kind} wp-theme-nine">`), "https://show.example/about/");
    expect(on("wp-singular post-template-default single single-post")).toBe("https://media.show.example/9.mp3");
    for (const kind of ["wp-singular page-template-default page page-id-2", "archive category category-guests", "blog"]) expect(on(kind)).toBeUndefined();
  });

  test("cards of other posts, longer together than the article, stay out of it", async () => {
    const cards = Array.from({ length: 14 }, (_, i) => `<div class="card"><h3><a href="/p${i}">Other post ${i}</a></h3><p>${"Unrelated words that go on about something else entirely. ".repeat(4)}</p></div>`).join("");
    const doc = await htmlToDoc(page("Rivers", `<article><h1>Rivers</h1>${prose("rivers", 8)}</article><section class="latest">${cards}</section>`), "https://notes.example/rivers");
    expect(doc.markdown).toContain("Paragraph 8 about rivers");
    expect(doc.markdown).not.toContain("Unrelated");
    // A card may open with its picture, linked too, and carry a class of its own.
    const posted = cards.replace(/^/, '<svg class="mark"></svg>').replace(/<div class="card"><h3><a href="(\/p\d+)">/g, (_, to) => `<div class="card post-${to.slice(2)}"><a href="${to}"><img src="${to}.png"></a><h3><a href="${to}">`);
    expect((await htmlToDoc(page("Rivers", `<article><h1>Rivers</h1>${prose("rivers", 8)}</article><section class="latest">${posted}</section>`), "https://notes.example/rivers")).markdown).not.toContain("Unrelated");
    // A thread's replies open with who wrote them, and a long page's sections with their own address: both are the page.
    const posts = (open: string) => parseHTML(page("A thread", Array.from({ length: 9 }, () => `<div class="post">${open}<p>${"A reply that says something worth keeping. ".repeat(9)}</p></div>`).join(""))).document as unknown as Document;
    expect(proseOf(posts('<a href="/user/ann">Ann</a>'))!.length).toBeGreaterThan(3000);
    expect(proseOf(parseHTML(page("A thread", `<ul>${`<li><a href="/user/ann"><img src="/ann.png"></a> <a href="/user/ann">Ann</a><p>${"A reply that says something worth keeping. ".repeat(9)}</p></li>`.repeat(9)}</ul>`)).document as unknown as Document)!.length).toBeGreaterThan(3000);
    expect(proseOf(posts('<svg class="mark"></svg><h2><a href="https://notes.example/a-thread#two">Two</a></h2>'))!.length).toBeGreaterThan(3000);
  });

  test("a title in three or more parts is the page's own, whichever part comes first", async () => {
    const title = async (t: string, body: string) => (await htmlToDoc(page(t, `<main>${body}${prose("the subject")}</main>`), "https://notes.example/page")).title;
    expect(await title("Notes | Closures | Script | Guide", "<h1>Closures</h1>")).toBe("Closures");
    expect(await title("Lecture 1: Lines | Linear Things | Mathematics", "<h1>Linear Things</h1><h2>Lecture 1: Lines</h2>")).toBe("Lecture 1: Lines");
    expect(await title("Acme | Closures | Script", '<h1><a href="/">Acme</a></h1><h1>Closures</h1>')).toBe("Closures");
    // A blog's own name, set as its heading, is not the post's.
    expect(await title("How to bake bread | Maya's Kitchen | Recipes", '<h1><a href="/">Maya\'s Kitchen</a></h1>')).toBe("How to bake bread");
  });

  test("a language Ore can't tell from its neighbour is not heard as the neighbour", () => {
    expect(textLanguage("In een klein dorp aan de kust woonde een man die elke dag naar de zee ging om te vissen. Hij had een oude boot die van zijn vader was geweest en hij kende de zee als geen ander.")).toBe("nl");
    expect(textLanguage("En un petit poble de la costa vivia un home que cada dia anava a la mar a pescar. Tenia una barca vella que havia estat del seu pare i coneixia la mar com ningú, amb els seus colors.")).toBe("ca");
    expect(textLanguage("Nunha pequena vila da costa vivía un home que todos os días ía ao mar a pescar. Tiña unha barca vella que fora do seu pai e coñecía o mar como ninguén.")).not.toMatch(/^(?:pt|es)$/);
    expect(textLanguage("I took a deep breath. I knew what I had to do. I could feel my heart beating as I reached for the door. I opened it slowly.")).not.toMatch(/^(?!en$)/);
    expect(textLanguage("Jeg kom fra byen og han kom fra landet")).not.toBe("nb");
    expect(textLanguage("Fotosyntese er en prosess der planter lager sukker og oksygen fra vann og luft. Det skjer i bladene, der det finnes et grønt stoff som tar opp lyset fra solen.")).toBe("nb");
    // A link's address is letters no language has.
    expect(textLanguage("Thanks: https://pictures.example/o/a/da/e8/a-o-e.png https://pictures.example/do/e/os-9.png")).toBeUndefined();
    expect(textLanguage("Fomos ao mercado e depois ao cinema com o seu amigo")).not.toBe("gl");
    expect(textLanguage("I ragazzi e i loro amici tornano a casa, e i genitori sono contenti di vedere i bambini della scuola.")).toBe("it");
    expect(textLanguage("I en liten by ved kysten bodde det en mann som hver dag dro ut på havet for å fiske. Han hadde en gammel båt etter faren sin, og han kjente havet bedre enn noen. En dag ble det storm, og han kom ikke hjem fra fjorden.")).toBe("nb");
    expect(textLanguage("I en lille by ved kysten boede der en mand, som hver dag tog ud på havet for at fiske. Han havde en gammel båd efter sin far, og han kendte havet bedre end nogen. En dag blev det storm, og han kom ikke hjem af sig selv.")).toBe("da");
    expect(textLanguage("Într-un sat mic de pe coastă trăia un om care mergea în fiecare zi la mare să pescuiască. Avea o barcă veche care fusese a tatălui său și cunoștea marea ca nimeni altul.")).not.toBe("es");
    expect(textLanguage("En un pequeño pueblo de la costa vivía un hombre que cada día iba al mar a pescar. Tenía una barca vieja que había sido de su padre y conocía el mar como nadie.")).toBe("es");
    expect(textLanguage("Numa pequena vila da costa vivia um homem que todos os dias ia ao mar pescar. Tinha um barco velho que fora do seu pai e conhecia o mar como ninguém, e não falava com as pessoas.")).toBe("pt");
  });

  test("an Office chart keeps every value where the app draws it, or says a chart was here", async () => {
    const cache = (kind: string, values: string[]) => `<c:${kind}Cache>${values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join("")}</c:${kind}Cache>`;
    const series = (name: string, xs: string[], ys: string[], [x, y] = ["cat", "val"]) => `<c:ser><c:tx><c:v>${name}</c:v></c:tx><c:${x}>${cache("str", xs)}</c:${x}><c:${y}>${cache("num", ys)}</c:${y}></c:ser>`;
    const draw = async (plot: string) => { const r = await officeChart(`<c:chartSpace><c:plotArea>${plot}</c:plotArea></c:chartSpace>`); return r.asset ? new TextDecoder().decode(r.asset.data) : r.markdown; };
    const axis = (id: number, title: string) => `<c:valAx><c:axId val="${id}"/><c:title><a:t>${title}</a:t></c:title></c:valAx>`;
    // Words for x: Excel counts the points instead.
    const scatter = await draw(`<c:scatterChart>${series("A", ["a", "b"], ["1", "2"], ["xVal", "yVal"])}</c:scatterChart>`);
    expect(scatter).not.toContain("NaN");
    expect(scatter).toContain("x: 2; y: 2");
    // Two years of months: four bars, not two over two.
    const months = await draw(`<c:barChart>${series("A", ["Jan", "Feb", "Jan", "Feb"], ["5", "3", "2", "9"])}</c:barChart>`);
    expect(months).toContain("discrete scale with 4 values");
    // A blank cell isn't saved: the second Jan stays the second.
    const blank = await draw(`<c:barChart>${series("A", ["Jan", "Feb", "Jan"], ["5", "3", "2"])}${series("B", ["Jan", "Feb", "Jan"], ["", "4", "7"]).replace('<c:pt idx="0"><c:v></c:v></c:pt>', "")}</c:barChart>`);
    expect(blank).toContain("x: Jan\u200b; y: 7");
    // Sales in thousands beside a rate, each on its own axis.
    const two = await draw(`<c:barChart>${series("Sales", ["a", "b"], ["5000", "6000"])}<c:axId val="1"/><c:axId val="2"/></c:barChart><c:lineChart>${series("Rate", ["a", "b"], ["0.1", "0.2"])}<c:axId val="3"/><c:axId val="4"/></c:lineChart>${axis(2, "Dollars")}${axis(4, "Share")}`);
    expect(two).toMatch(/Dollars[^"]*values from 0 to 6,000/);
    expect(two).toMatch(/Share[^"]*values from 0(?:\.\d+)? to 0\.2/);
    // Two kinds on one of the axes share its scale.
    const three = await draw(`<c:barChart>${series("Sales", ["a", "b"], ["5000", "6000"])}<c:axId val="1"/><c:axId val="2"/></c:barChart><c:areaChart>${series("Costs", ["a", "b"], ["100", "200"])}<c:axId val="1"/><c:axId val="2"/></c:areaChart><c:lineChart>${series("Rate", ["a", "b"], ["0.1", "0.2"])}<c:axId val="3"/><c:axId val="4"/></c:lineChart>${axis(2, "Dollars")}${axis(4, "Share")}`);
    expect(three.match(/Y-axis/g)).toHaveLength(2);
    // The first series has no value for the first month, which still comes first.
    const late = await draw(`<c:barChart>${series("A", ["Jan", "Feb", "Mar"], ["", "3", "2"]).replace('<c:pt idx="0"><c:v></c:v></c:pt></c:numCache>', "</c:numCache>")}${series("B", ["Jan", "Feb", "Mar"], ["5", "4", "7"])}</c:barChart>`);
    expect(late.indexOf(">Jan<")).toBeLessThan(late.indexOf(">Feb<"));
    // A month without its name keeps its place.
    const unnamed = await draw(`<c:barChart>${series("A", ["Jan", "", "Mar"], ["5", "3", "2"]).replace('<c:pt idx="1"><c:v></c:v></c:pt>', "")}</c:barChart>`);
    expect(unnamed.indexOf(">2<")).toBeLessThan(unnamed.indexOf(">Mar<"));
    // Rings inside rings.
    expect(await draw(`<c:doughnutChart>${series("X", ["A", "B"], ["1", "2"])}${series("X", ["A", "B"], ["3", "4"])}</c:doughnutChart>`)).toContain("A chart was here");
    expect(await draw(`<c:doughnutChart>${series("X", ["A", "B"], ["1", "2"])}${series("Y", ["A", "B"], ["3", "4"])}</c:doughnutChart>`)).toContain("A chart was here");
  });

  test("a book of stories titled in capitals has an outline", () => {
    const text = (names: string[]) => names.map((n) => `${n}\n\nI.\n\n${"It was a quiet evening, and nobody had called since the morning post came in.\n".repeat(4)}`).join("\n\n");
    expect(plainText(text(["I. A SCANDAL IN THE HILLS", "II. THE GREY-HAIRED LEAGUE", "III. A CASE OF IDENTITY"])).body.match(/^## .+/gm)).toEqual(["## I. A SCANDAL IN THE HILLS", "## II. THE GREY-HAIRED LEAGUE", "## III. A CASE OF IDENTITY"]);
    // An initial and a shout are not a book's stories.
    expect(plainText(text(["I. ASIMOV WROTE THIS", "V. LOUD"])).body).not.toContain("## ");
  });

  test("a PDF is titled by its name, not by its chapter's number or its conference's cover sheet", async () => {
    const body: Drawn[] = Array.from({ length: 8 }, (_, i) => [10, `Line ${i + 1} of the text says something about running programs.`]);
    expect((await pdfToDoc(drawn([[[21, "4"], [14, "The Abstraction: The Process"], ...body]]))).title).toBe("The Abstraction: The Process");
    const cover: Drawn[] = [[18, "This paper is included in the Proceedings of the Annual Conference."], [18, "Open access is sponsored by the Conference."]];
    expect((await pdfToDoc(drawn([cover, [[14, "Agreeing on a Log"], ...body]]))).title).toBe("Agreeing on a Log");
  });
});

describe("PDFs the fifth month met", () => {
  const read = async (...pages: Drawn[][]) => (await pdfToDoc(drawn(pages))).body;

  test("a soft hyphen InDesign draws as a space under the next letter leaves no gap in its word", async () => {
    // 98.11: where "Ameri" ends. A real space's next word starts past it.
    const word = async (gap: number) => {
      const pdf = strFromU8(drawn([[[10, "Ameri"], [10, " ", { down: 0, x: 98.11 }], [10, "ca counts the boats.", { down: 0, x: 98.11 + gap }], ...dusk(3)]]), true);
      return (await pdfToDoc(strToU8(pdf.replace(/BT.*\( \) Tj ET/, (space) => `/Span << /ActualText <FEFF00AD> >> BDC ${space} EMC`), true))).body;
    };
    expect(await word(0)).toContain("America counts the boats.");
    expect(await word(2.78)).toContain("Ameri ca counts the boats.");
  });

  test("a manuscript's line numbers stay out of its sentences, and a numbered table keeps its own", async () => {
    const page = (from: number): Drawn[] => Array.from({ length: 12 }, (_, n): Drawn[] => [[12, `${n % 3 ? "and" : "The keeper"} counts the boats of day ${"abcdefghijkl"[n]} and writes them on`, { down: 24, x: 90 }], [11, String(from + n), { down: 0, x: from + n > 9 ? 44 : 50.12 }]]).flat();
    const body = await read(page(1), page(13));
    expect(body).toContain("writes them on and counts");
    expect(body).not.toMatch(/on ?\d|\n\d+\n/);
    // A table's years on a later page are its own (Codex's review).
    const years: Drawn[] = [["1997", "Boats of the first count"], ["2018", "Boats of the last count"]].flatMap(([y, w]): Drawn[] => [[11, w!, { down: 24, x: 90 }], [11, y!, { down: 0, x: 31.77 }]]);
    const kept = await read(page(1), page(13), page(25), years);
    expect(kept).toMatch(/1997[^]*2018/);
    expect(kept).not.toMatch(/on ?\d|\n\d{1,2}\n/);
    // So are a table's rows numbered before the first line, and three years in a row beside a long cell.
    const rows = (from: number, words: string[]): Drawn[] => words.flatMap((w, i): Drawn[] => [[11, w, { down: 24, x: 90 }], [11, String(from + i), { down: 0, x: from > 9 ? 31.77 : 50.12 }]]);
    expect(await read(rows(1, ["Gulls", "Terns", "Skuas", "Auks"]), page(1), page(13))).toMatch(/Gulls ?1 .*Auks ?4/);
    expect(await read(page(1), page(13), page(25), rows(1997, ["Gulls", "terns that came back to the harbour in the last week of spring", "Auks"]))).toMatch(/1997[^]*1998[^]*1999/);
    const long = "terns that came back to the harbour in the last week of spring";
    expect(await read(page(1), page(13), page(25), rows(1997, ["Gulls", long, "Auks", "Skuas", "Knots", long, "Ruffs", "Stilts"]))).toMatch(/1997[^]*2004/);
    const table: Drawn[] = Array.from({ length: 24 }, (_, n): Drawn[] => [[10, String(n + 1), { x: n > 8 ? 72 : 77.56 }], [10, `Boat ${n + 1} of the harbour, counted at dusk by the keeper`, { down: 0, x: 100 }]]).flat();
    expect(await read(table)).toContain("24 Boat 24");
  });

  test("a caption that starts in the margin and runs over the column keeps its Fig 2", async () => {
    const column = dusk(8, { x: 198 });
    const body = await read([...column, [8, "Fig 2.", { down: 40, x: 72 }], [8, "Adapting to several changes of the tide and of the wind.", { down: 0, x: 97 }], [10, DUSK, { down: 40, x: 198 }], ...column]);
    expect(body).toContain("Fig 2. Adapting to several changes");
  });

  test("a dash that opens a sentence's next line is no bullet, and a list's dashes are", async () => {
    // The byte of a – in the font's own table.
    const said = await read([...dusk(4), [10, "The counts of the harbour \u0096 boats, nets and crews of every spring in all"], [10, "\u0096 showed how the fleet had grown."], ...dusk(2)]);
    expect(said).toContain("spring in all – showed how the fleet had grown.");
    expect(await read([...dusk(4), [10, "The keeper needs"], [10, "\u0096 a lamp"], [10, "\u0096 a chair"]])).toMatch(/- a lamp\n+- a chair/);
  });

  test("a book's sample whose index outweighs its text keeps its paragraphs whole over the page", async () => {
    const index = Array.from({ length: 50 }, (): Drawn => [9, "boats: counted at dusk, 24, 25; named on the board, 42", { down: 12 }]);
    const text: Drawn[] = Array.from({ length: 30 }, (): Drawn => [12, "The keeper counts the boats at dusk and writes the number", { down: 15 }]);
    const last: Drawn[] = [[12, "With the dawn of the day the keeper began to study more"], [12, "closely the board, including"]];
    const body = await read(text, text, text, text, [...text, ...last], [[12, "the names of the boats that had not come home by then."], ...text], index, index, index, index, index, index, index);
    expect(body).toContain("including the names of the boats");
    expect(body).not.toContain("#");
  });

  test("quotes typed as two marks each are quotes, and a formula's two primes are not", async () => {
    const said = await read([...dusk(3), [10, "He called it ``the long count'' and wrote f''(x) under it."]]);
    expect(said).toContain("He called it “the long count” and wrote f''(x) under it.");
  });

  test("a note's number in a font of raised figures is raised, and a number in the text is not", async () => {
    const body = await read([...dusk(3), [10, "They kept it to describe their own system.1 Aside from that, he had 3 Boats.", { down: 30 }]]);
    expect(body).toContain("their own system.¹ Aside from that, he had 3 Boats.");
  });

  test("the authors' addresses set as large as a heading are none", async () => {
    const address = (n: number, words: string): Drawn[] => [[10, String(n), { down: 13 }], [14, words, { down: 5, x: 78 }]];
    const body = await read([[20, "Counting boats with patience"], [14, "Ada Bell and Tomas Reyes", { down: 40 }], ...address(1, "Institute of Harbours, Pessac, France"), ...address(2, "School of Tides, Talence, France"), ...dusk(6, { x: 72 }).map(([s, w], i): Drawn => [s, w, { down: i ? 12 : 60 }])]);
    expect(body).toContain("¹Institute of Harbours, Pessac, France\n\n²School of Tides, Talence, France");
    expect(body).not.toMatch(/^#+ .*(?:Institute|School)/m);
  });

  test("the authors' numbered addresses in small print over the text are no footnotes, and their star is one", async () => {
    const body = await read([[18, "Life in the soil of a harbour"], [9, "Ada Bell", { down: 30, font: "Helvetica-Bold" }], [5, "1", { down: -3, x: 109 }], [9, ", Tomas Reyes", { down: 3, x: 112, font: "Helvetica-Bold" }], [5, "2", { down: -3, x: 170 }], [9, "*", { down: 3, x: 173 }], [9, ", Mo Lind", { down: 0, x: 177, font: "Helvetica-Bold" }],
      [8, "1 Institute of Harbours, Pessac, France", { down: 30 }], [8, "2 School of Tides, Talence, France", { down: 20 }], ...dusk(6).map(([s, w], i): Drawn => [s, w, { down: i ? 12 : 60 }])]);
    expect(body).toContain("1 Institute of Harbours, Pessac, France\n\n2 School of Tides, Talence, France");
    expect(body).not.toContain("[^");
    expect(body).toContain("²\\***, Mo Lind**");
  });

  test("a drawn figure of which one small picture came in is said to be missing", async () => {
    const labels = ["Study one", "Study two", "Baseline", "Latitude", "Overlap", "Phenology", "Spots", "Seasons", "Legend"];
    const chart = (size: [number, number]): Drawn[] => [...dusk(14), ...labels.slice(0, 5).map((t, n): Drawn => [8, t, { down: 30, x: n % 2 ? 72 : 400 }]), [1, "", { x: 200, picture: size }], ...labels.slice(5).map((t, n): Drawn => [8, t, { down: 30, x: n % 2 ? 72 : 400 }]), [10, "Figure 1. The three studies of the harbour.", { down: 40 }]];
    expect(await read(chart([60, 45]))).toContain("[missing figure: it is in the original. Its words: Study one");
    expect(await read(chart([190, 180]))).toContain("[The figure’s words: Study one");
  });
});

test("a manual keeps the code in its tabs, and its cards are a list", async () => {
  const d = await htmlToDoc(web("manual-tabs.html"), "https://docs.beangarden.example/timer");
  expect(d.title).toBe("Water a bed by timer");
  expect(d.markdown).toStartWith("A timer waters a bean bed");
  expect([...d.markdown.matchAll(/^## (.+)$/gm)].map((m) => m[1])).toEqual(["Install the garden library", "Write the first rule", "Where to go next"]);
  expect(d.markdown).toContain("```python\npip install beangarden\n```");
  expect(d.markdown).not.toContain("uv add");
  expect(d.markdown).toContain('bed = Bed("beans")\nbed.water(at="06:00", minutes=10)');
  expect(d.markdown).toMatch(/\*\*Question\*\*[\s\S]*bed\.report\(days=1\)[\s\S]*\*\*Answer\*\*[\s\S]*"litres": 42/);
  expect(d.markdown.trim()).toEndWith("- **Add a rain gauge**: Skip the watering after a wet night\n- **Water two beds**: Share one tap between beans and peas");
});

test("a Markdeep book has its headings, code, pictures and links, not one run of words", async () => {
  const d = await htmlToDoc(web("markdeep.html"), "https://quarry.example/books/Beans.html");
  expect(d).toMatchObject({ title: "Growing Beans in One Weekend", author: "Ada Reyes, Tomas Bell", published: "2024-04-25" });
  expect([...d.markdown.matchAll(/^#+ .+$/gm)].map((m) => m[0])).toEqual(["## Overview", "### Sow the first row", "## Harvest"]);
  expect(d.markdown).toContain('```c++\n#include "bed.h"\nint main() {\n    plant(Bed("beans"));\n}\n```\n\n*[main.cc] The first row*');
  expect(d.markdown).toContain("![Rows of beans](https://quarry.example/images/rows.jpg)");
  expect(d.markdown).toContain("[the garden notes](https://quarry.example/notes.html)");
  expect(d.markdown).toContain("$w$");
  expect(d.markdown).toMatch(/\$\$\s*w = 2 b \+ 1\s*\$\$/);
  expect(d.markdown).not.toMatch(/~~~|<div|Copyright|class=/);
  expect(d.markdown.trim()).toEndWith("says which bed did best.");
});

test("a page laid out in a table has its paragraphs, headings and pictures, and a table of its own stays one", async () => {
  const d = await htmlToDoc(web("layout-table.html"), "https://quarry.example/climb.html");
  expect(d.markdown).toStartWith("The keeper counts the beans");
  expect([...d.markdown.matchAll(/^#+ .+$/gm)].map((m) => m[0])).toEqual(["## A simple view of climbing", "## What the twine does"]);
  expect(d.markdown).toContain("\n\n![](https://quarry.example/twine.gif)\n\n");
  expect(d.markdown).toContain("\n\n**Note:** The keeper");
  expect(d.markdown).toMatch(/\| Bed \| Beans \|\n\| --- \| --- \|\n\| North \| 42 \|/);
  expect(d.markdown.match(/^\|/gm)).toHaveLength(3);
});

test("an essay a site sets in a block of code is paragraphs, and the program in it is code", async () => {
  const d = await htmlToDoc(web("essay-in-pre.html"), "https://quarry.example/news/140");
  expect(d.markdown).toStartWith("The keeper counts the beans");
  expect(d.markdown).toContain("\n\n## Time for examples\n\n");
  expect(d.markdown).toContain('```python\nbeds = ["north", "south"]\nfor bed in beds:\n    print(bed)\n```');
  expect(d.markdown.match(/^```/gm)).toHaveLength(2);
  const code = await htmlToDoc(`<html><head><title>T</title></head><body><article><h1>T</h1>${"<p>The keeper counts the beans at dusk and writes the number on a slate by the door.</p>".repeat(6)}<pre>${"const beds = plant(north, south, east, west);\n".repeat(60)}</pre></article></body></html>`, "https://quarry.example/c");
  expect(code.markdown).toContain("```\nconst beds");
});

test("a program in a code tag of its own keeps its lines, and a heading keeps its words beside a # link", async () => {
  const p = "<p>The keeper counts the beans at dusk and writes the number on a slate by the door.</p>".repeat(6);
  const d = await htmlToDoc(`<html><head><title>T</title></head><body><article><h1>T</h1>${p}<div><h2 id="a">Spheres</h2><a class="heading-link" href="#a">#</a></div><b>Round</b><br><code><span>float</span> round( vec3 p )\n{\n  return length(p);\n}</code><p>Use <code>a\nb</code> here.</p>${p}</article></body></html>`, "https://quarry.example/c");
  expect(d.markdown).toContain("```\nfloat round( vec3 p )\n{\n  return length(p);\n}\n```");
  expect(d.markdown).toContain("## Spheres");
  expect(d.markdown).not.toContain("[#]");
});

test("plain lines that say CHAPTER I are the outline of a long text", async () => {
  const p = "<p>The keeper counts the beans at dusk and writes the number on a slate by the door.</p>".repeat(3);
  const d = await htmlToDoc(`<html><head><title>T</title></head><body><article><h1>T</h1><p>BOOK ONE</p>${["I", "II", "III"].map((n) => `<p class="chapter">CHAPTER ${n}</p>${p}`).join("")}</article></body></html>`, "https://quarry.example/c");
  expect([...d.markdown.matchAll(/^#+ .+$/gm)].map((m) => m[0])).toEqual(["## BOOK ONE", "### CHAPTER I", "### CHAPTER II", "### CHAPTER III"]);
});

test("a picture whose address holds brackets is saved for offline too", async () => {
  const asked: string[] = [], real = globalThis.fetch;
  globalThis.fetch = (async (u: string) => (asked.push(String(u)), new Response(new Uint8Array(400), { headers: { "content-type": "image/avif" } }))) as unknown as typeof fetch;
  try {
    const { body, assets } = await saveImages("![Cover](https://cdn.quarry.example/Cover%20\\(2\\)%20\\(1\\).avif)");
    expect(asked).toEqual(["https://cdn.quarry.example/Cover%20(2)%20(1).avif"]);
    expect(assets).toHaveLength(1);
    expect(body).toBe(`![Cover](assets/${assets[0]!.name})`);
  } finally { globalThis.fetch = real; }
});
