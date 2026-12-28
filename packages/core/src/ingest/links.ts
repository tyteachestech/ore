// Links whose page is not the thing to read, pointed at what is: a GitHub repo at its README, a
// file on GitHub, nbviewer or Colab at its raw text, a shared Google Doc, Drive file, Slides deck or Sheet at its export, an
// arXiv abstract or PDF at the paper's full HTML, a Project Gutenberg or Standard Ebooks book's page at its EPUB. Others pass through.

import { outsideCode } from "./check.ts";

export type Rewrite =
  /** Fetch this instead; `base` resolves the README's relative links and images. */
  | { kind: "fetch"; url: string; title?: string; author?: string; base?: string }
  /** A GitHub repo: its README, found through the API (raw guesses when that is refused). */
  | { kind: "readme"; owner: string; repo: string; /** This one, in a markup GitHub shows as a page. */ file?: string };
/** Markup GitHub shows as a page, as it does Markdown: a README.rst read as its raw code ("|Logo|", ".. code:: python"). */
export const GH_MARKUP = /\.(?:rst|adoc|asciidoc|org|textile|mediawiki|rdoc|creole)$/i;

const GH_REPO = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?(?:[?#].*)?$/;
const GH_TREE = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/tree\/[^?#]+$/;
const GH_BLOB = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/blob\/([^?#]+)/;
const NBVIEWER = /^https?:\/\/nbviewer\.(?:org|jupyter\.org)\/github\/([\w.-]+)\/([\w.-]+)\/blob\/([^?#]+)/;
const COLAB = /^https?:\/\/colab\.research\.google\.com\/github\/([\w.-]+)\/([\w.-]+)\/blob\/([^?#]+)/;
/** A file shared from Google Drive (a class's PDF, a Colab notebook kept there): its page is a viewer with no text. */
const GDRIVE = /^https?:\/\/(?:drive\.google\.com\/(?:file\/d\/|open\?(?:[^#]*&)?id=)|colab\.research\.google\.com\/drive\/)([\w-]+)/;
const GDOC = /^https?:\/\/docs\.google\.com\/document\/d\/([\w-]+)/;
const GSLIDES = /^https?:\/\/docs\.google\.com\/presentation\/d\/([\w-]+)/;
const GSHEETS = /^https?:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/;
/** The paper an arXiv link names: its abstract, its PDF or its page, in any version, with or without an old paper's
 *  subject (`math.GT/0309136` is `math/0309136`, the one arXiv's listing knows). */
export const arxivId = (url: string): string | undefined =>
  url.match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Za-z-]+)?\/\d{7}))(?:v\d+)?(?:\.pdf)?\/?(?:[?#].*)?$/)?.[1]!.replace(/\.[A-Za-z-]+\//, "/");
const GUTENBERG = /^https?:\/\/(?:(?:www|m)\.)?gutenberg\.org\/ebooks\/(\d+)\/?(?:[?#].*)?$/;
const STANDARD_EBOOKS = /^https?:\/\/(?:www\.)?standardebooks\.org\/ebooks\/((?!.*\/(?:text|downloads)(?:\/|$))[\w-]+(?:\/[\w-]+)+)\/?(?:[?#].*)?$/;
/** github.com paths that are site pages, not repos. */
const GH_PAGES = new Set(["orgs", "topics", "settings", "marketplace", "explore", "features", "pricing", "sponsors", "collections", "trending"]);

export function rewrite(url: string): Rewrite | null {
  let m = url.match(GH_BLOB);
  if (m && GH_MARKUP.test(m[3]!)) return { kind: "readme", owner: m[1]!, repo: m[2]!, file: m[3]! };
  m ??= url.match(NBVIEWER) ?? url.match(COLAB);
  if (m) {
    const raw = `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
    return { kind: "fetch", url: raw, author: m[1], base: raw };
  }
  m = url.match(GH_REPO) ?? url.match(GH_TREE);
  if (m && !GH_PAGES.has(m[1]!)) return { kind: "readme", owner: m[1]!, repo: m[2]! };
  if ((m = url.match(GDOC))) return { kind: "fetch", url: `https://docs.google.com/document/d/${m[1]}/export?format=docx` };
  if ((m = url.match(GSLIDES))) return { kind: "fetch", url: `https://docs.google.com/presentation/d/${m[1]}/export/pptx` };
  if ((m = url.match(GSHEETS))) return { kind: "fetch", url: `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx` };
  if ((m = url.match(GDRIVE))) return { kind: "fetch", url: `https://drive.google.com/uc?export=download&id=${m[1]}` };
  // Its page has the figures, tables and formulas its PDF only draws; a link to one version, that version's.
  const paper = /\/(?:abs|pdf)\//.test(url) && arxivId(url);
  if (paper) return { kind: "fetch", url: `https://arxiv.org/html/${paper}${url.match(/(?<=\d)v\d+(?=(?:\.pdf)?\/?(?:[?#]|$))/)?.[0] ?? ""}` };
  // The page lists the book's downloads: the one with its pictures and chapters.
  if ((m = url.match(GUTENBERG))) return { kind: "fetch", url: `https://www.gutenberg.org/ebooks/${m[1]}.epub3.images` };
  if ((m = url.match(STANDARD_EBOOKS))) return { kind: "fetch", url: `https://standardebooks.org/ebooks/${m[1]}/downloads/${m[1]!.replaceAll("/", "_")}.epub` };
  return null;
}

/** The article a Hugging Face Space shows (F1564): the Space's own page is only a frame around a page at an
 *  address of its own. Only a static Space, which is a page of text; the others are apps, drawn by their scripts. */
export function spaceArticle(html: string, url: string): string | undefined {
  if (!/^https:\/\/huggingface\.co\/spaces\/[\w.-]+\/[\w.-]+\/?(?:[?#].*)?$/.test(url)) return undefined;
  for (const m of html.matchAll(/<iframe\b[^>]*\bsrc=["']([^"']+)["']/gi)) if (/^https:\/\/[\w-]+\.static\.hf\.space\//.test(m[1]!)) return m[1]!.replace(/&amp;/g, "&");
  return undefined;
}

/** Relative links and images in Markdown made absolute against the file they came from: images
 *  from the raw file's folder, links to their page on GitHub. */
export function absolutize(md: string, base: string): string {
  const page = pageOf(base);
  // Where each link's and picture's address stands, last first. Read from the text's own structure: a link may be
  // named by code ("[`api`](docs/api.md)") or by a picture.
  const { fromMarkdown } = require("mdast-util-from-markdown") as typeof import("mdast-util-from-markdown");
  type Node = { type: string; children?: Node[]; position?: { start: { offset?: number }; end: { offset?: number } } };
  const found: { at: number; href: string; against: string }[] = [];
  const walk = (n: Node) => {
    if (n.type === "link" || n.type === "image") {
      const from = n.children?.at(-1)?.position?.end.offset ?? n.position!.start.offset!;
      const text = md.slice(from, n.position!.end.offset!);
      const m = n.type === "link" ? text.match(/^(\]\(\s*<?)([^)\s>]+)/) : text.match(/^(!\[(?:\\.|`[^`]*`|[^\]\\])*\]\(\s*<?)([^)\s>]+)/);
      if (m) found.push({ at: from + m[1]!.length, href: m[2]!, against: n.type === "link" ? page : base });
    }
    n.children?.forEach(walk);
  };
  walk(fromMarkdown(md));
  for (const { at, href, against } of found.sort((a, b) => b.at - a.at)) md = md.slice(0, at) + resolve(href, against) + md.slice(at + href.length);
  return outsideCode(md, (text) => absoluteTags(text, base));
}
const pageOf = (raw: string) => raw.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\//, "https://github.com/$1/$2/blob/");
const resolve = (href: string, against: string) => {
  if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(href)) return href;
  try {
    return new URL(href, against).href;
  } catch {
    return href;
  }
};
/** The same for a file's HTML. */
export const absoluteTags = (html: string, base: string): string =>
  html
    .replace(/(<img\b[^>]*\bsrc=["'])([^"']+)/gi, (_, pre, href) => pre + resolve(href, base))
    .replace(/(<a\b[^>]*\bhref=["'])([^"']+)/gi, (_, pre, href) => pre + resolve(href, pageOf(base)));
