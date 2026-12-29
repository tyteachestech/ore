import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { addSnippet, addSource, addText, reimportSource } from "../src/ingest/index.ts";
import { cutsOffCaptions, vttToBody, vttWords, youtubeId } from "../src/ingest/youtube.ts";
import { findItem, listItems, sourceFile } from "../src/items.ts";
import { readAnnotations } from "../src/annotations.ts";
import { sha256 } from "../src/fsutil.ts";
import { tempLibrary } from "./helpers.ts";

const ROLLING_VTT = `WEBVTT
Kind: captions
Language: en

00:00:00.320 --> 00:00:02.000 align:start position:0%
 
Welcome<00:00:00.500><c> to</c><00:00:00.800><c> the</c><00:00:01.000><c> talk</c>

00:00:02.000 --> 00:00:02.010 align:start position:0%
Welcome to the talk
 

00:00:02.010 --> 00:00:05.000 align:start position:0%
Welcome to the talk
about spaced repetition.

00:00:40.000 --> 00:00:43.000 align:start position:0%
about spaced repetition.
Next idea &amp; more.
`;

describe("ingest", () => {
  test("a comment's arrow is no caption, and one with half its times keeps its words", () => {
    const vtt = "WEBVTT\n\n<!-- Sign in -->\nSign in\n\n00:01.000 -->\nHalf timed.\n\n00:02.500 --> 00:05.000 align:start\nWatch here.\n";
    expect(vttToBody(vtt)).toBe("[00:01] Half timed. Watch here.\n");
    expect(vttWords(vtt).map((w) => w.w)).toEqual(["Half", "timed.", "Watch", "here."]);
  });

  test("downloaded captions keep complete cues or refuse the whole track before reimport", () => {
    const track = "WEBVTT\nKind: captions\n\nNOTE recorded outside\n\nSTYLE\n::cue { color: lime }\n\nREGION\nid:top\n\nintro\n00:00.100 --> 00:01.000 align:start\nFirst words.\n";
    const read = (vtt: string) => vttToBody(vtt, [], "download").trim();
    expect(read(track.replaceAll("\n", "\r\n"))).toBe("[00:00] First words.");
    expect(read(ROLLING_VTT)).toBe(vttToBody(ROLLING_VTT).trim());
    for (const broken of ["bad --> 00:04.000\nNext.", "00:02.000 --> bad\nNext.", "00:04.000 --> 00:03.000\nNext.", "00:02.000 -> 00:04.000\nNext.", "00:02.000 --> 00:04.000\n"]) {
      expect(read(track + "\n" + broken)).toBe("");
    }
    expect(read(track + "00:02.000 --> 00:04.000\nWithout a cue break.")).toBe("");
    const blank = track + "\n00:02.000 --> 00:03.000\n ";
    // A spacer during playback can clear the previous line. At the end it may be a cut-off download.
    expect(read(blank + "\n\n00:04.000 --> 00:05.000\nMore.")).toBe("[00:00] First words. More.");
    expect(read(blank)).toBe("");
    expect(read(blank + "<c>&nbsp;</c>\n\nNOTE end\n")).toBe("");
    for (const space of ["&#160;", "&#xA0;", "&#X0020;", "&#9;", "&thinsp;", "&#x200B;", "&rlm;", "\u200b"]) {
      expect(read(blank + "<c>" + space + "</c>")).toBe("");
    }
    // An encoded letter or a word after the space still makes a complete last cue.
    expect(read(blank + "&#x4E00;")).toContain("First words.");
    expect(read(blank + "&#160;\nMore.")).toContain("More.");
    // A provider can send new timings or headers. A partial repeat must still count as a cut.
    const retimed = ROLLING_VTT.replace("00:00:00.320", "00:00:00.350").replace("Kind: captions\n", "");
    expect(cutsOffCaptions(ROLLING_VTT, retimed)).toBe(false);
    expect(cutsOffCaptions(ROLLING_VTT, retimed + "\n00:43.000 --> 00:44.000\nNext idea &amp; more.")).toBe(false);
    const complete = read(retimed);
    for (let i = 0; i < retimed.length; i++) {
      const cut = retimed.slice(0, i), body = read(cut);
      // All but the last full stop is every word.
      if (body && body !== complete && body + "." !== complete) expect(cutsOffCaptions(ROLLING_VTT, cut)).toBe(true);
    }
  });

  test("VTT rolling captions → de-duplicated paragraphs with [mm:ss]", () => {
    expect(vttToBody(ROLLING_VTT)).toBe("[00:00] Welcome to the talk about spaced repetition.\n\n[00:40] Next idea & more.\n");
  });

  test("VTT → word times in body order: inline times for auto-captions, spread over the cue otherwise", () => {
    const words = vttWords(ROLLING_VTT);
    expect(words.map((w) => w.w).join(" ")).toBe("Welcome to the talk about spaced repetition. Next idea & more.");
    expect(words.slice(0, 4).map((w) => w.t)).toEqual([0.32, 0.5, 0.8, 1]);
    // "about spaced repetition." has no inline times: spread over 2.01–5.00 by characters.
    expect(words[4]!.t).toBe(2.01);
    expect(words[5]!.t).toBeGreaterThan(2.01);
    expect(words[6]!.t).toBeLessThan(5);
    expect(words[7]!.t).toBe(40);
    for (let i = 1; i < words.length; i++) expect(words[i]!.t).toBeGreaterThanOrEqual(words[i - 1]!.t);
    // The body is built from the same lines, so its words (minus [mm:ss]) line up one to one.
    const body = vttToBody(ROLLING_VTT).replace(/\[\d+:\d{2}\]/g, "").split(/\s+/).filter(Boolean);
    expect(body).toEqual(words.map((w) => w.w));
  });

  test("a sentence said again a minute later stays in the transcript, with its own time (F582)", () => {
    // Only a rolling caption's carried-over line is a duplicate; the same words heard again later are speech.
    const vtt = readFileSync(join(import.meta.dir, "fixtures/intake/audio/repeated-speech.vtt"), "utf8");
    expect(vttToBody(vtt)).toBe("[00:00] Practice retrieval.\n\n[01:10] Practice retrieval.\n");
    expect(vttWords(vtt).map((w) => w.t)).toEqual([0, 0.9, 70, 70.9]);
  });

  test("words said twice in a row stay twice: a line with its own word times is speech, not a carried-over line (F582, deep import pass)", () => {
    // A caption's blank line is one space, as YouTube writes it.
    const vtt = ["WEBVTT", "", "00:00:00.000 --> 00:00:02.000 align:start position:0%", " ", "go<00:00:00.500><c> back</c>", "", "00:00:02.000 --> 00:00:02.010 align:start position:0%", "go back", " ", "", "00:00:02.010 --> 00:00:04.000 align:start position:0%", "go back", "go<00:00:02.500><c> back</c>", ""].join("\n");
    expect(vttToBody(vtt)).toBe("[00:00] go back go back\n");
    expect(vttWords(vtt).map((w) => w.t)).toEqual([0, 0.5, 2.01, 2.5]);
  });

  test("a two-line cue that streamed captions repeat at a segment's edge comes in once (deep import pass, TED)", () => {
    const cue = "00:00:05.000 --> 00:00:08.000\nSchools were built\nfor an industrial age.\n";
    const vtt = `WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nGood morning.\n\n${cue}\n\n${cue}\n00:00:08.500 --> 00:00:10.000\nWe teach the same way.\n`;
    expect(vttToBody(vtt)).toBe("[00:01] Good morning. Schools were built for an industrial age. We teach the same way.\n");
  });

  test("a one-line cue sent again after a later one comes in once (TED's Kahneman talk)", () => {
    const cue = (from: string, to: string, text: string) => `00:00:${from} --> 00:00:${to}\n${text}\n`;
    const edge = [cue("05.000", "06.500", "Now, the remembering self"), cue("06.500", "08.000", "is a storyteller.")];
    const vtt = ["WEBVTT\n", cue("01.000", "04.000", "Everybody talks about happiness."), ...edge, ...edge, cue("08.500", "10.000", "It really is.")].join("\n");
    expect(vttToBody(vtt)).toBe("[00:01] Everybody talks about happiness. Now, the remembering self is a storyteller. It really is.\n");
    // The words' times go forward with them.
    expect(vttWords(vtt)).toHaveLength(14);
  });

  test("youtubeId reads watch, youtu.be, shorts and live URLs", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ?si=x")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    // A saved link without its scheme still names its video (code review of #600).
    expect(youtubeId("www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://example.com/watch")).toBeNull();
  });

  test("markdown file → item in inbox with frontmatter and source copy", async () => {
    const lib = await tempLibrary();
    const path = join(lib.root, "inbox", "note.md");
    writeFileSync(path, "# My Note\n\nSome text worth keeping.\n");
    const item = await addSource(lib, path);
    expect(item.meta.title).toBe("My Note");
    expect(item.meta.status).toBe("inbox");
    expect(item.meta.text_sha256).toBe(sha256(item.body));
    expect(item.dir).toMatch(/items\/\d{4}\/my-note-[0-9A-Z]{26}$/);
    expect(readFileSync(join(item.dir, "source.md"), "utf8")).toContain("Some text");
    expect(existsSync(path)).toBe(false); // moved out of inbox/
    expect(findItem(lib, item.meta.id.slice(-6)).meta.id).toBe(item.meta.id);
  });

  test("epub file → chapters in spine order as Markdown with chapter markers", async () => {
    const lib = await tempLibrary();
    const xhtml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`;
    const epub = zipSync({
      mimetype: strToU8("application/epub+zip"),
      "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
      "OEBPS/content.opf": strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Make It Stick</dc:title><dc:creator>Peter C. Brown</dc:creator></metadata>
<manifest><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="blank" href="text/blank.xhtml" media-type="application/xhtml+xml"/><item id="cover" href="images/cover.jpg" media-type="image/jpeg"/></manifest>
<spine><itemref idref="cover"/><itemref idref="c1"/><itemref idref="blank"/><itemref idref="c2"/></spine></package>`),
      "OEBPS/text/ch1.xhtml": strToU8(xhtml(`<h1>Learning Is Misunderstood</h1><a id="p1"/><p>Retrieval is <em>effortful</em> and <strong>durable</strong>.</p><h2>Tips</h2><ul><li>Space it</li><li>Mix it</li></ul><img src="../images/fig.png" alt="figure"/><p>See <a href="ch2.xhtml#x">chapter two</a>.</p>`)),
      "OEBPS/text/blank.xhtml": strToU8(xhtml(`<div><img src="../images/cover.jpg"/></div>`)),
      "OEBPS/text/ch2.xhtml": strToU8(xhtml(`<h1>To Learn, Retrieve</h1><p>Quizzing beats rereading.</p>`)),
      "OEBPS/images/cover.jpg": new Uint8Array([1, 2, 3]),
    });
    const path = join(lib.root, "book.epub");
    writeFileSync(path, epub);
    const item = await addSource(lib, path);
    expect(item.meta.type).toBe("epub");
    expect(item.meta.title).toBe("Make It Stick");
    expect(item.meta.author).toBe("Peter C. Brown");
    expect(item.body).toBe(
      "<!-- chapter 1 -->\n\n# Learning Is Misunderstood\n\nRetrieval is *effortful* and **durable**.\n\n## Tips\n\n-   Space it\n-   Mix it\n\n[missing figure: figure]\n\nSee chapter two.\n\n" +
        "<!-- chapter 2 -->\n\n# To Learn, Retrieve\n\nQuizzing beats rereading.\n",
    );
    expect(readFileSync(join(item.dir, "source.epub"))).toEqual(Buffer.from(epub));
    expect(sourceFile(item)).toBe(join(item.dir, "source.epub"));
  });

  test("snippet → item + one annotation covering the body", async () => {
    const lib = await tempLibrary();
    const { item, annotation } = await addSnippet(lib, { text: "Interleaving helps discrimination.", app: "Safari", url: "https://x.y", intent: "card", note: "use in talk" });
    expect(item.meta.type).toBe("snippet");
    expect(item.meta.source_app).toBe("Safari");
    expect(existsSync(join(item.dir, "source.md"))).toBe(false);
    expect(readAnnotations(findItem(lib, item.meta.id))).toEqual([annotation]);
    expect(annotation.intent).toBe("card");
  });

  // Seen in the app: a pasted paragraph was named "Spaced practice beats cramming. When study sessions are spread
  // over days, eac…", four lines of heading that stop inside a word (F758).
  test("a pasted paragraph is named by its first sentence, or cut between words, never inside one", async () => {
    const lib = await tempLibrary();
    const a = await addText(lib, "Spaced practice beats cramming. When study sessions are spread over days, each session forces retrieval after some forgetting.");
    expect(a.meta.title).toBe("Spaced practice beats cramming");
    const b = await addText(lib, "Is spacing always better than massing? The answer depends on how long you want to remember what you studied this week.");
    expect(b.meta.title).toBe("Is spacing always better than massing?");
    const c = await addText(lib, "When study sessions are spread over several days and each of those sessions forces a retrieval after some forgetting, memory lasts.");
    expect(c.meta.title).toBe("When study sessions are spread over several days and each of those sessions…");
    // A version number or an abbreviation is not the end of a sentence.
    const d = await addText(lib, "Bun 1.4 ships a faster test runner than the one before it, and the notes for it list every change that was made to the bundler.");
    expect(d.meta.title).toBe("Bun 1.4 ships a faster test runner than the one before it, and the notes for…");
    const { item } = await addSnippet(lib, { text: "Retrieval strengthens memory. Rereading mostly builds a feeling of knowing the text, which fades by the next day." });
    expect(item.meta.title).toBe("Retrieval strengthens memory");
  });

  // Seen in the app's lists: pasted text that opens on a code block was named "```python", a list "- first
  // bullet", a quote "> A quoted…", a table "| a | b |", a rule "---" (F1350). The name is the
  // first words he would read, without the marks that lay them out; the text itself keeps every mark.
  test("pasted text that starts with code, a quote, a list, a table, a rule or a picture is named by its first words, not its Markdown marks", async () => {
    const lib = await tempLibrary();
    const named = async (text: string) => (await addText(lib, text)).meta.title;
    expect(await named("```python\ndef spaced(n):\n    return n * 2.5\n```\n\nThe interval grows.")).toBe("def spaced(n):");
    expect(await named("> Memory is the residue of thought.\n\nWillingham said it.")).toBe("Memory is the residue of thought.");
    expect(await named("- first bullet of a list\n- second bullet")).toBe("first bullet of a list");
    expect(await named("1. First numbered point\n2. Second")).toBe("First numbered point");
    expect(await named("- [ ] Book the room\n- [x] Send the notes")).toBe("Book the room");
    expect(await named("| Method | Recall |\n|---|---|\n| Testing | 61% |")).toBe("Method | Recall");
    expect(await named("---\n\nAfter a rule comes the text.")).toBe("After a rule comes the text.");
    // The picture is fetched to be saved beside the text: answered here, never by the network (F2285:
    // example.com slow on a runner held the test past its 5 s).
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    try {
      expect(await named("![A forgetting curve](https://example.com/curve.png)\n\nThe curve falls fast.")).toBe("A forgetting curve");
    } finally {
      globalThis.fetch = real;
    }
    expect(await named("**Desirable difficulty** makes [learning](https://example.com) stick, in `code` too.")).toBe("Desirable difficulty makes learning stick, in code too.");
    // A callout copied out of an Ore note, a formula block, a comment, a mark he escaped.
    expect(await named("> [!note]\n> Sleep comes before the review.\n")).toBe("Sleep comes before the review.");
    expect(await named("$$\nE = mc^2\n$$\n\nEnergy and mass.")).toBe("E = mc^2");
    expect(await named("<!-- copied 2026-12-13 -->\n\nThe real first line.")).toBe("The real first line.");
    expect(await named("\\# Not a heading, a count\n\nBody.")).toBe("# Not a heading, a count");
    // Marks that are his words stay: arithmetic, a snake_case name, a dash inside the line.
    expect(await named("2 * 3 * 4 is 24 - and next_review_at holds the date")).toBe("2 * 3 * 4 is 24 - and next_review_at holds the date");
    // A line of code or of a formula is taken as typed: its # and * are the code's, not marks.
    expect(await named("```c\n#include <stdio.h>\nint main() {}\n```")).toBe("#include <stdio.h>");
    expect(await named("```sh\n# install it\nbrew install ore\n```")).toBe("# install it");
    expect(await named("~~~py\ndef f(*args, **kwargs):\n    pass\n~~~")).toBe("def f(*args, **kwargs):");
    expect(await named("```inline``` starts this line\n\nBody.")).toBe("inline starts this line");
    // What he escaped or put in a code span is his, and a lone ** or * is arithmetic.
    expect(await named("\\*not emphasis\\* here")).toBe("*not emphasis* here");
    expect(await named("x ** y is power, `x**y` in code")).toBe("x ** y is power, x**y in code");
    expect(await named("_Make it stick_ and __retrieval__ practice")).toBe("Make it stick and retrieval practice");
    // Not marks: a count, a year, a bar that is maths, a table row with nothing in it.
    expect(await named("#1 in sales this year")).toBe("#1 in sales this year");
    expect(await named("2024. A year in review")).toBe("2024. A year in review");
    expect(await named("|x| is the absolute value of x")).toBe("|x| is the absolute value of x");
    expect(await named("| | |\n|---|---|\n| Testing | 61% |")).toBe("Testing | 61%");
    expect(await named("See [the page](https://en.wikipedia.org/wiki/Spacing_(memory)) first")).toBe("See the page first");
    expect(await named("<!-- copied\nfrom a note -->\n\nAfter a long comment.")).toBe("After a long comment.");
    expect(await named("[^1]: Ebbinghaus, 1885, on forgetting")).toBe("Ebbinghaus, 1885, on forgetting");
    // Nothing but marks has no words to take: the first line names it, as before.
    expect(await named("```\n```")).toBe("```");
    const body = readFileSync(join((await addText(lib, "- kept as typed\n- second")).dir, "doc.md"), "utf8");
    expect(body).toContain("- kept as typed\n- second");
  });

  // A first line with no end (a JSON export on one line) was read whole for marks: each `"_id"` looked for the
  // underscore that closes it to the line's end, so naming a 480 KB paste took 20 s (F1409).
  test("pasted text whose first line is very long is named at once", async () => {
    const lib = await tempLibrary();
    const t = performance.now();
    const item = await addText(lib, "[" + '{"_id":1,"_rev":"a b"},'.repeat(20000) + "{}]\n\nAn export.");
    expect(performance.now() - t).toBeLessThan(3000);
    expect(item.meta.title.startsWith('[{"_id":1,"_rev":"a b"},')).toBe(true);
    // The same line under a heading's # (a Markdown file's title is read the same way, since #793).
    const headed = await addText(lib, "# Export " + '{"_id":2,"_rev":"a b"},'.repeat(20000) + "\n\nAn export.");
    expect(headed.meta.title.startsWith('Export {"_id":2,')).toBe(true);
    expect(performance.now() - t).toBeLessThan(3000);
  });

  // A selection captured from another app is plain text: its first line names it as it stands.
  test("a captured selection is named by its first line as typed, marks and all", async () => {
    const lib = await tempLibrary();
    const named = async (text: string) => (await addSnippet(lib, { text })).item.meta.title;
    expect(await named("#1 in sales this year")).toBe("#1 in sales this year");
    expect(await named("> quoted in a chat\nsecond line")).toBe("> quoted in a chat");
    expect(await named("- a dash he typed")).toBe("- a dash he typed");
  });

  test("pasted text → Markdown source titled by its heading or first line, filed under a skill", async () => {
    const lib = await tempLibrary();
    const a = await addText(lib, "\n# Story spine\n\nOnce upon a time…\n", { skills: ["writing"] });
    expect(a.meta.type).toBe("markdown");
    expect(a.meta.title).toBe("Story spine");
    expect(a.meta.skills).toEqual(["writing"]);
    expect(readFileSync(join(a.dir, "source.md"), "utf8")).toBe("# Story spine\n\nOnce upon a time…\n");
    const b = await addText(lib, "x".repeat(100) + "\nmore");
    expect(b.meta.title).toBe("x".repeat(77) + "…");
    expect(addText(lib, "  \n ")).rejects.toThrow("text is empty");
  });

  test("pasted text whose first line is its title has it as its heading, said once; the same paste again is the same source", async () => {
    const lib = await tempLibrary();
    const text = "Why divide by n − 1? (an answer)\n\nThe spread around your own mean is too small.";
    const a = await addText(lib, text);
    expect(a.meta.title).toBe("Why divide by n − 1? (an answer)");
    expect(a.body.trim()).toBe(`# ${text}`);
    expect((await addText(lib, text)).meta.id).toBe(a.meta.id);
    // Windows ends its lines another way: the same paste still.
    expect((await addText(lib, text.replaceAll("\n", "\r\n"))).meta.id).toBe(a.meta.id);
    // A pasted page read again keeps it.
    const page = await addText(lib, "<p>Why divide</p><p>The spread is too small.</p>", { html: true });
    expect((await reimportSource(lib, page.meta.id)).item.body).toBe(page.body);
    // A short first sentence is the text's own, and a line that runs on is no title line.
    for (const t of ["Spacing beats cramming.\n\nMore.", "One line\nand the next"]) expect((await addText(lib, t)).body.trim()).toBe(t);
  });

  test("text that is only invisible characters is empty, not a source with a blank name (F557)", async () => {
    const lib = await tempLibrary();
    await expect(addText(lib, "\u200b\u200d\n\ufeff\u2060 \u00ad")).rejects.toThrow("text is empty");
    // Visible words after an invisible first line: the title is the first line he can read.
    const a = await addText(lib, "\u200b\u200d\nSpacing beats cramming\n\nMore.");
    expect(a.meta.title).toBe("Spacing beats cramming");
  });

  test("a title keeps the joiners inside its words: an emoji family stays one, Persian keeps its half-space (F1413)", async () => {
    const lib = await tempLibrary();
    const family = "\u{1F468}\u200d\u{1F469}\u200d\u{1F467}", scientist = "\u{1F469}\u{1F3FD}\u200d\u{1F52C}";
    const a = await addText(lib, `# Lab notes ${scientist} with ${family}\n\nWords.`);
    expect(a.meta.title).toBe(`Lab notes ${scientist} with ${family}`);
    const b = await addText(lib, "\u200dمی\u200cخواهم یاد بگیرم\u200c\n\nWords.");
    expect(b.meta.title).toBe("می\u200cخواهم یاد بگیرم");
  });

  test("a pasted list's HTML comes in as a Markdown list (F556)", async () => {
    const lib = await tempLibrary();
    const a = await addText(lib, "<ol><li>Read</li><li>Recall</li><li>Review</li></ol>", { html: true });
    expect(readFileSync(join(a.dir, "doc.md"), "utf8")).toContain("1. Read\n2. Recall\n3. Review\n");
  });

  test("the same text pasted again is the source already here, filed under the new skill too", async () => {
    const lib = await tempLibrary();
    const a = await addText(lib, "# Pasted twice\n\nThe very same paragraph, pasted again.");
    const b = await addText(lib, "# Pasted twice\n\nThe very same paragraph, pasted again.\n", { skills: ["learning"] }); // a starter skill
    expect(b.meta.id).toBe(a.meta.id);
    expect(b).toMatchObject({ kept: true, filed: ["learning"] });
    expect(listItems(lib).length).toBe(1);
    expect(findItem(lib, a.meta.id).meta.skills).toEqual(["learning"]);
  });

  test("the same text with Windows line ends is the same source, pasted or as a file", async () => {
    const lib = await tempLibrary();
    const a = await addText(lib, "# Line ends\n\nThe same words, whatever ends the lines.\n");
    expect((await addText(lib, "# Line ends\r\n\r\nThe same words, whatever ends the lines.\r\n")).meta.id).toBe(a.meta.id);
    const file = join(lib.root, "line-ends.md");
    writeFileSync(file, "# Line ends\r\n\r\nThe same words, whatever ends the lines.\r\n");
    expect((await addSource(lib, file)).meta.id).toBe(a.meta.id);
    expect(listItems(lib).length).toBe(1);
  });
});

