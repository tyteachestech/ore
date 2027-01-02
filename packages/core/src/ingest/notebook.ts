// A Jupyter notebook (.ipynb, a file or a link through GitHub or nbviewer): its Markdown cells as
// text (inline `$` math as the reader's own form), code cells as code blocks in the notebook's language, and
// their output after each: its text, a table it showed, and the plots it drew, saved as images (D122).
import { existsSync } from "node:fs";
import type { Asset } from "../items.ts";
import { assetName } from "./assets.ts";
import { cleanDate, outsideCode } from "./check.ts";
import { absolutize } from "./links.ts";
// `fenced`: a fence longer than any run of backticks inside, so a cell that prints Markdown (or holds a ``` string) stays one block.
import { fenced, htmlToMarkdown, rewriteImageUrls, td } from "./markdown.ts";
import { inlineMath } from "./inline-math.ts";
import { withoutRoom } from "./readme.ts";

export interface NotebookDoc {
  title?: string;
  /** The names in the notebook's own `metadata.authors` (Jupyter's field: a list of `{ name }`). */
  author?: string;
  published?: string;
  body: string;
  assets: Asset[];
}

type Cell = { cell_type: string; metadata?: { tags?: unknown }; source: string | string[]; attachments?: Record<string, Record<string, string | string[]>>; outputs?: { output_type: string; ename?: string; evalue?: string; traceback?: string[]; text?: string | string[]; data?: Record<string, string | string[]> }[] };

const joined = (s: string | string[] | undefined) => (Array.isArray(s) ? s.join("") : s ?? "");
/** Output past this many characters is cut: a training log or a dataframe dump is not reading. */
const MAX_OUTPUT = 2000;
/** What its writer hid from readers: a cell nbdev or Jupyter Book leaves out whole, and one shown by its output alone. */
const hidden = (c: Cell, src: string): "all" | "code" | undefined => {
  const tags = Array.isArray(c.metadata?.tags) ? c.metadata.tags : [], first = /^#\s*\|?\s*([\w-]+)(?::\s*(\w+))?\s*$/m.exec(src.split("\n").slice(0, 3).join("\n")) ?? [];
  const mark = src.startsWith("#") ? `${first[1] ?? ""}${first[2] ? `:${first[2]}` : ""}` : "";
  if (tags.some((t) => t === "remove-cell" || t === "remove_cell") || /^(?:hide|include:false|default_exp)$/.test(mark)) return "all";
  return tags.some((t) => /^(?:remove|hide)[-_]input$/.test(String(t))) || /^(?:hide_input|hide-input|echo:false)$/.test(mark) ? "code" : undefined;
};
/** The licence Google's notebooks open with, a cell of comments. */
const LICENSE = /^(?=[\s\S]*(?:Licensed under|Permission is hereby granted))#.*(?:\n(?:#.*|\s*))*$/;
/** Output images a notebook stores, and the file type each is saved as. */
const PLOTS = [["image/png", "png"], ["image/jpeg", "jpg"], ["image/svg+xml", "svg"]] as const;

/** HTML in a Markdown cell as Markdown (the reader shows no raw HTML): a figure, Colab's row of "Run in Google Colab"
 *  buttons, a note in a `<div>`. A button's icon beside its words is not a picture of the notebook's. */
const htmlCells = (md: string) =>
  /<[a-z]/i.test(md) ? htmlToMarkdown(outsideCode(md, (s) => s.replace(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>/gi, (a) => (a.replace(/<[^>]+>/g, "").trim() ? a.replace(/<img\b[^>]*>/gi, "") : a)))) : md;

