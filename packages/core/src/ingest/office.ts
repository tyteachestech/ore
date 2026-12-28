import { strFromU8, strToU8, zipSync } from "fflate";
import { unzip } from "./unzip.ts";
import { parseHTML } from "linkedom";
import { posix } from "node:path";
import type { Asset } from "../items.ts";
import { assetName } from "./assets.ts";
import { cleanTitle, fileAuthor, MONO_FONT, raised } from "./check.ts";
import { fenced, td } from "./markdown.ts";
import { officeChart } from "./office-charts.ts";
import { markEquations, ommlToTex } from "./omml.ts";

const EQUATION = "This Word file contains an equation Ore cannot read yet. Open it in Word or Pages and export it as a PDF, then add that copy.";

// Word and PowerPoint files (and Google Docs and Slides, exported as them). A .docx goes through
// mammoth (BSD-2) to HTML, then Markdown; a .pptx is read slide by slide from its XML: each slide's
// title, its text and its speaker notes, under `<!-- slide N -->` markers.

export interface OfficeDoc {
  title?: string;
  author?: string;
  body: string;
  /** Images the document shows, to save as `assets/<name>` (D96). */
  assets?: Asset[];
}

export const xmlText = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    // Numeric references, which some tools write for every letter past ASCII (&#8212; in his source registry's
    // sheets: corpus run 2026-11-28), before &amp; so a reference written as text (&amp;#9;) stays text.
    .replace(/&#(\d+);|&#x([\da-f]+);/gi, (m, d: string | undefined, h: string | undefined) => {
      const n = d ? Number(d) : parseInt(h!, 16);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    })
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Title and author from docProps/core.xml, which Word, PowerPoint and Excel files all carry. */
export function coreProps(files: Record<string, Uint8Array>): { title?: string; author?: string } {
  const core = files["docProps/core.xml"] ? strFromU8(files["docProps/core.xml"]) : "";
  const tag = (t: string) => xmlText(core.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? "").trim() || undefined;
  // A tool's or a template's default name is not the author, nor the login of whoever made the file ("tmassood"), nor
  // Word's "Document1" the title.
  const author = fileAuthor(tag("dc:creator"));
  return { title: cleanTitle(tag("dc:title")), author: author && !/^[a-z][a-z0-9._-]*$/.test(author) ? author : undefined };
}