describe("tracking links", () => {
  test("a link's tracking tags are dropped, so the page added again with them is the source already here", async () => {
    const lib = await tempLibrary();
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response("# Brief history\n\nComputers changed fast.\n", { headers: { "content-type": "text/markdown" } })) as unknown as typeof fetch;
    try {
      const a = await addSource(lib, "https://example.com/history?utm_source=chatgpt.com&id=7&fbclid=x#part");
      expect(a.meta.url).toBe("https://example.com/history?id=7#part");
      const b = await addSource(lib, "https://example.com/history?id=7&utm_medium=social#part", { skills: ["ai"] });
      expect(b).toMatchObject({ kept: true, filed: ["ai"] });
      expect(listItems(lib).length).toBe(1);
      // The rest of the link is kept as written, and the same link written another way is the same source.
      const c = await addSource(lib, "https://Example.com/other?q=a%20b&utm_source=x");
      expect(c.meta.url).toBe("https://Example.com/other?q=a%20b");
      expect((await addSource(lib, "https://example.com:443/other?q=a%20b")).meta.id).toBe(c.meta.id);
    } finally {
      globalThis.fetch = real;
    }
  });

  test("the same page by http and by https, with or without www, is the source already here (F63)", async () => {
    // An essay added from an old http link, then shared from the browser as https, came in twice.
    const lib = await tempLibrary();
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response("# Great work\n\nThe essay's words.\n", { headers: { "content-type": "text/markdown" } })) as unknown as typeof fetch;
    try {
      const a = await addSource(lib, "http://example.com/greatwork.html");
      expect(await addSource(lib, "https://example.com/greatwork.html")).toMatchObject({ kept: true, meta: { id: a.meta.id } });
      expect(await addSource(lib, "https://www.example.com/greatwork.html")).toMatchObject({ kept: true, meta: { id: a.meta.id } });
      expect(listItems(lib).length).toBe(1);
      expect(findItem(lib, a.meta.id).meta.url).toBe("http://example.com/greatwork.html"); // kept as he first gave it
      // Another page of the site is another source.
      expect((await addSource(lib, "https://example.com/other.html")).kept).toBeUndefined();
    } finally {
      globalThis.fetch = real;
    }
  });

  test("the same link added twice at once is one source: the second, read while the first was, finds it under the lock (F572)", async () => {
    const lib = await tempLibrary();
    const real = globalThis.fetch;
    // Both reads wait until both have started, so each add has looked for the link before either saves it.
    let release!: () => void;
    const started = new Promise<void>((r) => (release = r));
    let reads = 0;
    globalThis.fetch = (async () => {
      if (++reads === 2) release();
      await started;
      return new Response("# Concurrent lesson\n\nThis source should be captured only once.\n", { headers: { "content-type": "text/markdown" } });
    }) as unknown as typeof fetch;
    try {
      const [a, b] = await Promise.all([addSource(lib, "https://example.com/lesson.md"), addSource(lib, "https://example.com/lesson.md", { skills: ["ai"] })]);
      expect(listItems(lib).length).toBe(1);
      expect(b.meta.id).toBe(a.meta.id);
      expect(findItem(lib, a.meta.id).meta.skills).toEqual(["ai"]);
    } finally {
      globalThis.fetch = real;
    }
  });

  test("one Feed post opened twice at once stays a preview: the second open finds it under the lock and does not keep it (F572)", async () => {
    const lib = await tempLibrary();
    const real = globalThis.fetch;
    let release!: () => void;
    const started = new Promise<void>((r) => (release = r));
    let reads = 0;
    globalThis.fetch = (async () => {
      if (++reads === 2) release();
      await started;
      return new Response("# A feed post\n\nRead as a preview, not kept yet.\n", { headers: { "content-type": "text/markdown" } });
    }) as unknown as typeof fetch;
    try {
      const [a, b] = await Promise.all([addSource(lib, "https://example.com/post.md", { preview: true }), addSource(lib, "https://example.com/post.md", { preview: true })]);
      expect(b.meta.id).toBe(a.meta.id);
      expect(findItem(lib, a.meta.id).meta.preview).toBeTruthy();
      expect(listItems(lib).length).toBe(0);
    } finally {
      globalThis.fetch = real;
    }
  });
});
