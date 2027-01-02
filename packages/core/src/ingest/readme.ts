// A README (GitHub's, or the card of a Hugging Face model or dataset) as reading: without the marks of its build and the
// blanks of its template, and with the HTML written inside its lines as Markdown, since the reader shows no raw HTML.
import { outsideCode, paragraphs } from "./check.ts";

/** Pictures that say how a project's build, version or chat stands today: none of it is the text's. */
const BADGE = /shields\.io|badge\.fury\.io|badgen\.net|dcbadge|codecov\.io|coveralls\.io|travis-ci|circleci\.com|ci\.appveyor|app\.netlify\.com\/api|readthedocs\.(?:org|io)\/projects\/[^)"'\s]*badge|\/badges?[/.]|badge\.svg|[?&/]badge\b|bestpractices|api\.star-history|opencollective\.com\/[^)"'\s]*\.svg|deepwiki\.com\/badge|trendshift\.io/i;
const IMG = String.raw`!\[[^\]\n]*\]\([^)\s]*(?:\s+"[^"\n]*")?\)`;

/** The badges out, each with the link around it; a line that was only badges goes too. A button that opens the page somewhere
 *  ("Open in Colab") is its words' link. */
const withoutBadges = (md: string): string =>
  outsideCode(md, (text) => {
    const swap = (all: string, alt: string, src: string, to?: string) =>
      !BADGE.test(src) ? all : /^open in\b/i.test(alt) && to ? `[${alt}](${to})` : "\uE010";
    return text
      .replace(new RegExp(String.raw`\[(${IMG})\]\(([^)\s]*)[^)\n]*\)`, "g"), (all, img: string, to: string) => swap(all, /!\[([^\]]*)/.exec(img)![1]!, img, to))
      .replace(new RegExp(IMG, "g"), (img) => swap(img, "", img))
      .replace(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>\s*<img\b([^>]*)>\s*<\/a>/gi, (all, to: string, tag: string) => swap(all, /\balt=["']([^"']*)/i.exec(tag)?.[1] ?? "", /\bsrc=["']([^"']*)/i.exec(tag)?.[1] ?? "", to))
      .replace(/<img\b([^>]*)>/gi, (all, tag: string) => swap(all, "", /\bsrc=["']([^"']*)/i.exec(tag)?.[1] ?? ""))
      .replace(/^[ \t|·•&;a-z]*\uE010(?:[ \t|·•]|&(?:middot|nbsp);|<br ?\/?>|\uE010)*\n/gm, (line) => (/[a-z]{2}/i.test(line.replace(/&\w+;|<br ?\/?>/g, "")) ? line : ""))
      .replace(/(?:[ \t]|&(?:middot|nbsp);)*\uE010/g, "");
  });

/** A heading over nothing but "[More Information Needed]", the template of a card its writer never filled. */
const withoutBlanks = (md: string): string => {
  const blocks = paragraphs(md);
  const blank = (b: string) => /^(?:<!--[\s\S]*?-->\s*)?(?:[-*] \*\*[^*\n]+\*\*:?\s*)?\[More Information Needed\](?:\([^)]*\))?$/i.test(b.trim());
  const level = (b: string) => /^(#{1,6}) /.exec(b)?.[1]!.length ?? 7;
  const kept = [...blocks];
  // From the end, so a heading left over an empty one goes with it. `emptied`: what stood here was a blank.
  let emptied = false;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i]!, next = kept[i + 1], own = level(b);
    if (blank(b) || (emptied && own > 1 && own < 7 && !b.includes("\n") && (!next || level(next) <= own))) kept.splice(i, 1), emptied = true;
    else emptied = false;
  }
  return kept.join("\n\n") + (md.endsWith("\n") ? "\n" : "");
};

/** Lines that only make room on a page (`&nbsp;`, `<br>`, `<center>`), and a tool's or a lawyer's comments: nothing to read. */
export const withoutRoom = (md: string): string =>
  outsideCode(md, (text) => text.replace(/<!--(?! (?:page|chapter|slide) \d)[\s\S]*?-->/g, "").replace(/^[ \t]*(?:(?:&(?:nbsp|emsp|ensp|#160|#xa0);|<\/?(?:br|center)\b[^>]*>)[ \t]*)+(?:\n|(?![\s\S]))/gim, (_, at: number, all: string) =>
      // One inside an HTML block goes whole: a blank line there would end the block.
      /(?:^|\n)[ \t]*<[^\n]*\n$/.test(all.slice(Math.max(0, at - 400), at)) ? "" : "\n"));

export const readmeText = (md: string): string => withoutBlanks(withoutRoom(withoutBadges(md.replace(/\r\n/g, "\n"))));

/** A Hugging Face model's or dataset's card, where it is kept as Markdown: its page is the card among buttons, download
 *  counts and a widget. */
export function cardOf(url: string): { raw: string; owner: string; name: string } | undefined {
  const m = /^https:\/\/huggingface\.co\/(datasets\/)?([\w.-]+)\/([\w.-]+)\/?(?:[?#].*)?$/.exec(url);
  if (!m || (!m[1] && /^(?:datasets|spaces|docs|blog|papers|collections|learn|join|login|settings|organizations|tasks|posts|new|pricing|enterprise|chat|models|search|api|inference|changelog|storage)$/.test(m[2]!))) return undefined;
  return { raw: `https://huggingface.co/${m[1] ?? ""}${m[2]}/${m[3]}/resolve/main/README.md`, owner: m[2]!, name: m[3]! };
}