export async function docxToDoc(data: Uint8Array): Promise<OfficeDoc> {
  const mammoth = await import("mammoth");
  // Images are saved beside the source, never inlined as data URLs.
  const assets = new Map<string, Asset>();
  const convertImage = mammoth.images.imgElement(async (image) => {
    const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/svg+xml": "svg", "image/webp": "webp" } as Record<string, string>)[image.contentType];
    if (!ext) return { src: "" };
    const bytes = new Uint8Array(await image.readAsArrayBuffer());
    const name = assetName(bytes, ext);
    assets.set(name, { name, data: bytes });
    return { src: `assets/${name}` };
  });
  // Mammoth does not expose w:outlineLvl. Map explicit outline levels to its heading styles
  // in a conversion copy only; the original document kept by intake stays byte-for-byte intact.
  const files = unzip(data);
  const maths: { tex: string; display: boolean }[] = [];
  const charts: string[] = [];
  for (const path of ["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"]) {
    if (!files[path]) continue;
    const xml = strFromU8(files[path]!);
    // Its charts, which mammoth drops too: each becomes a marker, and its drawing below.
    const parts = targetsOf(files[`word/_rels/${posix.basename(path)}.rels`]);
    const charted = xml.replace(/<w:drawing\b[^>]*>(?:(?!<\/w:drawing>)[\s\S])*?<c:chart\b[^>]*\br:id="([^"]+)"[\s\S]*?<\/w:drawing>/g, (all, id: string) => {
      const target = parts.get(id);
      return target ? `<w:t>ORE0CHART${charts.push(packageTarget("word", target)) - 1}ORE0</w:t>` : all;
    });
    const headings = charted.replace(/<w:pPr\b[^>]*(?<!\/)>[\s\S]*?<\/w:pPr>/g, (props) => {
      // What a tracked change records after <w:pPrChange> is the paragraph as it was, not as it is.
      const level = props.replace(/<w:pPrChange\b[\s\S]*$/, "").match(/<w:outlineLvl\b[^>]*w:val="([0-8])"/)?.[1];
      if (level === undefined) return props;
      const style = `<w:pStyle w:val="Heading${Math.min(6, Number(level) + 1)}"/>`;
      return props.replace(/<w:pStyle\b[^>]*(?:\/>|>[\s\S]*?<\/w:pStyle>)/g, "").replace(/(<w:pPr\b[^>]*>)/, `$1${style}`);
    });
    // Word's equations, which mammoth drops, as markers it keeps; each marker becomes its TeX below (office-03).
    const marked = markEquations(headings, maths.length);
    if (!marked) throw new Error(EQUATION);
    maths.push(...marked.maths);
    if (marked.xml !== xml) files[path] = strToU8(marked.xml);
  }
  // Always the parts unzip() unpacked, never the file itself: mammoth unpacks a part however big it really is
  // (F760), and unzip() stopped each at the size it declared.
  const converted = zipSync(files);
  // Node's build of mammoth takes a Buffer; its browser build (the iPhone app) takes the bytes themselves.
  const input = (typeof Buffer !== "undefined" ? { buffer: Buffer.from(converted) } : { arrayBuffer: converted.buffer.slice(converted.byteOffset, converted.byteOffset + converted.byteLength) }) as { buffer: Buffer };
  // Code paragraphs (Word's and Pandoc's "Source Code" style) keep their lines and indent, fenced (F177);
  // comments come along at the end instead of vanishing (F187).
  const styleMap = ["p[style-name='Source Code'] => pre:separator('\\n')", "p[style-name='HTML Preformatted'] => pre:separator('\\n')", "comment-reference => sup", "p[style-name='Title'] => p.title:fresh", "strike => del", "small-caps => span.caps",
    // Word's own styles for a list inside a list ("List Bullet 2"): mammoth ended the list around it, and step 4 was step 1.
    ...[2, 3, 4, 5].flatMap((n) => [["Bullet", "ul"], ["Number", "ol"]].map(([name, list]) => `p[style-name='List ${name} ${n}'] => ${"ul|ol > li > ".repeat(n - 1)}${list} > li:fresh`))];
  const reading = mammoth.convertToHtml(input, { convertImage, styleMap });
  // A part that isn't XML fails inside mammoth as a rejection of its own promise library (bluebird),
  // handed to the unzipper's built-in promise a moment later. Where bluebird waits by microtask (a page's
  // MutationObserver present: the iPhone, or a test run that left one behind) it checked in that moment and
  // announced the failure as unhandled, beside the refusal below, which failed whichever test was running
  // (F883). Every failure of mammoth's reaches the catch below, so its announcing
  // is turned off. A private name of bluebird's: the test of this finding fails if an update renames it.
  const quiet = Object.getPrototypeOf(reading) as { _notifyUnhandledRejection?: unknown } | null;
  if (typeof quiet?._notifyUnhandledRejection === "function") quiet._notifyUnhandledRejection = () => {};
  const { value, messages } = await reading.catch((cause: unknown) => {
    throw new Error("That Word file is damaged or only partly downloaded. Download it again, or open it in Word or Pages and save a fresh copy.", { cause });
  });
  // Mammoth reports OMML as ignored. Never save the remaining prose as a complete source.
  if (messages.some((m) => m.message.includes("/officeDocument/2006/math}") && /oMath/.test(m.message)))
    throw new Error(EQUATION);
  const { document } = parseHTML(`<html><body>${value}</body></html>`);
  // A code block reads as one fenced block: its line breaks as lines, inside <code> as turndown fences it.
  for (const pre of document.querySelectorAll("pre")) pre.innerHTML = `<code>${pre.innerHTML.replace(/<br\s*\/?>/g, "\n")}</code>`;
  // A list that starts some levels in stands in an empty item for each: a row of bullets with nothing beside them.
  for (const li of Array.from(document.querySelectorAll("li")).reverse()) {
    if (Array.from(li.childNodes).some((n) => !/^[UO]L$/.test(n.nodeName) && (n.textContent?.trim() || n.nodeType === 1))) continue;
    const outer = li.parentElement!;
    if (li.previousElementSibling) li.previousElementSibling.append(...li.childNodes), li.remove();
    else if (Array.from(li.children).every((list) => list.nodeName === outer.nodeName)) li.replaceWith(...Array.from(li.children).flatMap((list) => [...list.childNodes]));
    else {
      // Steps in an empty bullet stay numbered: a list of their own.
      outer.before(...li.childNodes);
      li.remove();
      if (!outer.children.length) outer.remove();
    }
  }
  // A gloss's label in small capitals ("read-PST") reads in capitals; a name's or a heading's letters stay as typed.
  for (const caps of document.querySelectorAll("span.caps")) {
    const label = caps.textContent ?? "";
    if (!/\p{Lu}|\p{L}{5}|\s/u.test(label) && !/\p{L}$/u.test(caps.previousSibling?.textContent ?? "")) caps.textContent = label.toUpperCase();
  }
  // A comment on a raised 2 has its mark in the 2's own run: it stands beside it, or the 2 would go with it.
  for (const mark of [...document.querySelectorAll('sup > a[id*="-ref-"]')].reverse()) {
    const own = mark.parentElement!, raised = own.parentElement?.closest("sup") ?? own;
    if (raised.childNodes.length < 2) continue;
    const beside = document.createElement("sup");
    raised.after(beside);
    beside.append(mark);
    if (own !== raised) own.remove();
  }
  (await import("./web.ts")).raisedText(document as unknown as Document);
  // The line in Word's Title style names the source: over the text it needs no second place in it.
  const meta = coreProps(files);
  const named = document.querySelector("p.title");
  const math = (i: string) => maths[Number(i)]?.tex ?? "";
  // Without the mark of a note on it or a chart in it, and a formula as its TeX: that line then stays, with all as they are.
  const words = named?.cloneNode(true) as Element | undefined;
  for (const mark of words?.querySelectorAll("sup:has(a)") ?? []) mark.remove();
  const title = meta.title ?? cleanTitle(words?.textContent?.replace(/ORE0MATH(\d+)ORE0/g, (_, i: string) => math(i)).replace(/ORE0CHART\d+ORE0/g, "").trim());
  if (named && named === document.body.firstElementChild && named.textContent?.trim() === title && !named.querySelector("img, a[href]")) named.remove();
  // A note is read from its mark, as on a web page. So is a comment, whose mark says it is one and whose words say who wrote them.
  const comments = files["word/comments.xml"] ? strFromU8(files["word/comments.xml"]) : "";
  const labels = new Map<string, string>();
  for (const mark of document.querySelectorAll('sup > a[id*="-ref-"]')) {
    const id = mark.getAttribute("href")!.slice(1);
    const number = mark.textContent!.match(/\d+/)![0];
    if (!labels.has(id)) labels.set(id, id.startsWith("comment-") ? `comment-${number}` : number);
    mark.parentElement!.replaceWith(`ORE0NOTE${labels.get(id)}ORE0`);
  }
  const notes = [...labels].map(([id, label]) => {
    const at = document.getElementById(id);
    const note = at?.nodeName === "DT" ? at.nextElementSibling : at;
    note?.querySelector(`a[href="#${id.replace("-", "-ref-")}"]`)?.remove();
    const comment = at?.nodeName === "DT" ? [...comments.matchAll(/<w:comment\b[^>]*>/g)].find(([tag]) => tag.includes(` w:id="${id.slice(8)}"`))?.[0] : "";
    const by = xmlText(comment?.match(/\bw:author="([^"]*)"/)?.[1] ?? "");
    return `[^${label}]: ${by && `${by}: `}${note ? td.turndown(note as unknown as HTMLElement).trim().replace(/\s*\n\s*/g, " ") : ""}`;
  });
  for (const id of labels.keys()) document.getElementById(id)?.closest("ol, dl")?.remove();
  const drawn = await Promise.all(charts.map((path) => officeChart(files[path] ? strFromU8(files[path]) : "")));
  for (const { asset } of drawn) if (asset) assets.set(asset.name, asset);
  const body = [td.turndown(document.body as unknown as HTMLElement), ...notes]
    .join("\n\n")
    .replace(/ORE0NOTE([\w-]+?)ORE0/g, "[^$1]")
    .replace(/^ORE0MATH(\d+)ORE0$/gm, (all, i: string) => (maths[Number(i)]?.display ? ["$$", math(i), "$$"].join("\n") : all))
    .replace(/ORE0MATH(\d+)ORE0/g, (_, i: string) => "$$" + math(i) + "$$")
    .replace(/ORE0CHART(\d+)ORE0/g, (all, i: string) => drawn[Number(i)]?.markdown ?? all)
    .trim();
  if (!body) throw new Error("This Word file has no text to read.");
  return { ...meta, title: title ?? body.match(/^#+\s+(.+)$/m)?.[1]?.trim(), body: body + "\n", assets: [...assets.values()] };
}

/** A slide's line: `code` as typed, where it is set in a typewriter face; `display`, an equation on its own. */
type SlideLine = { text: string; level: number; code?: string; display?: string };

/** The text paragraphs of a slide or notes XML, in order, with their list levels. An equation (`<a14:m>`) is its TeX, or
 *  a marked gap where Ore can't read it. */
function paragraphs(xml: string): SlideLine[] {
  const out: SlideLine[] = [];
  for (const m of xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>|<a:p\s[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const p = m[0];
    const runs = [...p.matchAll(/<a:(r|fld)\b[^>]*>([\s\S]*?)<\/a:\1>|<a14:m\b[^>]*>([\s\S]*?)<\/a14:m>|<a:br\b/g)];
    let display: string | undefined;
    const text = runs.reduce((before, [all, , run = "", math]) => {
      if (all === "<a:br") return before + " ";
      if (math !== undefined) {
        const tex = ommlToTex(math);
        if (tex && math.includes("<m:oMathPara")) display = tex;
        return before + (tex ? `$$${tex}$$` : tex === null ? "[missing formula: it is in the original]" : "");
      }
      const t = xmlText(run.match(/<a:t>([\s\S]*?)<\/a:t>/)?.[1] ?? "");
      const step = Number(run.match(/<a:rPr\b[^>]*\bbaseline="(-?\d+)/)?.[1] ?? 0);
      // PowerPoint raises an ordinal's letters by itself ("21st"); a power with no raised letters says it is one ("10^N").
      if (!step || !t.trim() || /^(?:st|nd|rd|th|TM|SM)$/i.test(t)) return before + t;
      return before + (raised(step > 0 ? "sup" : "sub", t) ?? (/(?:^|[^\p{L}])\p{L}$|[\d)]$/u.test(before) ? `${step > 0 ? "^" : "_"}${t.length > 1 ? `(${t})` : t}` : t));
    }, "").replace(/\s+/g, " ").trim();
    const typed = runs.map(([all, , run = ""]) => (all === "<a:br" ? "\n" : xmlText(run.match(/<a:t>([\s\S]*?)<\/a:t>/)?.[1] ?? ""))).join("");
    const code = runs.every(([, , run, math]) => math === undefined && (!run || MONO_FONT.test((run.match(/<a:latin\b[^>]*\btypeface="([^"]*)"/)?.[1] ?? "").replaceAll(" ", ""))));
    if (text) out.push({ text, level: Number(p.match(/<a:pPr[^>]*\blvl="(\d)"/)?.[1] ?? 0), code: code ? typed : undefined, display: text === `$$${display}$$` ? display : undefined });
  }
  return out;
}

/** A shape's lines as Markdown: bullets, a program as one block, an equation on its own lines. */
function slideText(shape: string): string[] {
  const out: string[] = [];
  let code: string[] = [];
  for (const p of [...paragraphs(shape), undefined]) {
    if (p?.code !== undefined) {
      code.push(p.code);
      continue;
    }
    if (code.length) out.push(fenced("", code.join("\n")));
    code = [];
    if (p) out.push(p.display ? `$$\n${p.display}\n$$` : `${"  ".repeat(p.level)}- ${p.text}`);
  }
  return out;
}

export async function pptxToDoc(data: Uint8Array): Promise<OfficeDoc> {
  const files = unzip(data);
  const read = (p: string) => (files[p] ? strFromU8(files[p]) : "");
  // Slide order is the presentation's list of slide ids, through its relationships.
  const rels = targetsOf(files["ppt/_rels/presentation.xml.rels"]);
  const relsOf = (path: string) => targetsOf(files[posix.join(posix.dirname(path), "_rels", posix.basename(path) + ".rels")]);
  const order = [...read("ppt/presentation.xml").matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => {
    const target = rels.get(m[1]!);
    if (!target) throw new Error("This PowerPoint file is missing a listed slide relationship. Download it again or save a fresh copy in PowerPoint.");
    return target;
  });
  const slides: string[] = [];
  let first: string | undefined;
  const paths = order.map((target) => posix.join("ppt", target.replace(/^\/?ppt\//, "")));
  if (paths.some((path) => !files[path]))
    throw new Error("This PowerPoint file is missing a listed slide. Download it again or save a fresh copy in PowerPoint.");
  // Each slide's pictures, in the order they sit on it. A small one on three or more slides is a logo or
  // a footer graphic, not what the slide teaches, so it is left out. A large one that comes again is kept
  // (Tyler, 2026-11-25): a figure shown step by step, or a diagram each slide adds to. Small: under a
  // twentieth of the slide, where logos sit (the sample's is under a hundredth); one of no known size stays.
  const [, slideW, slideH] = read("ppt/presentation.xml").match(/<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/) ?? [];
  const small = (area: number | undefined) => area !== undefined && !!slideW && area < (Number(slideW) * Number(slideH)) / 20;
  const pictures = paths.map((path) => slidePictures(read(path), relsOf(path), posix.dirname(path)));
  const uses = new Map<string, number>();
  for (const media of pictures.map((ps) => new Set(ps.map((p) => p.media)))) for (const m of media) uses.set(m, (uses.get(m) ?? 0) + 1);
  const assets = new Map<string, Asset>();
  for (const [i, path] of paths.entries()) {
    const xml = read(path);
    const shapes = [...xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)].map((s) => s[1]!);
    const isTitle = (s: string) => /<p:ph\b[^>]*type="(?:title|ctrTitle)"/.test(s);
    const title = shapes.filter(isTitle).flatMap(paragraphs).map((p) => p.text).join(" ");
    const charts = new Map<string, string>();
    for (const [, id] of xml.matchAll(/<c:chart\b[^>]*\br:id="([^"]+)"/g)) {
      const target = relsOf(path).get(id!);
      const chart = await officeChart(target ? read(packageTarget(posix.dirname(path), target)) : "");
      if (chart.asset) assets.set(chart.asset.name, chart.asset);
      charts.set(id!, chart.markdown);
    }
    // Text shapes, native tables and charts share the slide's document order.
    const content = [...xml.matchAll(/<p:(sp|graphicFrame)\b[^>]*>([\s\S]*?)<\/p:\1>/g)].flatMap((m) => {
      if (m[1] === "sp") return isTitle(m[2]!) ? [] : slideText(m[2]!);
      const chart = charts.get(m[2]!.match(/<c:chart\b[^>]*\br:id="([^"]+)"/)?.[1] ?? "");
      if (chart) return [chart];
      return [...m[2]!.matchAll(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/g)].map((t) => {
        const maths: string[] = [];
        const escape = (text: string) => text.replace(/\$\$(.+?)\$\$/g, (math) => `ORE0MATH${maths.push(math.replaceAll("|", "\\vert ")) - 1}ORE0`).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const rows = [...t[1]!.matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g)].map((r) => {
          const cells = [...r[1]!.matchAll(/<a:tc\b([^>]*)>([\s\S]*?)<\/a:tc>/g)].map((c) => {
            if (/\b(?:hMerge|vMerge)="(?:1|true)"/.test(c[1]!)) return "";
            const width = c[1]!.match(/\bgridSpan="(\d+)"/)?.[1] ?? "1";
            const height = c[1]!.match(/\browSpan="(\d+)"/)?.[1] ?? "1";
            return `<td colspan="${width}" rowspan="${height}">${escape(paragraphs(c[2]!).map((p) => p.text).join(" "))}</td>`;
          });
          return `<tr>${cells.join("")}</tr>`;
        });
        return td.turndown(`<table>${rows.join("")}</table>`).replace(/ORE0MATH(\d+)ORE0/g, (_, i: string) => maths[Number(i)]!);
      });
    });
    const notesRel = read(posix.join(posix.dirname(path), "_rels", posix.basename(path) + ".rels")).match(/Target="([^"]*notesSlide[^"]*)"/)?.[1];
    // A notes page also repeats the slide number; only its body placeholder is the speaker's notes.
    const notes = notesRel
      ? [...read(packageTarget(posix.dirname(path), notesRel)).matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)].filter((s) => /<p:ph\b[^>]*type="body"/.test(s[1]!)).flatMap((s) => paragraphs(s[1]!)).map((p) => p.text)
      : [];
    const n = slides.length + 1;
    first ??= title.replaceAll("$$", "") || undefined;
    const parts = [`<!-- slide ${n} -->`, `## ${title || `Slide ${n}`}`];
    if (content.length) parts.push(content.join("\n\n").replace(/^( *- .*)\n\n(?= *- )/gm, "$1\n"));
    for (const pic of pictures[i]!) {
      const ext = IMAGE_EXT[posix.extname(pic.media).slice(1).toLowerCase()];
      const data = files[pic.media];
      if (!ext || !data || (paths.length >= 3 && uses.get(pic.media)! >= 3 && small(pic.area))) continue;
      const name = assetName(data, ext);
      assets.set(name, { name, data });
      parts.push(`![${pic.alt}](assets/${name})`);
    }
    if (notes.length) parts.push(`> **Speaker notes:** ${notes.join(" ")}`);
    slides.push(parts.join("\n\n"));
  }
  if (!slides.length) throw new Error("This PowerPoint file has no slides to read.");
  const meta = coreProps(files);
  return { ...meta, title: meta.title ?? first, body: slides.join("\n\n") + "\n", assets: [...assets.values()] };
}

/** Picture types a browser shows; a Windows metafile (emf, wmf) or a TIFF isn't one, so it is skipped. */
export const IMAGE_EXT: Record<string, string> = { png: "png", jpg: "jpg", jpeg: "jpg", gif: "gif", svg: "svg", webp: "webp" };

/** A slide's pictures (`<p:pic>`) in order: the media file each embeds, and its alt text unless that
 *  is only a file name ("image.png", which PowerPoint writes by default). */
function slidePictures(xml: string, targets: Map<string, string>, dir: string): { media: string; alt: string; area?: number }[] {
  return [...xml.matchAll(/<p:pic>([\s\S]*?)<\/p:pic>/g)].flatMap((m) => {
    const target = targets.get(m[1]!.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1] ?? "");
    if (!target || /^https?:/.test(target)) return [];
    const descr = xmlText(m[1]!.match(/<p:cNvPr\b[^>]*descr="([^"]*)"/)?.[1] ?? "").replace(/[\[\]\n]/g, " ").trim();
    const [, w, h] = m[1]!.match(/<a:ext\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/) ?? [];
    return [{ media: packageTarget(dir, target), alt: /^[\w -]+\.(png|jpe?g|gif|svg|emf|wmf|tiff?)$/i.test(descr) ? "" : descr, ...(w ? { area: Number(w) * Number(h) } : {}) }];
  });
}

/** A part's relationships (its `.rels` file): each id's target. */
function targetsOf(rels: Uint8Array | undefined): Map<string, string> {
  return new Map([...(rels ? strFromU8(rels) : "").matchAll(/<Relationship\b[^>]*>/g)].map((r) => [r[0].match(/\bId="([^"]+)"/)?.[1] ?? "", xmlText(r[0].match(/\bTarget="([^"]+)"/)?.[1] ?? "")]));
}

/** OOXML targets starting with / address the package root, not the referring part's folder. */
function packageTarget(dir: string, target: string): string {
  return posix.normalize(target.startsWith("/") ? target.slice(1) : posix.join(dir, target));
}