/** Its buttons to open itself somewhere else ("Run in Google Colab", "View source on GitHub"), a table of them or a line. */
const withoutButtons = (md: string) =>
  md.replace(/^(?=.*(?:\bin (?:Google )?Colab|nbviewer|Binder)\b)(?:\|? *(?:\[!\[[^\]\n]*\]\([^)\n]*\)\]|!?\[[^\]\n]*\])\([^)\n]*\) *)+\|?\n(?:\|[ |:-]+\|\n?)?/gim, "").replace(/^[ \t]*\[!\[[^\]\n]*\]\([^)\n]*(?:colab-badge|badge_logo|kaggle[^)\n]*open-in)[^)\n]*\)\]\([^)\n]*\)[ \t]*$/gim, "").trim();

/** Who wrote the notebook and when, said in a line of its own over the text ("Peter Norvig, 12 Feb 2016"). */
const signed = (src: string): { author: string; published?: string } | undefined => {
  const m = /^(?:<[^>]+>|[*_])*(\p{Lu}[\p{L}.'’-]+(?: \p{Lu}[\p{L}.'’-]*){1,3}), ?((?:\d{1,2} )?[A-Z][a-z]{2,8}\.? (?:\d{1,2}, )?(?:19|20)\d\d|(?:19|20)\d\d)(?:[*_]|<[^>]+>|[ \t])*$/mu.exec(src.split("\n").slice(0, 3).join("\n"));
  return m ? { author: m[1]!, published: cleanDate(m[2]) } : undefined;
};

/** `base`: where the notebook is (its link, or its file as a file:// URL), so a picture its Markdown shows
 *  from beside it ("images/neuron.png") is found and saved like any other, and a link to the next notebook on the web
 *  goes there. */
