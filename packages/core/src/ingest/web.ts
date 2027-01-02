import { Readability } from "@mozilla/readability";
import { inlineMath, priced } from "./inline-math.ts";
export { inlineMath };
import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";
import type { Asset } from "../items.ts";
import { assetName, MAX_IMAGE, MAX_TOTAL } from "./assets.ts";
import { chartLinks, drawCharts, HELD } from "./charts.ts";
import { authorList, byline, cleanAuthor, cleanDate, escapeMarkdown, flattenRuby, FROM_TAB, IncompletePage, raised, removeSoftHyphens, SOFT_HYPHEN, webAddress, wordCount, sectionInstead } from "./check.ts";
import { addressDate, graphAuthors, keeper, ownerAt, stopsAtJoin, ownRecord, creditLine, dataAuthors, datedByline, ownFacts, ownTitle, proposalFacts, siteFurniture, siteOwner, siteWords } from "./site-words.ts";
import { markdeep } from "./markdeep.ts";
import { pageShapes } from "./page-shapes.ts";
import { withIngredients } from "./recipe.ts";
import { frameLinks, headingPlaces, headingSlug, headingSlugs, htmlToMarkdown, joinHeads, LINKED, lineLinks, lineMark, lands, letteredLists, liveLinks, placeLinks, spreadLink, td, unlinkFileNames } from "./markdown.ts";
import { pageNodes } from "./json-ld.ts";
import { pdfPage } from "./pdf-page.ts";
import { speakers } from "./speakers.ts";
import { plainText } from "./plain.ts";
import { drawnMath, joinMatrixTables, mathmlToTex, mathSpan, picturedMath, spacedMath, unknownTex } from "./mathml.ts";
import { chatMarkdown, notionMarkdown } from "./rendered.ts";
import { courseSequence } from "./sequence.ts";
import { embeddedVideo } from "./page.ts";
import { youtubeId } from "./youtube.ts";

export interface WebDoc {
  title: string;
  author?: string;
  published?: string;
  markdown: string;
  /** A course player whose transcript is required for this page (D92). */
  lessonVideo?: string;
  /** A chat he had with an AI, shared from its app: whose it is. */
  chat?: "claude";
  /** Pictures the page draws itself (its Vega charts), which the Markdown shows as `assets/<name>`. */
  assets?: Asset[];
}

/** An embedded player's page: YouTube, Vimeo or Loom, else null. */
function videoPage(src: string): string | null {
  // Drupal frames the player in a page of its own, which names the video ("/media/oembed?url=https://youtu.be/…").
  const held = /\/media\/oembed\?/.test(src) && URL.parse(src, "https://site.example")?.searchParams.get("url");
  if (held) return youtubeId(held) ? `https://www.youtube.com/watch?v=${youtubeId(held)}` : /^https:\/\/(?:www\.)?vimeo\.com\/\d+/.exec(held)?.[0] ?? null;
  const yt = /youtube(?:-nocookie)?\.com\/embed\//.test(src) && youtubeId(src);
  if (yt) return `https://www.youtube.com/watch?v=${yt}`;
  const vimeo = src.match(/player\.vimeo\.com\/video\/(\d+)/)?.[1];
  if (vimeo) return `https://vimeo.com/${vimeo}`;
  const loom = src.match(/loom\.com\/embed\/(\w+)/)?.[1];
  return loom ? `https://www.loom.com/share/${loom}` : null;
}

