// Makes the small EPUBs for the books the deep import pass found broken (intake.test.ts, "EPUB: deep import pass"):
// - files/comic.epub: a comic: a cover, four pages that are each one picture, then a short afterword in words.
// - files/picture-book.epub: a fixed-layout picture book whose spine lists its pages as images, with no text page.
// - files/code-book.epub: examples in <pre> with no <code> inside, one of them holding markup, prose after each.
// - files/prefixed-opf.epub: a package file that writes every element with an opf: prefix.
// - files/note-book.epub: a note reference to an <aside epub:type="note">.
// - files/linked-notes.epub: notes with no epub:type, linked both ways the way Calibre and Kindle conversions set them
//   (the mark's id on an empty anchor beside it, numbers starting again each chapter, all notes in a notes chapter at
//   the back, one set in brackets, one under a short poem), beside a contents page whose numbers link both ways to
//   the chapters' headings, an index whose page numbers link one way only and a numbered list that is not notes;
//   and a chapter with Project Gutenberg's lettered note ([A]) on its own page.
// - files/math-book.epub: MathML, inline and display, one with a TeX annotation and one without.
// - files/table-book.epub: a table whose cells hold pictures, and a play's verse laid out in a table.
// - files/unflagged-names.epub: chapters named in Japanese, their names stored as UTF-8 without the zip flag that says so
//   (Asciidoctor's EPUBs: the Japanese Pro Git). Read as the old DOS letters, no chapter was found under its name.
// - files/gutenberg.epub: a book in Project Gutenberg's EPUB markup: its licence header before the book in the same
//   page (<header class="pg-boilerplate">), its licence on a page of its own after it (<footer class="pg-boilerplate">),
//   and its package's date the e-book's release, not the book's (F2295).
// - files/gutenberg-talks.epub: a Project Gutenberg book cut into files by size, in the middle of its second talk, whose
//   contents name the talks: a title page of headings, a part's title over its first talk, a note of three paragraphs
//   in a box of its own and two notes in one box.
// - files/bold-heads.epub: chapter headings set in bold with a line break between the chapter's number and its name
//   (`<h2><b>CHAPTER ONE<br/>GOOD PLANS ARE RARE</b></h2>`, as Calibre's EPUB of Good Strategy/Bad Strategy sets every one).
// - files/tex-pictures.epub: web/tex-pictures.html as the book's EPUB: Project Gutenberg's pictures of formulas with their
//   TeX in data-tex, and its title page's lines joined with " / " as the title.
// The text is written for Ore and is AGPL like the rest of the repo. Run: bun make-deep-epubs.ts
import { strToU8, zipSync } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PNG = (n: number) => {
  // A 1×1 PNG, a different colour per page so each saves under its own name.
  const base = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const out = new Uint8Array(base.length + 1);
  out.set(base);
  out[base.length] = n; // a trailing byte past IEND: still a valid picture to a reader, and a distinct file
  return out;
};

const page = (body: string) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:xlink="http://www.w3.org/1999/xlink"><head><title>p</title></head><body>${body}</body></html>`;

const CONTAINER = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;

type Item = { id: string; href: string; type: string; props?: string; body?: string | Uint8Array; spine?: boolean };

function book(name: string, title: string, items: Item[], opf?: (manifest: string, spine: string) => string, zipped: (zip: Uint8Array) => Uint8Array = (z) => z) {
  const manifest = items.map((i) => `<item id="${i.id}" href="${i.href}" media-type="${i.type}"${i.props ? ` properties="${i.props}"` : ""}/>`).join("\n");
  const spine = items.filter((i) => i.spine).map((i) => `<itemref idref="${i.id}"/>`).join("");
  const pkg = opf?.(manifest, spine) ?? `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">ore-${name}</dc:identifier><dc:title>${title}</dc:title><dc:creator>Ore Fixtures</dc:creator><dc:language>en</dc:language></metadata>