export function notebookToDoc(json: string, base?: string): NotebookDoc {
  let nb: { cells?: Cell[]; metadata?: { language_info?: { name?: string }; kernelspec?: { language?: string }; authors?: unknown } };
  try {
    nb = JSON.parse(json);
  } catch {
    throw new Error("This notebook file isn’t valid JSON, so Ore couldn’t read it.");
  }
  const lang = nb.metadata?.language_info?.name ?? nb.metadata?.kernelspec?.language ?? "";
  const parts: string[] = [];
  // The title is a Markdown cell's `# heading`, never a `# comment` in a Python cell.
  let title: string | undefined;
  let bold: string | undefined;
  /** The first line of the notebook, set a level or two down ("### MicroGrad demo"). */
  let down: string | undefined;
  let by: ReturnType<typeof signed>;
  const assets = new Map<string, Asset>();
  for (const c of nb.cells ?? []) {
    const src = (c.cell_type === "markdown" ? withoutRoom(joined(c.source)).replace(/^ *:(?:eq)?label:`[^`\n]*` *$/gm, "") : joined(c.source)).trim();
    const hide = c.cell_type === "code" ? hidden(c, src) : undefined;
    if (hide === "all" || (c.cell_type === "code" && LICENSE.test(src)) || /^#+ Copyright \d{4}[^\n]*$/.test(src)) continue;
    if (c.cell_type === "markdown" && src) {
      parts.push(withoutButtons(inlineMath(rewriteImageUrls(htmlCells(base && /^https?:/.test(base) ? absolutize(src, base) : src), (url) => {
        if (!url.startsWith("attachment:")) {
          if (!base || /^[a-z][\w+.-]*:|^\/\/|^#/i.test(url)) return;
          try {
            const href = new URL(url, base).href;
            // A picture that isn't beside the file stays as written: never a link to this Mac's folder in a doc.md.
            return !href.startsWith("file:") || existsSync(decodeURIComponent(new URL(href).pathname)) ? href : undefined;
          } catch { return; }
        }
        const name = url.slice("attachment:".length);
        let decoded = name;
        try { decoded = decodeURIComponent(name); } catch { /* A literal percent is also a valid attachment name. */ }
        const bundle = c.attachments?.[name] ?? c.attachments?.[decoded];
        const [type, ext] = PLOTS.find(([t]) => bundle?.[t]) ?? [];
        if (!type || !ext) return;
        const raw = joined(bundle![type]);
        const data = ext === "svg" ? new TextEncoder().encode(raw) : Uint8Array.from(atob(raw.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
        const saved = assetName(data, ext);
        assets.set(saved, { name: saved, data });
        return `assets/${saved}`;
      }))));
      if (!parts.at(-1)) parts.pop();
      // `# Title`, or `Title` underlined with `===`; else a first cell that is one bold line
      // ("**Chapter 4 – Training Models**", before a "# Setup").
      title ??= src.match(/^#\s+(.+)$|^(\S.*)\n=+\s*$/m)?.slice(1).find(Boolean)?.trim();
      down ??= c === nb.cells?.[0] ? src.match(/^#{2,3}[ \t]+(.+)/)?.[1]?.trim() : undefined;
      by ??= parts.length < 3 ? signed(parts.at(-1) ?? "") : undefined;
      bold ??= parts.length === 1 ? src.match(/^\*\*([^*\n]+)\*\*$/)?.[1]?.trim() : undefined;
    }
    if (c.cell_type !== "code" || !src) continue;
    if (!hide) parts.push(fenced(lang, src));
    // A plot's own text/plain is only "<Figure size 640x480 with 1 Axes>": the image stands for it.
    let text = "";
    const flushText = () => {
      const out = text.trim();
      if (out) parts.push(fenced("text", out.length > MAX_OUTPUT ? out.slice(0, MAX_OUTPUT) + "\n…" : out));
      text = "";
    };
    for (const o of c.outputs ?? []) {
      const [type, ext] = PLOTS.find(([t]) => o.data?.[t]) ?? [];
      if (type && ext) {
        flushText();
        // A plot: a PNG or JPEG is base64 in the notebook, an SVG is its text.
        const raw = joined(o.data![type]);
        const data = ext === "svg" ? new TextEncoder().encode(raw) : Uint8Array.from(atob(raw.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
        const name = assetName(data, ext);
        assets.set(name, { name, data });
        parts.push(`![](assets/${name})`);
      } else if (o.output_type === "error") {
        flushText();
        text = (o.traceback?.length ? o.traceback.join("\n") : [o.ename, o.evalue].filter(Boolean).join(": ")).replace(/\x1b\[[0-9;]*m/g, "");
        flushText();
      } else if (o.data?.["text/html"] && (!o.data["text/plain"] || /<table\b/i.test(joined(o.data["text/html"])) || /^<[\w.]+ object(?: at 0x[0-9a-f]+)?>$/i.test(joined(o.data["text/plain"]).trim()))) {
        // A result with a plain-text twin keeps the plain form, but for a table (a pandas DataFrame): its twin is
        // columns held apart by spaces, which the reader cannot show as one (real-use round 9). Nor when the twin
        // only names the Python object (`<IPython.core.display.HTML object>`), which says nothing of what it
        // showed (real-use round 17).
        flushText();
        const html = td.turndown(joined(o.data["text/html"])).trim();
        if (html) parts.push(html);
        // What a cell's last line left behind, named for programs alone.
      } else if (!/^<[\w.]+(?: [\w.]+)*(?: object)? at 0x[0-9a-f]+>$/i.test(joined(o.data?.["text/plain"]).trim())) text += joined(o.text ?? o.data?.["text/plain"]);
    }
    flushText();
  }
  if (!parts.length) throw new Error("This notebook has no cells to read.");
  const names = (Array.isArray(nb.metadata?.authors) ? nb.metadata.authors : []).flatMap((a) => {
    const n = typeof a === "string" ? a : a && typeof a === "object" && typeof (a as { name?: unknown }).name === "string" ? (a as { name: string }).name : "";
    return n.trim() ? [n.trim()] : [];
  });
  return { title: bold ?? title ?? down, ...(names.length ? { author: names.join(", "), ...(by?.published && { published: by.published }) } : by), body: parts.join("\n\n") + "\n", assets: [...assets.values()] };
}
