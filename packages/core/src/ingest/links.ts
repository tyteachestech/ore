// Links whose page is not the thing to read, pointed at what is: a GitHub repo at its README, a
// file on GitHub, nbviewer or Colab at its raw text, a shared Google Doc, Drive file, Slides deck or Sheet at its export, an
// arXiv abstract at the paper's full HTML. Others pass through.

import { outsideCode } from "./check.ts";

export type Rewrite =
  /** Fetch this instead; `base` resolves the README's relative links and images. */
  | { kind: "fetch"; url: string; title?: string; author?: string; base?: string }
  /** A GitHub repo: its README, found through the API (raw guesses when that is refused). */
  | { kind: "readme"; owner: string; repo: string };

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
const ARXIV = /^https?:\/\/(?:www\.)?arxiv\.org\/abs\/([\w.\/-]+?)(?:v\d+)?\/?(?:[?#].*)?$/;
/** github.com paths that are site pages, not repos. */
const GH_PAGES = new Set(["orgs", "topics", "settings", "marketplace", "explore", "features", "pricing", "sponsors", "collections", "trending"]);

export function rewrite(url: string): Rewrite | null {
  let m = url.match(GH_BLOB) ?? url.match(NBVIEWER) ?? url.match(COLAB);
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
  if ((m = url.match(ARXIV))) return { kind: "fetch", url: `https://arxiv.org/html/${m[1]}` };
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
  const page = base.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\//, "https://github.com/$1/$2/blob/");
  const resolve = (href: string, against: string) => {
    if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(href)) return href;
    try {
      return new URL(href, against).href;
    } catch {
      return href;
    }
  };
  return outsideCode(md, (text) =>
    text
      .replace(/(!\[(?:\\.|[^\]\\])*\]\()([^)\s]+)/g, (_, pre, href) => pre + resolve(href, base))
      .replace(/((?:^|[^!])\[[^\]]*\]\()([^)\s]+)/g, (_, pre, href) => pre + resolve(href, page))
      .replace(/(<img\b[^>]*\bsrc=["'])([^"']+)/gi, (_, pre, href) => pre + resolve(href, base))
      .replace(/(<a\b[^>]*\bhref=["'])([^"']+)/gi, (_, pre, href) => pre + resolve(href, page)),
  );
}