/** Embedded videos and sounds become links where they stood, a video with any poster and surrounding caption. */
function videoLinks(document: Document, url: string) {
  for (const f of Array.from(document.querySelectorAll("iframe"))) {
    const src = f.getAttribute("src") ?? f.getAttribute("data-src") ?? "";
    const page = videoPage(src);
    const p = document.createElement("p");
    // A recording the page plays from SoundCloud: its words aren't here, and its own link brings them.
    if (/^(?:https?:)?\/\/w\.soundcloud\.com\/player/.test(src)) {
      p.innerHTML = "<em>A recording was here, which isn’t in this text. To read its words, add its own link: <a>the recording on SoundCloud</a>.</em>";
      p.querySelector("a")!.setAttribute("href", src.replace(/^\/\//, "https://"));
      f.replaceWith(p);
      continue;
    }
    if (!page) continue;
    const a = document.createElement("a");
    a.setAttribute("href", page);
    const title = f.getAttribute("title")?.trim();
    a.textContent = title ? `Video: ${title}` : `Video on ${/youtube/.test(page) ? "YouTube" : /vimeo/.test(page) ? "Vimeo" : "Loom"}`;
    p.appendChild(a);
    f.replaceWith(p);
  }
  const webUrl = (value: string | null, base: string) => {
    if (!value?.trim()) return undefined;
    const parsed = URL.parse(value, base);
    return parsed && (parsed.protocol === "https:" || parsed.protocol === "http:") ? parsed.href : undefined;
  };
  const base = webUrl(document.querySelector("base[href]")?.getAttribute("href") ?? null, url) ?? url;
  const mediaUrl = (node: Element, attr: "src" | "poster") =>
    webUrl(node.getAttribute(attr), base) ?? webUrl(node.getAttribute(`data-${attr}`), base);
  // The image-figure rule keeps only an image and caption, discarding the video link beside a poster.
  for (const figure of document.querySelectorAll("figure:has(video)")) {
    const group = document.createElement("div");
    for (const attr of figure.attributes) group.setAttribute(attr.name, attr.value);
    group.append(...figure.childNodes);
    figure.replaceWith(group);
  }
  for (const video of document.querySelectorAll("video")) {
    const sources = [video, ...video.querySelectorAll("source")];
    // video.js keeps a YouTube video's address in its settings.
    const src = sources.map((node) => mediaUrl(node, "src")).find(Boolean) ?? webUrl(video.getAttribute("data-setup")?.match(/"src":\s*"([^"]+)"/)?.[1] ?? null, base);
    const poster = sources.map((node) => mediaUrl(node, "poster")).find(Boolean);
    const title = video.getAttribute("title")?.trim();
    const block = document.createElement(video.closest("p") ? "span" : "p");
    if (poster) {
      const img = document.createElement("img");
      img.setAttribute("src", poster);
      img.setAttribute("alt", title || "Video preview");
      block.append(img, document.createElement("br"));
    }
    if (src) {
      const link = document.createElement("a");
      link.href = src;
      link.textContent = title ? `Video: ${title}` : "Video";
      block.append(link);
    } else {
      block.append("Video unavailable. Open the original page to watch.");
    }
    video.replaceWith(block);
  }
  // A sound beside the words (a score's, on Wikipedia) is a link to it. Only its line for browsers that can't play one was
  // left, saying that this one can't.
  for (const audio of [...document.querySelectorAll("audio")].reverse()) { // each figure's links go in after it, so the last first
    const src = [audio, ...audio.querySelectorAll("source")].map((node) => mediaUrl(node, "src")).find(Boolean);
    const link = document.createElement("a");
    link.href = src ?? "";
    link.textContent = "Listen";
    const figure = audio.closest("figure, .thumb");
    if (!src || !audio.hasAttribute("controls")) audio.remove();
    else if (!figure) audio.replaceWith(link);
    else {
      // A figure is kept as its picture and caption alone, and Wikipedia's first one, with a link in it, not at all.
      const line = document.createElement("p");
      line.append(link);
      figure.after(line);
      audio.remove();
    }
  }
  // A figure the page's script draws (a canvas; ciechanow.ski's empty drawing boxes; a Claude Academy exercise) can't come in: a line stands
  // where it stood, as for a video with no file, so the words that point at it don't point at nothing (D96).
  // Why not every empty box with an id: ad slots are those too. Reopen with the next site whose boxes are missed.
  // The New Yorker's and WIRED's player for a story read aloud is an empty box, and a picture's credit runs on from its caption.
  for (const x of document.querySelectorAll('[data-testid="cne-audio-embed-figure"]')) x.remove();
  for (const credit of document.querySelectorAll(".caption__text + .caption__credit")) credit.before(" ");
  drawnFigures(document, document.querySelectorAll("canvas, div.drawer_container:empty, [data-living-embed], d-figure"));
}

/** An empty box whose id ends by saying it is a figure (Distill's "figures-01"; not "chart-tooltip"), or that stands in a figure
 *  with nothing else to show (a chart's, on the New York Fed's blog), read once Ore has drawn the charts it can. */
const emptyFigures = (document: Document) => {
  drawnFigures(document, Array.from(document.querySelectorAll("figure:not(:has(img, picture, svg, video, audio, iframe, object, embed, table, pre, blockquote, math))"), (f) => f.querySelector("div[id]:empty")).filter((e) => !!e));
  drawnFigures(document, Array.from(document.querySelectorAll("div[id], figure[id]")).filter((e) => !e.children.length && /(?:^|[-_])(?:figures?|fig|charts?|plots?|diagrams?|graphs?|vis|viz)(?:[-_]?\d+)?$/i.test(e.id)));
};

/** A box named interactive whose script fills an empty box in it is a figure, its few words the figure's buttons ("Flip the Coin"). */
function liveBoxes(document: Document) {
  for (const box of document.querySelectorAll('[class*="interactive" i]')) if (box.querySelector("div[id]:empty") && !box.querySelector("p, li, pre, table, img, svg, iframe, video") && (box.textContent ?? "").replace(/\s+/g, " ").trim().length < 100) {
    box.textContent = "";
    drawnFigures(document, [box]);
  }
}

/** An editor in the page that runs its code: a text box with the same code drawn under it, which the page hides from screen
 *  readers (react-simple-code-editor). The code went with the box. */
function liveEditors(document: Document) {
  for (const box of document.querySelectorAll("textarea")) {
    const drawn = [...box.parentElement!.children].find((e) => e.matches('pre[aria-hidden="true"]'));
    if (!drawn || !box.textContent?.trim()) continue;
    const pre = document.createElement("pre");
    pre.append(Object.assign(document.createElement("code"), { innerHTML: box.textContent.trimEnd().replace(/</g, "&lt;") })); // the parser leaves a text box's "&lt;" as written
    // A label holds the box's name for a screen reader ("Code editor:"), and nothing of the page's.
    const label = box.closest("label");
    if (label?.querySelectorAll("textarea").length === 1) label.replaceWith(pre);
    else {
      drawn.replaceWith(pre);
      box.remove();
    }
  }
}

/** The code of a Quarto page's live cells (R or Python run in the browser), which it keeps in a script and draws in an editor. */
function liveCells(document: Document, html: string) {
  for (const [, kind, data] of html.matchAll(/\b(qwebr|qpyodide)CellDetails\s*=\s*(\[\{.*\}\]);?[ \t]*(?:\n|<)/g)) {
    try {
      for (const { id, code } of JSON.parse(data!) as { id?: number; code?: string }[]) {
        const pre = document.createElement("pre");
        pre.append(Object.assign(document.createElement("code"), { className: `language-${kind === "qwebr" ? "r" : "python"}`, textContent: code ?? "" }));
        if (code?.trim()) document.getElementById(`${kind}-insertion-location-${id}`)?.replaceWith(pre);
      }
    } catch { /* not the cells after all */ }
  }
}

function drawnFigures(document: Document, figures: Iterable<Element>) {
  for (const drawn of figures) {
    // Not a figure: one that is hidden or has no size (a measuring canvas), one laid over the page (confetti), one
    // inside a line of text.
    const style = drawn.getAttribute("style") ?? "";
    if (drawn.closest("[hidden], [aria-hidden=true], a, span, button, nav, header, footer") || /display\s*:\s*none|visibility\s*:\s*hidden|position\s*:\s*(?:fixed|absolute)|pointer-events\s*:\s*none/i.test(style) || ["width", "height"].some((d) => /^0(?:px)?$/.test(drawn.getAttribute(d) ?? ""))) continue;
    if (drawn.textContent?.trim() || drawn.querySelector("img, picture, svg")) continue;
    const p = document.createElement("p");
    const em = document.createElement("em");
    em.textContent = "An interactive figure was here. Open the original page to use it.";
    p.append(em);
    drawn.replaceWith(p);
  }
}

/** A line break inside a table cell arrives as `<br>` (the extractor, since 0.19.13). The Reader shows no raw HTML,
 *  so the cell's two lines ran together as one word: the break is a space. Code keeps what it shows. */
export const cellBreaks = (md: string) => {
  let fence: string | undefined;
  return md.split("\n").map((line) => {
    const [, mark, rest] = line.match(/^[\s>]*(`{3,}|~{3,})(.*)$/) ?? [];
    // Only a bare line of marks closes a block: "```js" inside one is a line of the code it shows (F1410).
    if (mark && (fence ? mark.startsWith(fence) && !rest!.trim() : true)) fence = fence ? undefined : mark;
    // A row, also inside a quote (a forum reply). `\<br>` is the tag's name as words, and `\`` opens no code.
    if (fence || mark || !/^\s*(?:>\s*)*\|.*(?<!\\)<br\s*\/?>/i.test(line)) return line;
    return line.replace(/(?<!\\)(`+)(?!`)[\s\S]+?(?<!`)\1(?!`)|\s*(?<!\\)<br\s*\/?>\s*/gi, (all, code: string | undefined) => (code ? all : " "));
  }).join("\n");
};

// The extractor writes a mark's brackets as it found them or as `&#91;3&#93;` (0.19.13): both are read.
const strayMarks = (md: string) =>
  md.replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<sup\b[^>]*>\s*(?:<span\b[^>]*>\s*)?<a\s[^>]*href="#[^"]*"[^>]*>\s*(\[|&#91;)?(\d{1,4})(\]|&#93;)?\s*<\/a>\s*(?:<\/span>\s*)?<\/sup>/g,
    (all: string, _fence: string | undefined, open: string | undefined, n: string | undefined, close: string | undefined) =>
      n === undefined ? all : new RegExp(`^\\[\\^${n}\\]:`, "m").test(md) ? `[^${n}]` : `<sup>${open ? "[" : ""}${n}${close ? "]" : ""}</sup>`)
    // A mark whose note is on another page (the Stanford Encyclopedia's notes.html) is a link to it.
    .replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<sup\b[^>]*>\s*(?:\[|&#91;)?\s*<a\s[^>]*href="((?!#)[^"\s)]+)"[^>]*>\s*(\d{1,4})\s*<\/a>\s*(?:\]|&#93;)?\s*<\/sup>/g,
      (all: string, _fence: string | undefined, href: string | undefined, n: string | undefined) => (n === undefined ? all : `[\\[${n}\\]](${href})`));

/** Footnotes in a list Defuddle doesn't know (Wait But Why's second, "footnotes2" list): marked the
 *  way it reads them, so they become Markdown footnotes and their markers jump to them. A list is
 *  footnotes when text outside it links to its items and its items link back to those markers. */
/** Notes kept as plain "[1] …" runs of text, each marked by `<a name="f1n">` and pointed at by a "[1]" in the text
 *  (Paul Graham's essays, F954): the extractor sees no footnotes, so the marks stayed "[1]" and the notes a run of
 *  paragraphs. Each mark becomes a footnote reference and the notes a footnote list where the first one stood. */
function plainNotes(document: Document) {
  const notes: { a: Element; marks: Element[] }[] = [];
  for (const a of Array.from(document.querySelectorAll("a[name]"))) {
    const name = a.getAttribute("name")!;
    const n = a.textContent?.trim() ?? "";
    if (!/^\d{1,3}$/.test(n) || !/\[$/.test(a.previousSibling?.textContent ?? "") || !/^\]/.test(a.nextSibling?.textContent ?? "")) continue;
    const marks = Array.from(document.querySelectorAll(`a[href="#${name}"]`)).filter((m) => m.textContent?.trim() === n);
    if (marks.length) notes.push({ a, marks });
  }
  if (notes.length < 1) return;
  const list = document.createElement("ol");
  const home = notes[0]!.a.parentElement!;
  // A "[" just before a mark and a "]" just after it, in the text or its font tag.
  const unbracket = (el: Element) => {
    let at: Element = el;
    while (at.parentElement && !at.previousSibling && !at.nextSibling) at = at.parentElement;
    const before = at.previousSibling, after = at.nextSibling;
    if (before?.nodeType === 3 && after?.nodeType === 3 && /\[\s*$/.test(before.textContent!) && /^\s*\]/.test(after.textContent!)) {
      before.textContent = before.textContent!.replace(/\[\s*$/, "");
      after.textContent = after.textContent!.replace(/^\s*\]/, "");
    }
    return at;
  };
  for (const { a, marks } of notes) {
    const name = a.getAttribute("name")!;
    const n = a.textContent!.trim();
    marks.forEach((m, i) => {
      const sup = document.createElement("sup");
      sup.id = `fnref-${name}${i ? `-${i}` : ""}`;
      const link = document.createElement("a");
      link.setAttribute("href", `#${name}`);
      link.textContent = n;
      sup.appendChild(link);
      unbracket(m).replaceWith(sup);
      // A mark sits on its word, as "in.[^1]", not after the line break before it.
      while (sup.parentElement && sup.parentElement.tagName === "FONT" && sup.parentElement.textContent!.trim() === n) sup.parentElement.replaceWith(sup);
      const prev = sup.previousSibling;
      if (prev?.nodeType === 3) prev.textContent = prev.textContent!.replace(/\s+$/, "");
    });
    // The note: from after its "]" to the blank line (two breaks) that ends it.
    const li = document.createElement("li");
    li.id = name;
    a.previousSibling!.textContent = a.previousSibling!.textContent!.replace(/\[$/, "");
    let node = a.nextSibling;
    a.remove();
    if (node) node.textContent = node.textContent!.replace(/^\]\s*/, "");
    while (node) {
      const next: ChildNode | null = node.nextSibling;
      if (node.nodeName === "BR") {
        let after = next;
        while (after?.nodeType === 3 && !after.textContent!.trim()) after = after.nextSibling;
        if (after?.nodeName === "BR") break;
      }
      li.appendChild(node);
      node = next;
    }
    // A note with a quote in it keeps its words around the quote as paragraphs (the reader keeps only its blocks).
    if (li.querySelector("blockquote, p, div, ul, ol, pre, table")) {
      let p: Element | null = null;
      for (const c of Array.from(li.childNodes)) {
        if (c.nodeType === 1 && /^(BLOCKQUOTE|P|DIV|UL|OL|PRE|TABLE)$/.test(c.nodeName)) p = null;
        else if (c.nodeName !== "BR" && (c.nodeType !== 3 || c.textContent!.trim())) (p ??= li.insertBefore(document.createElement("p"), c)).appendChild(c);
      }
    }
    list.appendChild(li);
  }
  // At the end of the text the notes were in: a block inside its run of breaks would end that run's paragraphs.
  home.appendChild(list);
  notesBox(list);
}

/** Notes whose marks don't link to them (the page's script shows a note on hover), so the marks came in as bare numbers
 *  ("a vacancy rate of 12%1"): Distill's first template marks one `<dt-fn>` and lists them in `<dt-fn-list>` (F1245), Brookings
 *  marks one `<a><sup>1</sup></a>` over a list of `<li id="footnote-0">`. Distill's later template writes the note itself
 *  where its mark stands, in `<d-footnote>`, and leaves a citation's place empty (`<d-cite key="krige">`). Mark N is note N,
 *  so each is linked the way the extractor reads footnotes. */
function unlinkedNotes(document: Document) {
  const refs = Array.from(document.querySelectorAll("d-citation-list li[id]"), (li) => li.id);
  for (const cite of document.querySelectorAll("d-cite[key]:empty")) {
    cite.replaceWith(...cite.getAttribute("key")!.split(",").map((key) => refs.indexOf(key.trim())).filter((i) => i >= 0).map((i) => {
      const a = Object.assign(document.createElement("a"), { textContent: String(i + 1) });
      a.setAttribute("href", `#${refs[i]}`);
      return a;
    }));
  }
  const inside = Array.from(document.querySelectorAll("d-footnote"));
  if (inside.length) {
    const list = document.createElement("dt-fn-list");
    const notes = document.createElement("ol");
    list.append(notes);
    (inside[0]!.closest("d-article, article") ?? document.body).append(list);
    inside.forEach((note, i) => {
      const li = document.createElement("li");
      li.append(...note.childNodes);
      notes.append(li);
      note.replaceWith(Object.assign(document.createElement("dt-fn"), { textContent: String(i + 1) }));
    });
  }
  const list = document.querySelector("dt-fn-list > ol") ?? document.querySelector('ol > li[id^="footnote-"]')?.parentElement;
  const notes = list ? Array.from(list.children).filter((li) => li.tagName === "LI") : [];
  const marks = Array.from(document.querySelectorAll("dt-fn, a:not([href]):has(> sup:only-child)")).filter((m) => !list?.contains(m));
  const said = marks.map((m) => Number(m.textContent));
  if (!marks.length || said.some((n) => !notes[n - 1])) return;
  marks.forEach((m, i) => {
    const n = said[i]!;
    const sup = document.createElement("sup");
    sup.id = `fnref-dt-fn-${n}${said.indexOf(n) < i ? `-${i}` : ""}`;
    const link = document.createElement("a");
    link.setAttribute("href", `#dt-fn-${n}`);
    link.textContent = String(n);
    sup.appendChild(link);
    m.replaceWith(sup);
    // A mark sits on its word, as "slopes.[^1]".
    const prev = sup.previousSibling;
    if (prev?.nodeType === 3) prev.textContent = prev.textContent!.replace(/\s+$/, "");
  });
  notes.forEach((li, i) => (li.id = `dt-fn-${i + 1}`));
  if (list!.parentElement!.tagName === "DT-FN-LIST") list!.parentElement!.replaceWith(list!);
  notesBox(list!);
}

/** Distill's code (`<d-code block language="python">`), without the page's own indent: it came in as one paragraph. */
function distillCode(document: Document) {
  for (const box of document.querySelectorAll("d-code, dt-code")) {
    const code = document.createElement("code");
    const lines = box.textContent!.replace(/^\s*\n|\s+$/g, "").split("\n");
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.search(/\S/)));
    code.textContent = lines.map((l) => l.slice(indent)).join("\n");
    if (box.hasAttribute("language")) code.className = `language-${box.getAttribute("language")}`;
    const pre = box.hasAttribute("block") ? document.createElement("pre") : undefined;
    pre?.append(code);
    box.replaceWith(pre ?? code);
  }
}

/** Sphinx writes each footnote as a box of its own: a table (older sites), a `<dt>` and its `<dd>`, an `<aside>` (Python's
 *  docs). The table came in as a table with its mark gone from the text; for an aside the reader took the paragraph the
 *  mark stands in for the note, and the note was lost. They become one list, where the last stood. */
function sphinxNotes(document: Document) {
  const notes = Array.from(document.querySelectorAll("table.footnote[id], aside.footnote[id], dl.footnote > dt[id]"))
    .filter((n) => document.querySelector(`a.footnote-reference[href="#${n.id}"]`));
  if (!notes.length) return;
  const list = document.createElement("ol");
  for (const n of notes) {
    // Its marks as a bare number on their word: brackets in spans of their own left the number beside the mark ("2[^2]").
    for (const a of document.querySelectorAll(`a.footnote-reference[href="#${n.id}"]`)) {
      a.textContent = a.textContent!.replace(/^\[|\]$/g, "");
      if (a.previousSibling?.nodeType === 3) a.previousSibling.textContent = a.previousSibling.textContent!.trimEnd();
    }
    const body = n.tagName === "DT" ? n.nextElementSibling! : (n.querySelector("td.label + td") ?? n);
    // Its number and the ways back to its marks ("(1, 2)").
    for (const x of body.querySelectorAll(".label, .backrefs, .fn-backref")) (x.closest("em") ?? x).remove();
    const li = document.createElement("li");
    li.id = n.id;
    li.append(...body.childNodes);
    list.appendChild(li);
  }
  const box = (n: Element) => n.closest("aside.footnote-list, dl.footnote") ?? n;
  const title = box(notes[0]!).previousElementSibling;
  if (/^footnotes:?$/i.test(title?.textContent?.trim() ?? "")) title!.remove();
  box(notes.at(-1)!).after(list);
  for (const n of notes) if (n.tagName === "DT") n.nextElementSibling!.remove();
  for (const n of notes) n.remove();
  notesBox(list);
}

/** Puts a list in the box the extractor reads as notes, without its "Footnotes": the reader heads them itself. It reads only
 *  an `<ol>`; bullets beside a paper's references stay a list of their own, or they would shift the references' numbers. */
function notesBox(list: Element, bullets = false) {
  const doc = list.ownerDocument;
  const title = list.previousElementSibling;
  if (title && /^H[2-6]$/.test(title.tagName) && /^footnotes$/i.test(title.textContent?.trim() ?? "")) title.remove();
  const box = doc.createElement("div");
  box.className = "footnotes";
  list.replaceWith(box);
  const notes = bullets && list.tagName === "UL" ? doc.createElement("ol") : list;
  if (notes !== list) notes.append(...list.childNodes);
  box.appendChild(notes);
}

function footnoteLists(document: Document) {
  const inPage = new Map<string, Element[]>();
  for (const a of Array.from(document.querySelectorAll('a[href^="#"]'))) {
    const id = a.getAttribute("href")!.slice(1);
    if (id) inPage.set(id, [...(inPage.get(id) ?? []), a]);
  }
  /** The box bulleted notes went to: the next part's go on in it, one list to number them by. */
  let bulleted: Element | null = null;
  for (const list of Array.from(document.querySelectorAll("ol, ul"))) {
    if (list.closest(".footnotes, .footnote, #footnotes")) continue;
    const items = Array.from(list.children).filter((li) => li.tagName === "LI" && li.id && inPage.has(li.id));
    const refs = items.flatMap((li) => inPage.get(li.id)!.filter((a) => !list.contains(a)));
    // The way back can lead to the box around a mark ("<sup id=…>"), not to a heading or a word that is a link.
    const marks = new Set(refs.flatMap((r) => [r.id, r.closest("sup") || /^\[?(?:\d{1,4}|[*†‡§a-z])\]?$/.test(r.textContent!.trim()) ? r.parentElement!.id : ""]).filter(Boolean).map((id) => `#${id}`));
    const backs = items.map((li) => Array.from(li.querySelectorAll('a[href^="#"]')).filter((a) => marks.has(a.getAttribute("href")!))).filter((own) => own.length);
    if (!refs.length || backs.length * 2 < items.length) continue;
    for (const r of refs) r.classList.add("footnote-anchor");
    const first = !document.querySelector(".footnotes");
    // A way back that is the note's own number (OpenStax) would open its words. Bullets beside another list of notes stay as they are.
    if (first || bulleted || list.tagName === "OL") for (const a of backs.flat()) if (/^\[?\d{1,4}\]?$/.test(a.textContent!.trim())) a.remove();
    if (bulleted && list.tagName === "UL") {
      bulleted.append(...list.childNodes);
      list.remove();
      continue;
    }
    notesBox(list, first);
    if (first && list.tagName === "UL") bulleted = document.querySelector(".footnotes > ol");
  }
}

/** One link around several marks (the Linus Pauling Institute's "(16, 17)", "(34-36)"; the BMJ's journals on PubMed Central,
 *  "1–5", "12 13") becomes a mark for each, set against its word, and the first entry's, which lead to the heading, lead to
 *  the entry. Only where every link into the list is one. An entry's number is its own (`entryNumbers`) where the marks go by
 *  those (a list may skip one: a range's mark for it leads to the note that says so), else its place. */
function eachMark(links: Element[], items: Element[], head: Element | null, own: number[]): Element[] {
  const place = new Map([...(head?.querySelectorAll("a[name], a[id]") ?? [])].map((a) => [a.id || a.getAttribute("name")!, 0]));
  items.forEach((li, i) => {
    li.id ||= li.querySelector("a[name]")?.getAttribute("name") ?? `entry-${i + 1}`;
    place.set(li.id, i);
  });
  const to = (a: Element) => a.getAttribute("href")!.slice(1);
  const said = (a: Element) => (a.textContent!.trim().match(/^[[(]?(\d{1,4}(?:(?:\s*[,–-]\s*|\s+)\d{1,4})*)[\])]?$/)?.[1] ?? "").replace(/\s*([,–-])\s*/g, "$1").split(/[,\s]/).flatMap((run) => {
    const [from = 0, last = from] = run.split(/[–-]/).map(Number);
    return Array.from({ length: Math.max(0, Math.min(last, Math.max(...numbers)) - from + 1) }, (_, i) => from + i);
  });
  let numbers = own;
  const agree = () => links.every((a) => items[place.get(to(a))!]?.id !== to(a) || said(a)[0] === numbers[place.get(to(a))!]);
  if (!agree()) numbers = items.map((_, i) => i + 1);
  if (!agree() || links.some((a) => items.some((li) => li.contains(a)))) return links;
  return links.flatMap((a) => {
    const run = said(a);
    if (!run.length || run[0] !== numbers[place.get(to(a))!]) return [a];
    const marks = run.map((n) => {
      const mark = a.ownerDocument.createElement("a");
      const entry = items[numbers.indexOf(n)];
      if (!entry) mark.className = "footnote-anchor";
      mark.setAttribute("href", `#${entry?.id ?? `reference-${n}`}`);
      mark.textContent = String(n);
      return mark;
    });
    const prev = a.previousSibling;
    if (prev?.nodeType === 3 && /^\s*[[(]/.test(a.textContent!)) prev.textContent = prev.textContent!.trimEnd();
    a.replaceWith(...marks);
    return marks;
  });
}

/** A list's numbers: each entry's own where it goes on from the one before, a short gap allowed (a review on PubMed Central
 *  has no 817; a year is none), else the next. */
function entryNumbers(labels: number[], first: number): number[] {
  let last = first - 1;
  return labels.map((n) => (last = n > last && n <= last + 10 ? n : last + 1));
}

/** A paper's numbered references the reader half read: where marks ("[7]") lead to an empty link inside the entry (PLOS) it
 *  took them out of the text and kept only each entry's number, and where the text names some entries only inside a range
 *  ("7–12", PubMed Central) it dropped those, and the numbers after them moved. Every numbered link into the list names
 *  the entry with that number, and nothing leads back (`footnoteLists`). A plain list under "References" is one too. */
function numberedReferences(document: Document) {
  let links = Array.from(document.querySelectorAll('a[href^="#"]')).filter((a) => a.getAttribute("href") !== "#");
  if (!links.length) return;
  for (const list of Array.from(document.querySelectorAll('ol[class*="ref"], ul[class*="ref"], ol'))) {
    const items = Array.from(list.children).filter((li) => li.tagName === "LI");
    const head = list.previousElementSibling;
    if (!/ref/.test(list.className) && !/^references$/i.test(head?.textContent?.trim() ?? "")) continue;
    // PLOS's marks lead to an empty link inside the entry: that is its id.
    for (const li of items) for (const to of li.querySelectorAll("a[id]")) if (links.some((a) => a.getAttribute("href") === `#${to.id}`)) li.id = to.id, to.removeAttribute("id");
    // The number each entry opens with or is given. One that has none among others that do has the one a mark that leads there says.
    const label = (li: Element) => Number(li.textContent!.trim().match(/^\[?(\d{1,4})[.\]](?!\d)/)?.[1]);
    const labels = items.map((li) => label(li) || Number(li.getAttribute("value")));
    if (labels.some(Boolean)) items.forEach((li, i) => (labels[i] ||= Number(links.find((a) => li.id && a.getAttribute("href") === `#${li.id}`)?.textContent!.match(/\d{1,4}/)?.[0])));
    const first = Number(list.getAttribute("start")) || labels[0]!;
    links = eachMark(links, items, head, entryNumbers(labels, first || 1));
    const entry = new Map(items.map((li, i) => [`#${li.id}`, i]));
    const marks = links.filter((a) => entry.has(a.getAttribute("href")!));
    const said = (a: Element) => Number(a.textContent!.trim().match(/^\[?(\d{1,4})\]?$/)?.[1]);
    if (!marks.length || !marks.every(said) || links.some((a) => list.contains(a))) continue;
    // Where the text's numbers are not the entries' own, an entry's is its place.
    // A list that goes on from another starts past 1: it says so, or its first entry and the mark that leads there do.
    let numbers = entryNumbers(labels, marks.some((a) => entry.get(a.getAttribute("href")!) === 0 && said(a) === first) ? first : 1);
    if (marks.some((a) => said(a) !== numbers[entry.get(a.getAttribute("href")!)!])) numbers = items.map((_, i) => i + 1);
    for (const a of marks) {
      a.classList.add("footnote-anchor");
      // Of several raised together the reader keeps the marks without what stands between them: "23–25" read "23 25".
      const sup = a.closest("sup");
      if (sup && sup.querySelectorAll("a").length > 1) sup.replaceWith(...sup.childNodes);
    }
    const ids = new Map(marks.map((a) => [numbers[entry.get(a.getAttribute("href")!)!]!, a.getAttribute("href")!.slice(1)]));
    const notes = document.createElement("ol");
    items.forEach((li, i) => {
      // Its number, which the note has.
      if (label(li) === numbers[i]) {
        let left = li.textContent!.match(/^\s*\[?\d{1,4}[.\]]\s*/)![0].length;
        const take = (n: Node) => {
          if (n.nodeType === 1) return void [...n.childNodes].forEach(take);
          if (n.nodeType !== 3 || !left) return;
          const words = n.textContent!;
          n.textContent = words.slice(left);
          left = Math.max(0, left - words.length);
        };
        take(li);
      }
      while (notes.children.length + 1 < numbers[i]!) notes.appendChild(Object.assign(document.createElement("li"), { id: `reference-${notes.children.length + 1}`, textContent: "Not in the page’s list." }));
      li.id = ids.get(numbers[i]!) ?? `reference-${numbers[i]}`;
      notes.appendChild(li);
    });
    list.replaceWith(notes);
    notesBox(notes);
  }
}

/** A paper on PLOS: its page shows every figure once more above the abstract, its own list of downloads and address under
 *  each, and each reference's links to look it up; a figure stands as a thumbnail that links to a copy 600 pixels wide,
 *  too small for a forest plot's words: its largest (`saveImages` takes the other where that is too big to keep). */
function plos(document: Document) {
  for (const x of document.querySelectorAll("#figure-carousel-section, .figure-inline-download, .figure .caption_object, .references .reflinks, .references .find-nolinks")) x.remove();
  for (const a of document.querySelectorAll('.figure .img-box > a[href*="figure/image"]')) {
    const img = document.createElement("img");
    img.setAttribute("src", a.getAttribute("href")!.replace("size=medium", "size=large"));
    img.setAttribute("alt", a.closest(".figure")!.querySelector(".figcaption > span")?.textContent?.trim().replace(/\.$/, "") ?? "");
    a.replaceWith(img);
  }
}

/** A paper on Frontiers: the page repeats its title, authors and dates around the text; a figure's caption stands in the button that
 *  enlarges it, under its number, and a reference is boxes set apart by the site's style alone ("AdlerP.RaffD."), over
 *  links to look it up. */
function frontiers(document: Document) {
  const paper = document.querySelector(".ArticleDetailsV4__main");
  if (!paper) return;
  for (const x of paper.querySelectorAll(".ArticleLayoutHeader, .PeopleList, .ArticleMetrics, .Summary, .References__label, .References__links")) x.remove();
  for (const button of paper.querySelectorAll("button.ArticleFigure__figureButton")) {
    const number = button.parentElement!.querySelector(".ArticleFigure__title");
    const caption = button.querySelector("figcaption");
    if (number && caption) (caption.querySelector("p") ?? caption).prepend(`${number.textContent!.trim()}. `), number.remove();
    button.replaceWith(...button.childNodes);
  }
  // The first mention of a reference is a button.
  for (const mark of paper.querySelectorAll('span.ArticleReference[id$="-button"]')) {
    const a = document.createElement("a");
    a.setAttribute("href", `#${mark.id.replace(/-button$/, "")}`);
    a.append(...mark.childNodes);
    mark.replaceWith(a);
  }
  // A number that is a figure's ("Figures 2, 3") read as a note's mark, and the figure as its note.
  for (const a of paper.querySelectorAll('a.ArticleReference[href^="#"]')) if (/^\d{1,3}$/.test(a.textContent!.trim()) && !a.getAttribute("href")!.endsWith(`B${a.textContent!.trim()}`)) a.replaceWith(...a.childNodes);
  for (const part of paper.querySelectorAll(".References__surname, .References__name, .References__source")) part.after(part.matches(".References__name") && part.nextElementSibling ? ", " : " ");
  for (const journal of paper.querySelectorAll(".References__source")) {
    journal.before(" ");
    // The volume and the first page stand side by side as bare numbers ("14301–322").
    let volume: ChildNode | undefined;
    for (let n = journal.nextSibling; n; n = n.nextSibling) {
      if (n.nodeType !== 3 || !n.textContent!.trim()) continue;
      if (volume && /^\w*\d\w*$/.test(n.textContent!.trim())) volume.textContent = `${volume.textContent!.trim()}, `;
      if (volume || !/^\d+$/.test(n.textContent!.trim())) break;
      volume = n;
    }
  }
  for (const list of paper.querySelectorAll("ul.References")) {
    const ol = document.createElement("ol");
    ol.append(...list.childNodes);
    list.replaceWith(ol);
  }
}

/** A citation's year that is its link ("Hullman, Resnick, and Adar 2015"; "Okoro et al., 2009, 2011"): the extractor took it for a
 *  note's number, set a raised one in its place and kept only the references named so. Held, it is no number. */
function yearLinks(document: Document) {
  for (const a of document.querySelectorAll('a[href^="#"]')) {
    const year = a.textContent!.trim();
    if (/^(?:1[5-9]|20)\d\d$/.test(year) && document.getElementById(a.getAttribute("href")!.slice(1))?.textContent?.includes(year)) a.prepend(POINT);
  }
}

/** A Research Square preprint: most parts fold under a button that holds its heading, which went with the button; the site's
 *  own notes stand before the first part and after the last, and its figures are 150 pixels wide, the full one beside it in
 *  the address. A part's own headings are as deep as the part's. Returns whether it was one. */
function researchSquare(doc: Document): boolean {
  if (!doc.querySelector("._fulltext-content")) return false;
  const parts = new Set<Element>();
  for (const h of doc.querySelectorAll("button h2")) {
    const bar = h.closest("button")!.parentElement!;
    const part = bar.parentElement!;
    for (const own of [...part.querySelectorAll("._fulltext-content :is(h2, h3, h4)")]) {
      const under = doc.createElement(`h${Number(own.tagName[1]) + 1}`);
      under.append(...own.childNodes);
      own.replaceWith(under);
    }
    bar.replaceWith(h);
    parts.add(part);
  }
  for (const img of doc.querySelectorAll('button > img[src*="maxDims"]')) {
    const src = img.getAttribute("src")!;
    const full = (new URLSearchParams(src.split("?")[1]).get("url") ?? src).replace(/\?.*$/, "");
    const p = doc.createElement("p");
    p.append(Object.assign(doc.createElement("img"), { src: full, alt: img.getAttribute("alt") ?? "" }));
    img.parentElement!.replaceWith(p);
  }
  if (!parts.size) return false;
  const article = doc.createElement("article");
  // Some sections stay open between the folding ones. Take both in page order,
  // leaving the text and subheadings of a section already moved inside it.
  for (const e of doc.body.querySelectorAll("*")) {
    if (!(parts.has(e) || e.matches("._fulltext-content")) || article.contains(e)) continue;
    if (!parts.has(e) && e.previousElementSibling?.matches("h2,h3,h4")) article.append(e.previousElementSibling);
    article.append(e);
  }
  doc.body.replaceChildren(article);
  return true;
}

/** A link to a place on this page written with the page's own address (OpenStax's "Table 2.2"): it left for the browser.
 *  Answers each place's address, which a place that isn't in the article keeps. */
function ownLinks(document: Document, url: string): Map<string, string> {
  const own = new Map<string, string>();
  for (const a of document.querySelectorAll('a[href*="#"]')) {
    if (a.getAttribute("href")!.startsWith("#")) continue;
    const to = URL.parse(a.getAttribute("href")!, url)?.href ?? "";
    const [page, place] = to.split("#");
    if (place && page === url.split("#")[0]) own.set(place, to), a.setAttribute("href", `#${place}`);
  }
  return own;
}

/** A label only a screen reader says over a picture ("Image", Drupal's name for the field), or a paragraph it is read that the
 *  page shows again (Laws of UX's banner). Other words hidden so may be the only ones for what the page shows as a sign (a
 *  table's tick is "Yes"): they stay. */
function hiddenLabels(document: Document) {
  const text = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
  const hidden = [...document.querySelectorAll(".visually-hidden, .sr-only")];
  const shown = new Set(hidden.some((e) => text(e).length > 80) ? [...document.querySelectorAll("p, div")].filter((e) => !hidden.some((h) => h.contains(e) || e.contains(h))).map(text) : []);
  for (const e of hidden) if (/^(?:(?:image|photo|picture|figure|media|caption|body)s?|(?:image|photo|picture|figure|media|video) caption)[:,]?$/i.test(text(e)) || (text(e).length > 80 && shown.has(text(e)))) e.remove();
}

/** A "Further reading" list whose entries are headings that are links: the reader takes the link off a heading, so each is a line. */
function furtherReading(document: Document) {
  for (const h of document.querySelectorAll("h2, h3")) {
    if (!/^\s*further reading\s*$/i.test(h.textContent ?? "")) continue;
    for (const entry of h.parentElement!.querySelectorAll("h2, h3, h4")) {
      if (!(h.compareDocumentPosition(entry) & 4)) continue; // before it
      if (entry.tagName <= h.tagName) break; // the next part
      const a = entry.querySelector('a[href]:not([href^="#"])');
      if (a && a.textContent!.trim() === entry.textContent!.trim()) entry.replaceWith(Object.assign(document.createElement("p"), { innerHTML: a.outerHTML }));
    }
  }
}

/** A list whose items hold their own marks ("(1)", "●", a typewriter's "o"), its style showing no others: Markdown's own stood beside
 *  them ("1. (1)", "• ●"). */
function ownMarks(document: Document) {
  for (const list of document.querySelectorAll("ol, ul")) {
    const start = Number(list.getAttribute("start")) || 1;
    const marks = Array.from(list.children).map((li, i) => {
      let first: Node | null = li;
      while (first?.childNodes.length) first = Array.from(first.childNodes).find((n) => n.textContent?.trim()) ?? null;
      const mark = first?.nodeType === 3 && (list.tagName === "OL" ? new RegExp(`^\\s*(?:\\(${start + i}\\)|${start + i}[.)])(?:\\s+|$)`) : first.parentElement!.matches(".label") ? /^\s*(?:[●•○◦▪■‣]\s*|o$)/ : /^\s*[●•○◦▪■‣]\s*/).exec(first.textContent!)?.[0];
      return mark ? { first: first!, mark } : undefined;
    });
    // Marks that differ tell its items apart: a figure's key ("■ fed", "○ unfed").
    if (marks.every(Boolean) && (list.tagName === "OL" || new Set(marks.map((m) => m!.mark.trim())).size === 1)) for (const m of marks) m!.first.textContent = m!.first.textContent!.slice(m!.mark.length);
  }
}

/** A list in a data table's cell, which Markdown keeps on one line: its items with "; " between, not a run of dashes. */
function cellLists(document: Document) {
  // A heading in a head cell is the cell's words: its marks stood in the row.
  for (const h of document.querySelectorAll("th > :is(h1, h2, h3, h4, h5, h6)")) h.replaceWith(...h.childNodes);
  // Two paragraphs in one, or a break the page's template sets as an empty box, ran together.
  for (const part of document.querySelectorAll("td > p + p, td > div")) if (part.previousSibling?.textContent?.trim()) part.before(" ");
  for (const list of document.querySelectorAll("td > ul, td > div > ul")) {
    const items = Array.from(list.children);
    if (!list.closest("table")!.querySelector("th") || list.querySelector("ul, ol, p, pre, img, table") || items.some((li) => li.tagName !== "LI")) continue;
    const said = (n: Node | null) => !!n?.textContent?.trim();
    if (said(list.previousSibling)) list.before(" ");
    if (said(list.nextSibling)) list.after("; ");
    list.replaceWith(...items.flatMap((li, i) => [i ? document.createTextNode(/[.;,:]$/.test(items[i - 1]!.textContent!.trim()) ? " " : "; ") : "", ...li.childNodes]));
  }
}

/** A cross-reference to the same page (Sphinx's `<a class="reference internal" href="#…">`, "As discussed in A Word About
 *  Names and Objects"; an RFC's `xref`, "described in Section 9.3"; its headings, which are `selfRef` links): Defuddle
 *  takes an in-page link classed as a ref for a citation marker and drops it with its words. A real marker's text is a
 *  number or a mark, but in LaTeXML's papers, whose citations are apart ("by (4)"). The ¶ after each paragraph of an RFC is only its own address. */
function crossRefs(document: Document) {
  // A heading of two self links, its number and its name: the reader keeps the first and drops the name.
  for (const h of Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"))) {
    const own = Array.from(h.querySelectorAll('a[href^="#"]'));
    if (own.length > 1 && own.every((a) => /[\p{L}\p{N}]/u.test(a.textContent ?? "")) && /^(?:[A-Z]\.)?[\d.\s]+$|^Appendix/.test(own[0]!.textContent ?? "")) for (const a of own) a.replaceWith(...Array.from(a.childNodes));
    // One with words on both sides of it ("Evidence levels (Table 2)."): the reader takes it for the heading's own address.
    for (const a of own) if (/\p{L}/u.test(a.textContent ?? "") && a.previousSibling?.textContent?.trim() && a.nextSibling?.textContent?.trim()) a.replaceWith(...Array.from(a.childNodes));
  }
  for (const a of Array.from(document.querySelectorAll('a[href^="#"]'))) {
    // LaTeXML drops the space after an `\autoref`: "Table 1summarize".
    if (a.matches(".ltx_refmacro_autoref") && /^\p{L}{2}/u.test(a.nextSibling?.textContent ?? "")) a.after(" ");
    const text = (a.textContent ?? "").trim();
    if (text === "¶") a.remove();
    else if (/ref/i.test(a.className) && (a.matches('.ltx_ref:not([href*="bib"])') || !/^[\[(]?\s*(\d+|[*†‡§a-z])\s*[\])]?$/i.test(text))) a.className = a.className.split(/\s+/).filter((c) => !/ref/i.test(c)).join(" ");
  }
}

/** A function's name in a docs page's list of them (Sphinx's `<dt class="sig">`) as the bold code it is there: set as plain
 *  words it read like the explanation under it. */
function methodNames(document: Document) {
  for (const name of document.querySelectorAll("dt.sig > .sig-name")) {
    const owner = name.previousElementSibling?.matches(".sig-prename") ? name.previousElementSibling : undefined;
    const strong = document.createElement("strong");
    strong.append(Object.assign(document.createElement("code"), { textContent: `${owner?.textContent ?? ""}${name.textContent}` }));
    owner?.remove();
    // Its brackets as text of the line: one that touches the name stays so (`holdPoints`).
    for (const p of name.parentElement!.querySelectorAll(":scope > .sig-paren")) p.replaceWith(p.textContent!);
    name.replaceWith(strong);
  }
}

/** A page's own element inside a sentence (Distill's `<dt-cite>` and `<dt-fn>`, `<d-cite>`, `<d-footnote>`) read as
 *  inline: the extractor doesn't know the tag, takes it for a block, and splits the sentence into three paragraphs
 *  ("a popular story about momentum", "[1, 2, 3]", ": gradient descent is…"). Its formulas keep their own tags. */
function inlineCustom(document: Document) {
  for (const el of Array.from(document.querySelectorAll("p *, li *")).reverse()) {
    // MathJax's own elements (mjx-container, mjx-mi…) are what the extractor rebuilds a formula from (code review).
    if (!el.tagName.includes("-") || /-math$|^mjx-/i.test(el.tagName) || el.closest("svg, math")) continue;
    const span = document.createElement("span");
    while (el.firstChild) span.appendChild(el.firstChild);
    el.replaceWith(span);
  }
}

const SECTION_NUMBER = /^\s*\d+(?:\.\d+)*\.?\s+/;
/** A number in parts ("5.6.5. Comments") is a section's, whatever its words: a site numbers no box so. */
const IN_PARTS = /^\s*\d+(?:\.\d+)+\.?\s+[\p{Lu}\d]/u;

/** A section's heading in a `<header>` of its own (Brilliant's wiki: `<header class="section-header"><h2>…`): the
 *  extractor drops every header as the site's, with the heading. One that holds a section heading and nothing
 *  else is that heading. And a box in the running text classed as a modal (Brilliant's worked problems,
 *  `problem-modal-container`) is content: the extractor drops modals as pop-ups, which sit outside the text. */
function sectionHeaders(document: Document) {
  const text = (e: Element) => (e.textContent ?? "").replace(/\s+/g, "");
  for (const h of Array.from(document.querySelectorAll("header"))) {
    const heads = Array.from(h.querySelectorAll("h2, h3, h4, h5, h6"));
    if (!heads.length || h.querySelector("h1, nav") || heads.map(text).join("") !== text(h)) continue;
    h.replaceWith(...Array.from(h.childNodes));
  }
  const BOX = new Set(["more", "related", "comment", "comments", "share", "popular", "recommended", "promo", "newsletter", "subscribe", "sponsored", "trending"]);
  const LINKS = new Set([...BOX, "posts", "articles", "stories", "reading", "from", "you", "also", "like", "may", "our", "the", "this", "on", "in", "next", "read"]);
  // The words the extractor finds inside a class or id, as parts of words ("recommend" in "recommendation").
  const BOX_WORD = /more|related|comment|share|popular|recommend|promo|newsletter|subscribe|sponsor|trending/;
  const slug = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  // A section is named by its first child, a heading or a fold-out box's summary. The extractor reads a name with a
  // word of its link boxes in it ("Related", "Popular", "Recommended") as a box of links: it drops the section when
  // it holds under 200 words (F868, "1.1 Related Work"; "Popular myths about lighthouses"), and drops a block whose
  // id holds such a word (`id="related-work"`, ai-2027.com's `id="the-slowdown-ending-is-not-a-recommendation"`)
  // whatever it holds. A name that says what the section teaches, not only what a box of links says ("More
  // stories", "5 Related posts" keep theirs), over prose that isn't mostly links, is the text: it is marked as
  // content and loses an id made from its words. Markdown keeps no ids, so nothing else is lost.
  const nameOf = (el: Element) => {
    // An RFC's section stands alone in a box with its id (`<div id="header.fields"><section>`).
    const first = (el.children.length === 1 && el.firstElementChild!.matches("section") ? el.firstElementChild! : el).firstElementChild;
    return first?.matches("h2, h3, h4, h5, h6, summary") ? first.textContent ?? "" : undefined;
  };
  const teaches = (name: string) => slug(name.replace(SECTION_NUMBER, "")).split("-").some((w) => w && !LINKS.has(w));
  const prose = (el: Element) => {
    const text = (el.textContent ?? "").replace(/\s+/g, " ");
    const linked = Array.from(el.querySelectorAll("a")).reduce((n, a) => n + (a.textContent ?? "").length, 0);
    return Array.from(el.querySelectorAll("p")).some((p) => /[.?!]["”’)]?\s*$/.test((p.textContent ?? "").trim()) && (p.textContent ?? "").trim().split(/\s+/).length >= 8) && linked < 0.3 * text.length;
  };
  for (const el of Array.from(document.querySelectorAll("section, div, details"))) {
    const name = nameOf(el);
    if (name !== undefined && !el.closest("aside, nav") && (IN_PARTS.test(name) || (teaches(name) && prose(el)))) el.classList.add("section-content");
  }
  // The id can sit on the heading's wrapper or on the next block (Brilliant's `section-more-examples`).
  const named = Array.from(document.querySelectorAll("h2, h3, h4, h5, h6, summary"))
    .map((h) => slug((h.textContent ?? "").replace(SECTION_NUMBER, "")))
    .filter((t) => BOX_WORD.test(t) && teaches(t));
  for (const el of Array.from(document.querySelectorAll("[id]")))
    if (named.some((t) => el.id.toLowerCase().endsWith(t))) el.removeAttribute("id");
  for (const m of Array.from(document.querySelectorAll('[class*="modal" i]'))) {
    let prev = m.previousElementSibling;
    while (prev && !(prev.textContent ?? "").trim()) prev = prev.previousElementSibling;
    // A sign-up, log-in or cookie box is the site's pop-up wherever it sits (code review).
    if (prev?.tagName !== "P" || m.closest('[role="dialog"], [aria-modal="true"]') || /sign-?up|log-?in|newsletter|subscribe|cookie|popup|consent|paywall/i.test(m.className)) continue;
    m.className = m.className.split(/\s+/).filter((c) => !/modal/i.test(c)).join(" ");
  }
}

/** Merged cells spread out, so each row reads whole as a Markdown table: a cell spanning rows repeats
 *  its text in each, one spanning columns leaves the rest empty. Without it the rows below a merged
 *  cell shift left under the wrong headings. */
function flatTables(document: Document) {
  // A small table nested in a cell (a value and its unit) becomes that cell's text, innermost first:
  // Defuddle would otherwise keep the inner one and spill the outer table's rows as plain text. A
  // table that holds the page's text (an essay laid out in tables, like paulgraham.com) is content:
  // flattening it would run its paragraphs, links and images into one line.
  for (const inner of Array.from(document.querySelectorAll("table table")).reverse()) {
    if (inner.querySelector("p, br, div, img, ul, ol, pre, blockquote, h1, h2, h3, h4, h5, h6, a") || (inner.textContent ?? "").length > 300) continue;
    const span = document.createElement("span");
    span.textContent = Array.from(inner.querySelectorAll("th,td"))
      .map((c) => c.textContent?.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ");
    inner.replaceWith(span);
  }
  for (const table of Array.from(document.querySelectorAll("table"))) {
    const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    // A table of one column is a list of lines (the Feynman Lectures' summaries, F2197): the reader ran its cells
    // into one paragraph with no space between them.
    // One with a header, or one that lays out other tables (Hacker News), is kept.
    const listing = [table, ...table.querySelectorAll("td")].some((e) => /(?:^|\s)(?:highlight|code|blob-code|hljs|listing)(?:\s|$)/i.test(e.className));
    if (rows.length > 1 && !table.querySelector("th, table") && !table.closest("table table, td") && rows.every((tr) => tr.querySelectorAll(":scope > td").length <= 1)) {
      // Code set a line to a row.
      if (listing) {
        const pre = document.createElement("pre");
        pre.append(Object.assign(document.createElement("code"), { textContent: rows.map((tr) => (tr.textContent ?? "").replace(/^\n+|\s+$/g, "")).join("\n") }));
        table.replaceWith(pre);
        continue;
      }
      const lines = rows.map((tr) => {
        const cell = tr.querySelector("td");
        const line = document.createElement(cell?.querySelector("p, div, table, ul, ol, pre, blockquote, h1, h2, h3, h4, h5, h6") ? "div" : "p");
        line.append(...(cell?.childNodes ?? []));
        // Where a link to the row lands (a note kept in a table).
        const id = tr.id || cell?.id;
        if (id) line.id = id;
        return line;
      }).filter((p) => p.textContent?.trim() || p.querySelector("img, svg, iframe, video, audio, math"));
      const caption = document.createElement("p");
      caption.append(...(table.querySelector("caption")?.childNodes ?? []));
      table.replaceWith(...(caption.textContent?.trim() ? [caption] : []), ...lines);
      continue;
    }
    if (!rows.some((tr) => Array.from(tr.children).some((c) => c.hasAttribute("rowspan") || c.hasAttribute("colspan")))) continue;
    const below: { col: number; cell: Element; left: number }[] = [];
    for (const tr of rows) {
      const cells = Array.from(tr.children).filter((c) => /^t[hd]$/i.test(c.tagName));
      const out: Element[] = [];
      const fill = () => {
        for (let p = below.find((b) => b.col === out.length && b.left > 0); p; p = below.find((b) => b.col === out.length && b.left > 0)) {
          out.push(p.cell.cloneNode(true) as Element);
          p.left--;
        }
      };
      for (const c of cells) {
        fill();
        const rs = Math.min(Number(c.getAttribute("rowspan")) || 1, 50);
        const cs = Math.min(Number(c.getAttribute("colspan")) || 1, 50);
        c.removeAttribute("rowspan");
        c.removeAttribute("colspan");
        if (rs > 1) below.push({ col: out.length, cell: c, left: rs - 1 });
        out.push(c);
        for (let i = 1; i < cs; i++) out.push(document.createElement(c.tagName));
      }
      fill();
      tr.replaceChildren(...out);
    }
  }
}

/** Tables an extractor kept as raw HTML (rowspans, math in cells), which the reader never renders,
 *  as Markdown tables of their cells' text. */
function htmlTables(md: string): string {
  const convert = (t: string) => {
    const { document } = parseHTML(`<html><body>${t}</body></html>`);
    return td.turndown(document.body as unknown as HTMLElement).trim();
  };
  // A whole table, nested ones included: the first `</table>` after `<table>` may close an inner one.
  // A `<table>` in code (a tutorial on HTML) is text to show, not a table: fences and code spans are skipped.
  let out = "";
  let pos = 0;
  let depth = 0;
  let start = 0;
  for (const m of md.matchAll(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<\/?table\b[^>]*>/gi)) {
    if (m[0][0] !== "<") continue;
    if (m[0][1] !== "/") {
      if (depth++ === 0) start = m.index;
    } else if (depth > 0 && --depth === 0) {
      const end = m.index + m[0].length;
      out += md.slice(pos, start) + convert(md.slice(start, end));
      pos = end;
    }
  }
  return out + md.slice(pos);
}

/** Defuddle's extractors log fetch failures (Reddit's feed) as stack traces; the add says what failed. */
async function quiet<T>(f: () => Promise<T>): Promise<T> {
  const error = console.error;
  console.error = () => {};
  try {
    return await f();
  } finally {
    console.error = error;
  }
}

/** A title without its site or book. A page says which part is which in four ways: its own heading is the
 *  title's start, with the rest after a dash or in brackets ("Интервальные повторения — Википедия", "Memory
 *  (Stanford Encyclopedia of Philosophy)"); its top heading is the book and a heading under it the chapter
 *  (an mdBook's "What is Ownership? - The Rust Programming Language"); it names its site (og:site_name); or its
 *  address does (gutenberg.org's "| Project Gutenberg"). A dash none of them explains is the title's own.
 *  Defuddle drops a site name it can match to the link ("- Wikipedia"), which misses these. */
function siteless(title: string, page: { title?: string; h1: string[]; mast: string[]; book: string[]; h2: string[]; headlines: string[]; site?: string; url: string }): string {
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  // A docs heading ends with its link mark (Sphinx's "#", "¶"); one about C# ends with its own.
  const h1 = page.h1.map(flat).flatMap((h) => [h, h.replace(/\s*[¶#]$/, "")]).filter(Boolean);
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const host = (URL.parse(page.url)?.hostname ?? "").split(".").slice(0, -1).filter((l) => l.length >= 5 && l !== "www");
  // The address names the site when a part of the title is that name, a word or two around it at most ("Project
  // Gutenberg" at gutenberg.org): a part that only mentions it ("Create a Stripe customer") is the title's.
  const mast = page.mast.map(flat);
  // A heading that is also the headline in the page's data is the title, whatever `<title>` tells search engines.
  const headline = h1.find((h) => page.headlines.includes(h) && !mast.includes(h));
  if (headline) return headline;
  // A chapter of a book that gives every page the book's name (bookdown): the one heading that isn't a link to the book.
  const own = [...new Set(h1.filter((h) => !page.book.map(flat).includes(h) && !mast.includes(h) && !/\s[¶#]$/.test(h)))];
  if (own.length === 1 && page.book.some((h) => same(flat(h), flat(title)))) return own[0]!;
  // Every page of the site has the site's name and nothing else for a title: the heading its address names is the page's
  // ("III. Config" at 12factor.net/config).
  const slug = letters(URL.parse(page.url)?.pathname.replace(/\/index\.\w+$/, "").split("/").filter(Boolean).at(-1)?.replace(/\.\w{2,5}$/, "") ?? "");
  if (slug.length >= 4 && !own.length && mast.some((h) => same(h, flat(title)))) {
    const named = page.h2.map(flat).find((h) => letters(h.replace(/^[\divxlc]+[.):]\s*/i, "")) === slug);
    if (named) return named;
  }
  const isSite = (part: string) => {
    if (mast.some((h) => same(h, part))) return true;
    const name = letters(part);
    const named = (l: string) => name === l || ((name.startsWith(l) || name.endsWith(l)) && name.length <= l.length + 12) || (name.length >= 5 && (l.startsWith(name) || l.endsWith(name)));
    return !!name && ((!!page.site && letters(page.site) === name) || host.some(named));
  };
  let t = flat(title).replace(/\s*¶$/, "");
  // Defuddle keeps the longer side of a dash, so a short title before its site was saved as the site ("Free Will |
  // Internet Encyclopedia of Philosophy", "Fast · Patrick Collison"). The page's own heading or address says which it is.
  const full = flat(page.title ?? "");
  const head = full.endsWith(t) ? full.slice(0, -t.length).match(new RegExp(`^(.+)\\s${DASH}\\s$`))?.[1] : undefined;
  if (head && !isSite(head) && (h1.some((h) => same(h, head)) || isSite(t))) t = full;
  for (const h of h1) {
    if (mast.some((m) => same(m, h)) && !same(t, h)) continue;
    const rest = same(t.slice(0, h.length), h) ? t.slice(h.length) : "";
    // The heading is the whole title: a dash in it is the title's own ("PEP 8 – Style Guide for Python Code").
    if (!rest && same(t, h)) return t;
    // In brackets a site is a name of several words; a year or a kind ("(2019)", "(planet)") is the title's own.
    if (rest.length <= 60 && (new RegExp(`^\\s+${DASH}\\s+\\S`).test(rest) || /^ \((?:[^()\s]+\s+){2,}[^()\s]+\)$/.test(rest))) return t.slice(0, h.length);
    // A wiki titled "page in Site" over a heading "Site page" (nLab).
    const wiki = t.match(/^(.+) in (\S+)$/);
    if (wiki && same(h, `${wiki[2]} ${wiki[1]}`)) return wiki[1]!;
  }
  // "MDN | Closures | JavaScript" under the heading "Closures". In "Lecture 1 | Linear Algebra | Mathematics" that heading
  // is the course, and the lecture is a heading under it.
  const parts = t.split(/\s+\|\s+/);
  const heading = parts.slice(1, -1).find((p) => h1.some((h) => same(h, p)) && !isSite(p));
  if (heading) return page.h2.map(flat).some((h) => same(h, parts[0]!)) ? parts[0]! : heading;
  const cut = t.match(new RegExp(`^(.+)\\s+${DASH}\\s+(.+)$`));
  // A title that leaves out what the page is under ("Types", headed "Galaxy Types").
  const longer = page.h1.length === 1 && h1[0]?.toLowerCase().endsWith(` ${t.toLowerCase()}`) ? h1[0]!.slice(0, -t.length).trim() : "";
  if (!cut) return /^\p{L}[\p{L} ’'-]{1,30}$/u.test(longer) && !isSite(longer) ? h1[0]! : t;
  const [, first, last] = cut as unknown as [string, string, string];
  const headed = h1.some((h) => same(h, last)) || (!h1.length && page.h2.some((h) => same(flat(h), last)));
  if (headed && page.h2.map(flat).some((h) => same(h, first))) return first;
  if (isSite(last)) return first;
  // The site or book first, then what the page's heading says ("LearnOpenGL - Hello Triangle").
  return headed ? last : t;
}
/** What sites put between a page's title and their own name. */
const DASH = "(?:[-–—|·•»]|::|--)";

/** The paper's name in the tag journals and archives write for search engines. */
const citedTitle = (document: Document) => document.querySelector('meta[name="citation_title" i]')?.getAttribute("content")?.replace(/<\/?\w[^>]*>/g, "").replace(/\s+/g, " ").trim();

const citedAuthors = (document: Document) =>
  byline(Array.from(document.querySelectorAll('meta:is([name="citation_author" i], [property="citation_author"])'), (m) => authorList([m.getAttribute("content") ?? ""]) ?? "").filter(Boolean));

/** Who made the page by its data's `creator`, where it names no author (Brookings): never the site itself. */
const creators = (html: string, site?: string) =>
  cleanAuthor(authorList([...pageNodes(html)].filter((n) => /(?:Article|Posting)$/.test(String(n["@type"]))).flatMap((n) => [n.creator ?? []].flat())
    .map((c) => (typeof c === "string" ? c : c && (c as { "@type"?: string })["@type"] === "Person" ? String((c as { name?: string }).name ?? "") : "")).filter((c) => c && c !== site)));

/** What a page shows and says of itself that tells a title from its site: read before the reader changes the page. */
function names(document: Document, url: string) {
  // A blog's own name, set as the page's heading and leading home.
  const mast = [...document.querySelectorAll("h1")].filter((h) => [...h.querySelectorAll("a[href]"), h.closest("a[href]")].some((a) => a && URL.parse(a.getAttribute("href")!, url)?.pathname === "/")).map((h) => h.textContent ?? "");
  // A book's name over one of its chapters, leading to the book's first page.
  const at = URL.parse(url);
  const book = !at || /\/(?:index\.\w+)?$/.test(at.pathname) ? [] : [...document.querySelectorAll("h1")].filter((h) => [...h.querySelectorAll("a[href]")].some((a) => URL.parse(a.getAttribute("href")!, url)?.href === new URL("./", at).href)).map((h) => h.textContent ?? "");
  // Without what the page hides in a heading: a button's words in Google's docs ("Web Vitals Stay organized with collections…").
  const texts = (tag: string) => [...document.querySelectorAll(tag)].map((h) => {
    if (!h.querySelector("[hidden]")) return h.textContent ?? "";
    const shown = h.cloneNode(true) as Element;
    for (const e of shown.querySelectorAll("[hidden]")) e.remove();
    return shown.textContent ?? "";
  });
  const headlines: string[] = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      JSON.parse(s.textContent ?? "", (key, v) => (key === "headline" && typeof v === "string" && headlines.push(v.replace(/\s+/g, " ").trim()), v));
    } catch { /* not JSON after all */ }
  }
  return { title: document.querySelector("title")?.textContent ?? undefined, h1: texts("h1"), mast, book, h2: texts("h2, h3"), headlines, site: document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? undefined, url };
}

/** Some episode pages put the linked homepage masthead in the title. Use the nearest heading
 *  before the player when that is all the title says. */
export function episodeHeading(html: string, url: string, title: string): string {
  const { document } = parseHTML(html);
  const masthead = document.querySelector("h1");
  if (!masthead) return title;
  const name = masthead.textContent?.replace(/\s+/g, " ").trim();
  const home = masthead.querySelector("a[href]")?.getAttribute("href");
  if (!name || title.trim().replace(/\s*[-–—|·]$/, "") !== name || !home || URL.parse(home, url)?.href !== new URL("/", url).href) return title;
  const audio = document.querySelector("audio");
  if (!audio) return title;
  for (const el of [...document.querySelectorAll("h1, h2")].reverse()) {
    if (el === masthead) break;
    if (!(audio.compareDocumentPosition(el) & 2 /* DOCUMENT_POSITION_PRECEDING */)) continue;
    const heading = el.textContent?.replace(/\s+/g, " ").trim();
    if (heading) return heading;
  }
  return title;
}

/** A post the page keeps in a script template for its own script to draw (Google's blogs) is the article: as
 *  sent, only the comments under it were text, and they were saved in its place (F1362). Where an
 *  article's body is nothing but such a template, the template becomes the markup it holds, and the copy beside
 *  it for browsers without scripts goes, or the post would be said twice. A template beside real text (a share
 *  box's) is left alone. */
/** A heading whose section number sits in its own element tight against the words (`<span class="tag">1–1</span>Introduction`,
 *  spaced apart only by the site's CSS: the Feynman Lectures) gets the space the page shows. Only a number: any
 *  other tight element is part of the word. */
function headingNumbers(doc: Document): void {
  for (const h of Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"))) {
    const tag = h.firstElementChild;
    const next = tag?.nextSibling;
    if (!tag || !next || !/^\p{L}/u.test(next.textContent ?? "")) continue;
    const number = (tag.textContent ?? "").trim();
    if (/^\d+(?:[.–-]\d+)*\.?$/.test(number) && (h.textContent ?? "").trimStart().startsWith(number)) tag.after(" ");
  }
}

function templatePost(doc: Document): void {
  for (const t of doc.querySelectorAll('[itemprop="articleBody"] script[type="text/template"]')) {
    const body = t.closest('[itemprop="articleBody"]')!.cloneNode(true) as Element;
    for (const el of body.querySelectorAll("script, noscript, style")) el.remove();
    if ((body.textContent ?? "").trim().length > 200 || (t.textContent ?? "").trim().length < 200) continue;
    for (const twin of Array.from(t.parentElement?.children ?? [])) if (twin.tagName === "NOSCRIPT") twin.remove();
    t.outerHTML = t.textContent ?? "";
  }
}

// Defuddle → Markdown. Fallback: Readability text as paragraphs.
// linkedom instead of jsdom: jsdom 30's selector engine rejects Defuddle's long selectors.
/** A paper's authors from LaTeXML's markup (arXiv's HTML papers): each `.ltx_personname`'s own text,
 *  before its footnote marks and affiliations. One that leaves a blank line between names holds several. */
function paperAuthors(doc: Document): string | undefined {
  const names = [...doc.querySelectorAll(".ltx_authors .ltx_personname")]
    .flatMap((el) => {
      const starts: string[] = [];
      let breaks = 2;
      for (const n of el.childNodes) {
        if (n.nodeName === "BR") breaks++;
        else if (n.textContent?.trim()) {
          if (n.nodeType === 3 && breaks > 1) starts.push(n.textContent);
          if (starts.length) breaks = 0;
        }
      }
      return starts;
    })
    .map((n) => n.replace(/[\s∗*†‡]+$/u, "").replace(/\s+/g, " ").trim())
    .filter((n) => /\p{L}/u.test(n));
  return byline(names);
}

/** The authors and date of a page built on Distill's template (FineWeb's and other articles in Hugging Face Spaces):
 *  its script writes them on the page from a JSON block, so the HTML shows neither. */
function distillFront(doc: Document): { author?: string; published?: string } {
  try {
    const front = JSON.parse(doc.querySelector("d-front-matter script, #distill-front-matter")?.textContent ?? "{}") as { published?: unknown; authors?: { author?: unknown }[] };
    const names = (Array.isArray(front.authors) ? front.authors : []).map((a) => a?.author).filter((n): n is string => typeof n === "string" && !!n.trim());
    return { author: cleanAuthor(byline(names.map((n) => n.trim()))), published: typeof front.published === "string" ? dateIn(front.published) : undefined };
  } catch {
    return {};
  }
}

/** A Jupyter Book's page (MyST). A table its code printed stands in it as "Loading..." until a script fills it in from the
 *  data sent beside the page, and the extractor took the first one for the end of the chapter. Returns its authors. */
function mystPage(doc: Document): string | undefined {
  if (!doc.querySelector('meta[name="generator"][content="mystmd"]')) return undefined;
  // The chapter's number in its title ("13.2 The Bootstrap").
  for (const n of doc.querySelectorAll(".myst-fm-block-enumerator")) n.remove();
  type Html = { content?: string; path?: string };
  const printed = new Map<string, Html[]>();
  let authors: string[] = [];
  const look = (v: any): void => {
    if (!v || typeof v !== "object") return;
    if (v.type === "outputs") printed.set(v.id, (v.children ?? []).flatMap((o: any) => o?.jupyter_data?.data?.["text/html"] ?? []));
    if (v.mdast && Array.isArray(v.frontmatter?.authors)) authors = v.frontmatter.authors.map((a: any) => a?.name).filter((n: unknown) => typeof n === "string");
    for (const x of Object.values(v)) look(x);
  };
  for (const { textContent } of doc.querySelectorAll("script")) {
    try {
      const plain = textContent?.match(/^window\.__remixContext = (\{.*\});/s)?.[1];
      if (plain) look(JSON.parse(plain));
      // React Router's way since: each value once in a list, an object's keys and values as places in it.
      const sent = textContent?.match(/\.streamController\.enqueue\((".*")\);?\s*$/s)?.[1];
      const list: any[] = sent ? JSON.parse(JSON.parse(sent).split("\n")[0]) : [];
      const at = (i: number): any => {
        const v = list[i];
        if (Array.isArray(v)) return typeof v[0] === "string" ? undefined : v.map(at);
        return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [list[+k.slice(1)], at(x as number)])) : v;
      };
      if (list.length) look(at(0));
    } catch { /* another script's data */ }
  }
  for (const box of doc.querySelectorAll('[data-name="outputs-container"]')) {
    const html = printed.get(box.getAttribute("data-mdast-node-id") ?? "") ?? [];
    const waits = Array.from(box.querySelectorAll("div")).filter((d) => !d.children.length && d.textContent!.trim() === "Loading...");
    waits.forEach((wait, i) => {
      const { content, path } = (waits.length === html.length && html[i]) || {};
      if (content) wait.innerHTML = content;
      else if (path) wait.replaceChildren(Object.assign(doc.createElement("a"), { href: path, textContent: "This output is on the page." }));
    });
  }
  return cleanAuthor(byline(authors));
}

/** A LaTeXML paper's citation that says something ("Huang et al. (2022b)", "Thorne and Vlachos [57]") keeps its words,
 *  each reference's raised number after them: the extractor puts the number in place of the whole citation, and
 *  "barring ¹⁴ who perform…" names no one (2027 rehearsal). A citation that is only numbers is left to it. */
function namedCitations(document: Document) {
  // The extractor makes a note of an entry named `bib.bib7`; biblatex's are `bib.bibx7`, and every citation of one read "1".
  const entries = Array.from(document.querySelectorAll("li.ltx_bibitem[id]"));
  if (entries.some((e) => !/^bib\.bib\d+$/.test(e.id))) {
    const names = new Map(entries.map((e, i) => [e.id, `bib.bib${i + 1}`]));
    for (const e of entries) e.id = names.get(e.id)!;
    for (const a of document.querySelectorAll('a[href*="#bib"]')) {
      const name = names.get(a.getAttribute("href")!.replace(/^[^#]*#/, ""));
      if (name) a.setAttribute("href", `#${name}`);
    }
  }
  const ids = new Set(entries.map((e) => e.id));
  for (const cite of document.querySelectorAll("cite.ltx_cite")) {
    if (!/\p{L}[\p{Ll}\p{Lo}]|\b\d{4}/u.test(cite.textContent ?? "")) continue;
    for (const a of cite.querySelectorAll('a[href*="#bib"]')) {
      const href = a.getAttribute("href")!;
      if (!ids.has(href.slice(href.indexOf("#") + 1))) continue;
      const mark = Object.assign(document.createElement("cite"), { className: "ltx_cite", innerHTML: "<a>1</a>" });
      mark.firstElementChild!.setAttribute("href", href);
      // Its own number goes, printed alone or after the names.
      a.innerHTML = a.innerHTML.replace(/(?:\s*\[\d+\]|^\s*\d{1,3})\s*$/, "");
      a.replaceWith(...a.childNodes, mark);
    }
    cite.replaceWith(...cite.childNodes);
  }
}

/** The heading each link to a place on the page itself lands on, by the link's `#id`: doc.md has no anchors, so
 *  "Section 4.4" in a paper from arXiv answered that the part wasn't saved. One to a place in the text under a heading (a
 *  figure's caption, a reference) goes to the line there, marked at its end until the text is whole (`lineLinks`); `heads`
 *  has the heading for each mark, should its line go. */
function linkedPlaces(doc: Document): { places: Map<string, string>; heads: string[] } {
  const places = new Map<string, string>();
  const heads: string[] = [];
  const links = Array.from(doc.querySelectorAll('a[href^="#"]'));
  if (!links.length) return { places, heads };
  const place = headingPlaces(doc);
  // An id wins over an `<a name>`.
  const ids = new Map(["name", "id"].flatMap((by) => Array.from(doc.querySelectorAll(by === "id" ? "[id]" : "a[name]"), (e): [string, Element] => [e.getAttribute(by)!, e])));
  const marks = new Map<Element, string>();
  for (const a of links) {
    const id = a.getAttribute("href")!.slice(1);
    let target = ids.get(id);
    try {
      target ??= ids.get(decodeURIComponent(id));
    } catch { /* not an encoded id */ }
    const to = target && place(target.querySelector(":scope > figcaption") ?? target);
    if (!to) continue;
    if (to.line && !marks.has(to.line)) marks.set(to.line, lineMark(heads.push(to.slug) - 1));
    places.set(id, to.line ? marks.get(to.line)! : to.slug);
  }
  for (const [line, mark] of marks) line.append(mark);
  return { places, heads };
}

/** "References" over nothing, its entries having become the notes at the end (an arXiv paper with an appendix after
 *  them), moved to stand over those notes. */
function notesHead(md: string): string {
  const head = md.match(/^(#{1,6}) (?:\d+\.? )?(?:References|Bibliography|Works Cited|Endnotes)\n+(?=(#{1,6}) )/im);
  const notes = md.search(/^\[\^[^\]\s]+\]: /m);
  if (!head || head[2]!.length > head[1]!.length || notes < head.index!) return md;
  return `${md.slice(0, head.index)}${md.slice(head.index! + head[0].length, notes)}${head[0].trimEnd()}\n\n${md.slice(notes)}`;
}

/** An equation's number as the page sets it beside it, "(4)" or "[4]", for the end of its TeX. */
const texTag = (number: string | null | undefined): string => {
  const said = number?.trim().replace(/[\\{}$%&#_^~]/g, "");
  return said ? ` \\tag${/^\(.*\)$/.test(said) ? `{${said.slice(1, -1)}}` : `*{${said}}`}` : "";
};

/** A LaTeXML paper's (arXiv's) equations: a table with a formula cut into cells where its lines line up, which the
 *  extractor wrote as a formula per cell. A group is one formula, its lines lined up. One with a word in angle brackets
 *  (`\texttt{<API>}`), alone or in a line, the extractor takes for HTML and writes as code: held here too (`holdMath`). */
function paperMath(doc: Document) {
  // On one line, without the `%` that ends a line of TeX: a row's cells and a sentence go on after it.
  const texOf = (math: Element) => {
    const said = math.querySelector('annotation[encoding="application/x-tex"]');
    const tex = said?.textContent ?? (math.closest(".ltx_Math, .ltx_eqn_table") && math.getAttribute("alttext")) ?? "";
    // The author's own macros ("\Nor") are in the TeX as typed, and only the page's MathML has what they stand for.
    const shown = unknownTex(tex) ? (math.cloneNode(true) as Element) : undefined;
    shown?.querySelector("annotation")?.remove();
    return ((shown && mathmlToTex(shown)) || tex).replace(/(?<!\\)%[^\S\n]*\n\s*/g, "").replace(/\s+/g, " ").trim().replace(/^\\displaystyle(?![A-Za-z])\s*/, "");
  };
  // A display formula is on lines of its own (`putMath`).
  const held = (tex: string, display: boolean) => {
    const span = mathSpan(doc, tex, false);
    if (display) span.setAttribute("data-latex", `\n${tex}\n`);
    return span;
  };
  const paragraphOf = (...inside: Node[]) => {
    const p = doc.createElement("p");
    p.append(...inside);
    return p;
  };
  for (const table of Array.from(doc.querySelectorAll("table.ltx_eqn_table"))) {
    const out: Element[] = [];
    let lines: string[][] = [];
    // Each line's number, by which the text names it ("by (4)").
    let numbers: string[] = [];
    const flush = () => {
      const said = numbers.filter(Boolean);
      if (lines.length === 1) out.push(paragraphOf(held(lines[0]!.join(" ").trim() + numbers[0], true)));
      else if (lines.length) {
        // One number is the whole group's. Only `align*` and `gather*` take one for each line.
        const each = new Set(said).size > 1;
        const env = lines.some((l) => l.length > 1) ? (each ? "align*" : "aligned") : each ? "gather*" : "gathered";
        out.push(paragraphOf(held(`\\begin{${env}}\n${lines.map((l, i) => l.join(" & ") + (each ? numbers[i] : "")).join(" \\\\\n")}\n\\end{${env}}${each ? "" : (said[0] ?? "")}`, true)));
      }
      lines = [];
      numbers = [];
    };
    for (const row of Array.from(table.querySelectorAll("tr"))) {
      // An empty cell of the formula's own holds its line under the others (`& = b`); the rest only centre and number it.
      const cells = Array.from(row.children).filter((c) => !c.matches(".ltx_eqn_eqno, .ltx_eqn_center_padleft, .ltx_eqn_center_padright"));
      if (!cells.some((c) => c.textContent?.trim())) continue;
      // Words between two lines ("and") are a line of text.
      if (!cells.some((c) => c.querySelector("math"))) {
        flush();
        out.push(paragraphOf(...cells.flatMap((c) => Array.from(c.childNodes))));
        continue;
      }
      // Words beside a formula in its cell are part of the line.
      const said = (n: Node): string => {
        if (n.nodeName.toLowerCase() === "math") return texOf(n as Element);
        if (n.nodeType === 3) return n.textContent!.trim() && `\\text{${n.textContent!.replace(/\s+/g, " ").replace(/[%$&#_{}]/g, "\\$&")}}`;
        return Array.from(n.childNodes).map(said).filter(Boolean).join(" ");
      };
      const [first, ...rest] = cells.map(said);
      // An eqnarray's sign has a column of its own.
      numbers.push(texTag(row.querySelector(".ltx_tag_equation")?.textContent));
      lines.push(table.classList.contains("ltx_eqn_eqnarray") && rest.length > 1 ? [first!, rest.join(" ")] : [first!, ...rest]);
    }
    flush();
    if (out.length) table.replaceWith(...out);
  }
  for (const math of Array.from(doc.querySelectorAll("math"))) {
    // A chart's own stays as it is drawn (`drawings`).
    if (math.closest("svg")) continue;
    const tex = texOf(math);
    const cell = !!math.closest("td, th");
    // In a table left as HTML and in a long caption its letters were read, then its TeX ("λ o u t \\lambda_{out}"); a `$` or a
    // `<` in it ended it early.
    if (tex && (cell || math.matches(".ltx_Math, .ltx_math_unparsed") || /<[!?/a-z]|\$/i.test(tex))) math.replaceWith(held(tex, math.getAttribute("display") === "block" && !cell));
  }
}

/** A LaTeXML paper's `<title>` ran the title's two lines together ("Massive MultitaskLanguage"), and named a paper with no
 *  title of its own markup by its first section ("1Introduction"). A title its author set another way is only here.
 *  A date set as the day it was typeset is the day arXiv last made the page. arXiv's listing fills what this leaves blank. */
function paperFront(doc: Document) {
  if (!doc.querySelector("article.ltx_document")) return;
  const title = doc.querySelector("title");
  const letters = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, "");
  if (title && !doc.querySelector(".ltx_title_document") && letters(title) === letters(doc.querySelector(".ltx_title"))) title.textContent = "";
  for (const br of doc.querySelectorAll(".ltx_title_document br")) {
    const next = br.nextSibling?.textContent?.trim();
    if (title && next) title.textContent = title.textContent!.replace(next, () => ` ${next}`);
  }
  for (const d of doc.querySelectorAll(".ltx_dates")) if (/^\s*(?:Date:\s*)?[A-Z][a-z]+ \d{1,2}, \d{4}\.?\s*$|^\s*©[\s,\d]*$/.test(d.textContent ?? "")) d.remove();
  // What the ACM's template asks of a paper (its rights, price and subject codes), which LaTeXML writes out as text.
  for (const e of doc.querySelectorAll(".ltx_para > .ltx_ERROR:first-child")) if (/^(?:\\(?:setcopyright|copyrightyear|isbn|doi|acm[A-Z]\w*|ccsdesc|printccsdesc)|\{CCSXML\})$/.test(e.textContent!.trim())) e.parentElement!.remove();
}

/** Phonetic letters a LaTeXML paper typed in TIPA, which it can't read: the command stands beside its keys ("/\textipa D/"
 *  is /ð/), and without it a plain letter says another sound. */
const TIPA = new Map([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@:;\"g"].map((key, i) => [key, [..."ɑβɕðɛɸɣɦɪʝʁʎɱŋɔʔʕɾʃθʊʋɯχʏʒʉɨʌɜɥɐɒɤɵɘəːˑˈɡ"][i]!]));
const TIPA_NAMES: Record<string, string> = { esh: "ʃ", ezh: "ʒ", schwa: "ə", theta: "θ", beta: "β", gamma: "ɣ", glotstop: "ʔ", teshlig: "t͡ʃ", dyoghlig: "d͡ʒ", tslig: "t͡s", dzlig: "d͡z", lengthmark: "ː", halflength: "ˑ", primstress: "ˈ", secstress: "ˌ" };
function paperPhonetics(doc: Document) {
  const named = (command: string) => TIPA_NAMES[command.replace(/^\\text/, "")];
  for (const e of Array.from(doc.querySelectorAll(".ltx_ERROR"))) {
    const command = e.textContent!.trim();
    if (command !== "\\textipa") {
      // One it has no letter for says so by its name, as arXiv's page does.
      if (/^\\text[a-z]+$/.test(command)) e.replaceWith(named(command) ?? command);
      continue;
    }
    let keys: Node | null = e.nextSibling;
    while (keys?.firstChild) keys = keys.firstChild;
    // Its braces are gone: the keys run to the end of the word, or of the brackets they open.
    if (keys?.nodeType === 3) keys.textContent = keys.textContent!.replace(/^(?:\[[^\]]*\]|\/[^/]*\/|[^\s/\],)]+)/, (all) => all.replace(/\\\u0361?(text(?:teshlig|dyoghlig|tslig|dzlig))|""|./gu, (key, lig: string | undefined) => (lig ? named(`\\${lig}`)! : key === '""' ? "ˌ" : (TIPA.get(key) ?? key))));
    e.remove();
  }
}

/** A LaTeXML paper's table inside a line of text (one scaled to fit) is spans, which read as one long paragraph. */
function spanTables(doc: Document) {
  for (const t of Array.from(doc.querySelectorAll("span.ltx_tabular"))) {
    // A cell's own lines are its text.
    if (t.closest("td, th, .ltx_td, .ltx_th") || !t.querySelector(".ltx_tr > .ltx_td + .ltx_td, .ltx_tr > .ltx_th + .ltx_td")) continue;
    const as = (span: Element, tag: string) => {
      const el = doc.createElement(tag);
      for (const [, over, n] of span.className.matchAll(/ltx_(colspan|rowspan)_(\d+)/g)) el.setAttribute(over!, n!);
      el.append(...span.childNodes);
      span.replaceWith(el);
    };
    for (const tag of ["thead", "tbody", "tr", "th", "td"]) for (const span of Array.from(t.querySelectorAll(`.ltx_${tag}`))) if (span.closest(".ltx_tabular") === t) as(span, tag);
    as(t, "table");
  }
}

/** A LaTeXML paper's framed text (a prompt, a finding, a sample answer) is drawn as a picture whose frame is filled shapes
 *  and whose words are HTML laid over them. Saved as a drawing, its words could not be read, found or highlighted: it is
 *  a quote. A diagram has lines of its own and stays a picture. */
function paperBoxes(doc: Document) {
  for (const svg of Array.from(doc.querySelectorAll("svg.ltx_picture")).reverse()) {
    if (!svg.querySelector("foreignObject .ltx_minipage")) continue;
    if (Array.from(svg.querySelectorAll("path, line, polyline, polygon, rect, circle, ellipse, text")).some((s) => !/stroke\s*:\s*none/.test(s.getAttribute("style") ?? ""))) continue;
    // A box in a box is part of its quote, and a table's cell holds no quote.
    const quote = doc.createElement(svg.parentElement?.closest("svg.ltx_picture, td, th") ? "div" : "blockquote");
    for (const part of svg.querySelectorAll(".ltx_foreignobject_content")) quote.append(...part.childNodes);
    for (const span of Array.from(quote.querySelectorAll("span.ltx_p, span.ltx_minipage, span.ltx_inline-block"))) {
      const block = doc.createElement(span.matches(".ltx_p") ? "p" : "div");
      block.append(...span.childNodes);
      span.replaceWith(block);
    }
    svg.replaceWith(quote);
  }
}

/** A LaTeXML paper's listings, which came in as loose paragraphs under a "⬇" (the page's button to download them). Code is
 *  a block of code. An example dialogue or prompt, whose lines run past the column where code scrolls, and an algorithm,
 *  whose lines hold formulas, are a quote, line by line. */
function paperListings(doc: Document) {
  for (const box of Array.from(doc.querySelectorAll(".ltx_listing"))) {
    const file = box.querySelector(".ltx_listing_data a")?.getAttribute("href")?.match(/^data:text\/plain;base64,(.+)$/)?.[1];
    for (const b of box.querySelectorAll(".ltx_listing_data")) b.remove();
    const lines = Array.from(box.querySelectorAll(".ltx_listingline"));
    if (!lines.length) continue;
    // A cell of a table is one line.
    if (box.closest("td, th")) {
      for (const l of lines) l.append(" ");
      continue;
    }
    if (box.matches(".ltx_lstlisting") && !box.querySelector("math, img")) {
      for (const n of box.querySelectorAll(".ltx_tag_listingline")) n.remove();
      let text = lines.map((l) => l.textContent!.replace(/\n/g, "").replace(/␣/g, " ").trimEnd()).join("\n");
      // The button's file has the listing as it was typed, its quotes straight; one with TeX set in it is not what the page shows.
      const typed = file && new TextDecoder().decode(Uint8Array.from(atob(file), (c) => c.charCodeAt(0)));
      const words = (t: string) => t.replace(/[^\p{L}\p{N}]/gu, "");
      if (typed && words(typed) === words(text)) text = typed;
      const lang = box.getAttribute("class")!.match(/ltx_lst_language_(\S+)/)?.[1]?.toLowerCase().replace("c++", "cpp");
      if (!text.split("\n").some((l) => l.length > (lang ? 160 : 90))) {
        const pre = doc.createElement("pre");
        const code = Object.assign(doc.createElement("code"), { textContent: text });
        if (lang) code.className = `language-${lang}`;
        pre.append(code);
        box.replaceWith(pre);
        continue;
      }
    }
    const quote = doc.createElement(box.closest("blockquote") ? "div" : "blockquote");
    let p: Element | undefined;
    for (const l of lines) {
      if (!l.textContent!.trim()) p = undefined;
      else {
        if (p) p.append(doc.createElement("br"));
        else quote.append((p = doc.createElement("p")));
        p.append(...l.childNodes);
      }
    }
    box.replaceWith(quote);
  }
}

/** Words that stand loose between a box's blocks, each run as a paragraph of its own. */
function looseWords(el: Element) {
  const BLOCKS = `summary, details, pre, table, ${LINKED}`;
  let p: Element | undefined;
  for (const n of Array.from(el.childNodes)) {
    const block = n.nodeType === 1 && ((n as Element).matches(BLOCKS) || (n as Element).querySelector(BLOCKS));
    if (block) p = undefined;
    else if (p || n.textContent?.trim() || n.nodeType === 1) (p ??= el.insertBefore(el.ownerDocument.createElement("p"), n)).append(n);
  }
}

/** A list as old pages write one: its items inside links that name them, or with paragraph marks between, ran on in one line and
 *  counted 1, 3; and a "list" with no item is only an indent. */
function looseLists(doc: Document) {
  for (const list of Array.from(doc.querySelectorAll("ol, ul"))) {
    for (let odd; (odd = Array.from(list.children).find((c) => c.tagName !== "LI" && c.querySelector("li")?.closest("ol, ul") === list)); ) {
      odd.querySelector("li")!.id ||= odd.id || odd.getAttribute("name") || "";
      // Links around the items, not names for them: each inside its own.
      if (odd.matches("a[href]")) for (const li of odd.querySelectorAll("li")) if (!li.querySelector("a, ul, ol")) {
        const a = odd.cloneNode() as Element;
        a.append(...li.childNodes);
        li.append(a);
      }
      odd.replaceWith(...odd.childNodes);
    }
    for (const c of Array.from(list.children)) if (c.tagName === "P" && !c.textContent?.trim() && !c.children.length) c.remove();
    if (list.querySelector("li") || !list.textContent?.trim()) continue;
    looseWords(list);
    list.replaceWith(...list.childNodes);
  }
}

/** A page laid out in one table (NIST's statistics handbook), its headings a column of words beside the text: each row's
 *  words as they stand, those beside the text a heading over it. */
function pageTable(doc: Document) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (!table.querySelector("h1, h2")) continue;
    const rows = Array.from(table.querySelectorAll("tr")).filter((r) => r.closest("table") === table).map((tr) => Array.from(tr.children).filter((c) => c.textContent?.trim() || c.querySelector("img")));
    const beside = (cells: Element[]) => cells.length === 2 && cells[0]!.textContent!.trim().length < 90 && !cells[0]!.querySelector(`a[href], img, ${LINKED}`) && /^(?:I|B|EM|STRONG)$/.test(cells[0]!.firstElementChild?.tagName ?? "");
    // Beside whole paragraphs, not a table of names and values.
    if (rows.filter((r) => beside(r) && r[1]!.textContent!.trim().length > 200).length < 2) continue;
    const main = doc.createElement("article");
    const heading = (tag: string, words: string) => Object.assign(doc.createElement(tag), { textContent: words.replace(/\s+/g, " ").trim() });
    let own: Element | undefined;
    for (const cells of rows) {
      // Rows of three columns or more are a table on the page, one cell of a row left blank or not.
      if (cells.length < 3 && !(cells[1] && cells[0]!.parentElement!.children.length > 2 && cells[1].textContent!.trim().length < 200)) own = undefined;
      else if (!own) main.append((own = doc.createElement("table")));
      if (own) own.append(cells[0]!.parentElement!);
      else for (const [i, cell] of cells.entries()) {
        if (!i && beside(cells)) {
          main.append(heading("h3", cell.textContent!));
          continue;
        }
        // The page's own heading, its number in a cell beside it.
        for (const t of cell.querySelectorAll("table")) if (Array.from(t.querySelectorAll("td")).every((c) => c.querySelector("h1, h2"))) t.replaceWith(heading("h2", t.textContent!));
        looseWords(cell);
        main.append(...cell.childNodes);
      }
    }
    table.replaceWith(main);
  }
}

/** A fold-out box's words shown as they are on the page once open: blocks of their own, or a formula that ends one ran
 *  into the next one's first words and turned every formula after it inside out. Its "Show Solution" was a button. */
function foldOuts(doc: Document) {
  const SHOW = /^(?:show|hide|view|reveal)(?:\s+me)?(?:\s+the)?\s+((?:all\s+)?(?:solutions?|answers?|hints?|discussion))$/i;
  for (const b of Array.from(doc.querySelectorAll("summary, summary *, button, [role=button]"))) {
    const label = SHOW.exec((b.textContent ?? "").replace(/\s+/g, " ").trim())?.[1];
    if (!label) continue;
    // All its box says over itself: what it holds.
    if (b.tagName === "SUMMARY") b.textContent = label[0]!.toUpperCase() + label.slice(1);
    else {
      const row = b.parentElement;
      // What it opens says what it is ("Solution"), or the button's words do: the answer ran on as the question's next step.
      const id = b.getAttribute("aria-controls");
      const opens = id && doc.getElementById(id);
      if (opens && opens.textContent!.trim() && !opens.textContent!.trim().toLowerCase().startsWith(label.toLowerCase())) opens.prepend(Object.assign(doc.createElement("p"), { textContent: label[0]!.toUpperCase() + label.slice(1) }));
      b.remove();
      // The mark between two buttons.
      if (row && !/[\p{L}\p{N}]/u.test(row.textContent ?? "") && !row.querySelector("img, svg, iframe")) row.textContent = "";
    }
  }
  // A box named as a heading is, with a link to itself (scikit-learn's): its name in bold, without the link's "#".
  for (const a of doc.querySelectorAll("summary a.headerlink")) {
    const name = a.parentElement!;
    a.remove();
    name.replaceWith(Object.assign(doc.createElement("strong"), { innerHTML: name.innerHTML }));
  }
  // Sphinx's boxes name their paragraphs "sd-card-text", which the extractor takes for another page's card.
  for (const p of doc.querySelectorAll("p.sd-card-text")) p.removeAttribute("class");
  // Paragraphs in place of the box: the extractor takes a short block ("Can I share one? Yes.") for the site's own.
  for (const el of Array.from(doc.querySelectorAll("summary, details"))) {
    looseWords(el);
    // Where a link to the box lands.
    if (el.id && el.firstElementChild) el.firstElementChild.id ||= el.id;
    el.replaceWith(...el.childNodes);
  }
}

/** A Quarto page's boxes, in the markup the extractor reads as a note. Their kind is words for a screen reader alone, where a title follows it. */
function quartoBoxes(doc: Document) {
  for (const title of doc.querySelectorAll(".callout > .callout-header > .callout-title-container")) {
    const kind = title.querySelector(".screen-reader-only");
    if (kind && title.textContent!.trim() !== kind.textContent!.trim()) kind.remove();
    const box = title.closest(".callout")!;
    box.querySelector(".callout-body")?.setAttribute("class", "admonition-content");
    box.className = "admonition";
    title.className = "admonition-title";
    title.parentElement!.replaceWith(title);
  }
}

/** A figure's picture that is a link (to its larger file; on Wikipedia, to the page about the file) is a picture in
 *  the text: a click opens it large (D143) and a box drawn on it makes an exercise, where the link would have left
 *  for the browser. The extractor took the link off itself until 0.19.13. A linked picture in a line of text is a
 *  link he follows and stays one. */
function figureLinks(doc: Document) {
  // NCBI Bookshelf shows a small copy, and names the large one beside it.
  for (const img of doc.querySelectorAll("img[src-large]")) img.setAttribute("src", img.getAttribute("src-large")!);
  for (const a of doc.querySelectorAll("figure a[href], a.mw-file-description, a.figpopup")) {
    if (a.querySelector("img") && !a.textContent?.trim() && !a.closest("figcaption")) a.replaceWith(...a.childNodes);
  }
}

/** Hidden by its own markup (a chart's dark or phone twin). */
const hiddenBox = (e: Element) => e.hasAttribute("hidden") || /display\s*:\s*none/i.test(e.getAttribute("style") ?? "") || /(?:^|\s)(?:hidden|invisible)(?:\s|$)/.test(e.getAttribute("class") ?? "");

/** What a figure says beside its picture and caption (a chart's own title, the table or list under it): the extractor keeps
 *  only the picture and the caption, so such a figure is a plain box of its parts (ProPublica's comparisons). */
function figureWords(doc: Document) {
  const box = maker(doc);
  const letters = (e: Element) => e.textContent!.trim().length;
  const linked = (e: Element) => Array.from(e.querySelectorAll("a[href]")).reduce((n, a) => n + letters(a), 0) * 2 > letters(e);
  for (const figure of doc.querySelectorAll("figure:not([class*='ltx_']):not(:has(figure))")) {
    if (hiddenBox(figure)) continue;
    // The extractor takes a caption's inner box for one of the page's own, and may leave it out as links to share (BBC).
    for (const d of figure.querySelectorAll("figcaption div")) {
      if (hiddenBox(d) || /share|social|sr-only|visually-hidden|screen-reader/i.test(d.getAttribute("class") ?? "")) continue;
      if (d.querySelector("p, div, ul, ol")) d.replaceWith(...d.childNodes);
      else d.replaceWith(Object.assign(box("p"), { innerHTML: d.innerHTML }));
    }
    // An opening picture boxed with its credit's link was a badge to it, and went. One the page hides (its dark twin) stays hidden.
    for (const d of figure.querySelectorAll("div:has(img):has(a[href])")) {
      if (!hiddenBox(d)) d.replaceWith(...d.childNodes);
    }
    const not = [...figure.querySelectorAll("figcaption, [class*='caption' i], [class*='credit' i], noscript, table:has(img), button, .sr-only, .visually-hidden, .screen-reader-text")];
    const own = (e: Element) => letters(e) > 0 && !e.querySelector("img, picture") && !linked(e) && !not.some((x) => x.contains(e) || (e.contains(x) && letters(x) === letters(e)));
    if (!figure.querySelector("img, picture") || !Array.from(figure.querySelectorAll("h2, h3, h4, h5, h6, p, ul, ol, dl, table, pre, blockquote")).some(own)) continue;
    const parts = box("div");
    if (figure.id) parts.id = figure.id;
    parts.append(...figure.childNodes);
    // Its links to share it, its buttons and what only a screen reader is told; a word that is all a table's cell has stays.
    for (const e of parts.querySelectorAll("button, [class*='share' i], [class*='social' i], .sr-only, .visually-hidden, .screen-reader-text")) {
      if (!e.closest("td, th") && !e.querySelector("img, picture, table") && (/\b(?:sr-only|visually-hidden|screen-reader-text)\b/.test(e.getAttribute("class") ?? "") || e.tagName === "BUTTON" || linked(e))) e.remove();
    }
    // A picture only a page without scripts shows, when it is the one there is.
    if (!parts.querySelector("img:not(noscript img)")) for (const n of parts.querySelectorAll("noscript:has(img)")) n.replaceWith(...n.childNodes);
    for (const c of parts.querySelectorAll("figcaption")) {
      const p = box(c.querySelector("p, ul, ol") ? "div" : "p");
      p.append(...c.childNodes);
      c.replaceWith(p);
    }
    figure.replaceWith(parts);
  }
}

/** A heading inside the link to itself (`<a class="anchor" href="#x"><h2>`): the extractor takes such a link for the sign
 *  beside a heading, and the heading went with it (fasterthanli.me). One that leads elsewhere on the page is a contents card. */
function linkedHeads(doc: Document) {
  for (const a of doc.querySelectorAll('a[href^="#"]')) {
    const head = a.querySelector("h1, h2, h3, h4, h5, h6");
    if (!head) continue;
    const place = doc.getElementById(a.getAttribute("href")!.slice(1));
    if (place ? !a.contains(place) : !/anchor|permalink/i.test(a.getAttribute("class") ?? "")) continue;
    if (a.id && !head.id) head.id = a.id;
    a.replaceWith(...a.childNodes);
  }
}

/** What an editor shows on hovering a word of code (Twoslash: the docs of Svelte, Vue, Shiki, ArkType), sent inside the code
 *  itself: `let message` read "let messagelet message: string". */
function codeHovers(doc: Document) {
  for (const e of doc.querySelectorAll("pre :is(.twoslash-popover, .twoslash-popup-container, .twoslash-floating)")) {
    // An answer the lesson keeps open under its line (`^?`) is part of it.
    if (!/query/.test(e.getAttribute("class")!) && !e.closest('[class*="twoslash-query"]')) e.remove();
  }
}

/** A picture hidden only on paper (`print-mode-invisible`, `print:hidden`) is on the page; the extractor reads the class as hidden. */
function printHidden(doc: Document) {
  for (const e of doc.querySelectorAll('picture[class*="print"], img[class*="print"], figure[class*="print"]')) e.setAttribute("class", e.getAttribute("class")!.split(/\s+/).filter((c) => !/^print[\w:-]*(?:invisible|hidden|none)$/i.test(c)).join(" "));
}

const SITES_OWN = /^(?:about (?:the )?(?:author|us|me)|tags|related|share|contact(?: us)?|visit us|find us|follow us|comments|newsletter)$/i;

/** An article's last section, when its parts are short: the extractor takes them for a sign-up box, and a guide that ends in
 *  lists lost its last chapter (sqlstyle.guide). A section with sections of its own and nothing to press is the article's,
 *  and code in its headings says so; the site's boxes (its tags, a line on the author, an address) stand side by side. */
function lastSections(doc: Document) {
  const words = (e: Element) => (e.textContent!.match(/\S+/g) ?? []).length;
  const press = "a[href], button, input, form, iframe";
  for (const parent of new Set(Array.from(doc.querySelectorAll("h2, h3, h4, h5, h6"), (h) => h.parentElement!))) {
    const heads: Element[] = [];
    for (let e = parent.lastElementChild; e && words(e) <= 25 && !e.matches(`hr, ${press}`) && !e.querySelector(press); e = e.previousElementSibling) if (/^H[2-6]$/.test(e.tagName) && e.textContent!.trim()) heads.unshift(e);
    if (words(parent) < 300) continue;
    let top = "";
    for (const [i, h] of heads.entries()) {
      if (!top || h.tagName <= top) top = heads[i + 1] && heads[i + 1]!.tagName > h.tagName && !SITES_OWN.test(h.textContent!.trim()) ? h.tagName : "";
      if (top) h.append(Object.assign(doc.createElement("code"), { textContent: POINT }));
    }
  }
}

/** The works an article names at its end: the extractor took a list of them for the site's links to more pages (Econlib's
 *  "Further Reading"). A work opens with its author or title in plain words and one of them has a year; the site's cards for
 *  its other pages open with the link or all lead there. */
function worksNamed(doc: Document, url: string) {
  for (const h of doc.querySelectorAll("h2, h3, h4")) {
    if (!/^\s*(?:further reading|references|(?:selected )?bibliography|works cited|sources)\s*:?\s*$/i.test(h.textContent ?? "")) continue;
    const works: Element[] = [];
    for (let e = h.nextElementSibling; e && !(/^H[1-6]$/.test(e.tagName) && e.tagName <= h.tagName); e = e.nextElementSibling) {
      const parts = [e, ...e.querySelectorAll("*")].filter((x) => /^(?:LI|P|DIV|DD)$/.test(x.tagName) && !x.querySelector("li, p, div, dd"));
      works.push(...parts.filter((x) => x.textContent!.trim()));
    }
    const opens = (e: Element) => {
      const a = e.querySelector("a[href]");
      const text = e.textContent!;
      return ((a ? text.slice(0, text.indexOf(a.textContent!)) : text).match(/\p{L}{2,}/gu) ?? []).length >= 2;
    };
    const own = (e: Element) => [...e.querySelectorAll("a[href]")].some((a) => URL.parse(a.getAttribute("href")!, url)?.host === URL.parse(url)?.host);
    if (!works.length || works.every(own) || !works.every(opens) || !works.some((e) => /\b(?:1[5-9]|20)\d\d\b/.test(e.textContent!) && !/©/.test(e.textContent!))) continue;
    h.append(Object.assign(doc.createElement("code"), { textContent: POINT }));
    // The line on the author goes with all that follows it, so a list in its own box goes in front.
    const box = h.parentElement!;
    let before = box.previousElementSibling;
    while (before && !before.textContent!.trim()) before = before.previousElementSibling;
    if (box.firstElementChild === h && /^about the authors?$/i.test(before?.querySelector("h2, h3, h4")?.textContent?.trim() ?? "")) before!.before(box);
  }
}

/** A heading on two lines is one heading: the extractor joined the lines with nothing between ("Headtwo"). */
function headingBreaks(doc: Document) {
  for (const br of doc.querySelectorAll("h1 br, h2 br, h3 br, h4 br, h5 br, h6 br")) br.replaceWith(" ");
}

/** Wikipedia's formulas as the TeX their authors wrote (each one's annotation), not TeX rebuilt from
 *  its MathML, which comes out as `\left(\right. log \left(t\right)`. */
function wikiMath(doc: Document) {
  for (const el of doc.querySelectorAll(".mwe-math-element")) {
    let raw = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? el.querySelector("img")?.getAttribute("alt") ?? "";
    // Today's pages carry a <math> formula's source in the element's own data (`body.extsrc`);
    // a <chem> one's source there lacks its \ce{}, so it keeps its annotation.
    try {
      const mw = JSON.parse(el.getAttribute("data-mw") ?? "{}") as { name?: string; body?: { extsrc?: string } };
      if (mw.name === "math" && mw.body?.extsrc) raw = mw.body.extsrc;
    } catch { /* not Wikipedia's data after all */ }
    raw = raw.trim();
    const wrapped = raw.match(/^\{\\displaystyle\s*([\s\S]*)\}$/)?.[1];
    // Only when that last brace closes the wrapper: `{\displaystyle a}{b}` is two groups.
    // Wikipedia numbers no line of an `align`; drawn as written, each got a "(1)".
    const tex = (wrapped !== undefined && balanced(wrapped) ? wrapped : raw).trim().replace(/(\\(?:begin|end)\{(?:align|gather|alignat))\*?\}/g, (_, env: string) => `${env.replace("alignat", "alignedat").replace(/(align|gather)$/, "$1ed")}}`);
    if (!tex) continue;
    const block =
      el.classList.contains("mwe-math-element-block") ||
      el.getAttribute("display") === "block" ||
      !!el.querySelector('math[display="block"], img.mwe-math-fallback-image-display');
    el.replaceWith(mathSpan(doc, tex, block));
  }
}

/** Pandoc's and Quarto's formulas (`<span class="math inline">`, `math display`), whose TeX is the span's text,
 *  with or without MathJax's `\(…\)` and `\[…\]`, in the shape the converter reads as math (the Annotated
 *  Transformer came in as raw TeX: simulated learner run, 2026-11-26). */
function pandocMath(doc: Document) {
  for (const el of doc.querySelectorAll("span.math.inline, span.math.display")) {
    // Drawn already (a page saved from a tab after MathJax or KaTeX ran): its TeX is the annotation, if it kept one.
    const drawn = el.children.length > 0;
    const raw = ((drawn ? el.querySelector('annotation[encoding="application/x-tex"]')?.textContent : el.textContent) ?? "").trim();
    const tex = (raw.match(/^\\\(([\s\S]*)\\\)$/)?.[1] ?? raw.match(/^\\\[([\s\S]*)\\\]$/)?.[1] ?? raw).trim();
    if (!tex) continue;
    el.replaceWith(mathSpan(doc, tex, el.classList.contains("display")));
  }
}

/** KaTeX's formulas as drawn on the page, as the TeX each keeps: in a table's cell the extractor lost them, and one with
 *  a line's end in it came in as code. */
function katexMath(doc: Document) {
  for (const el of doc.querySelectorAll(".katex")) {
    const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
    if (!tex) continue;
    const block = el.closest(".katex-display");
    (block ?? el).replaceWith(mathSpan(doc, block ? tex : oneLine(tex), !!block));
  }
}

/** A displayed formula a page builds from tables, as every book made with HeVeA does (`class="display"`, a fraction's line
 *  a cell of its own): "MSE = | 1 m | ∑(x − µ)²". One with a part this can't read stays a table. */
function heveaMath(doc: Document) {
  const said = (n: Node): string | undefined => {
    if (n.nodeType === 3) return n.textContent!.replace(/\s+/g, " ").replace(/[%$&#_{}]/g, "\\$&").replace(/\p{L}{2,}/gu, "\\mathrm{$&}");
    const el = n as Element;
    if (el.matches?.("table")) return display(el);
    if (el.matches?.("img, .hbar")) return undefined;
    const parts = Array.from(n.childNodes, said);
    if (parts.includes(undefined)) return undefined;
    const tex = parts.join("");
    return /^su[bp]$/i.test(n.nodeName) && tex.trim() ? `${/b$/i.test(n.nodeName) ? "_" : "^"}{${tex.trim()}}` : tex;
  };
  const display = (table: Element): string | undefined => {
    const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    if (rows.length === 1) return said(rows[0]!);
    const [over, line, under, more] = rows;
    const [a, b] = [over && said(over), under && said(under)];
    return !more && line?.querySelector(":scope > .hbar") && a && b ? `\\frac{${a.trim()}}{${b.trim()}}` : undefined;
  };
  for (const table of doc.querySelectorAll("table.display.dcenter")) {
    const tex = display(table)?.trim();
    if (tex) table.replaceWith(mathSpan(doc, tex, true));
  }
}

/** A letter with a line over it is another quantity (x̄, the mean of x), and the page may say so in its style alone. */
function overlines(doc: Document) {
  for (const el of doc.querySelectorAll('[style*="overline"]')) {
    const t = el.textContent!.trim();
    if (/^\p{L}$/u.test(t) && /text-decoration[\w-]*\s*:[^;]*overline/i.test(el.getAttribute("style")!)) el.textContent = `${t}\u0304`;
  }
}

/** TeX on one line, without its comments, which would hide all that came after them there. */
const oneLine = (tex: string) => tex.replace(/(?<!(?<!\\)\\)%.*\n/g, " ").replace(/\s+/g, " ").trim();

/** TeX left in the text for the page's own MathJax or KaTeX to draw: `$$…$$`, `\[…\]`, an `align` or its like, `\(…\)`, `$…$` (as inlineMath
 *  reads it: a price is no formula) and Open edX's `[mathjax]…[/mathjax]`. Marked before the text is turned to Markdown,
 *  whose escapes (`\_`) would otherwise land inside the formula. Defuddle does this only where the page loads the
 *  library in its HTML and holds no formula drawn already. */
const TEX = /\$?(\\begin\{((?:equation|align|alignat|gather|multline)\*?)\}[\s\S]+?\\end\{\2\})\$?|\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\[mathjax\]([\s\S]+?)\[\/mathjax\]|\\\(([\s\S]+?)\\\)|\[mathjaxinline\]([\s\S]+?)\[\/mathjaxinline\]|(?<![$\\])\$(?!\$)(\S(?:[^$]*?\S)?|[^$\n]*\\[a-zA-Z][^$\n]*)\$(?![$\d])/g;
/** Only words set off by spaces, between two marks the sentence is about ("write \\( and \\) to group", "$$ fair, $$$ dear"). */
const WORDS = /^\s+\p{L}{2,}(?:[\s,.;:]+\p{L}+)*[\s,.;:]*$/u;
/** Whether a text is nothing but the page's own TeX definitions, set up for the formulas after it (every LibreTexts page
 *  opens on some forty): they draw nothing, and stood in the text as a wall of blanks. */
function onlyDefinitions(text: string): boolean {
  let t = text.replace(/\\[{}%\\]|%[^\\\n]*/g, "");
  for (let was = ""; was !== t; ) t = (was = t).replace(/\{[^{}]*\}/g, "");
  return /^(?:[\s$()]|\\[()[\]]|\\(?:(?:re)?newcommand|DeclareMathOperator)\*?(?:\\\w+)?|\[\d\]|\\definecolor)+$/.test(t);
}
/** An equation of TeX with the numbers MathJax sets on it: one, or one for each line of an `align` or `gather`, unless the
 *  line gives its own (`\tag`) or wants none; `labels` gets the number each `\label` stands for. */
function numberedTex(tex: string, next: () => string, labels: Map<string, string>): string {
  const number = (line: string) => {
    const own = /\\tag\*?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(line)?.[1];
    const n = own ?? (/\\(?:nonumber|notag)(?![a-zA-Z])/.test(line) ? undefined : next());
    const bare = line.replace(/\\label\{([^{}]*)\}/g, (_, name: string) => (n && labels.set(name, n), "")).replace(/\\(?:nonumber|notag)(?![a-zA-Z])/g, "").trim();
    return n && own === undefined ? `${bare} \\tag{${n}}` : bare;
  };
  const [, before, env, star, body, after] = tex.match(/^([^]*?)\\begin\{(align|gather|equation)(\*?)\}([^]*)\\end\{\2\3\}([^]*)$/) ?? [];
  if (!env) return number(tex);
  if (star) return tex;
  // A line ends at a `\\` that no inner environment or brace holds. `\begin{` counts two, its name's `}` takes one off.
  let depth = 0;
  const lines = [""];
  for (const part of body!.split(/(\\begin\{|\\end\{|\\\\(?:\[[^\]]*\])?|\\?[{}])/)) {
    depth += part === "\\begin{" ? 2 : part === "{" ? 1 : part === "}" ? -1 : 0;
    if (/^\\\\/.test(part) && !depth && /^(?:align|gather)$/.test(env)) lines.push(part, "");
    else lines[lines.length - 1] += part;
  }
  return `${before}\\begin{${env}*}${lines.map((l, i) => (i % 2 || !l.trim() ? l : number(l))).join("")}\\end{${env}*}${after}`;
}

function texMarks(doc: Document, html: string) {
  // MathJax reads it so from version 3 on, or when told to; KaTeX and MathJax 2 leave the mark on the page.
  const escapes = /processEscapes\s*:\s*true/.test(html) || (/mathjax@[34]|mathjax\/[34]\./i.test(html) && !/processEscapes\s*:\s*false/.test(html));
  // Where a price is written `\$5`, every pair of dollars is a formula, a space inside it or not ("$x $is").
  const pairs = /<devsite-mathjax/.test(html) || escapes && /inlineMath\b[^;]{0,60}?\[\s*['"]\$['"]\s*,\s*['"]\$['"]/.test(html);
  // Which equations MathJax numbers: every one shown on its own, or an `equation`, `align` or `gather`. LibreTexts opens each number with its page's ("6.2.1").
  const tags = /\b(?:tags|autoNumber)["']?\s*:\s*["'](all|ams)["']/i.exec(html)?.[1]?.toLowerCase();
  const front = /\bfront \+ n\b/.test(html) ? (/^\s*([\d.]+):/.exec(doc.title)?.[1]?.replace(/\b0+(?=\d)/g, "").concat(".") ?? "") : "";
  const labels = new Map<string, string>();
  let count = 0;
  const numbered = (tex: string) => (tags === "all" || (tags && /^\\begin\{(?:equation|align|gather)\}/.test(tex)) ? numberedTex(tex, () => `${front}${++count}`, labels) : tex);
  let marks = /\$|\\[([]|\\begin\{|\[mathjax/;
  let nodes: Text[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === 3) return void (marks.test(n.textContent ?? "") && nodes.push(n as Text));
    if (n.nodeType !== 1 || (n as Element).matches("pre, code, kbd, samp, tt, script, style, textarea, title, math, svg, .math, .katex, .MathJax, mjx-container, [data-latex]")) return;
    for (const c of [...n.childNodes]) walk(c);
  };
  if (!doc.body) return;
  // A leftover `<span class="">` inside a formula says nothing, and cuts it in two (betterexplained.com).
  for (const span of doc.body.querySelectorAll("span")) if (!span.children.length && !Array.from(span.attributes).some((a) => a.value.trim() || a.name === "hidden")) span.replaceWith(...span.childNodes);
  // The parser ends a text at each `&lt;`, and a formula is full of them.
  doc.body.normalize();
  walk(doc.body);
  for (const node of nodes) {
    const said = node.textContent!;
    if (said.includes("\\newcommand") && onlyDefinitions(said)) {
      node.remove();
      continue;
    }
    const text = pairs ? said.replace(/(?<![$\\])\$(?!\$)((?:\\.|[^$\\])+)\$(?!\$)/g, (all, tex: string) => (tex.trim() ? tex.replace(tex.trim(), (own) => "$" + own + "$") : all)) : said;
    const found = [...text.matchAll(TEX)].filter((m) => !WORDS.test(m.slice(3).find((g) => g !== undefined) ?? "") && !priced(m.at(-1) ?? ""));
    const plain = (t: string) => doc.createTextNode(escapes ? t.replace(/\\\$/g, "$") : t);
    if (!found.length && plain(text).textContent === text) continue;
    let at = 0;
    for (const m of found) {
      const own = m[1] ?? m[3] ?? m[4] ?? m[5];
      const tex = (own && numbered(own.trim())) ?? oneLine(m.slice(6).find((g) => g !== undefined)!);
      node.before(plain(text.slice(at, m.index)), mathSpan(doc, tex, own !== undefined));
      at = m.index + m[0].length;
    }
    node.replaceWith(plain(text.slice(at)));
  }
  // The text names an equation by its label, which can stand further on.
  for (const [name, n] of labels) labels.set(name, n.replace(/\\PageIndex\{([^{}]*)\}/g, `${front}$1`));
  const named = (t: string) => t.replace(/\\(eq)?ref\{([^{}]*)\}/g, (all, eq: string | undefined, name: string) => (!labels.has(name) ? all : eq ? `(${labels.get(name)})` : labels.get(name)!)).replace(/\\PageIndex(?=\{)/g, front ? `${front}$&` : "$&");
  for (const m of doc.body.querySelectorAll("[data-latex]")) m.setAttribute("data-latex", named(m.getAttribute("data-latex")!));
  if (!labels.size) return;
  [marks, nodes] = [/\\(?:eq)?ref\{/, []];
  walk(doc.body);
  for (const node of nodes) node.textContent = named(node.textContent!);
}

/** Formulas in a line of text held as a private-use mark while the extractor reads: it sets a space between a formula
 *  and the quote, comma or `-axis` after it. Returns their TeX, by the number in the mark. */
function holdMath(doc: Document): string[] {
  const held: string[] = [];
  // One on lines of its own, whatever holds it: the extractor lost its line's end beside the next words ("$$ c").
  for (const m of doc.querySelectorAll("span.math-display[data-latex]")) {
    m.className = "math math-inline";
    m.setAttribute("data-latex", `\n${m.getAttribute("data-latex")!.trim().replace(/\n\s*\n/g, "\n")}\n`);
    // Italics around it would be cut in two, their marks left in the text.
    for (let em = m.closest("em, i, strong, b"); em; em = m.closest("em, i, strong, b")) em.replaceWith(...em.childNodes);
  }
  for (const m of Array.from(doc.querySelectorAll("span.math-inline[data-latex]"))) m.replaceWith(`${MATH_MARK}${held.push(m.getAttribute("data-latex")!) - 1}.`);
  return held;
}
/** The mark's number ends as a sentence does: a short list of formulas alone read as a post's date and tags, and went. */
// This mark and those below are characters no page's text may hold: a font's own (Symbol's pieces of a tall brace) stand in some.
const MATH_MARK = "\ufdd1";
/** Two of the extractor's spacings, held off while it reads. It takes out every space before punctuation: one before a
 *  point that starts its word ("to .5 kg", "the .NET runtime") is marked. It puts a space between a link or italics and
 *  the quote mark, ending, hyphen or bracket that touches it ("*z* -score", `[Figure](…) s`, "*f* (x)"), but never at a dash: one stands there. */
function holdPoints(doc: Document) {
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      const t = n.textContent!;
      let held = t.replace(/(?<=\s)(?!(?<=\d\s)\.\d)(?=[.:!][\p{L}\p{N}])/gu, POINT);
      if ((n.nextSibling as Element | null)?.nodeType === 1) held = held.replace(/(?<=^|[\s(\[])"$|(?<=\p{L})-$/u, `$&${POINT}—`);
      if ((n.previousSibling as Element | null)?.nodeType === 1) held = held.replace(/^(?="(?![\p{L}\p{N}])|(?:s|es|ed|ing)\b|-\p{L}|\()/u, `—${POINT}`);
      if (held !== t) n.textContent = held;
    } else if (n.nodeType === 1 && !(n as Element).matches("h1, h2, h3, h4, h5, h6, pre, code, script, style, svg, math, title")) for (const c of n.childNodes) walk(c);
  };
  if (doc.body) walk(doc.body);
  // Code's first line keeps its spaces too: a printed table's column names stood over the wrong columns.
  for (const pre of doc.querySelectorAll("pre")) {
    const first = pre.querySelector("code") ?? pre;
    // Not where every line is set in as far (the page's own indent): it goes from all of them.
    const [top, ...rest] = (first.textContent ?? "").split("\n").filter((l) => l.trim()).map((l) => l.search(/\S/));
    if (top && rest.some((n) => n < top)) first.prepend(POINT);
  }
}
const POINT = "\ufdd3";
const UNSHOWN = POINT + POINT;
const HELD_AUTHOR = "%61uthor";
const unheld = (md: string) => md.replaceAll(HELD_AUTHOR, "author").replace(new RegExp(`\`${POINT}\`|^${UNSHOWN}.*\\n*|${POINT}—|—${POINT}|${POINT}`, "gm"), "");
/** A page's note box is a quote under its own name: the extractor writes "[!note] Note", which the reader shows as it stands. */
const noteBoxes = (md: string) =>
  md.replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|(?<=^|\n)((?:> ?)+)\[!([a-z]+)\][+-]? ?([^\n]*)/g, (all: string, _fence: string | undefined, quote: string | undefined, kind: string, name: string) =>
    quote ? `${quote}**${name.trim() || kind[0]!.toUpperCase() + kind.slice(1)}**\n${quote.trimEnd()}` : all);
/** The title again as the first heading (an `<h2>`, or an `<h1>` under a note box) or a plain line of its own: the source already says it. */
const titleOnce = (md: string, title: string) => {
  const words = (t: string) => t.replace(/\]\([^)]*\)/g, "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
  // A plain line only where it says the title to the letter: "x - y" under "x + y" is the text's.
  const line = (t: string) => t.replace(/\\(?=[^\p{L}\p{N}\s])/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
  return md.replace(/^((?:>[^\n]*\n|\n)*)(#{1,6} |(?=[^\n|[\]`<*$]+\n\n)(?![-+] ))([^\n]+)\n+/, (all, over: string, mark: string, head: string) => (words(head) && (mark ? words(head) === words(title) : line(head) === line(title)) ? over : all));
};
/** The speaker's name as a heading over the title's (Hamming's talk): the author, when the text says it is "by" them. */
const nameOverTitle = (md: string, title: string) => {
  const [, first, last] = md.match(/^#{1,6} (\p{Lu}[\p{L}.'’-]*) (?:[\p{L}.'’-]+ )*(\p{Lu}[\p{L}'’-]+)\n+(?=#)/u) ?? [];
  const rest = md.replace(/^[^\n]*\n+/, "");
  return first && titleOnce(rest, title) !== rest && new RegExp(`\\bby (?:\\p{Lu}[\\p{L}.]+ )?${first} (?:[\\p{L}.]+ )*${last}\\b`, "u").test(rest) ? { rest, name: md.slice(0, md.indexOf("\n")).replace(/^#+ /, "") } : undefined;
};
/** A post with no headings, whose sections are titled by bold lines alone (many blogs): they are its headings. */
const boldHeads = (md: string) => {
  let n = 0;
  const headed = md.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*$|(?<![^\n]\n?)\*\*([^*\n]{1,90}[^*\n.,;:])\*\*( ?ORELINE\d+ORELINE)?(?=\n\n)/gm, (all, _fence: string | undefined, head: string | undefined, mark = "") => (head === undefined ? all : (n++, `## ${head}${mark}`)));
  // An essay in parts numbered alone ("**I.**", "**II.**").
  if (!/^#{1,6} /m.test(md)) {
    const parts = [...md.matchAll(/^\*\*([IVX]+)\.\*\*$/gm)].map((m) => m[1]);
    if (parts.length > 2 && parts.slice(0, 3).join() === "I,II,III") return headed.replace(/^\*\*([IVX]+\.)\*\*$/gm, "## $1");
  }
  return n < 2 || /^#{1,6} /m.test(md) ? md : headed;
};
/** The authors a text's first line names ("By: Megan Smith & Yana Weinstein"), when it names several: the page's own data
 *  has only whose account posted it. */
const firstLineAuthors = (md: string) => {
  // With no "by", names only where the page's own citation starts with the first one's surname ("Cite this chapter as: Deeks JJ, …").
  const cited = CITE_AS.exec(md)?.[1]!.match(/^\p{Lu}[\p{L}'’-]+/u)?.[0];
  const [, by, line] = md.match(/^[*_]*(by:? )?([^\n*_]{5,300})[*_]*\n/i) ?? [];
  if (!line || !(by || (cited && new RegExp(`^[^,]*\\s${cited}\\b`).test(line)))) return undefined;
  const names = line.replace(/;.*/, "").split(/,? (?:and|&) |, /);
  return names.length > 1 && names.every((n) => /^\p{Lu}[\p{L}.'’-]*(?: [\p{L}.'’-]+){1,3}$/u.test(n)) ? byline(names) : undefined;
};
/** A page's line on how to cite it: its authors, and when it was last updated. */
const CITE_AS = /^cite (?:this|as)\b[^\n:]{0,40}:\s*([^\n]+)/im;
/** The held formulas back in the Markdown, where a `|` or a line's end in one would end a table's row, and `](` would read as a link.
 *  Two that touch are set apart: `$$a$$$$b$$` reads as one. */
const putMath = (md: string, held: string[]) =>
  held.length ? md.replace(TOUCHING, "$& ").split("\n").map((line) => {
    const row = /^[\s>]*\|/.test(line);
    // One to show on its own gets lines of its own, as deep in a quote or a list as this one.
    const parts = line.split(HELD_MATH);
    const own = (i: number) => i % 2 === 1 && held[+parts[i]!]!.startsWith("\n");
    if (!row && !/^[\s>]*#/.test(line) && parts.some((_, i) => own(i))) {
      const [mark, lead, item] = line.match(/^([\s>]*)((?:[-*+]|\d+[.)])\s+)?/)!;
      const deep = lead! + " ".repeat(item?.length ?? 0);
      const blocks = [""];
      parts.forEach((part, i) => {
        if (own(i)) blocks.push(`$$${held[+part]}$$`, "");
        else blocks[blocks.length - 1] += i % 2 ? `$$${held[+part]!.trim()}$$` : i ? part : part.slice(mark.length);
      });
      return mark + blocks.map((b) => b.trim()).filter(Boolean).map((b) => b.split("\n").join(`\n${deep}`)).join(`\n${deep.trimEnd()}\n${deep}`);
    }
    return line.replace(HELD_MATH, (_, n: string) => `$$${row ? oneLine(held[+n]!).replace(/\|/g, "\\|") : held[+n]!.trim().replace(/\](?=[([])/g, "] ")}$$`);
  }).join("\n") : md;
const HELD_MATH = new RegExp(`${MATH_MARK}(\\d+)\\.`, "g");
const TOUCHING = new RegExp(`${MATH_MARK}\\d+\\.(?=${MATH_MARK})`, "g");

/** A `|` inside a formula in a table row, written by its name: the row needs it escaped, and TeX reads `\|` as `‖`
 *  (`$|x|$` read as a norm); TeX's own `\|` ended the cell. */
const rowBars = (md: string) =>
  md.replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|^[\s>]*\|.*\|.*$/gm, (all: string, fence: string | undefined) =>
    fence ? all : all.replace(/`+[^`]*`+|\$\$(.+?)\$\$/g, (m: string, tex: string | undefined) => (tex === undefined ? m : m.replace(/\\\\\|/g, () => "\\Vert ").replace(/\\\|/g, () => "\\vert "))));

/** Links around whole blocks, marked at both ends while the extractor reads: it writes such a link's brackets on lines of
 *  their own. One with a heading in it, it reads as a card. */
function markCards(doc: Document) {
  for (const a of Array.from(doc.querySelectorAll("a[href]"))) {
    if (!a.textContent?.trim() || !a.querySelector(LINKED) || a.querySelector("h1, h2, h3, h4, h5, h6") || a.closest("h1, h2, h3, h4, h5, h6, table")) continue;
    a.prepend(CARD);
    a.append(CARD);
  }
}
const CARD = "\ufdd2";
/** The marked links in the Markdown, each on its blocks' own words, in paragraphs of their own (or a list's item). */
const cards = (md: string) =>
  !md.includes(CARD) ? md : md.replace(SPLIT_CARD, "").replace(HELD_CARD, (_, text: string, href: string) => `${CARD}${spreadLink(text, href)}${CARD}`)
    // A piece that has words with its mark keeps its brackets round the words.
    .replace(new RegExp(`\\[\\s*${CARD}`, "g"), `${CARD}[`).replace(new RegExp(`${CARD}\\s*\\]\\(`, "g"), "](")
    .replace(new RegExp(`^((?:\\s*(?:[-*+]|\\d+\\.|>)[^\\S\\n]+)+)${CARD}`, "gm"), "$1")
    .replace(new RegExp(`(?:\\s*${CARD})+(?:[^\\S\\n]*\\n)*`, "g"), "\n\n").trim();
const TO = String.raw`\]\(((?:\\.|[^)\s\\])+)(?:\s+"[^"]*")?\)`;
const HELD_CARD = new RegExp(`\\[\\s*${CARD}([^${CARD}]*)${CARD}\\s*${TO}`, "g");
/** Pieces of a link the reader cut (one with another link in it, or in a sentence) that hold only a mark. */
const SPLIT_CARD = new RegExp(`\\[\\s*${CARD}\\s*${TO}`, "g");

/** Whether every brace in a TeX string closes one opened before it. */
function balanced(tex: string): boolean {
  let depth = 0;
  for (const m of tex.matchAll(/\\.|[{}]/g)) {
    if (m[0] === "{") depth++;
    else if (m[0] === "}" && --depth < 0) return false;
  }
  return depth === 0;
}

/** Text as one Markdown paragraph that says what it says: no heading, list or quote from its first mark. */
const paragraph = (s: string) =>
  escapeMarkdown(s.replace(/\s+/g, " ").trim()).replace(/^(\d+)([.)])/, "$1\\$2").replace(/^([#>+=-])/, "\\$1");

/** A Speaker Deck talk as its slides, the way PowerPoint's come in: each slide's picture, then its
 *  words from the page's transcript (the site's reader keeps its other decks instead). A talk with
 *  no transcript is refused with how to get its slides. */
function speakerDeck(html: string, url: string): WebDoc | undefined {
  if (!/^https?:\/\/(?:www\.)?speakerdeck\.com\/[^/]+\/[^/?#]+/.test(url)) return undefined;
  const doc = parseHTML(html).document as unknown as Document;
  let talk: { name?: string; description?: string; datePublished?: string; author?: { name?: string } } | undefined;
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const ld = JSON.parse(s.textContent ?? "") as typeof talk & { "@type"?: string };
      if (ld?.["@type"] === "PresentationDigitalDocument") talk = ld;
    } catch { /* another script's data */ }
  }
  if (!talk) return undefined; // a profile or a list of talks
  const slides = [...doc.querySelectorAll("#transcript .slide-transcript")];
  if (!slides.length) throw new Error("Speaker Deck hasn't shared this talk's slide text. Download its PDF from the talk's page (the download button under the slides), then add that file.");
  const parts = talk.description?.trim() ? [paragraph(talk.description)] : [];
  slides.forEach((s, i) => {
    const n = i + 1;
    const image = s.querySelector("a[href]")?.getAttribute("href")?.match(/^https:\/\/[^\s()]+$/)?.[0];
    // Its words come in two parts, the title link and the rest, kept apart so they never run together.
    const head = s.querySelector("h3");
    const first = head?.textContent ?? "";
    head?.remove();
    const words = paragraph(`${first} ${s.textContent ?? ""}`);
    parts.push(`<!-- slide ${n} -->`, `## Slide ${n}`, ...(image ? [`![Slide ${n}](${image})`] : []), ...(words ? [words] : []));
  });
  const title = talk.name?.trim() || doc.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || url;
  return { title, author: cleanAuthor(talk.author?.name), published: cleanDate(talk.datePublished), markdown: parts.join("\n\n") + "\n" };
}

/** Makes elements of a document, with their text. */
const maker = (doc: Document) => (tag: string, text?: string) => Object.assign(doc.createElement(tag), text === undefined ? {} : { textContent: text });

/** Pages of a Discourse topic read, 20 replies each; past them (or a page that won't load) the doc
 *  says where the rest are. */
const DISCOURSE_PAGES = 25;

/** A Discourse topic (a course's, a tool's or a community's forum) as a Hacker News thread comes in:
 *  the first post as the text, then every reply under its author and date, page after page. The page
 *  lays them out for search engines with no names a reader keeps, beside like counts and lists of
 *  linked topics. Returns the first post's author. */
async function discourse(doc: Document, url: string): Promise<string | undefined> {
  if (!/^Discourse\b/.test(doc.querySelector('meta[name="generator"]')?.getAttribute("content") ?? "")) return undefined;
  const postsOf = (d: Document) => [...d.querySelectorAll(".crawler-post")].filter((p) => p.querySelector(".post"));
  const posts = postsOf(doc);
  if (!posts.length) return undefined;
  const topic = (doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? url).replace(/\?.*$/, "");
  const position = (p: Element) => p.querySelector('[itemprop="position"]')?.textContent?.trim();
  if (position(posts[0]!) !== "1") throw new Error(`That link opens partway through the topic. Add the topic from its start instead: ${topic}`);
  let next = doc.querySelector('link[rel="next"]')?.getAttribute("href");
  for (let pages = 1; next && pages < DISCOURSE_PAGES; pages++) {
    const res = await fetch(new URL(next, url).href, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!res?.ok) break;
    const page = parseHTML(await res.text()).document as unknown as Document;
    const seen = new Set(posts.map(position));
    posts.push(...postsOf(page).filter((p) => !seen.has(position(p))));
    next = page.querySelector('link[rel="next"]')?.getAttribute("href");
  }
  const el = maker(doc);
  const name = (p: Element) => p.querySelector('[itemprop="author"] [itemprop="name"]')?.textContent?.trim() ?? "";
  const article = el("article");
  article.append(el("h1", doc.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? doc.title));
  posts.forEach((p, i) => {
    const body = p.querySelector(".post")!;
    const mk = maker(body.ownerDocument);
    const link = (text: string, href: string) => Object.assign(mk("a", text), { href });
    // An image's file name and size under it, and avatars, are the forum's chrome.
    for (const x of body.querySelectorAll(".lightbox-wrapper .meta, img.avatar, .quote-controls")) x.remove();
    // A picture's wrapper is a block only for the forum's viewer: as a block, a picture under a list item's words
    // became a paragraph of its own and spread the whole list out.
    for (const w of body.querySelectorAll("li div.lightbox-wrapper")) w.replaceWith(...w.childNodes);
    // A date as its reader sees it (the page holds it in a form Defuddle drops).
    for (const d of body.querySelectorAll(".discourse-local-date")) d.replaceWith(d.getAttribute("data-email-preview") ?? d.textContent ?? "");
    // A quoted post under the name of who wrote it, linked when it is from elsewhere.
    for (const q of body.querySelectorAll("aside.quote")) {
      const quote = q.querySelector("blockquote") ?? mk("blockquote");
      const who = q.getAttribute("data-username");
      const from = q.querySelector(".title a[href]");
      if (who) {
        const line = mk("p");
        line.append(from ? link(who, from.getAttribute("href")!) : who, ":");
        quote.prepend(line);
      }
      q.replaceWith(quote);
    }
    // A pasted link's preview, as the link under its title.
    for (const o of body.querySelectorAll("aside.onebox")) {
      const href = o.getAttribute("data-onebox-src") ?? o.querySelector("a[href]")?.getAttribute("href");
      const line = mk("p");
      if (href) line.append(link(o.querySelector("h3")?.textContent?.trim() || href, href));
      o.replaceWith(line);
    }
    if (i === 0) return void article.insertAdjacentHTML("beforeend", body.innerHTML + (posts.length > 1 ? "<hr><h2>Comments</h2>" : ""));
    const reply = mk("blockquote");
    const head = mk("p");
    const who = name(p);
    const date = p.querySelector("time")?.getAttribute("datetime")?.slice(0, 10);
    const n = position(p);
    if (who) head.append(mk("strong", who));
    if (date) head.append(who ? " · " : "", n ? link(date, `${topic}/${n}`) : date);
    if (head.childNodes.length) reply.append(head);
    reply.append(...body.childNodes);
    article.insertAdjacentHTML("beforeend", reply.outerHTML);
  });
  if (next) {
    const rest = el("p", "Later replies aren't here: ");
    rest.append(Object.assign(el("a", "read them on the forum"), { href: new URL(next, url).href }));
    article.append(rest);
  }
  doc.body.replaceChildren(article);
  // Discourse names are letters, digits, dots, dashes and underscores, in any script.
  const op = name(posts[0]!);
  return /^[\p{L}\p{N}_.-]{1,60}$/u.test(op) ? op : undefined;
}

/** A NICE guideline is a page for each chapter, all headed by the guideline's name. Its own address opens "Overview", which
 *  has none of the recommendations: the chapters come after it. A chapter's own address is that chapter alone, and is named
 *  so. Returns who wrote it. */
async function niceGuideline(doc: Document, url: string): Promise<string | undefined> {
  const chapters = [...doc.querySelectorAll('nav[aria-label="Chapters"] a[href]')];
  const head = doc.querySelector("h1");
  const now = chapters.findIndex((a) => a.getAttribute("aria-current") === "true");
  if (!/^https?:\/\/(?:www\.)?nice\.org\.uk\//.test(url) || now < 0 || !head) return undefined;
  const said = (e: Element) => e.textContent!.replace(/\s+/g, " ").trim();
  const path = (href: string) => new URL(href, url).pathname.toLowerCase().replace(/\/$/, "");
  function chapter(d: Document | null, link: Element) {
    const text = d?.querySelector(".js-in-page-nav-target");
    // An unavailable chapter can redirect back to the overview with HTTP 200.
    const active = d?.querySelector('nav[aria-label="Chapters"] a[aria-current="true"][href]');
    if (text && (!active || path(active.getAttribute("href")!) === path(link.getAttribute("href")!))) {
      // A successful response can be just the page frame and chapter title.
      const body = text.cloneNode(true) as Element;
      for (const e of body.querySelectorAll("h1,h2,h3,h4,h5,h6,script,style,template,nav")) e.remove();
      if (said(body) || body.querySelector("img[src],svg,math")) return text;
    }
    throw new IncompletePage(`NICE didn’t send this guideline’s chapter “${said(link)}”, so Ore didn’t add the guideline without it. Try again in a minute, or add its PDF from ${url}.`);
  }
  const el = maker(doc);
  const article = el("article");
  const name = said(head) + (now ? `: ${said(chapters[now]!)}` : "");
  article.append(el("h1", name), ...(now ? [] : [el("h2", said(chapters[0]!))]), chapter(doc, chapters.find((a) => path(a.getAttribute("href")!) === path(url)) ?? chapters[now]!));
  if (!now) for (const page of await Promise.all(chapters.slice(1).map(async (a) => {
    const at = new URL(a.getAttribute("href")!, url).href;
    const html = await fetch(at, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" }, signal: AbortSignal.timeout(15000) })
      .then((r) => r.status === 200 ? r.text() : "").catch(() => "");
    // A download cut short still parses, and reads as a chapter that ends there.
    const d = html.includes("</html>") ? parseHTML(html).document as unknown as Document : null;
    if (d && SOFT_HYPHEN.test(html)) removeSoftHyphens(d);
    return chapter(d, a).innerHTML;
  }))) article.insertAdjacentHTML("beforeend", page);
  // A link to a place in another chapter is one to a place here.
  for (const a of article.querySelectorAll('a[href*="/chapter/"]')) {
    const [page, at] = a.getAttribute("href")!.split("#");
    const place = at ?? page!.split("/").pop()!.toLowerCase();
    if (page!.toLowerCase().includes(`${new URL(url).pathname.toLowerCase()}/`) && article.querySelector(`[id="${place}"]`)) a.setAttribute("href", `#${place}`);
  }
  doc.title = name;
  for (const m of doc.querySelectorAll('meta[name="DC.Title"]')) m.remove();
  const published = doc.querySelector("main time[datetime]")?.getAttribute("datetime");
  if (published) doc.head.insertAdjacentHTML("beforeend", `<meta property="article:published_time" content="${published}">`);
  doc.body.replaceChildren(article);
  return "NICE";
}

/** A Stack Exchange question (Stack Overflow, Super User, Math…) as a Discourse topic comes in: the question as the
 *  text, then every answer on the page under its author, with its votes, whether it was accepted and its date (F2195).
 *  The reader kept about one answer in ten and the vote counts and badge tallies around them. Comments stay on the
 *  site. Returns the asker's name. */
function stackExchange(doc: Document, url: string): string | undefined {
  const question = doc.querySelector(".question[data-questionid]");
  const answers = [...doc.querySelectorAll(".answer[data-answerid]")];
  if (!question || !doc.querySelector("#answers")) return undefined;
  const mk = maker(doc);
  const bodyOf = (post: Element) => post.querySelector(".js-post-body");
  // A post whose words aren't where they were: the page's own reader has it, never the rest passed off as whole.
  if (![question, ...answers].every(bodyOf)) return undefined;
  for (const x of doc.querySelectorAll("aside.post-notice")) x.remove();
  // A post's last signature is who wrote it and when; one before it, who edited it last.
  const dateOf = (post: Element) => [...post.querySelectorAll(".post-signature .relativetime[title]")].pop()?.getAttribute("title") ?? undefined;
  const site = doc.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim() || new URL(url).host;
  const article = mk("article");
  article.append(mk("h1", doc.querySelector("#question-header h1")?.textContent?.trim() ?? doc.title));
  article.append(...bodyOf(question)!.childNodes);
  for (const a of answers) {
    const body = bodyOf(a)!;
    // An answer's own headings sit under its name, its highest one level down.
    const heads = [...body.querySelectorAll("h1, h2, h3, h4, h5, h6")];
    const down = 3 - Math.min(3, ...heads.map((h) => Number(h.tagName[1])));
    for (const h of down ? heads : []) {
      const under = mk(`h${Math.min(6, Number(h.tagName[1]) + down)}`);
      under.append(...h.childNodes);
      h.replaceWith(under);
    }
    const who = a.getAttribute("data-author-username")?.trim();
    article.append(mk("h2", who ? `Answer by ${who}` : "Answer"));
    const line = mk("p");
    const score = a.getAttribute("data-score");
    const date = dateOf(a)?.slice(0, 10);
    const said = [score && `${score} vote${score === "1" ? "" : "s"}`, a.classList.contains("accepted-answer") && "accepted"].filter(Boolean).join(" · ");
    line.append(said);
    if (date) line.append(said ? " · " : "", Object.assign(mk("a", date), { href: new URL(`/a/${a.getAttribute("data-answerid")}`, url).href }));
    if (line.textContent) article.append(line);
    article.append(...body.childNodes);
  }
  const next = doc.querySelector('#answers .s-pagination a[rel="next"]')?.getAttribute("href");
  if (next) {
    const rest = mk("p", "Later answers aren't here: ");
    rest.append(Object.assign(mk("a", `read them on ${site}`), { href: new URL(next, url).href }));
    article.append(rest);
  }
  // When it was asked: the page says it only beside the title and under the question, where no reader looks.
  const asked = dateOf(question)?.replace(" ", "T").match(/^[\dT:.Z-]+$/)?.[0];
  if (asked) doc.head?.insertAdjacentHTML("beforeend", `<meta property="article:published_time" content="${asked}">`);
  doc.body.replaceChildren(article);
  return question.getAttribute("data-author-username")?.trim() || undefined;
}

/** A PubMed Central article's head (F2196): the journal's name is a button that opens a menu, which the reader
 *  drops, so the citation began ". 2023 Aug 24;…"; each author's raised marks point to affiliations the page keeps
 *  folded away, so they go with the buttons that unfold them. */
function pubMedCentral(doc: Document) {
  for (const b of doc.querySelectorAll(".pmc-layout__citation .display-inline-block")) b.replaceWith(b.textContent?.trim() ?? "");
  for (const m of doc.querySelectorAll('.front-matter .cg sup, .front-matter .d-buttons, :is(.fig, .tw) > .text-right:has(> a[target="_blank"])')) m.remove();
  // A displayed equation is a table of two cells, the formula and its number.
  for (const table of doc.querySelectorAll("table.disp-formula")) {
    const formulas = table.querySelectorAll(".formula > math");
    const tex = formulas.length === 1 && table.querySelectorAll("tr").length === 1 && mathmlToTex(formulas[0]!)?.replace(/^\\begin\{matrix\} ([^]*) \\end\{matrix\}$/, (_, lines: string) => (/&|\\\\/.test(lines) ? `\\begin{aligned} ${lines} \\end{aligned}` : lines));
    if (!tex) continue;
    const p = doc.createElement("p");
    p.id = table.id;
    p.append(mathSpan(doc, tex + texTag(table.querySelector(".label")?.textContent), true));
    table.replaceWith(p);
  }
  // A figure's or a table's number is a heading over it, which the reader drops: it opens the caption.
  for (const n of doc.querySelectorAll(".obj_head")) {
    const caption = n.parentElement!.querySelector(":scope > figcaption, :scope > .caption");
    // A table's with no caption under it is a line: the reader takes the italics off a heading.
    const line = caption ? (caption.querySelector("p") ?? caption) : n.closest(".tw") && doc.createElement("p");
    line?.prepend(...n.childNodes, " ");
    if (caption) n.remove();
    else if (line) n.replaceWith(line);
  }
}

/** Where a paper is, and what the page that leads there calls it. */
export type Paper = { full?: string; pdf?: string; title?: string; author?: string; published?: string };

const BOOKSHELF_TEXT = '.body-content[itemprop="text"]';
const JOURNAL_TEXT = ".highwire-markup .fulltext-view, .highwire-markup .abstract-view";

/** Where the whole paper is, on a HighWire journal's page of its abstract (the page a DOI opens; bioRxiv, medRxiv): its
 *  page and its PDF; or the PDF a course's page shows, or a page of a paper's or a book's abstract names, under the name the
 *  page gives it. None on any other page. */
export function abstractOf(html: string, url: string): Paper | undefined {
  if (!/\babstract-view\b|\bpdf-viewer\b|citation_pdf_url/.test(html)) return undefined;
  const document = parseHTML(html).document as unknown as Document;
  const at = (name: string) => webAddress(document.querySelector(`meta[name="citation_${name}_url"]`)?.getAttribute("content"), url);
  // MIT OpenCourseWare's page of a lecture's slides: a line about them, and the PDF set in the page.
  const slides = document.querySelector(".resource-page-container .pdf-viewer") && document.querySelector('a.download-file[href$=".pdf"]');
  if (slides) return { pdf: webAddress(slides.getAttribute("href"), url) };
  if (document.querySelector(".article.fulltext-view")) return undefined;
  const [full, pdf] = [at("full_html"), at("pdf")];
  if (document.querySelector(".article.abstract-view")) return full || pdf ? { full, pdf } : undefined;
  // The PDF itself in a frame, or named to the viewer in it ("?file=…").
  const framed = Array.from(document.querySelectorAll("iframe[src]")).map((f) => webAddress(f.getAttribute("src"), url)).some((src) => src && [src, ...new URL(src).searchParams.values()].some((a) => webAddress(a, url)?.replace(/#.*/, "") === pdf?.replace(/#.*/, "")));
  // A page with the paper's own text beside its PDF is the paper.
  // (Its `citation_fulltext_html_url` says nothing: a press names its book's BibTeX file there, others the page itself.)
  // One that frames nothing holds an abstract at most (NBER, a journal, a book's page): the longest met was under 3,000 letters, the shortest paper 26,000.
  if (pdf && full !== url && (proseOf(document)?.length ?? 0) < (framed ? 10_000 : 4000)) return { full, pdf, title: citedTitle(document), author: citedAuthors(document), published: shownDate(document) };
  return undefined;
}

/** A paper on HighWire (bioRxiv, medRxiv and many journals), whose text is one block among the site's panels.
 *  Each reference is its citation, without the site's search buttons, and a list the marks in the text jump to. A table
 *  is only a link there ("View this table"); the site keeps each one's picture beside the figures'. */
function highWire(doc: Document, url: string): { author?: string } | undefined {
  const text = doc.querySelector(JOURNAL_TEXT);
  if (!text) return undefined;
  const picture = (src: string) => {
    const line = doc.createElement("p");
    line.appendChild(doc.createElement("img")).setAttribute("src", src);
    return line;
  };
  for (const x of text.querySelectorAll(".cit-extra, .ref-label, .highwire-figure-links, .cit-metadata > ol.duplicate")) x.remove();
  // A mark that is one number is a footnote's. Any other ("Reed et al., 2020", "1–3") is the sentence's own words, and
  // where most are, or on the abstract's page, which has no list, they all are, and the list stays a list.
  const marks = [...text.querySelectorAll("a.xref-bibr")];
  const words = marks.filter((m) => !/^\[?\d{1,3}\]?$/.test(m.textContent?.trim() ?? ""));
  const named = !text.querySelector("ol.cit-list") || words.length * 2 > marks.length;
  // The reader takes a raised number for one mark, and kept the first of several.
  for (const sup of named ? [] : text.querySelectorAll("sup")) {
    const its = [...sup.querySelectorAll("a.xref-bibr")];
    if (its.length > 1 && !its.every((m) => words.includes(m))) sup.replaceWith(...sup.childNodes);
  }
  for (const [i, item] of [...text.querySelectorAll("ol.cit-list > li")].entries()) {
    const back = item.querySelector(".rev-xref-ref");
    // One the text names only inside a range ("9–11") has no way back, and still holds its number.
    if (!named) item.id = back?.id || item.id || `ref-in-range-${i + 1}`;
    if (named) back?.remove();
    else back?.removeAttribute("id");
  }
  const listed = new Set([...text.querySelectorAll("ol.cit-list > li")].map((li) => `#${li.id}`));
  for (const m of marks) {
    if (named || words.includes(m) || !listed.has((m.getAttribute("href") ?? "").replace(/^[^#]*/, ""))) m.replaceWith(...m.childNodes);
    else m.classList.add("footnote-anchor");
  }
  // The reader takes blocks classed "ref-list" and "cit-metadata" for the page's own: the notes came in empty.
  const lists = named ? [] : [...text.querySelectorAll("ol.cit-list")];
  for (const x of text.querySelectorAll(".ref-list, .ref-list [class]")) x.removeAttribute("class");
  // Notes whatever share of them the text names one by one (`footnoteLists` asks for half): the rest were dropped, and
  // the numbers after them moved.
  for (const list of lists) notesBox(list);
  // A figure shows a small copy, linked to the full one, with its whole caption as the copy's description and the link's.
  for (const link of text.querySelectorAll(".fig-inline-img > a[href]")) {
    const full = link.getAttribute("href")!.replace(/\?.*$/, "");
    if (/\.(?:jpe?g|png|gif)$/i.test(full)) link.replaceWith(picture(full));
  }
  // A picture that waits for the page's script (an equation's), with a second copy for a reader with none.
  for (const wait of text.querySelectorAll("img.lazyload[data-src]")) {
    const img = doc.createElement("img");
    img.setAttribute("src", wait.getAttribute("data-src")!);
    if (wait.nextElementSibling?.tagName === "NOSCRIPT") wait.nextElementSibling.remove();
    wait.replaceWith(img);
  }
  const files = doc.querySelector('meta[name="HW.identifier"]')?.getAttribute("content")?.match(/^(\/.+)\.atom$/)?.[1];
  // A page added from a saved file names its own address.
  const site = [url, doc.querySelector('meta[name="citation_full_html_url"]')?.getAttribute("content")].find((u) => /^https?:/.test(u ?? ""));
  for (const links of text.querySelectorAll(".table[id] > .table-callout-links")) {
    const gone = doc.createElement("p");
    gone.appendChild(doc.createElement("em")).textContent = "A table was here. Open the original page to see it.";
    links.replaceWith(files && site ? picture(new URL(`/content${files}/${links.parentElement!.id}.large.jpg`, site).href) : gone);
  }
  // An equation set on its own line is a span mid-paragraph: the paragraph is cut around it.
  for (const x of text.querySelectorAll("p > span.disp-formula")) {
    const [line, rest] = [doc.createElement("p"), doc.createElement("p")];
    while (x.nextSibling) rest.append(x.nextSibling);
    x.parentElement!.after(line, rest);
    line.append(x);
  }
  // Named in the page's head, or else only under its title.
  const head = (name: string) => [...doc.querySelectorAll("meta[name]")].filter((m) => m.getAttribute("name")!.toLowerCase() === name).map((m) => m.getAttribute("content") ?? "");
  const shown = [...doc.querySelectorAll(".highwire-cite-authors .highwire-citation-author")].map((a) => [...a.querySelectorAll(".nlm-given-names, .nlm-surname")].map((n) => n.textContent?.trim()).join(" "));
  return { author: byline([head("dc.contributor"), head("citation_author"), shown].map((names) => names.map((n) => n.trim()).filter(Boolean)).find((names) => names.length) ?? []) };
}

/** Raised and lowered text the reader can show: it shows no raw HTML, so `10<sup>−4</sup>` read "10−4" and
 *  `H<sub>2</sub>O` "H2O". Digits and signs take their raised or lowered letters, as a PDF's powers do (D121); an
 *  ordinal's letters (1<sup>st</sup>) and a line of small print (`<sub>1. This code was…</sub>`) are plain text.
 *  A note's mark (a link, or the target of one) is left to the footnote readers. */
export function raisedText(doc: Document, marks = [...doc.querySelectorAll("sup, sub")]) {
  const french = /^fr\b/i.test(doc.documentElement.getAttribute("lang") ?? "");
  // A note's mark or target is one a link on the page leads to: Wikipedia gives every element an id.
  const led = new Set([...doc.querySelectorAll('a[href*="#"]')].map((a) => a.getAttribute("href")!.replace(/^[^#]*#/, "")));
  for (const el of marks) {
    // Gwern marks how long ago a year was, in small letters after it ("2008<sub>18ya</sub>"): it read as "200818ya".
    if (/^\d+ya$/.test((el.textContent ?? "").trim())) {
      el.remove();
      continue;
    }
    // Wikipedia's inline notices ("[neutrality is disputed]") are the site's, which the reader takes out.
    if (el.closest("math, pre, code, .noprint")) continue;
    // A sign the page sets as a formula ("1,2,†" on an author's name) is the sign.
    for (const m of el.querySelectorAll("math")) if (/^[*∗†‡§¶]$/.test(m.querySelector("mo, mi")?.textContent ?? "") && !m.querySelector("mrow")) m.replaceWith(m.querySelector("mo, mi")!.textContent!);
    const t = (el.textContent ?? "").trim();
    const before = el.previousSibling?.textContent ?? "";
    // Small print, links and all: never one set right against a word, a long power (2<sup>n log n + 1</sup>).
    if (/\s/.test(t) && t.length > 12 && !/\S$/.test(before)) {
      el.replaceWith(...el.childNodes);
      continue;
    }
    // A link that is only the mark, or leads to a note on the page; one around a formula ("CO<sub>2</sub>") is words.
    const link = el.closest("a");
    if (!t || (link && ((link.textContent ?? "").trim() === t || link.getAttribute("href")?.startsWith("#"))) || el.querySelector("a, sup, sub, img") || [el, ...el.querySelectorAll("[id]")].some((e) => e.id && led.has(e.id))) continue;
    // "2e" is second only in French: elsewhere 2<sup>e</sup> is a power.
    if (/^(?:st|nd|rd|th|er|re|e|ème|ST|ND|RD|TH|[.,]\d\d)$/.test(t) && (t !== "e" || french) && /\d$/.test(before)) {
      el.replaceWith(...el.childNodes);
      continue;
    }
    const kind = el.tagName.toLowerCase() as "sup" | "sub";
    // A power no letters are raised for, on a number or a variable (2<sup>n log n + O(1)</sup>), says it is one.
    const power = kind === "sup" && !t.startsWith(":") && /(?:^|[^\p{L}])\p{L}$|[\d)\]]$/u.test(before) && /[\p{L}\d]/u.test(t) && !/^(?:TM|SM|MD|\W*\[.*\]\W*)$/.test(t);
    // So is a variable's index with no lowered letter (x<sub>N</sub>), which read "xN".
    const index = kind === "sub" && /(?:^|[^\p{L}])\p{L}$/u.test(before) && /^[\p{L}\d]+$/u.test(t);
    const lowered = raised(kind, t);
    // A word under a variable ("M" with "control") is a formula: as "M_(control)", or "SDcontrol", it isn't what the page shows.
    const prev = el.previousSibling;
    let last: Node | null = prev;
    while (last?.lastChild) last = last.lastChild;
    const named = kind === "sub" && !lowered && /^\p{L}[\p{L}\d]*$/u.test(t) && (index ? before.at(-1)! : prev && /^(?:em|i)$/i.test(prev.nodeName) ? /^\p{L}{2,4}$/u.exec(before)?.[0] : undefined);
    // Its bold or italics would go from all they hold, and a heading or a link is its words.
    const held = el.closest("em, i, strong, b, a, h1, h2, h3, h4, h5, h6, title");
    const sole = held && /^(?:em|i)$/i.test(held.tagName) && held.textContent!.trim() === t ? held : undefined;
    if (named && last?.nodeType === 3 && last.textContent!.endsWith(named) && (last === prev || !last.parentElement!.closest("a")) && (!held || (/^(?:em|i)$/i.test(held.tagName) && held.textContent!.trim() === named + t))) {
      last.textContent = last.textContent!.slice(0, -named.length);
      if (!prev!.textContent && prev!.nodeType === 1) prev!.remove();
      el.replaceWith(mathSpan(doc, `${named.length > 1 ? `\\mathit{${named}}` : named}_{\\text{${t}}}`, false));
      continue;
    }
    const mapped = lowered ?? (power || index ? `${power ? "^" : "_"}${t.length > 1 ? `(${t})` : t}` : undefined);
    if (mapped) el.replaceWith(doc.createTextNode(mapped));
    // What has no such letters (the median in quantile<sub>0.5</sub>) is a formula too: the reader draws no HTML, so it read "quantile0.5".
    // So is one whose italics hold nothing else ("<em><sub>E</sub></em>"), and the event that doesn't happen (P<sub>~H</sub>).
    else if ((!held || sole) && /\S$/.test(sole ? sole.previousSibling?.textContent ?? "" : before) && /^[\p{L}\d .,:;/+–−*∗†‡§¶~¬|=()-]+$/u.test(t) && (kind === "sub" || /\d/.test(t))) (sole ?? el).replaceWith(mathSpan(doc, `{}${kind === "sub" ? "_" : "^"}{\\text{${t.replace(/~/g, "\\textasciitilde ")}}}`, false));
  }
}

/** A Hacker News thread as Defuddle's reader for it expects: names marked `.hnuser` (HN dropped the
 *  class, so every comment read as "[deleted]"), and no site after the title ("(example.com)").
 *  Returns the poster's name. */
function hackerNews(doc: Document, url: string): string | undefined {
  if (!/^https?:\/\/news\.ycombinator\.com\//.test(url)) return undefined;
  for (const a of doc.querySelectorAll('.comhead a[href^="user?id="], .subline a[href^="user?id="]')) a.classList.add("hnuser");
  for (const s of doc.querySelectorAll(".titleline .sitebit")) s.remove();
  // An "Ask HN" thread's title leads to the thread itself: its address stood above the question.
  for (const a of doc.querySelectorAll('.fatitem .titleline a[href^="item?id="]')) a.removeAttribute("href");
  // Only a thread has one poster: a list of stories has one per row. HN names are 2 to 15 of these.
  const name = /\/item\?id=/.test(url) ? doc.querySelector(".subline .hnuser")?.textContent?.trim() : undefined;
  return name && /^[\w-]{2,15}$/.test(name) ? name : undefined;
}

/** Letters the page's own writer saved twice over ("KÃ¶hler", "stateâ€dependent"), as they were meant. A page that writes
 *  about such letters keeps them. */
const HIGH = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
const SCRAMBLED = new RegExp(`Â(?:&nbsp;|[\\u00a0-\\u00bf])|Ã[\\u00a0-\\u00bf${HIGH}]|â€[\\u0080-\\u00bf${HIGH}]`, "g");
function unscrambled(html: string): string {
  if ((html.match(SCRAMBLED)?.length ?? 0) < 3 || /mojibake|double[- ]encod|windows-1252|cp1252/i.test(html)) return html;
  return html.replace(SCRAMBLED, (run) => {
    const bytes = [...run.replace("&nbsp;", "\u00a0")].map((c) => (HIGH.includes(c) ? 0x80 + HIGH.indexOf(c) : c.charCodeAt(0)));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
    } catch {
      return run;
    }
  });
}

/** `min`: the fewest characters a page's article holds before the plain reader is tried instead; a
 *  paste is all content, however short. */
export async function htmlToDoc(html: string, url: string, min = 200): Promise<WebDoc> {
  html = unscrambled(drawnPage(html, url) ?? html);
  // Defuddle deletes every zero-width joiner, which splits a joined emoji (👩🏽‍🔬 into 👩🏽🔬) and some Indic
  // letters: held as a private-use letter through it, then put back (Codex sweep 4).
  // Ruby flattened first, as in a Markdown file: Defuddle spaced its reading off, 東京 （ とうきょう ）.
  // `<image src>` is an `<img>` to every browser (a post of 37 drawings came in with none).
  // An attribute's name is read in any case by a browser, and only in small letters by the parser: a page from the nineties
  // (`<IMG SRC=…>`, `<A HREF=…>`) came in with no picture and no link.
  html = spanEnds(flattenRuby(whole(html))).replace(/<[a-z][\w-]*\s(?:"[^"<]*"|'[^'<]*'|[^"'<>])*>/gi, (tag) => (/\s[A-Z][A-Za-z-]*\s*=/.test(tag) ? tag.replace(/"[^"]*"|'[^']*'|(?<=\s)[A-Z][A-Za-z-]*(?=\s*=)/g, (m) => (/^["']/.test(m) ? m : m.toLowerCase())) : tag)).replace(/<image(?=\s[^>]*\bsrc=)/gi, "<img");
  if (SOFT_HYPHEN.test(html)) {
    const { document } = parseHTML(html);
    removeSoftHyphens(document as unknown as Document);
    html = document.toString();
  }
  const d = await readHtml(heldLines(html.replaceAll(ZWJ, HELD_ZWJ)), url, min);
  const back = (t: string | undefined) => t?.replaceAll(HELD_ZWJ, ZWJ).replaceAll(HELD_LINE, "");
  // A title its page wrote with codes twice over ("C&#x2B;&#x2B;"), and a gist named by its file, whose own heading says more.
  let title = back(d.title)!.replace(/&#(?:x([\da-f]{2,5})|(\d{2,6}));/gi, (_, h?: string, n?: string) => String.fromCodePoint(h ? parseInt(h, 16) : Number(n)));
  const first = /^https:\/\/gist\.github\.com\//.test(url) && /^\S+\.(?:md|markdown|txt)$/i.test(title) ? /^(?:#{1,3} \S+\.\w+\n+)?#{1,3} (.+)\n/.exec(back(d.markdown)!)?.[1] : undefined;
  if (first && !/[[\]!]/.test(first)) title = first.replace(/[*_`]/g, "").trim();
  return { ...d, title, author: back(d.author) ?? ownerAt(url), markdown: frameLinks(back(d.markdown)!) };
}
/** `<span><div></span>…</div>`: a browser passes over an end tag whose element holds an open box, and the parser closed the box
 *  with it, so the box's own end tag closed the article and the text after it fell outside (Grammarly: 2,500 words without a
 *  heading, a link or a picture, from the page's plain copy for search engines). */
function spanEnds(html: string): string {
  const open: string[] = [];
  return html.replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)(span|div|section|article|aside|main|header|footer|ul|ol|table|blockquote)(?=[\s>/])(?:"[^"]*"|'[^']*'|[^"'>])*>/gi, (all, _raw, end: string | undefined, name: string | undefined) => {
    if (!name) return all;
    const tag = name.toLowerCase();
    if (!end) { if (!all.endsWith("/>") || tag !== "span") open.push(tag); return all; }
    const at = open.lastIndexOf(tag);
    if (tag === "span") {
      if (at < 0 || at < open.length - 1) return at < 0 ? all : "";
      open.pop();
    } else if (at >= 0) open.length = at;
    return all;
  });
}
/** A page may leave out its `<html>`, `<head>` and `<body>` tags (HTML allows it: Eloquent JavaScript, Automate the
 *  Boring Stuff). linkedom doesn't put them back as a browser does, so no reader found the text: the page was refused, or
 *  only its code came in. The body starts, as in a browser, at the first thing that isn't the head's. */
function whole(html: string): string {
  if (!html.trim()) return html;
  const root = html.match(/<html\b[^>]*>/i)?.[0];
  if (/<(?:body|frameset)\b/i.test(html)) return root ? html : html.replace(/^(?:\s*<!doctype[^>]*>)?/i, "$&<html>");
  const head = html.match(/^(?:\s+|<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?(?:html|head)\b[^>]*>|<(?:meta|link|base)\b[^>]*>|<(title|script|style|noscript)\b[\s\S]*?<\/\1\s*>)+/i)?.[0] ?? "";
  return `<!doctype html>${root ?? "<html>"}<head>${head.replace(/<!doctype[^>]*>|<\/?(?:html|head)\b[^>]*>/gi, "")}</head><body>${html.slice(head.length)}`;
}
const ZWJ = "\u200d";
const HELD_ZWJ = "\ufdd0";
/** Two empty lines or more in a row inside code (between Python's functions) came out as one: the reader of the page closes
 *  them up, so each is held by a sign of its own until the text is done. */
const HELD_LINE = "\uE0B7";
const heldLines = (html: string) => {
  const pres = html.match(/<pre\b[\s\S]*?<\/pre>/gi) ?? [];
  // A page that is all one block or a few (an RFC) is text.
  if (!pres.length || pres.join("").length > html.length * 0.6) return html;
  return html.replace(/<pre\b[\s\S]*?<\/pre>/gi, (pre) =>
    pre.replace(/(?<=[^\s>]|<\/\w+>)(?:[ \t]*\n){3,}(?!\s*(?:<\/\w+>\s*)*$)/g, (run) => `\n${`${HELD_LINE}\n`.repeat(run.split("\n").length - 2)}`));
};
/** A Claude Academy lesson's video card: its line of title and length and its Summary/Transcript
 *  switch belong to the player, which the reader draws itself; the video's summary is the lesson's text. */
function videoCards(doc: Document) {
  for (const card of doc.querySelectorAll("[data-living-video]")) {
    card.querySelector('[role="radiogroup"]')?.remove();
    const title = card.getAttribute("data-title");
    if (title) [...card.querySelectorAll("p")].find((p) => p.textContent?.startsWith(title))?.remove();
  }
}

/** A tweet Substack embeds in a post is one link wrapped round its avatar, name, text, quoted tweet, date and
 *  "2 Reposts · 10 Likes" (F955): read as a link, the post's quote came in as a feed of likes. It becomes a quote
 *  of who said what, its pictures, the tweet it quotes, and its date linked to the tweet. Avatars and counts go. */
function embeddedTweets(doc: Document) {
  const tok = (el: Element, prefix: string) => (el.getAttribute("class") ?? "").split(/\s+/).some((c) => c.startsWith(prefix));
  const mk = maker(doc);
  // One tweet's own parts, not those of the tweet it quotes (in `.elevatedTheme-…`).
  const own = (root: Element, sel: string) => [...root.querySelectorAll(sel)].filter((e) => !e.parentElement?.closest('[class*="elevatedTheme"]') || root.closest('[class*="elevatedTheme"]'));
  const quote = (root: Element) => {
    const q = mk("blockquote");
    const name = own(root, "span").find((s) => tok(s, "weight-semibold"));
    const handle = name?.nextElementSibling?.textContent?.replace(/\s+/g, "").replace(/^@?/, "@");
    if (name) q.append(mk("p", `${name.textContent?.trim()}${handle && handle !== "@" ? ` (${handle})` : ""}`));
    for (const t of own(root, "div").filter((d) => tok(d, "text-"))) for (const para of (t.textContent ?? "").split(/\n\s*\n/)) if (para.trim()) q.append(mk("p", para.trim()));
    // Its pictures: the avatars sit in round boxes beside the name.
    for (const img of own(root, "img").filter((i) => !i.closest('[class*="borderRadius-full"]'))) {
      const src = img.getAttribute("src");
      if (src) q.append(Object.assign(mk("img"), { src, alt: img.getAttribute("alt") ?? "" }));
    }
    return q;
  };
  for (const a of [...doc.querySelectorAll('a[data-component-name="Twitter2ToDOM"]')]) {
    const card = a.querySelector('[class*="twitter-embed"]') ?? a;
    const q = quote(card);
    const inner = card.querySelector('[class*="elevatedTheme"]');
    if (inner) q.append(quote(inner));
    const when = [...card.querySelectorAll("span")].map((s) => s.textContent?.trim() ?? "").find((t) => /\d{1,2}:\d{2}\s*[AP]M\s*·/.test(t));
    const href = a.getAttribute("href");
    if (href) {
      const p = mk("p");
      p.append(Object.assign(mk("a", when || href), { href }));
      q.append(p);
    }
    a.replaceWith(q);
  }
}

/** A post Substack shows as a card in another ("Here are the previous parts:"), which the reader dropped whole: its title, linked. */
function embeddedPosts(doc: Document) {
  for (const card of doc.querySelectorAll('[data-component-name="DigestPostEmbed"]')) {
    const link = card.querySelector("a[href]:has(h1, h2, h3, h4)");
    if (!link) continue;
    const p = doc.createElement("p");
    p.append(Object.assign(doc.createElement("a"), { href: link.getAttribute("href")!, textContent: link.textContent!.trim() }));
    card.replaceWith(p);
  }
}

/** A magazine's pull quote, a sentence of the text set large between two others: it goes where its article says it too, word for word. */
function pullQuotes(doc: Document) {
  const words = (e: Element) => e.textContent!.replace(/[‘’“”"']/g, "").replace(/\s+/g, " ").trim().replace(/[.,;:…]+$/, "").toLowerCase();
  const own = (e: Element) => e.closest("article, main");
  const hides = (e: Element) => e.matches('[hidden], [aria-hidden="true"]') || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(e.getAttribute("style") ?? "");
  const hidden = (p: Element) => {
    for (let e: Element | null = p; e; e = e.parentElement) if (hides(e)) return true;
    return [...p.querySelectorAll("*")].some(hides);
  };
  for (const quote of doc.querySelectorAll('[class*="pullquote" i], [class*="pull-quote" i]')) {
    const said = words(quote);
    // A few words, or a number, stand in many a paragraph that doesn't say this one.
    if ((said.match(/[\p{L}\p{N}]+/gu) ?? []).length < 5 || quote.querySelector("img, picture, svg, video, audio, iframe, table")) continue;
    const again = Array.from(doc.querySelectorAll("p")).some((p) => own(p) === own(quote) && !quote.contains(p) && !p.contains(quote) &&
      !p.closest("header, footer, aside, nav, template") &&
      words(p).split(said).some((_, i, parts) => i > 0 && !/[\p{L}\p{N}−+±-]$/u.test(parts[i - 1]!) && !/^[\p{L}\p{N}%]/u.test(parts[i]!)) && !hidden(p));
    if (again) quote.remove();
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const SHOWN: [RegExp, (m: RegExpMatchArray) => [string, string, string?]][] = [
  [/\b(\d{4})-(\d{2})-(\d{2})(?:\b|T)/, (m) => [m[1]!, m[2]!, m[3]]],
  // As a journal's tag writes it, "2026/02/15".
  [/^\s*(\d{4})\/(\d{1,2})\/(\d{1,2})\s*$/, (m) => [m[1]!, m[2]!, m[3]]],
  [new RegExp(`\\b${DAY}\\s+${MON},?\\s+(\\d{4})\\b`, "i"), (m) => [m[3]!, m[2]!, m[1]]],
  [new RegExp(`\\b${MON}\\s+${DAY},?\\s+(\\d{4})\\b`, "i"), (m) => [m[3]!, m[1]!, m[2]]],
  // Year first, as a journal's own tag writes it (PubMed Central's "2023 Aug 24", or "2013 Apr").
  [new RegExp(`\\b(\\d{4})\\s+${MON}\\s+${DAY}\\b`, "i"), (m) => [m[1]!, m[2]!, m[3]]],
  [new RegExp(`^\\s*(\\d{4})\\s+${MON}\\s*$`, "i"), (m) => [m[1]!, m[2]!]],
  [new RegExp(`^\\s*${MON},?\\s+(\\d{4})\\s*$`, "i"), (m) => [m[2]!, m[1]!]],
  [/^\s*(\d{4})-(\d{2})\s*$/, (m) => [m[1]!, m[2]!]],
];

/** The date a page shows under its title when its metadata names none (paulgraham.com's "July 2023", LessWrong's
 *  "6th Aug 2021", Distill's byline, ai-2027.com's "Published April 3rd 2025"): read before the extractor, which
 *  drops such lines as the page's. Only a short line between the title and the first paragraph of prose counts, so
 *  a date the text talks about never becomes the page's. A month and year is kept as just that ("2023-07"). */
export function shownDate(document: Document): string | undefined {
  // The scholarly and Dublin Core tags (gwern.net, journals) say it where the extractor doesn't look.
  for (const name of ["citation_publication_date", "citation_date", "citation_online_date", "dc.date.issued", "dcterms.issued", "dc.date"]) {
    const v = document.querySelector(`meta[name="${name}" i]`)?.getAttribute("content");
    const iso = v && dateIn(v);
    if (iso) return iso;
  }
  const all = Array.from(document.body?.querySelectorAll("*") ?? []);
  const away = (el: Element) => !!el.closest("nav, script, style, svg, aside, footer, [class*=comment i]") || (!!el.closest("header:not(article header)") && !el.closest("header")!.contains(h1 ?? null));
  const short = (t: string) => t.split(" ").length <= 12;
  const ownText = (el: Element) => Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => (n.textContent ?? "").replace(/\s+/g, " ").trim());
  const isProse = (t: string) => !short(t) && /[.?!]/.test(t);
  // From the title, or with no title from the block that holds the first prose (paulgraham.com's text runs on in
  // one element, its date first), so a site's banner never gives a page its date.
  // The title set a level down, under the site's own name as the first heading (kentcdodds.com).
  const flat = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
  const title = flat(document.querySelector("title"));
  const named = title && !all.some((e) => e.tagName === "H1" && flat(e) && title.startsWith(flat(e))) ? all.find((e) => e.tagName === "H2" && flat(e) && title.startsWith(flat(e))) : undefined;
  const h1 = named ?? document.querySelector("article h1, main h1") ?? document.querySelector("h1");
  // A line that is only a date, right over the title (OpenAI's posts).
  for (const box of [h1?.previousElementSibling, h1?.parentElement?.previousElementSibling])
    for (const e of box ? [box, ...box.querySelectorAll("*")] : []) {
      const t = flat(e);
      if (!away(e) && t.length < 24 && /^(?:\d{1,2} )?\p{Lu}\p{L}+\.? (?:\d{1,2}(?:st|nd|rd|th)?,? )?\d{4}$/u.test(t) && dateIn(t)) return dateIn(t);
    }
  const first = h1 ? undefined : all.find((el) => !away(el) && ((el.matches("p") && isProse((el.textContent ?? "").replace(/\s+/g, " ").trim())) || ownText(el).some(isProse)));
  const start = h1 ?? (first && (ownText(first).some(isProse) ? first : first.parentElement));
  if (!start) return undefined;
  // A table above the text is data, not a byline, unless the text itself is laid out in that table.
  const table = start.closest("table");
  for (const el of all.slice(all.indexOf(start) + (h1 ? 1 : 0))) {
    // A title figure's caption (Distill's) is not yet the text.
    if (away(el) || el.closest("figure, .thumb") || (el.closest("table") && el.closest("table") !== table)) continue;
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (el !== start && el.matches("p") && isProse(text)) break;
    const own = ownText(el);
    const prose = own.findIndex(isProse);
    for (const t of [el.matches("time[datetime]") ? el.getAttribute("datetime")! : "", short(text) ? text : "", ...(prose < 0 ? own : own.slice(0, prose))]) {
      const iso = t && short(t) ? dateIn(t) : undefined;
      if (iso) return iso;
    }
    if (prose >= 0) break;
  }
  if (!h1) return undefined;
  // A line that says it is the date ("Published April 3rd 2025"; ai-2027.com's sits under its introduction): only in
  // the title's own part, before the next heading and inside its article, never in a list of other posts.
  const article = h1.closest("article");
  const after = all.slice(all.indexOf(h1) + 1);
  const next = after.findIndex((el) => el.matches("h2"));
  for (const el of next < 0 ? after : after.slice(0, next)) {
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (away(el) || (article && !article.contains(el)) || !/^(published|posted|written|dated)\b/i.test(text) || !short(text)) continue;
    const iso = dateIn(text);
    if (iso) return iso;
  }
  return undefined;
}

/** The first date in a short line, as ISO: a day, or a month and year when that is all it says. */
function dateIn(text: string): string | undefined {
  for (const [re, parts] of SHOWN) {
    const m = text.match(re);
    if (!m) continue;
    const [y, mo, d] = parts(m);
    const month = /^\d+$/.test(mo) ? Number(mo) : MONTHS.indexOf(mo.slice(0, 3).toLowerCase()) + 1;
    const day = d === undefined ? undefined : Number(d);
    // A day the month doesn't have ("February 31") is no date: Date.parse would roll it into March.
    const real = new Date(Date.UTC(Number(y), month - 1, day ?? 1));
    if (month < 1 || month > 12 || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== (day ?? 1)) continue;
    const iso = `${y}-${String(month).padStart(2, "0")}${day === undefined ? "" : `-${String(day).padStart(2, "0")}`}`;
    if (Date.parse(iso) > Date.now()) continue;
    return iso;
  }
  return undefined;
}

// SVG's own mixed-case names, which an HTML parser lowercases: a saved drawing needs them back to draw.
const SVG_NAMES = ["altGlyph", "animateMotion", "animateTransform", "clipPath", "feBlend", "feColorMatrix", "feComponentTransfer", "feComposite", "feConvolveMatrix", "feDiffuseLighting", "feDisplacementMap", "feDistantLight", "feDropShadow", "feFlood", "feFuncA", "feFuncB", "feFuncG", "feFuncR", "feGaussianBlur", "feImage", "feMerge", "feMergeNode", "feMorphology", "feOffset", "fePointLight", "feSpecularLighting", "feSpotLight", "feTile", "feTurbulence", "foreignObject", "linearGradient", "radialGradient", "textPath"];
const SVG_NAME = new RegExp(`(</?)(${SVG_NAMES.join("|")})(?=[\\s/>])`, "gi");
const SVG_CASE = new Map(SVG_NAMES.map((n) => [n.toLowerCase(), n]));

/** A drawing set in the page as `<svg>` is a picture of the text, saved beside it like any image; an icon (small,
 *  hidden from screen readers, or inside a link or button) is the page's decoration and goes. The extractor would
 *  otherwise leave the drawing's markup in the text (ai-2027.com's charts, Quanta's logo). A frame with no web page
 *  of its own (`about:blank`, MDN's live samples drawn by a script) goes too. Returns the drawings, to save.
 *  A drawing styled by the page's stylesheet is saved without it, so its colors can differ from the page's. */
function drawings(document: Document, url: string, spent: number): Asset[] {
  const assets: Asset[] = [];
  let total = spent;
  const web = (v: string | null) => {
    try {
      return !!v && /^https?:$/.test(new URL(v, url).protocol);
    } catch {
      return false;
    }
  };
  for (const f of Array.from(document.querySelectorAll("iframe"))) {
    const src = [f.getAttribute("src"), f.getAttribute("data-src")].find(web);
    if (!src) {
      f.remove();
      continue;
    }
    f.setAttribute("src", new URL(src, url).href);
    // A Datawrapper chart has a picture of itself at its own address: the chart comes in as that, not as a link.
    const chart = /^(https:\/\/datawrapper\.dwcdn\.net\/\w+)\//.exec(f.getAttribute("src")!)?.[1];
    if (!chart) continue;
    const img = document.createElement("img");
    img.setAttribute("alt", f.getAttribute("title") ?? f.getAttribute("aria-label") ?? "Chart");
    img.setAttribute("src", `${chart}/full.png`);
    f.replaceWith(img);
  }
  for (const svg of Array.from(document.querySelectorAll("svg"))) {
    if (!svg.isConnected || svg.parentElement?.closest("svg, math") || svg.closest("math, mjx-container, .katex, .MathJax")) continue;
    const box = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
    const style = svg.getAttribute("style") ?? "";
    const size = (a: string, i: number) => parseFloat(svg.getAttribute(a) ?? "") || parseFloat(style.match(new RegExp(`(?:^|;)\\s*${a}\\s*:\\s*([\\d.]+)px`))?.[1] ?? "") || box[i] || 0;
    const w = size("width", 2), h = size("height", 3);
    // A drawing a script has yet to fill, or a hidden sheet of shapes for others to use, shows nothing.
    const empty = !svg.querySelector("path, rect, circle, line, polyline, polygon, ellipse, text, image, use") || /display\s*:\s*none/.test(style);
    // A drawing with no words and no size of its own, only the one the page's style gives it (an arrow laid over a
    // figure, a pictogram drawn in a 100-unit box), is the page's decoration. A chart labels what it draws, and an
    // exported figure (matplotlib, Inkscape) states its size.
    const labeled = Array.from(svg.querySelectorAll("text, foreignObject")).some((t) => /\p{L}|\d/u.test(t.textContent ?? ""));
    const stated = (a: string) => parseFloat(svg.getAttribute(a) ?? "") || parseFloat(style.match(new RegExp(`(?:^|;)\\s*${a}\\s*:\\s*([\\d.]+)px`))?.[1] ?? "");
    const icon = empty || (!labeled && !(stated("width") && stated("height"))) || (w && w <= 48) || (h && h <= 48) || svg.closest("a, button, label, [role=button]") || /^(true|presentation|none)$/.test(svg.getAttribute("aria-hidden") ?? svg.getAttribute("role") ?? "") || /icon/i.test(svg.getAttribute("class") ?? "");
    if (!icon && !svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    // Words laid over a drawing as HTML (an arXiv chart's axes and legend) are drawn only where they say they are HTML, each
    // in the middle of its place, as the page's stylesheet has them.
    for (const words of svg.querySelectorAll("foreignObject > *")) {
      words.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
      if (words.matches(".ltx_foreignobject_container")) words.setAttribute("style", `display:flex;align-items:center;justify-content:center;height:100%${words.querySelector(".ltx_minipage") ? "" : ";white-space:nowrap"}`);
      for (const math of words.querySelectorAll("math")) math.setAttribute("xmlns", "http://www.w3.org/1998/Math/MathML");
    }
    const xml = svg.outerHTML.replace(SVG_NAME, (_, open: string, name: string) => open + SVG_CASE.get(name.toLowerCase())).replace(/<(br|hr|img|input|wbr)\b([^>]*?)\/?>/gi, "<$1$2/>");
    const data = new TextEncoder().encode(xml);
    if (icon || data.length > MAX_IMAGE || total + data.length > MAX_TOTAL) {
      svg.remove();
      continue;
    }
    total += data.length;
    const asset = { name: assetName(data, "svg"), data };
    assets.push(asset);
    const img = document.createElement("img");
    img.setAttribute("alt", (svg.querySelector("title")?.textContent ?? svg.getAttribute("aria-label") ?? "").trim());
    img.setAttribute("src", HELD + asset.name);
    svg.replaceWith(img);
  }
  return assets;
}

/** A page that is plain text in `<pre>` (an RFC at rfc-editor.org, a mailing list's archive, an old manual): no
 *  reader finds prose in it, so it was refused as "almost no text". It is read as the plain text it is. */
function prePage(html: string, url: string): WebDoc | undefined {
  if (!/<pre\b/i.test(html)) return undefined;
  const { document } = parseHTML(html);
  const pres = [...document.querySelectorAll("pre")].filter((p) => !p.parentElement?.closest("pre"));
  // A block marked with its language is code, however much of the page it is.
  if (document.querySelector("pre[class*=language-], pre[class*=highlight], pre.sourceCode, pre code[class*=language-], pre code.hljs")) return undefined;
  const size = (el?: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").length;
  const inPre = pres.reduce((n, p) => n + size(p), 0);
  // Its scripts are not its text: they hid that a page is all one memo (datatracker's RFCs, saved as 96 blocks of code).
  for (const el of document.querySelectorAll("script, style, template")) el.remove();
  // The whole page's text: a page whose markup the parser reads oddly has a body with none of it (react.dev).
  const all = Math.max(size(document.body), size(document.documentElement));
  if (inPre < 1000 || inPre < all * 0.9) return undefined;
  // Headings of the page's own between the blocks (a man page's) are its outline, for the page's own reader.
  if ([...document.querySelectorAll("h1, h2, h3")].filter((h) => !h.closest("pre")).length > 2) return undefined;
  // Each block is a page where the text is paged: its running head and foot go as a text file's do.
  const plain = plainText(pres.map((p) => p.textContent ?? "").join(pres.length >= 4 ? "\f\n" : "\n\n"), escapeMarkdown);
  // Markdown shown as it is typed (a README in a <pre>) is for the page's own reader, as before.
  if (plain.markdown) return undefined;
  const title = document.querySelector("pre .h1")?.textContent ?? plain.title ?? document.querySelector("title")?.textContent;
  return { title: title?.replace(/\s+/g, " ").trim() || url, author: cleanAuthor(plain.author), published: plain.published, markdown: plain.body };
}

/** An article a Next.js page sends only in its script's data, for the browser to draw (DigitalOcean's tutorials: the page
 *  itself held the site's promotions, which were saved in its place): the longest text the data files under this page's
 *  own name, when it is Markdown with an outline and none of it is on the page. */
function sentArticle(html: string, url: string, kind: "markdown" | "html" = "markdown"): string | undefined {
  if (!html.includes("self.__next_f.push")) return undefined;
  // An old link may have been sent on to the page's new address, so its title says which article it is too.
  const slug = URL.parse(url)?.pathname.split("/").filter(Boolean).at(-1);
  const titled = html.match(/<title[^>]*>([^<]+)/i)?.[1]?.trim() ?? "";
  const named = (near: string) => (!!slug && near.includes(`"${slug}"`)) || [...near.matchAll(/"title":"((?:[^"\\]|\\.){6,})"/g)].some((m) => titled.startsWith(m[1]!));
  let data = "";
  for (const m of html.matchAll(/self\.__next_f\.push\((\[1,"(?:[^"\\]|\\.)*"\])\)/g)) {
    try {
      data += (JSON.parse(m[1]!) as [number, string])[1];
    } catch {}
  }
  // A long text is a row of its own: its number, "T", its size in bytes, a comma.
  const utf8 = new TextEncoder(), bytes = utf8.encode(data);
  let best = "", read = 0, at = 0;
  for (const m of data.matchAll(/(?:^|\n|(?<=[\]}"]))([0-9a-f]+):T([0-9a-f]+),/g)) {
    const start = m.index! + m[0].length;
    at += utf8.encode(data.slice(read, start)).length;
    read = start;
    const text = new TextDecoder().decode(bytes.subarray(at, at + parseInt(m[2]!, 16)));
    // Another article's text (the next one to read) is there too: this page's is named beside it.
    const used = data.indexOf(`"$${m[1]}"`);
    if (used < 0 || !named(data.slice(Math.max(0, used - 2000), used + 500))) continue;
    if (text.length > best.length) best = text;
  }
  if (best.length < 1500) return undefined;
  if (kind === "html" ? !/^\s*<(?:p|h[1-6]|div|article|section)\b/i.test(best) || (best.match(/<p\b/gi) ?? []).length < 4 : (best.match(/^#{1,4} \S/gm) ?? []).length < 2 || /^\s*[<{[]/.test(best)) return undefined;
  if (kind === "html") best = best.replace(/<[^>]+>/g, (t) => t.replace(/\s+/g, " "));
  const flat = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ");
  const words = flat(best.replace(kind === "html" ? /<[^>]+>/g : /(?<=\])\([^)]*\)/g, " "));
  const page = flat(html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]+>/gi, " "));
  if ([0.3, 0.5, 0.7].some((f) => page.includes(words.slice(Math.floor(words.length * f)).slice(0, 60).trim()))) return undefined;
  if (kind === "html") return best;
  // DigitalOcean's own marks: a word to change in a command, what a block of code is, a boxed note's edges.
  return best.replace(/<\^>/g, "").replace(/^```(?:super_user|command|custom_prefix\(.*?\))$/gm, "```bash").replace(/^(```.*\n)(?:\[(?:label|secondary_label|environment) .*\]\n)+/gm, "$1").replace(/^<\$>(?:\[\w+\])?[ \t]*\n?/gm, "").trim();
}

/** Simple Markdown as HTML: headings, lists, links, bold and italics, and notes kept as "[1](#footnote1)" and "**1.** … [↩](#…)". */
function essayHtml(md: string): string {
  const line = (s: string) => s.replace(/\[(\d+)\]\(#footnote\d*\)/g, '<sup id="fnref:$1"><a href="#fn:$1">$1</a></sup>')
    .replace(/!\[([^\]\n]*)\]\((https?:[^)\s"]+)\)/g, '<img alt="$1" src="$2">').replace(/\[([^\]\n]+)\]\((https?:[^)\s"]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, "<strong>$1</strong>").replace(/(?<![*\w])[*_](\S(?:[^*_\n]*\S)?)[*_](?![*\w])/g, "<em>$1</em>");
  const notes: string[] = [];
  const body = md.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const note = /^\*\*(\d+)\.\*\* ([\s\S]*?)\s*\[↩\uFE0E?\]\(#[^)]*\)$/.exec(p);
    if (note) return notes.push(`<li id="fn:${note[1]}"><p>${line(note[2]!)}</p></li>`), "";
    const head = /^(#{1,5}) +(.+)$/.exec(p);
    if (head) return `<h${head[1]!.length}>${line(head[2]!)}</h${head[1]!.length}>`;
    const items = p.split("\n"), mark = [/^[-*+] +/, /^\d+[.)] +/].findIndex((m) => items.every((i) => m.test(i)));
    if (mark >= 0) return `<${mark ? "ol" : "ul"}>${items.map((i) => `<li>${line(i.replace(/^\S+ +/, ""))}</li>`).join("")}</${mark ? "ol" : "ul"}>`;
    return p.startsWith("&gt;") || p.startsWith(">") ? `<blockquote><p>${line(p.replace(/^(?:&gt;|>) ?/gm, ""))}</p></blockquote>` : `<p>${line(p)}</p>`;
  }).join("").replace(/<h\d>(?:Foot)?notes<\/h\d>$/i, "").replace(/<h\d>(?:Foot)?notes<\/h\d>(?=<h\d)/i, "");
  return body + (notes.length ? `<div id="footnotes"><ol>${notes.join("")}</ol></div>` : "");
}

/** The page as it would be with what its own data holds written in it, where the browser draws it and the page sends none:
 *  an older DigitalOcean tutorial (HTML in the script's data), and Y Combinator's library, whose talks come with a whole
 *  transcript and were refused as empty. */
function drawnPage(html: string, url: string): string | undefined {
  const head = html.match(/<head\b[\s\S]*?<\/head>/i)?.[0].replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "") ?? "";
  const made = (head: string, body: string) => `<!doctype html><html>${head}<body><article>${body}</article></body></html>`;
  const sent = sentArticle(html, url, "html");
  if (sent) return made(head, sent);
  const data = /^(?:www\.)?ycombinator\.com$/.test(URL.parse(url)?.hostname ?? "") ? parseHTML(html).document.querySelector("[data-page]")?.getAttribute("data-page") : undefined;
  if (!data) return undefined;
  try {
    const a = (JSON.parse(data) as { props?: { article?: { title?: string; content?: string; transcript?: string; author?: string; authors?: { name?: string }[]; created_at?: string; youtube_id?: string } } }).props?.article;
    // An essay there is Markdown, and has no transcript.
    const essay = !a?.transcript && (a?.content?.length ?? 0) > 1500;
    if (!a?.title || (!essay && (!a.transcript || a.transcript.length < 1000))) return undefined;
    const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const paragraphs = (s: string) => s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${safe(p)}</p>`).join("");
    const by = ((a.authors ?? []).map((n) => n.name).filter(Boolean).join(", ") || a.author || "").replace(/"/g, "&quot;");
    return made(`<head><title>${safe(a.title)}</title><meta name="author" content="${by}"><meta property="article:published_time" content="${/^[\dT:.Z-]+$/.test(a.created_at ?? "") ? a.created_at : ""}"></head>`, `<h1>${safe(a.title)}</h1>${essay ? essayHtml(safe(a.content!)) : paragraphs(a.content ?? "") + paragraphs(a.transcript!)}`);
  } catch {
    return undefined;
  }
}

/** What a page holds to read: the length of its paragraphs, list items, cells and code outside its menus, asides, forms
 *  and comments, and the smallest block that holds nearly all of them. */
export function proseOf(doc: Document): { length: number; main: Element } | undefined {
  const BLOCK = "p, li, pre, blockquote, dd, td";
  const APART = 'nav, aside, footer, header, form, [hidden], [aria-hidden="true"], [role="navigation"], ' + ["comment", "repl", "related", "recommend", "more", "post-list", "promo", "teaser"].map((w) => `[class*="${w}" i], [id*="${w}" i]`).join(", ");
  // A list of other pages, each entry opening with its link, is not the page's prose. Its entries may be cards of any
  // tag, each headed by that link: a thread's replies open with who wrote them, a section's heading links to itself.
  const kind = (el: Element) => `${el.tagName} ${(el.getAttribute("class") ?? "").replace(/\d+/g, "")}`;
  const isCard = (el: Element) => !!el.className && !!el.querySelector("h1, h2, h3, h4, h5, h6")?.querySelector('a[href]:not([href*="#"])') && Array.from(el.parentElement!.children).filter((c) => kind(c) === kind(el)).length > 4;
  const cards = new Map<Element, boolean>();
  const card = (el: Element) => {
    for (let up = el.parentElement; up?.parentElement; up = up.parentElement) {
      if (!cards.has(up)) cards.set(up, isCard(up));
      if (cards.get(up)) return up;
    }
  };
  const listed = (el: Element) => {
    const item = el.closest("li, article");
    const entry = item ?? card(el);
    // A card may open with its picture, which links there too.
    const link = (item ?? entry?.querySelector("h1, h2, h3, h4, h5, h6"))?.querySelector("a[href]");
    return !!link && !link.getAttribute("href")!.startsWith("#") && (link.textContent ?? "").trim() !== "" && (entry!.textContent ?? "").trim().startsWith(link.textContent!.trim()) && entry!.parentElement!.children.length > 4;
  };
  const held = new Map<Element, number>();
  let length = 0;
  for (const el of Array.from(doc.querySelectorAll(BLOCK))) {
    if (el.closest(APART) || el.querySelector(BLOCK) || listed(el)) continue;
    const n = (el.textContent ?? "").replace(/\s+/g, " ").trim().length;
    length += n;
    for (let up = el.parentElement; up; up = up.parentElement) held.set(up, (held.get(up) ?? 0) + n);
  }
  let main = doc.body as Element | undefined;
  for (let next = main; next; next = Array.from(main!.children).find((c) => (held.get(c) ?? 0) >= length * 0.9)) main = next;
  return main && length ? { length, main } : undefined;
}
/** Markdown's length as read: without its links' addresses, which can outweigh the words. */
export const plainLength = (md: string) => md.replace(/\]\([^)]*\)/g, "]").replace(/\s+/g, " ").length;

async function readHtml(html: string, url: string, min: number): Promise<WebDoc> {
  if (!html.trim() && /^https?:/.test(url)) throw new Error(`${URL.parse(url)?.host} answered with an empty page: some sites only answer a web browser. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
  if (!html.trim()) throw new Error("This HTML file is empty. Open the page in your browser and save a fresh copy, or paste its text here.");
  // A chat shared from Claude, as the browser drew it.
  const chat = chatMarkdown(html);
  if (chat) return { title: chat.title || url, author: "Claude", published: chat.published, markdown: chat.markdown, chat: "claude" };
  // A Notion page as the browser drew it (added from the tab, or reimported from its copy).
  const notion = notionMarkdown(html, url);
  if (notion) {
    const title = parseHTML(html).document.querySelector("title")?.textContent?.trim();
    return { title: title || url, markdown: unlinkFileNames(notion) };
  }
  const drawnText = markdeep(html, url);
  if (drawnText) return { ...drawnText, title: drawnText.title || parseHTML(html).document.querySelector("title")?.textContent?.trim() || url };
  const deck = speakerDeck(html, url);
  const pre = prePage(html, url);
  if (pre) return pre;
  if (deck) return deck;
  const { document } = parseHTML(html);
  const drawn = pdfPage(document as unknown as Document, html);
  if (drawn) return { title: document.querySelector("title")?.textContent?.trim() || drawn.title || url, markdown: drawn.markdown };
  const sequence = html.includes("seq_contents") && courseSequence(document as unknown as Document, url);
  // MIT OpenCourseWare's page of a lecture: its video, with a few lines about it. The page around them is menus, which
  // came in as its text.
  const ocw = /(?:^|\.)ocw\.mit\.edu$/.test(URL.parse(url)?.hostname ?? "");
  const lecture = ocw && document.querySelector(".video-page .description") ? embeddedVideo(html) : undefined;
  // Its other pages without a text of their own (a course's front page), and who teaches the course.
  const course = ocw && !lecture && !document.querySelector("main") && document.querySelector("#course-main-content");
  const gallery = ocw ? document.querySelectorAll(".video-gallery-card").length : 0;
  // Substack sends the start of a paid post and this box where the rest would be; a subscriber's page has no such box.
  if (document.querySelector('.paywall[data-testid="paywall"]')) throw new IncompletePage(`${/^https?:/.test(url) ? URL.parse(url)?.host : "This page"} only shows the start of this post to visitors: the rest is for paid subscribers. If you subscribe, open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
  if (gallery) throw new IncompletePage(`That page is a list of ${gallery} videos, with no text of its own. Open the one you want on ${new URL(url).host} and add its own page.`);
  const lecturer = lecture && [...document.querySelectorAll(".video-page .description p")].map((p) => p.textContent!.match(/^\s*(?:Instructor|Speaker|Lecturer):\s*(\S.*?)\s*$/)?.[1]).find(Boolean);
  const teachers = cleanAuthor(lecturer) ?? (ocw ? byline([...new Set(Array.from(document.querySelectorAll(".course-info-instructor"), (a) => a.textContent!.trim().replace(/^(?:Prof|Dr)\. /, "")))]) : undefined);
  if (course) for (const x of course.querySelectorAll("#collapsed-description, section:has(.course-info-section-label), #desktop-course-drawer, button, .download-course-link-button, hr")) x.remove();
  pageShapes(document as unknown as Document);
  templatePost(document as unknown as Document);
  headingNumbers(document as unknown as Document);
  // A forum's thread, rebuilt for the reader; a link partway into one is refused, not read as the page.
  const guideline = await niceGuideline(document as unknown as Document, url);
  // Pages rebuilt from their own parts alone: nothing in them is the site's.
  const rebuilt = !!guideline || researchSquare(document as unknown as Document);
  const poster = guideline ?? hackerNews(document as unknown as Document, url) ?? stackExchange(document as unknown as Document, url) ?? (await discourse(document as unknown as Document, url));
  // A byline only in the head's `<link rel="author" content="…">` (jaykmody.com), which the readers don't read (F162).
  const linked = document.querySelector('link[rel~="author"][content]')?.getAttribute("content") ?? undefined;
  // Its author in a library's tags (Dublin Core), when no other tag names one: the extractor guessed from the text's
  // own "By" ("F. R. S.", the letters after Silvanus Thompson's name).
  const catalogued = document.querySelector('meta[name="author" i], meta[property="article:author"], meta:is([name="citation_author" i], [property="citation_author"])') || Array.from(document.querySelectorAll('script[type="application/ld+json"]')).some((s) => /"author"\s*:/.test(s.textContent ?? ""))
    ? undefined
    : cleanAuthor(authorList(Array.from(document.querySelectorAll('meta[name="dc.creator" i], meta[name="dcterms.creator" i]'), (m) => m.getAttribute("content") ?? "")));
  // A journal article's authors, each in a tag of its own: twelve names in a row were too long to be a byline, and went.
  const cited = citedAuthors(document as unknown as Document);
  const titled = citedTitle(document as unknown as Document);
  // Who wrote a LibreTexts page, over its text: its data names only the site.
  const shownAuthor = cleanAuthor(document.querySelector(".mt-author-container .mt-author-information")?.textContent ?? undefined);
  // A title with a line break written into it as "&#10;" is its first line; the rest is the title page's subtitle.
  for (const m of document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"], meta[name="dc.title" i]')) m.setAttribute("content", (m.getAttribute("content") ?? "").replace(/(\S)\s*&#(?:10|13|x0?[ad]);[\s\S]*$/i, "$1"));
  try {
    // Project Gutenberg's licence, before the book and after it, as in its EPUBs (F2295); Our World in Data's sign-up
    // boxes, list of its other charts and logo; "Show code cell content" on a Jupyter Book's folded cell; LibreTexts' number for the page ("Page ID 4520").
    for (const e of document.querySelectorAll('summary[aria-label="Toggle hidden content"], .pg-boilerplate, #pageNumberHolder, .topic-newsletter-card, [class*="__subscribe-banner"], .article-block__all-charts, #article-licence img, [data-elementor-type="header"], [data-elementor-type="footer"], [data-elementor-type="popup"]')) e.remove();
    const said = ownFacts(document as unknown as Document, url);
    siteFurniture(document as unknown as Document, url);
    // A link to a writer's page inside a sentence ("Special thanks to Jay Rughani, …"): the extractor took the names out as a byline.
    for (const a of document.querySelectorAll('p a[href*="/author/"]')) {
      const line = a.closest("p")!.textContent!.replace(/\s+/g, " ").trim();
      if (line.length > 60 && /^\p{Lu}\p{Ll}+ .*\b(?:thanks?|to|and|with|from)\b/u.test(line)) a.setAttribute("href", a.getAttribute("href")!.replace("/author/", `/${HELD_AUTHOR}/`));
    }
    // The year in a copyright line is not the page's date.
    for (const t of document.querySelectorAll("time")) if (/^\s*\d{4}\s*$/.test(t.textContent ?? "") && /(?:©|\bcopyright\b)[^\p{L}]*$/iu.test(t.previousSibling?.textContent ?? "")) t.replaceWith(t.textContent ?? "");
    // A Tumblr post's list of who liked and shared it.
    for (const e of document.querySelectorAll('ol.notes > li.note[class*="tumblelog_"]')) e.remove();
    // A pop-up the page keeps hidden until a click: the extractor took MIT OpenCourseWare's notice for a short page's hidden text.
    for (const e of document.querySelectorAll('[role="dialog"][aria-hidden="true"]')) e.remove();
    // An older Project Gutenberg page's marks around the book.
    for (const e of document.querySelectorAll("div, p, pre")) if (/^\s*\*\*\* ?(?:START|END) OF TH(?:E|IS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*\s*$/.test(e.textContent ?? "")) e.remove();
    // A figure whose class says only how its picture is shown: the extractor took "hds-cover-wrapper" for a page's cover, and
    // Distill's "gif-slider" for a strip of other articles.
    for (const e of document.querySelectorAll('figure[class*="cover-"], figure[class*="slider"]')) e.removeAttribute("class");
    // A width in per cent ("width:30.0%") the extractor reads as pixels, so the picture as an icon.
    for (const img of document.querySelectorAll("img")) {
      for (const size of ["width", "height"]) if (img.getAttribute(size)?.trim().endsWith("%")) img.removeAttribute(size);
      if (img.hasAttribute("style")) img.setAttribute("style", img.getAttribute("style")!.replace(/(?:width|height)\s*:\s*[\d.]+%/g, ""));
      // Any address with "author" in it is a portrait to the extractor: "docs/authoring/images/table.png" is not.
      if (img.hasAttribute("src")) img.setAttribute("src", img.getAttribute("src")!.replace(/author(?=i)/g, HELD_AUTHOR));
    }
    // WordPress's box of a picture beside words: the words came again as the picture's caption.
    for (const f of document.querySelectorAll(".wp-block-media-text > figure")) f.replaceWith(...f.childNodes);
    // An empty ad slot's label, and a Drupal page's side box of nothing but a heading and links to other pages ("Other Articles").
    for (const e of document.querySelectorAll("div, p")) if (!e.children.length && /^\s*advertisements?\s*$/i.test(e.textContent ?? "")) e.remove();
    for (const e of document.querySelectorAll(".block-layout-builder")) {
      // A lesson's own part may be a heading and a link too (its worksheet, its recording): the heading says which it is.
      if (e.querySelector("img, svg, iframe, video, audio") || Array.from(e.querySelectorAll("a[href]")).some((a) => /\.(?!html?\b|php\b|aspx?\b)[a-z]\w{1,4}(?:[?#]|$)/i.test(a.getAttribute("href")!.replace(/^\w+:\/\/[^/]*/, "")))) continue;
      if (!e.querySelector("a[href]") || !/^\s*(?:(?:other|more|related|recent|latest|popular|similar)\s+(?:articles?|posts?|stories|news|pages?|content)|get updates)\b/i.test(e.querySelector("h2, h3")?.textContent ?? "")) continue;
      const own = e.cloneNode(true) as unknown as Element;
      for (const x of own.querySelectorAll("a[href], h2, h3")) x.remove();
      if (!/[\p{L}\d]/u.test(own.textContent ?? "") && (e.textContent ?? "").replace(/\s+/g, " ").length < 200) e.remove();
    }
    // On a WordPress site built with Elementor a post is one box, and what its theme sets after it is the site's ("Like
    // this article?", its logo); its hidden pop-ups, a page of testimonials, outweighed the post.
    const posts = document.querySelectorAll(".elementor-widget-theme-post-content");
    if (posts.length === 1) for (const w of document.querySelectorAll(".elementor-widget")) if (!posts[0]!.contains(w) && posts[0]!.compareDocumentPosition(w) & 4) w.remove();
    // A printed book's page numbers set in its text (Project Gutenberg's `<span class="pagenum">{ix}</span>`): they
    // read as words mid-sentence and, where a chapter starts a page, as its heading.
    for (const n of document.querySelectorAll(".pagenum, .pageno, .page-number")) if (/^[[{(]?\s*(?:p(?:age|g)?\.?\s*)?[\divxlc]+\s*[\]})]?$/i.test(n.textContent?.trim() ?? "")) n.remove();
    const book = mystPage(document as unknown as Document);
    // What stands in for a part still loading (a video's player) says "Loading" to a screen reader; shown as words, the
    // extractor takes it for the end of the article.
    for (const x of document.querySelectorAll('[aria-busy="true"] [role="status"]')) x.remove();
    for (const x of document.querySelectorAll("div, p, span")) if (!x.children.length && /^\s*loading(?:\.{3}|…)\s*$/i.test(x.textContent ?? "")) x.remove();
    embeddedPosts(document as unknown as Document);
    pullQuotes(document as unknown as Document); // while a video in one is still a video
    videoLinks(document as unknown as Document, url);
    liveBoxes(document as unknown as Document);
    liveCells(document as unknown as Document, html);
    liveEditors(document as unknown as Document);
    videoCards(document as unknown as Document);
    embeddedTweets(document as unknown as Document);
    markCards(document as unknown as Document);
    // arXiv's papers: the abstract is headed as deep as HTML goes, over sections at the second level.
    for (const h of document.querySelectorAll("h6.ltx_title_abstract")) h.replaceWith(Object.assign(document.createElement("h2"), { textContent: h.textContent }));
    // Their italics (every species' name) are a class. A theorem set in them whole keeps the term it defines apart.
    for (const e of document.querySelectorAll("span.ltx_font_italic:not(:has(em))")) if (e.textContent?.trim()) e.replaceWith(Object.assign(document.createElement("em"), { innerHTML: e.innerHTML }));
    // A link to no address (`mailto:` with nothing after it) is its words.
    for (const a of document.querySelectorAll("a[href]")) if (/^(?:mailto|tel):$/i.test(a.getAttribute("href")!.trim())) a.replaceWith(...a.childNodes);
    // The words an OpenStax page teaches, bold by its CSS alone.
    for (const e of document.querySelectorAll('span[data-type="term"]:not(.no-emphasis)')) e.replaceWith(Object.assign(document.createElement("strong"), { innerHTML: e.innerHTML }));
    // Bold inside bold is one bold: its marks doubled read "****Writing helps you think****".
    for (const b of document.querySelectorAll(":is(strong, b) :is(strong, b), :is(em, i) :is(em, i)")) b.replaceWith(...b.childNodes);
    // Bold that runs out of italics into the words after them ("<i>z<b>σ</b></i><b>, …") can't be written in Markdown,
    // nor can two runs of one kind that touch: they are one.
    for (const b of document.querySelectorAll(":is(em, i) > :is(strong, b):last-child")) {
      const on = b.nextSibling ? null : b.parentNode!.nextSibling;
      if (on && /^(?:strong|b)$/i.test(on.nodeName)) for (const x of [b, on]) x.replaceWith(...x.childNodes);
    }
    for (const x of document.querySelectorAll(":is(em, i) + :is(em, i), :is(strong, b) + :is(strong, b)")) {
      const before = x.previousElementSibling!;
      if (before === x.previousSibling && before.textContent && x.textContent) before.append(...x.childNodes), x.remove();
    }
    overlines(document as unknown as Document);
    heveaMath(document as unknown as Document);
    looseLists(document as unknown as Document);
    pageTable(document as unknown as Document);
    joinHeads(document as unknown as Document);
    flatTables(document as unknown as Document);
    plainNotes(document as unknown as Document);
    unlinkedNotes(document as unknown as Document);
    distillCode(document as unknown as Document);
    sphinxNotes(document as unknown as Document);
    const journal = highWire(document as unknown as Document, url);
    plos(document as unknown as Document);
    frontiers(document as unknown as Document);
    yearLinks(document as unknown as Document);
    const own = ownLinks(document as unknown as Document, url);
    numberedReferences(document as unknown as Document);
    footnoteLists(document as unknown as Document);
    // Substack's subtitle, a must, that its writer left as "..." read as a heading.
    for (const h of document.querySelectorAll("h3.subtitle")) if (!/[\p{L}\p{N}]/u.test(h.textContent ?? "")) h.remove();
    hiddenLabels(document as unknown as Document);
    furtherReading(document as unknown as Document);
    letteredLists(document as unknown as Document);
    ownMarks(document as unknown as Document);
    cellLists(document as unknown as Document);
    crossRefs(document as unknown as Document);
    methodNames(document as unknown as Document);
    pubMedCentral(document as unknown as Document);
    raisedText(document as unknown as Document);
    inlineCustom(document as unknown as Document);
    sectionHeaders(document as unknown as Document);
    foldOuts(document as unknown as Document);
    quartoBoxes(document as unknown as Document);
    // MathWorld's formulas are pictures so small that the extractor took them for icons ("analytic everywhere except at,,,"):
    // one in a line is the words the page gives for it, and one on its own, or with no words, stays a picture.
    for (const img of document.querySelectorAll("img.inlineformula")) if (img.getAttribute("alt")?.trim() && !img.getAttribute("data-tex")?.trim()) img.replaceWith(img.getAttribute("alt")!.trim());
    for (const img of document.querySelectorAll("img.inlineformula, img.displayformula, img.numberedequation")) {
      for (const size of ["width", "height"]) img.removeAttribute(size);
      // A numbered one's table, which holds only it and its number.
      const table = img.closest("table");
      if (!table || !/^(?:TBODY )?TR TD (?:SPAN )?IMG TD DIV$/.test(Array.from(table.querySelectorAll("*"), (e) => e.tagName).join(" ")) || !/^\(\S+\)$/.test(table.textContent!.trim())) continue;
      const p = document.createElement("p");
      p.append(img, ` ${table.textContent!.trim()}`);
      table.replaceWith(p);
    }
    namedCitations(document as unknown as Document);
    // A picture set as an `<object>` (arXiv's figures drawn as SVG): the extractor knows only `<img>`.
    for (const o of document.querySelectorAll('object[type^="image/"][data]')) {
      const img = document.createElement("img");
      img.setAttribute("src", o.getAttribute("data")!);
      img.setAttribute("alt", (o.getAttribute("aria-label") ?? o.querySelector("img")?.getAttribute("alt") ?? o.textContent ?? "").trim());
      // One arXiv calls 1 by 1 is a figure it couldn't measure: it read as a tracking dot.
      for (const size of ["width", "height"]) if (o.hasAttribute(size) && o.getAttribute(size) !== "1") img.setAttribute(size, o.getAttribute(size)!);
      o.replaceWith(img);
    }
    const { places, heads } = linkedPlaces(document as unknown as Document);
    // Its id may hold a word of a site's box too ("representation.metadata"); the links to it are read by now.
    // So may one made from its heading: Sphinx's `handling-errors-for-yield-fixture` read as an error message.
    const letters = (t: string | null | undefined) => (t ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const slug = (s: Element) => /(?:^|-)errors?(?:-|$)/.test(s.id) && letters(s.id) === letters(s.querySelector("h2, h3, h4, h5, h6, summary")?.textContent);
    for (const s of document.querySelectorAll(".section-content[id]")) if (IN_PARTS.test(s.textContent ?? "") || slug(s)) s.removeAttribute("id");
    // A paper's title with its footnote on it ("ReasonersThanks: Work done while at…") stood under the title again.
    for (const n of document.querySelectorAll(".ltx_title_document .ltx_pubnotes, .ltx_title_document .ltx_note")) n.remove();
    paperFront(document as unknown as Document);
    paperPhonetics(document as unknown as Document);
    spanTables(document as unknown as Document);
    paperBoxes(document as unknown as Document);
    paperListings(document as unknown as Document);
    katexMath(document as unknown as Document);
    paperMath(document as unknown as Document);
    figureLinks(document as unknown as Document);
    printHidden(document as unknown as Document);
    figureWords(document as unknown as Document);
    linkedHeads(document as unknown as Document);
    codeHovers(document as unknown as Document);
    headingBreaks(document as unknown as Document);
    wikiMath(document as unknown as Document);
    pandocMath(document as unknown as Document);
    picturedMath(document as unknown as Document);
    // MathML's XML annotations are alternate representations. Defuddle can turn both into one formula.
    for (const annotation of document.querySelectorAll("math semantics > annotation-xml")) annotation.remove();
    // The extractor writes a `%` as it stands, and TeX leaves out all that follows one ("47% of the world" read "47").
    for (const m of document.querySelectorAll("math :is(mo, mi, mn, mtext)")) if (/(?<!\\)%/.test(m.textContent ?? "") && !m.closest("math")!.querySelector("annotation")) m.textContent = m.textContent!.replace(/(?<!\\)%/g, "\\%");
    for (const math of document.querySelectorAll("math")) joinMatrixTables(math as unknown as Element);
    for (const math of document.querySelectorAll("math")) spacedMath(math as unknown as Element);
    const shown = shownDate(document as unknown as Document);
    texMarks(document as unknown as Document, html);
    const charts = await drawCharts(document as unknown as Document, html);
    charts.push(...drawings(document as unknown as Document, url, charts.reduce((n, a) => n + a.data.length, 0)));
    emptyFigures(document as unknown as Document);
    const named = names(document as unknown as Document, url);
    const front = distillFront(document as unknown as Document);
    // A Wikipedia article is as old as its last edit, not as its first line ("Mar 7, 2001").
    const edited = document.querySelector('meta[name="generator"][content^="MediaWiki"]') ? cleanDate(html.match(/"dateModified":"([^"]+)"/)?.[1]) : undefined;
    // One name the extractor took from the journal's tags is one of all they name.
    const authorOf = (one: string | undefined) => (one && cited?.includes(one) ? cited : (one ?? cited));
    const paper = paperAuthors(document as unknown as Document) ?? front.author ?? journal?.author ?? book;
    // Its authors are the source's; their block says each one's affiliation and email again, a screen of them.
    if (paper) document.querySelector(".ltx_authors")?.remove();
    // linkedom's window is the real one where there is one (the iPhone's web view), and its
    // getComputedStyle throws on a parsed element: without a window Defuddle reads styles as it does on the Mac.
    // Defuddle takes out of the text the picture the page names as its share image (og:image), as a cover said
    // twice. Ore draws no cover apart from the text, so that left an article one picture short (real-use round 6:
    // one of four charts). The page's share image is named as none while Defuddle reads; a thumbnail reads the
    // HTML itself (`pageImage`).
    for (const m of document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"], meta[name="sailthru.image.full"]')) m.remove();
    document.head?.insertAdjacentHTML("afterbegin", '<meta property="og:image" content="https://ore.invalid/none">');
    const math = holdMath(document as unknown as Document);
    holdPoints(document as unknown as Document);
    // A list near the top whose sentences cite (three links into the page) read as a table of contents, and went: code in it says it is none.
    for (const list of document.querySelectorAll(":is(ul, ol):not(:has(> li[id]))")) {
      const links = list.querySelectorAll('a[href^="#"]');
      const letters = (e: Element) => e.textContent!.replace(/\s+/g, "").length;
      if (links.length > 2 && Array.from(links).reduce((n, a) => n + letters(a), 0) * 2 < letters(list)) (links[0]!.closest("sup") ?? links[0]!).before(Object.assign(document.createElement("code"), { textContent: POINT }));
    }
    lastSections(document as unknown as Document);
    worksNamed(document as unknown as Document, url);
    // A figure's picture in a span (OpenStax, arXiv): the extractor sets its description under it as a caption, a line the page doesn't show.
    for (const img of document.querySelectorAll("figure :is(span, button) > img[alt]")) if (img.getAttribute("alt")!.trim()) img.setAttribute("alt", `${UNSHOWN}${img.getAttribute("alt")!.trim()}`);
    Object.defineProperty(document, "defaultView", { value: null });
    // Every tab is part of a lesson, even short tabs that look like related links or a share footer.
    const keepTabs = sequence || rebuilt ? { contentSelector: "article", removeExactSelectors: false, removePartialSelectors: false, removeLowScoring: false, removeContentPatterns: false } : lecture ? { contentSelector: ".video-page .description" } : course ? { contentSelector: "#course-main-content" }
      // A chapter on NCBI Bookshelf, its licence and the site's lists of similar articles around it.
      : document.querySelector('meta[name="ncbi_app"][content="bookshelf"]') && document.querySelector(BOOKSHELF_TEXT) ? { contentSelector: BOOKSHELF_TEXT } : journal ? { contentSelector: JOURNAL_TEXT }
      // A paper's list full of links to its own figures and references read as a table of contents, and went. On arXiv's own
      // page nothing but the paper is there, and its line on "related work" read as links to other pages.
      : document.querySelector("article.ltx_document") ? { removeContentPatterns: false, removeLowScoring: !/^https?:\/\/(?:www\.)?arxiv\.org\//.test(url) } : {};
    const read = (over = {}) => quiet(() => Defuddle(document as unknown as Document, url, { markdown: true, ...keepTabs, ...over }));
    const prose = sequence || rebuilt || lecture || course || journal ? undefined : proseOf(document as unknown as Document);
    let r = await read();
    // The reader scores one block above the rest, and a long page cut into many sections gave one of them (RFC 9110's
    // 1% as its "article"; a podcast's page, its notes without the transcript). Its answer, checked against what the page
    // holds, is asked again of the block that holds nearly all of it.
    if (prose && prose.length > 3000 && plainLength(r.content) < prose.length * 0.4) {
      prose.main.setAttribute("data-ore-main", "");
      const again = await read({ contentSelector: "[data-ore-main]" });
      // What only the first reading had (the notes above the transcript) stays above it.
      const first = r.content.trim();
      if (plainLength(again.content) > plainLength(first) * 2) r = { ...again, content: plainLength(first) > 200 && !again.content.includes(first.slice(0, 80)) ? `${first}\n\n${again.content}` : again.content };
    }
    // A page that holds its article may send others beside it (ai-2027.com's supplements).
    const data = sentArticle(html, url);
    const sent = data && plainLength(data) > plainLength(r.content) * 2 ? data : undefined;
    // A journal's own tag names the paper where the page's title is the site's (USGS's reports). An older Project Gutenberg page
    // names its book and author in one line.
    const ebook = /^The Project Gutenberg eBook of (.+?),? by (.+)$/i.exec(r.title);
    const found = ebook?.[1] || siteless(r.title.replace(HELD_MATH, (_, n: string) => math[+n]!), named);
    let title = (titled && ![[titled, found], [found, titled]].some(([a, b]) => a!.toLowerCase().includes(b!.toLowerCase())) ? titled : found || titled) || url;
    const full = sent ? htmlToMarkdown(inlineMath(sent)) : noteBoxes(notesHead(strayMarks(chartLinks(rowBars(putMath(inlineMath(cellBreaks(htmlTables(cards(unheld(r.content).trim())))), math))))));
    const tab = title;
    title = ownTitle(document as unknown as Document, url, title, full.replace(/^(?:\*\*)?table of contents:?(?:\*\*)?\n+/i, "")) ?? title;
    // A mark written out twice over ("Bayes&amp;rsquo; Theorem").
    if (/&(?:#\d+|[a-z]{2,8});/i.test(title)) title = parseHTML(`<html><body>${title.replace(/</g, "&lt;")}</body></html>`).document.body.textContent!.trim() || title;
    // A title the site prints in quotation marks, all of it.
    title = title.replace(/^(?:"([^"]{4,})"|“([^“”]{4,})”)$/, "$1$2");
    // A manual's page that says both its days over its title ("Last update: … Created: July 30, 2014").
    const both = /^Last update: [^\n]{6,30}?\s+Created: ([A-Z][a-z]+ \d{1,2}, \d{4})[^\n]*\n+/.exec(full);
    const over = nameOverTitle(both ? full.slice(both[0].length) : full, title);
    // A note that opens with code has it under its mark, set in as a note's own: the fence beside the mark closed on the next note.
    const text = titleOnce((over?.rest ?? (both ? full.slice(both[0].length) : tab !== title && full.startsWith(`## ${tab}\n`) ? full.slice(tab.length + 3).trimStart() : full)).replace(/^(?:#+ )?(?:table of )?contents:?\n+(?=#)/i, ""), title).replace(/^(\[\^[^\]\s]+\]:) (`{3,}[^`\n]*\n[\s\S]*?\n`{3,})$/gm, (_, mark: string, code: string) => `${mark}\n\n${code.replace(/^(?=.)/gm, "    ")}`);
    const drawn = drawnMath(boldHeads(text));
    const slugs = headingSlugs(drawn);
    const { body, ids } = lineLinks(placeLinks(drawn, (id) => {
      let place = places.get(id) ?? headingSlug(id);
      // The page's menu had a heading of the same words, and this is the one left.
      const only = place.replace(/-\d+$/, "");
      if (!slugs.includes(place) && slugs.filter((s) => s === only).length === 1) place = only;
      // A place the article left out (a comment) opens on the page itself.
      return own.has(id) && !(place.startsWith("ORELINE") ? drawn.includes(place) : lands(slugs, place)) ? own.get(id) : place;
    }), (n) => heads[n]);
    // A list that starts past 1 (`numberedReferences`) has nothing to say of the numbers before it.
    let markdown = liveLinks(body, ids).replace(/^\[\^1\]: Not in the page’s list\.\n+(?:\[\^\d+\]: Not in the page’s list\.\n+)*/m, "");
    // A page its own data calls paid, with a paragraph or two and no more: a visitor gets the start of it (Nature's news).
    if ((/"isAccessibleForFree"\s*:\s*"?false/i.test(html) || /^#+ Access options$/m.test(markdown)) && wordCount(markdown) < 200 && !/"@type"\s*:\s*"?VideoObject/.test(html)) throw new IncompletePage(`${/^https?:/.test(url) ? URL.parse(url)?.host : "This page"} only shows the start of this article to visitors. If you can read it, open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
    // A page that says it isn't there, sent as if it were.
    if (/^https?:/.test(url) && /^(?:(?:error )?404|page not found|not found)(?: (?:error|not found|page not found))?\s*(?:$|[:|–—.-])/i.test(title) && wordCount(markdown) < 400) throw new IncompletePage(`${URL.parse(url)?.host} says this page isn’t there any more. Find the page on the site, or an archived copy at web.archive.org, and add that link instead.`);
    const listed = sectionInstead(url, title, markdown);
    if (listed) throw new IncompletePage(listed);
    if (/^https?:/.test(url) && stopsAtJoin(markdown)) throw new IncompletePage(`${URL.parse(url)?.host} only shows the start of this article to visitors. If you can read it, open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
    if (markdown.length > (sequence || lecture || course ? 0 : min)) {
      // Only the charts the article kept (one in a sidebar is gone with it).
      const assets = charts.filter((a) => markdown.includes(`assets/${a.name}`));
      const video = (sequence && sequence.video) || lecture;
      const record = ownRecord(markdown, title);
      const facts = proposalFacts(markdown, url);
      if (facts) markdown = facts.rest;
      const author = said.author ?? facts?.author ?? dataAuthors(html, url) ?? (paper ?? poster ?? teachers ?? shownAuthor ?? cleanAuthor(ebook?.[2]!.replace(/, and /g, ", ")) ?? catalogued ?? firstLineAuthors(markdown) ?? datedByline(markdown) ?? authorOf(cleanAuthor(r.author)) ?? cleanAuthor(linked) ?? ownerAt(url) ?? over?.name ?? creators(html, named.site) ?? graphAuthors(html));
      // The extractor takes one of several authors: the page's own record names them all.
      const all = record?.author && (!author || (/ et al\.$| and /.test(record.author) && !/,| and | et al\./.test(author))) ? record.author : author;
      // A site's name is its owner's where the page says who that is ("Zen Habits", "By Leo Babauta" over the text).
      const name = (t?: string) => (t ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), site = [named.site, html.match(/<meta[^>]+property="og:site_name"[^>]*content="([^"]+)"/)?.[1]];
      const person = !all || /\([^)]*\),/.test(all) || site.some((n) => n && name(n) === name(all)) ? creditLine(markdown, url) ?? graphAuthors(html) ?? keeper(html) : undefined;
      const who = person ?? all ?? siteOwner(parseHTML(html).document as unknown as Document, url, markdown);
      const published = front.published ?? said.published ?? facts?.published ?? edited ?? cleanDate(r.published) ?? shown ?? dateIn(CITE_AS.exec(markdown)?.[1]!.match(/\((?:last )?updated:? ([^)]+)\)/i)?.[1] ?? "") ?? addressDate(url) ?? record?.year ?? dateIn(both?.[1] ?? "") ?? dateIn(/^[*_]*(?:Originally published|Published|Posted)(?: on)?:? ([A-Z][a-z]{2,8} \d{1,2}, (?:19|20)\d\d)\.?[*_]*$/m.exec(markdown)?.[1] ?? "");
      return { ...(video ? { lessonVideo: video } : {}), title, author: who, published, markdown: rebuilt || sequence ? markdown + "\n" : withIngredients(speakers(siteWords(markdown, url, published, who, title)), html), ...(assets.length ? { assets } : {}) };
    }
  } catch (e) {
    if (e instanceof IncompletePage) throw e;
    // fall through to Readability
  }
  // The raw page behind a rebuilt article may hold only an overview or a collapsed paper.
  if (rebuilt) throw new IncompletePage(`Ore couldn’t read this ${guideline ? "NICE guideline" : "Research Square preprint"} in full. Try again or add its PDF from ${url}.`);
  if (sequence) throw new Error("This course tab couldn’t be read. Open the lesson and add it from your browser.");
  let named: ReturnType<typeof names> | undefined;
  const r = (() => {
    try {
      const plain = parseHTML(html).document as unknown as Document;
      templatePost(plain);
      headingNumbers(plain);
      named = names(plain, url);
      return new Readability(plain).parse();
    }
    catch { return null; } // malformed input follows the same actionable no-text refusal
  })();
  if (!r?.textContent?.trim()) throw new Error(`Couldn’t find article text on ${new URL(url).host}: it may be built in the browser or need a sign-in. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
  const paragraphs = r.textContent
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return { title: (r.title && named ? siteless(r.title, named) : r.title) || url, author: catalogued ?? cleanAuthor(r.byline ?? undefined) ?? cleanAuthor(linked), published: cleanDate(r.publishedTime ?? undefined), markdown: paragraphs.join("\n\n") + "\n" };
}