<manifest>${manifest}</manifest><spine>${spine}</spine></package>`;
  const files: Record<string, Uint8Array> = { mimetype: strToU8("application/epub+zip"), "META-INF/container.xml": strToU8(CONTAINER), "OEBPS/content.opf": strToU8(pkg) };
  for (const i of items) if (i.body !== undefined) files[`OEBPS/${i.href}`] = typeof i.body === "string" ? strToU8(i.body) : i.body;
  writeFileSync(join(import.meta.dir, "files", name), zipped(zipSync(files)));
}

const x = "application/xhtml+xml";

book("comic.epub", "The Lantern Thief", [
  { id: "cover-img", href: "img/cover.png", type: "image/png", props: "cover-image", body: PNG(0) },
  { id: "cover", href: "cover.xhtml", type: x, spine: true, body: page(`<div epub:type="cover"><img src="img/cover.png" alt="Cover"/></div>`) },
  ...[1, 2, 3, 4].flatMap((n) => [
    { id: `p${n}-img`, href: `img/p${n}.png`, type: "image/png", body: PNG(n) },
    { id: `p${n}`, href: `p${n}.xhtml`, type: x, spine: true, body: page(`<div><img src="img/p${n}.png" alt="Page ${n}"/></div>`) },
  ]),
  { id: "after", href: "after.xhtml", type: x, spine: true, body: page(`<h1>Afterword</h1><p>The thief was drawn first as a moth, then as a girl with a lantern.</p>`) },
]);

book("picture-book.epub", "Night Garden", [
  ...[1, 2, 3].map((n) => ({ id: `p${n}`, href: `img/p${n}.png`, type: "image/png", spine: true, body: PNG(n) })),
]);

book("code-book.epub", "Small Programs", [
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1>Loops</h1><p>A loop repeats its body.</p><pre class="programlisting">for i in range(3):
    print(i &lt; 2)</pre><p>The loop prints three lines.</p><pre>&lt;p&gt;Hello&lt;/p&gt;
&lt;!-- a comment --&gt;</pre><p>The page shows one paragraph.</p>`) },
]);

book("prefixed-opf.epub", "Prefixed Package", [
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1>One</h1><p>The package names every element with a prefix.</p>`) },
  { id: "c2", href: "c2.xhtml", type: x, spine: true, body: page(`<h1>Two</h1><p>The second chapter follows the first.</p>`) },
], (manifest, spine) => `<?xml version="1.0"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><opf:metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">ore-prefixed</dc:identifier><dc:title>Prefixed Package</dc:title><dc:creator>Ore Fixtures</dc:creator></opf:metadata>
<opf:manifest>${manifest.replace(/<item /g, "<opf:item ")}</opf:manifest><opf:spine>${spine.replace(/<itemref /g, "<opf:itemref ")}</opf:spine></opf:package>`);

book("note-book.epub", "Notes", [
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1>Rivers</h1><p>The river floods each spring.<a epub:type="noteref" href="#n1">1</a> The town moved uphill.</p><aside epub:type="note" id="n1"><p>1. Records begin in 1820.</p></aside>`) },
]);

book("linked-notes.epub", "Linked Notes", [
  { id: "toc", href: "contents.xhtml", type: x, spine: true, body: page(`<h1>Contents</h1><p>Where the rivers run, chapter <a id="t1" href="c1.xhtml#h1">1</a></p>`) },
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1 id="h1"><a href="contents.xhtml#t1">1. Rivers</a></h1><p>The river floods each spring.<a id="fp10"></a><sup><a href="notes.xhtml#fn1">1</a></sup> The town moved uphill.</p><p>Three steps keep a house dry:</p><p>1. Raise the floor.</p><p>2. Seal the walls.</p><p>3. Clear the drains.</p><p><span id="page_3"></span>The levee was built in a single summer.<span id="r2"></span><a href="notes.xhtml#fn2">2</a></p>`) },
  { id: "c2", href: "c2.xhtml", type: x, spine: true, body: page(`<h1>2. Hills</h1><p>The hills hold the rain for weeks.<a href="notes.xhtml#fn3" id="ref3">1</a> Springs appear in April. [<a href="notes.xhtml#fn4" id="ref4">2</a>] Dry years see none. The keeper wrote a poem about it.<a id="ref5" href="poem.xhtml#fn5">3</a></p>`) },
  { id: "poem", href: "poem.xhtml", type: x, spine: true, body: page(`<h1>Poem</h1><p>Rain on the roof</p><p>Wind on the hill</p><p>Night comes down</p><p id="fn5"><a href="c2.xhtml#ref5">3</a> Written in 1901 by the keeper.</p>`) },
  // Project Gutenberg's books mark notes with letters, the note on the same page as its mark (F985).
  { id: "c3", href: "c3.xhtml", type: x, spine: true, body: page(`<h1>3. Lakes</h1><p>The lake fills from below, as the old maps say.<a name="FNanchor_A_1" id="FNanchor_A_1"></a><a href="#Footnote_A_1" class="fnanchor">[A]</a> Its shore moves each year.<a name="FNanchor_B_2" id="FNanchor_B_2"></a><a href="#Footnote_B_2" class="fnanchor">[B]</a></p><div class="footnote"><p><a name="Footnote_A_1" id="Footnote_A_1"></a><a href="#FNanchor_A_1"><span class="label">[A]</span></a> The maps are from 1790.</p></div><div class="footnote"><p><a name="Footnote_B_2" id="Footnote_B_2"></a><a href="#FNanchor_B_2"><span class="label">[B]</span></a> Measured on the same maps as note <a href="#Footnote_A_1">[A]</a>.</p></div>`) },
  { id: "notes", href: "notes.xhtml", type: x, spine: true, body: page(`<h1>Notes</h1><p>Chapter 1</p><p><a id="fn1"></a><a href="c1.xhtml#fp10">1.</a> Records begin in 1820.</p><p><a id="fn2"></a><a href="c1.xhtml#r2">2.</a> 400 workers built it.</p><p>Chapter 2</p><div id="fn3"><p><a href="c2.xhtml#ref3">1</a> Measured at the north spring.</p></div><p id="fn4">[<a href="c2.xhtml#ref4">2</a>] Since 1950, three.</p>`) },
  { id: "index", href: "index.xhtml", type: x, spine: true, body: page(`<h1>Index</h1><p>levee, <a href="c1.xhtml#page_3">3</a></p><p>rivers, <a href="c1.xhtml#page_3">3</a></p>`) },
]);

const frac = `<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mn>1</mn><mn>2</mn></mfrac></math>`;
const display = `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><msqrt><mi>y</mi></msqrt></mrow><annotation encoding="application/x-tex">x^2 + \\sqrt{y}</annotation></semantics></math>`;
const sum = `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><msub><mi>a</mi><mi>i</mi></msub><mo>≤</mo><mi>α</mi></mrow></math>`;
book("math-book.epub", "Halves", [
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1>Halves</h1><p>Half is ${frac} of a whole.</p>${display}<p>And a sum:</p>${sum}<p>That is all.</p>`) },
]);

