// What a page's site says around an article, and what it says of the article nowhere else: whose site it is, the day in
// its address, the record it asks to be cited by. Everything here works from the address, the page's own labels and the
// Markdown, so it runs after the extractor and needs none of its rules.
import { authorList, byline, cleanAuthor } from "./check.ts";

/** Well-known writers whose own sites name them nowhere a reader of the page could find it. */
const OWNERS: Record<string, string> = {
  "paulgraham.com": "Paul Graham",
  "danluu.com": "Dan Luu",
  "calnewport.com": "Cal Newport",
  "overreacted.io": "Dan Abramov",
  "colah.github.io": "Christopher Olah",
  "notes.andymatuschak.org": "Andy Matuschak",
  "andymatuschak.org": "Andy Matuschak",
  "benkuhn.net": "Ben Kuhn",
  "ferd.ca": "Fred Hebert",
  "slatestarcodex.com": "Scott Alexander",
  "waitbutwhy.com": "Tim Urban",
};
/** The writer of a site kept by one person, by its address. */
export const ownerAt = (url: string) => OWNERS[(URL.parse(url)?.hostname ?? "").replace(/^www\./, "")];

const WORD = "\\p{Lu}[\\p{L}’'-]*\\.?";
const NAME = new RegExp(`^${WORD}(?: ${WORD}){1,3}$`, "u");
/** A firm's or a paper's name is no person's. */
const FIRM = /\b(?:inc|llc|ltd|gmbh|group|media|press|publishing|university|institute|foundation|labs?|news|times|post|magazine|journal|society|software|company|school|college|health|academy|project|team|blog|docs|documentation|guide|handbook|center|centre|network|association)\b/i;
const letters = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "");

/** Whose site a page with no byline is on: a person named by the site ("Stratechery by Ben Thompson"), by the end of its
 *  title ("Advice · Patrick Collison"), its link home ("Andrej Karpathy blog") or its copyright line, when the address has
 *  that name in it or the page speaks as one person. Never a firm's name. */