book("table-book.epub", "Signs and Lines", [
  { id: "up", href: "img/up.png", type: "image/png", body: PNG(7) },
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h1>Signs</h1><table><tr><th>Metric</th><th>Trend</th></tr><tr><td>Visits</td><td><img src="img/up.png" alt="up"/></td></tr></table>
<h2>Scene one</h2><table><tr><td>1</td><td>Who keeps the gate tonight?<br/>The wind, my lord, and I.<br/>Then bar it well,<br/>and sleep beside it.</td></tr></table><p>Exit both.</p>`) },
]);

/** Clears "names are UTF-8" (bit 11 of the flags) in every local and central header, as some zip writers leave it. */
function unflagged(zip: Uint8Array): Uint8Array {
  for (let i = 0; i + 10 < zip.length; i++)
    if (zip[i] === 0x50 && zip[i + 1] === 0x4b) {
      if (zip[i + 2] === 3 && zip[i + 3] === 4) zip[i + 7]! &= ~0x08;
      if (zip[i + 2] === 1 && zip[i + 3] === 2) zip[i + 9]! &= ~0x08;
    }
  return zip;
}

book("unflagged-names.epub", "川の本", [
  { id: "c1", href: "第一章_川.xhtml", type: x, spine: true, body: page(`<h1>第一章 川</h1><p>川は春になるとあふれる。町は丘の上へ移った。</p>`) },
  { id: "c2", href: "第二章_丘.xhtml", type: x, spine: true, body: page(`<h1>第二章 丘</h1><p>丘は雨を何週間もたくわえる。泉は四月にあらわれる。</p>`) },
], undefined, unflagged);

book("gutenberg.epub", "The Small Garden", [
  { id: "pg-header", href: "h-0.xhtml", type: x, spine: true, body: page(`<header class="pg-boilerplate pgheader" id="pg-header" lang="en"><h2 id="pg-header-heading">The Project Gutenberg eBook of The Small Garden</h2><div>This eBook is for the use of anyone anywhere at no cost, under the terms of the Project Gutenberg License included with this eBook.</div><div class="container" id="pg-machine-header"><p><strong>Title</strong>: The Small Garden</p><p><strong>Release date</strong>: May 4, 2012 [eBook #99999]</p></div><div id="pg-start-separator"><span>*** START OF THE PROJECT GUTENBERG EBOOK THE SMALL GARDEN ***</span></div></header>
<h1>THE<br/>SMALL GARDEN</h1><h2>I. Beds</h2><p>A small garden keeps its beds narrow enough to reach the middle from the path.</p><h2>II. Water</h2><p>Water at the roots in the morning, so the leaves dry before night.</p>`) },
  { id: "pg-footer", href: "h-1.xhtml", type: x, spine: true, body: page(`<footer class="pg-boilerplate pgheader" id="pg-footer" lang="en"><div id="pg-end-separator"><span>*** END OF THE PROJECT GUTENBERG EBOOK THE SMALL GARDEN ***</span></div><h2 id="pg-footer-heading">THE FULL PROJECT GUTENBERG LICENSE</h2><p>To protect the Project Gutenberg mission of promoting the free distribution of electronic works, you agree to the terms of this license.</p><p>Section 1. General Terms of Use and Redistributing Project Gutenberg electronic works.</p></footer>`) },
], (manifest, spine) => `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">http://www.gutenberg.org/99999</dc:identifier><dc:title>The Small Garden</dc:title><dc:creator>Ore Fixtures</dc:creator><dc:language>en</dc:language><dc:date>2012-05-04</dc:date><dc:source>https://www.gutenberg.org/files/99999/99999-h/99999-h.htm</dc:source></metadata>
<manifest>${manifest}</manifest><spine>${spine}</spine></package>`);

const talk = (n: number, name: string) => `<h2 id="t${n}">${name}</h2>`;
book("gutenberg-talks.epub", "Talks to Gardeners", [
  { id: "h0", href: "h-0.xhtml", type: x, spine: true, body: page(`<header class="pg-boilerplate pgheader" id="pg-header"><h2>The Project Gutenberg eBook of Talks to Gardeners</h2></header><h1 id="t0">TALKS TO GARDENERS</h1>
<h3>BY ADA M. LEARNER</h3>
<h4>COPYRIGHT, 1899</h4>
${talk(1, "PREFACE.")}<p>These talks were given in a shed, to people who had soil on their boots.</p>
<div class="part">${talk(2, "TALKS IN SPRING")}</div><div class="chapter">${talk(3, "I. BEDS")}<p>A bed is as wide as two arms can reach from its two sides.<a id="FNanchor_A_1" href="#Footnote_A_1" class="fnanchor">[A]</a> Wider beds are trodden on.</p>
<div class="footnote"><p><a id="Footnote_A_1" href="#FNanchor_A_1"><span class="label">[A]</span></a> An old gardener put it so:</p><p>"Kneel at the path, and touch the middle with a flat hand.</p><p>"If you cannot, the bed is too wide."</p></div></div>
<div class="chapter">${talk(4, "II. WATER")}<p>Water at the roots in the morning.<a id="FNanchor_1" href="#Footnote_1" class="fnanchor">[1]</a> The leaves dry before night.<a id="FNanchor_2" href="#Footnote_2" class="fnanchor">[2]</a></p>
<div class="footnote"><p><a id="Footnote_1" href="#FNanchor_1">[1]</a> Noon loses a third of it.</p><p><a id="Footnote_2" href="#FNanchor_2">[2]</a> Wet leaves rot.</p></div></div>`) },
  { id: "h1", href: "h-1.xhtml", type: x, spine: true, body: page(`<p>A deep watering once a week beats a shallow one each day.</p><div class="chapter">${talk(5, "III. SEEDS")}<p>Sow a seed as deep as it is wide.</p></div>`) },
  { id: "ncx", href: "toc.ncx", type: "application/x-dtbncx+xml", body: `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>${["TALKS TO GARDENERS", "PREFACE.", "TALKS IN SPRING", "I. BEDS", "II. WATER", "III. SEEDS"].map((label, i) => `<navPoint id="n${i}"><navLabel><text>${label}</text></navLabel><content src="h-${i === 5 ? 1 : 0}.xhtml#t${i}"/></navPoint>`).join("")}</navMap></ncx>` },
], (manifest, spine) => `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">http://www.gutenberg.org/99997</dc:identifier><dc:title>Talks to Gardeners</dc:title><dc:creator>Ada M. Learner</dc:creator><dc:language>en</dc:language></metadata>
<manifest>${manifest}</manifest><spine toc="ncx">${spine}</spine></package>`);

book("bold-heads.epub", "Plans", [
  { id: "c1", href: "c1.xhtml", type: x, spine: true, body: page(`<h2 class="chapter"><b>CHAPTER ONE<br/>GOOD PLANS ARE RARE</b></h2><p>Most plans are lists of goals.</p><h4><strong>THE KERNEL</strong></h4><p>A plan names the problem first.</p>`) },
  { id: "c2", href: "c2.xhtml", type: x, spine: true, body: page(`<h2 class="chapter"><b>CHAPTER TWO<br/>FLUFF</b></h2><p>Fluff restates the obvious in grand words.</p>`) },
]);

const steps = readFileSync(join(import.meta.dir, "web/tex-pictures.html"), "utf8").match(/<body>([\s\S]*)<\/body>/)![1]!;
book("tex-pictures.epub", "", [
  { id: "c1", href: "h-0.xhtml", type: x, spine: true, body: page(steps.replace(/&(?!\w+;)/g, "&amp;").replace(/(<img [^>]*)>/g, "$1/>")) },
  { id: "square", href: "images/square.png", type: "image/png", body: PNG(1) },
  { id: "f0", href: "images/0.svg", type: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>` },
], (manifest, spine) => `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">http://www.gutenberg.org/99998</dc:identifier><dc:title>Small Steps / Being a short walk through the first rule of the calculus</dc:title><dc:creator>Ada M. Learner</dc:creator><dc:language>en</dc:language></metadata>
<manifest>${manifest}</manifest><spine>${spine}</spine></package>`);