export function siteOwner(document: Document, url: string, text: string): string | undefined {
  const host = URL.parse(url)?.hostname.replace(/^(?:www|blog)\./, "");
  if (!host) return undefined;
  const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  const site = flat(document.querySelector('meta[property="og:site_name"]')?.getAttribute("content"));
  const title = flat(document.querySelector("title")?.textContent);
  const tail = /(?: [-–—|·•»] | :: )([^|·•»]+)$/u.exec(title)?.[1] ?? "";
  const person = (s: string) => {
    const n = flat(s).replace(/(?:[’']s)?\s+(?:blog|weblog|website|homepage|site)$/i, "").replace(/,? all rights reserved\.?$/i, "").replace(/[.,]$/, "");
    return NAME.test(n) && !FIRM.test(n) ? n : undefined;
  };
  // "… by First Last", the site's or the page's own name for its maker.
  for (const s of [site, tail, title]) {
    const by = new RegExp(`\\S by (${WORD}(?: ${WORD}){1,3})$`, "u").exec(s)?.[1];
    if (by && person(by)) return by;
  }
  const home = Array.from(document.querySelectorAll("a[href]")).filter((a) => {
    const at = URL.parse(a.getAttribute("href")!, url);
    return at?.hostname === URL.parse(url)?.hostname && at?.pathname === "/";
  }).map((a) => a.textContent ?? "");
  const joined = letters(host), labels = host.split(".").slice(0, -1).map(letters);
  const first = (text.match(/(?<![\p{L}*“"])I(?:[’'](?:ve|m|d|ll))?(?= \p{Ll})/gu) ?? []).length >= 5;
  for (const s of [site, tail, ...home.slice(0, 4), title]) {
    const n = person(s);
    if (!n) continue;
    const whole = letters(n), words = n.split(" ").map(letters).filter((w) => w.length > 2);
    if (labels.includes(whole) || joined === whole || joined === words.at(-1) || (first && words.length > 1 && labels.includes(words.at(-1)!))) return n;
  }
  if (!first) return undefined;
  const foot = Array.from(document.querySelectorAll("footer, [class*=footer i], [class*=copyright i], [id*=footer i], body > *:last-child")).map((e) => flat(e.textContent)).join(" ");
  const held = new RegExp(`(?:©|\\(c\\)|copyright)[\\s©\\d–—,-]{0,24}(${WORD}(?: ${WORD}){1,2})(?=\\s*(?:$|[.,|(\\d–—-]|All rights))`, "iu").exec(foot)?.[1];
  // A firm is named by its address's first word ("Coursera Inc").
  return held && person(held) && !labels.includes(letters(held.split(" ")[0]!)) ? held : undefined;
}

const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** The day a blog files a post under in its address: "/2024/Dec/31/", "/2012/01/23/", "/2015-08-27-title", or a year and a month alone. */
export function addressDate(url: string): string | undefined {
  const path = URL.parse(url)?.pathname ?? "";
  const m = /\/((?:19|20)\d\d)[/-](\d{1,2}|[a-z]{3})(?:[/-](\d{1,2}))?(?=[/-]|$)/i.exec(path);
  if (!m) return undefined;
  const month = /^\d/.test(m[2]!) ? Number(m[2]) : MON.indexOf(m[2]!.toLowerCase()) + 1, day = m[3] ? Number(m[3]) : undefined;
  const at = new Date(Date.UTC(Number(m[1]), month - 1, day ?? 1));
  if (month < 1 || month > 12 || at.getUTCMonth() !== month - 1 || at.getTime() > Date.now()) return undefined;
  return `${m[1]}-${String(month).padStart(2, "0")}${day ? `-${String(day).padStart(2, "0")}` : ""}`;
}

/** What a page asks to be cited by, when it is this page: a BibTeX record with its title names every author, in order. */
export function ownRecord(md: string, title: string): { author?: string; year?: string } | undefined {
  const same = (s: string) => s.replace(/[{}\\]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  for (const [, record] of md.matchAll(/^`{3,}[^\n]*\n\s*(@\w+\s*\{[\s\S]*?)\n`{3,}$/gm)) {
    const field = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|"([^"]*)"|(\\d+))`, "i").exec(record!)?.slice(1).find(Boolean)?.replace(/\s+/g, " ").trim();
    const named = field("title");
    if (!named || !title || !(same(named) === same(title) || same(title).startsWith(same(named)))) continue;
    const people = (field("author") ?? "").replace(/[{}]/g, "").split(/ and /).map((n) => authorList([n.trim()]) ?? "").filter((n) => n && n !== "others");
    return { author: people.length ? cleanAuthor(byline(people)) : undefined, year: field("date")?.match(/^\d{4}-\d\d(?:-\d\d)?$/)?.[0] ?? field("year")?.match(/^\d{4}$/)?.[0] };
  }
  return undefined;
}

/** Headings over a site's links to its other pages. */
const MORE = /^(?:more (?:articles|posts|stories|reading)(?: (?:from|on|by|in) .{1,40})?|(?:all|other|latest|recent|popular|similar) .{0,40}(?:articles|posts|stories)|related(?: (?:articles|posts|stories|content|pages))?|you (?:might|may) also (?:like|enjoy|be interested in).*|read (?:next|this next|more)|up next|what to read next|keep (?:reading|learning)|recommended(?: (?:articles|posts|for you))?)[:.]?$/i;
const words = (s: string) => (s.replace(/!?\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").match(/[\p{L}\p{N}]+/gu) ?? []).length;
const TIPS = /^(?:www\.)?(?:ko-fi\.com|buymeacoffee\.com|patreon\.com|paypal\.me|liberapay\.com)$/;
const bare = (b: string) => b.replace(/^#{1,6}\s+/, "").replace(/^(\*{2,3}|_{2,3})(.*)\1$/s, "$2").trim();

/** The article without what its site sets around every one of them: a list of its other posts, a tip jar, "Edit this page",
 *  the word "Contents" over a list that stayed behind, the same pull quote again between every two parts. Only whole
 *  paragraphs go, and only where they stand as the site's: a list an author made, with words of their own in it, stays. */
export function siteWords(md: string, url: string, published?: string): string {
  const host = URL.parse(url)?.host;
  const parts: string[] = [];
  let fence = "";
  for (const part of md.trim().split(/\n{2,}/)) {
    if (fence) parts[parts.length - 1] += `\n\n${part}`;
    else parts.push(part);
    for (const [, mark] of part.matchAll(/^\s*(?:>\s?)*(`{3,}|~{3,})/gm)) fence = !fence ? mark! : mark!.startsWith(fence) ? "" : fence;
  }
  const code = (b: string) => /^\s*(?:>\s?)*(?:`{3,}|~{3,})/m.test(b);
  let blocks = parts.map((b) => code(b) ? b : /^(?:\\?[*•]\s*){3,}$/.test(b.trim()) ? "---"
    // What a link says to a screen reader: "“4 layouts for the price of 1”(opens in new tab)".
    : b.replace(/\s*\(opens? in (?:a )?new (?:tab|window)\)/gi, ""));

  // The list of parts went, its name stayed.
  for (let i = 0; i < Math.min(6, blocks.length - 1); i++)
    if (/^(?:table of )?contents$|^on this page$/i.test(bare(blocks[i]!)) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(blocks[i + 1]!) ) blocks.splice(i--, 1);
  // The page's date as its first line ("July 2023"): the source says it under its title.
  const [line = "", ...under] = (blocks[0] ?? "").split("\n"), day = line.replace(/[\s\u00a0]+/g, " ").trim();
  const at = /^[A-Z][a-z]{2,8}\.? (?:\d{1,2}(?:st|nd|rd|th)?, )?(?:19|20)\d\d$/.test(day) ? Date.parse(`${day.replace(/(\d)(?:st|nd|rd|th),/, "$1,").replace(/^([A-Za-z]+)\.? (\d{4})$/, "$1 1, $2")} UTC`) : NaN;
  if (published && !Number.isNaN(at) && new Date(at).toISOString().startsWith(published.slice(0, 7))) {
    const left = under.join("\n").trim();
    if (left) blocks[0] = left;
    else blocks.shift();
  }

  const own = (b: string) => {
    const a = /^\[((?:\\.|[^\]\\])*)\]\((\S+?)(?:\s+"[^"]*")?\)$/.exec(bare(b));
    return !!a && (TIPS.test(URL.parse(a[2]!, url)?.hostname ?? "") || /^(?:edit|improve|fix|view|fork|suggest)\b.{0,40}\b(?:page|post|github|tangled|gitlab|source|edits?)$/i.test(a[1]!));
  };
  while (blocks.length > 3 && own(blocks[0]!)) blocks.shift();
  const closing = (b: string) => own(b) || /^(?:\*{2})?follow (?:topics and authors|\S+ on (?:twitter|x|linkedin|instagram))\b/i.test(b.trim());
  while (blocks.length > 3 && closing(blocks.at(-1)!)) {
    blocks.pop();
    if (blocks.at(-1)!.trim() === "---") blocks.pop();
  }
  // "Last updated on", and its day, under the last paragraph.
  for (const n of [2, 1]) if (blocks.length > n + 2 && /^last (?:updated|modified|edited)(?: on)?:?(?: [\p{L}\d.,:/ -]{4,40})?$/iu.test(blocks.slice(-n).map(bare).join(" "))) { blocks.splice(-n); break; }

  // The site's other pages: from their heading on there is nothing but links, and each leads to this site.
  for (let i = Math.max(3, Math.floor(blocks.length * 0.5)); i < blocks.length; i++) {
    const name = blocks[i]!.trim();
    if (code(name) || name.includes("\n") || name.length > 90 || !MORE.test(bare(name))) continue;
    const rest = blocks.slice(i + 1);
    const links = [...rest.join("\n\n").replace(/!\[[^\]]*\]\([^)]*\)/g, "").matchAll(/\]\((\S+?)(?:\s+"[^"]*")?\)/g)].map((m) => URL.parse(m[1]!, url)?.host);
    const prose = (b: string) => code(b) || /^\[\^/.test(b) || b.split("\n").some((l) => words(l.replace(/\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, "")) > 12);
    if (links.length < 2 || links.some((h) => h !== host) || rest.filter(prose).length > links.length / 3) continue;
    blocks = blocks.slice(0, i);
    while (blocks.at(-1)?.trim() === "---") blocks.pop();
    break;
  }
  // The same paragraph between every two parts is the page's furniture: once is enough. Side by side it is his words.
  const beside = new Set(blocks.filter((b, i) => b === blocks[i + 1]));
  const seen = new Map<string, number>();
  for (const b of blocks) seen.set(b, (seen.get(b) ?? 0) + 1);
  const shown = new Set<string>();
  blocks = blocks.filter((b) => {
    if (code(b) || beside.has(b) || /^\s*(?:[-*+>|]|\d+[.)]|#|!\[|\[\^)/.test(b) || (seen.get(b) ?? 0) < 3 || words(b) < 10) return true;
    return !shown.has(b) && !!shown.add(b);
  });
  return blocks.join("\n\n") + "\n";
}
