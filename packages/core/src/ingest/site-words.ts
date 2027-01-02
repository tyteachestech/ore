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
  "karpathy.bearblog.dev": "Andrej Karpathy",
  "thesephist.com": "Linus Lee",
  // Books read online a chapter at a time, whose pages name the book and never its writers.
  "eloquentjavascript.net": "Marijn Haverbeke",
  "javascript.info": "Ilya Kantor",
  "feynmanlectures.caltech.edu": "Richard P. Feynman et al.",
  "d2l.ai": "Aston Zhang et al.",
  "use-the-index-luke.com": "Markus Winand",
  "refactoring.guru": "Alexander Shvets",
};
/** The writer of a site kept by one person, by its address. */
export const ownerAt = (url: string) => {
  const at = URL.parse(url), host = (at?.hostname ?? "").replace(/^www\./, "");
  return host === "git-scm.com" && at!.pathname.startsWith("/book/") ? "Scott Chacon and Ben Straub" : OWNERS[host];
};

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
  // A link to all of a writer's posts, and only one writer's.
  const all = new Set(Array.from(document.querySelectorAll('a[aria-label^="All posts from "]')).map((a) => a.getAttribute("aria-label")!.slice(15).trim()));
  if (all.size === 1 && person([...all][0]!)) return [...all][0];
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
  const foot = Array.from(document.querySelectorAll("footer, [class*=footer i], [class*=copyright i], [id*=footer i], body > *:last-child")).map((e) => flat(e.textContent))
    // Or a short line of its own anywhere ("© 2003 - 2026 Paul Dawkins").
    .concat(Array.from(document.querySelectorAll("div, p, span, small, li, td")).map((e) => e.textContent ?? "").filter((t) => t.length < 200 && /©|copyright/i.test(t)).map(flat)).join(" | ");
  const held = new RegExp(`(?:©|\\([Cc]\\)|[Cc]opyright|COPYRIGHT)[\\s©\\d–—,-]{0,24}(${WORD}(?: (?!All rig)${WORD}){1,2})(?=\\s*(?:$|[.,|(\\d–—-]|All rig))`, "u").exec(foot)?.[1];
  // Where the page never says "I", something else has to say this is a person: a link to them, or "Paul's Notes" over the site.
  const shown = () => Array.from(document.querySelectorAll("a")).map((a) => flat(a.textContent)).some((a) => a === `${held} on Mastodon` || a === `${held} on Twitter`) || home.some((h) => new RegExp(`^${held!.split(" ")[0]}[’']s `).test(flat(h)));
  if (!first && !(held && shown())) return undefined;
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

/** Who a page's first lines credit ("Lesson by Grant Sanderson", "This article was contributed by …"), or who signs its last
 *  ("—Julian Shapiro" on julian.com, "Regards," and a name). */
export function creditLine(md: string, url: string): string | undefined {
  for (const line of md.split(/\n+/, 14)) {
    const who = /^[*_]{0,3}(?:(?:lesson|words|written|story|text|article|post)|this (?:article|post) was (?:contributed|written)) by:?\s+(.{4,60}?)[*_]{0,3}\s*$/i.exec(line.replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").trim())?.[1];
    if (who && NAME.test(who) && !FIRM.test(who)) return who;
  }
  const [before = "", last = ""] = md.trim().split(/\n+/).slice(-2).map((l) => l.trim());
  const signed = last.replace(/^[—–-]+\s*/, ""), host = letters((URL.parse(url)?.hostname ?? "").replace(/^www\.|\.[a-z]+$/g, ""));
  if (!NAME.test(signed) || FIRM.test(signed)) return undefined;
  return /^(?:(?:best|kind|warm) )?(?:regards|wishes|thanks|cheers|best|sincerely|yours),?$/i.test(before) || (signed !== last && signed.split(" ").some((w) => letters(w).length > 3 && host === letters(w))) ? signed : undefined;
}

/** A Python proposal opens with a list of its own facts ("Author:", "Status:", "Created: 05-Jul-2001"): who and when it is
 *  by go where every source has them, and the list goes. */
export function proposalFacts(md: string, url: string): { author?: string; published?: string; rest: string } | undefined {
  if (URL.parse(url)?.hostname !== "peps.python.org") return undefined;
  const end = md.indexOf("\n---\n");
  const blocks = (end < 0 ? "" : md.slice(0, end)).split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  if (!/^(?:PEP|Author):?$/.test(blocks[0] ?? "")) return undefined;
  const of = (name: string) => blocks[blocks.findIndex((b) => b === `${name}:`) + 1];
  const people = (blocks.includes("Author:") ? of("Author")! : "").replace(/\s*\\?<[^>]*>|\[((?:\\.|[^\]])*)\]\([^)]*\)/g, "$1").split(/,\s+/).filter((n) => /^\p{Lu}[\p{L}.’' -]{2,40}$/u.test(n));
  const made = blocks.includes("Created:") ? Date.parse(`${of("Created")} UTC`) : NaN;
  return { author: people.length ? cleanAuthor(byline(people)) : undefined, published: Number.isNaN(made) ? undefined : new Date(made).toISOString().slice(0, 10), rest: md.slice(end + 5).trim() };
}

/** What a page says of its writers and day in a place of its own: a gist (its owner, where the page's data had a number for
 *  a name), a speech at the Federal Reserve, Project Gutenberg's header, every author an RFC lists. */
export function ownFacts(document: Document, url: string): { author?: string; published?: string } {
  const at = URL.parse(url), flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  if (at?.hostname === "gist.github.com") {
    return { author: at.pathname.split("/").filter(Boolean).length > 1 ? at.pathname.split("/")[1] : undefined };
  }
  if (at?.hostname.endsWith("federalreserve.gov")) {
    const who = flat(document.querySelector("p.speaker")?.textContent).replace(/^(?:(?:Vice )?Chair(?:man|woman)?(?: for Supervision)?|Governor|President|Former Chair(?:man)?) /, "");
    const day = Date.parse(`${flat(document.querySelector(".article__time")?.textContent)} UTC`);
    return { author: NAME.test(who) ? who : undefined, published: Number.isNaN(day) ? undefined : new Date(day).toISOString().slice(0, 10) };
  }
  const book = /\bAuthor:\s*([^\n]{3,80})/.exec(document.querySelector("#pg-header, .pg-boilerplate")?.textContent ?? "")?.[1];
  if (book) return { author: cleanAuthor(book) };
  const named = [...new Set(Array.from(document.querySelectorAll('meta[name="author"]')).map((m) => flat(m.getAttribute("content"))))].filter((n) => NAME.test(n));
  return { author: named.length > 1 ? cleanAuthor(byline(named)) : undefined };
}

/** The writers a page names only in its script's data: Harvard Business Review, whose byline read as its footer's links, and
 *  Cloudflare's blog, whose posts came in with none. */
export function dataAuthors(html: string, url: string): string | undefined {
  const host = URL.parse(url)?.hostname ?? "";
  if (host === "blog.cloudflare.com") {
    const names = /&quot;blogAuthor&quot;:&quot;([^&]{3,300})&quot;/.exec(html)?.[1]!.split(",").map((n) => n.trim()).filter(Boolean);
    return names?.length ? cleanAuthor(byline(names)) : undefined;
  }
  if (!/^(?:www\.)?hbr\.org$/.test(host)) return undefined;
  const list = /"authors":\[(\{"name":[\s\S]{0,6000}?\})\]/.exec(html)?.[1] ?? "";
  const names = [...new Set([...list.matchAll(/\{"name":"([^"\\]{3,60})"/g)].map((m) => m[1]!))];
  return names.length ? cleanAuthor(byline(names)) : undefined;
}

/** Who wrote it, where the first line says so beside the day ("Dr Piotr Wozniak, February, 1999 (updated)"): the page's own
 *  data may name whoever posted it. */
export function datedByline(md: string): string | undefined {
  const who = new RegExp(`^(?:[Bb]y:? (?:(?:Dr|Prof|Professor)\\.? )?|(?:Dr|Prof|Professor)\\.? )(${WORD}(?: ${WORD}){1,3}), (?:\\d{1,2} )?[A-Z][a-z]{2,8}(?: \\d{1,2})?,? (?:19|20)\\d\\d(?: \\(\\w+\\))?$`, "u").exec(md.split("\n", 1)[0]!.trim())?.[1];
  return who && !FIRM.test(who) ? who : undefined;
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
const MORE = /^(?:keep learning|master .{2,30} step by step|more (?:articles|posts|stories|reading)(?: (?:from|on|by|in) .{1,40})?|(?:all|other|latest|recent|popular|similar) .{0,40}(?:articles|posts|stories)|related(?: (?:articles|posts|stories|content|pages))?|you (?:might|may) also (?:like|enjoy|be interested in).*|read (?:next|this next|more)|up next|what to read next|keep (?:reading|learning)|recommended(?: (?:articles|posts|for you))?)[:.]?$/i;
const words = (s: string) => (s.replace(/!?\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").match(/[\p{L}\p{N}]+/gu) ?? []).length;
const TIPS = /^(?:www\.)?(?:ko-fi\.com|buymeacoffee\.com|patreon\.com|paypal\.me|liberapay\.com)$/;
const bare = (b: string) => b.replace(/^#{1,6}\s+/, "").replace(/^(\*{2,3}|_{2,3})(.*)\1$/s, "$2").trim();

/** The article without what its site sets around every one of them: a list of its other posts, a tip jar, "Edit this page",
 *  the word "Contents" over a list that stayed behind, the same pull quote again between every two parts. Only whole
 *  paragraphs go, and only where they stand as the site's: a list an author made, with words of their own in it, stays. */
export function siteWords(md: string, url: string, published?: string): string {
  const host = URL.parse(url)?.host;
  // A post written with two line breaks between its paragraphs (HEY World) is one paragraph no longer.
  md = md.replace(/(?<=\S)(?:[ \u00a0]*\n){2,}(?=\S)/g, "\n\n");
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
    // A joiner no one sees, which ends up in what he copies or searches.
    : b.replace(/\s*\(opens? in (?:a )?new (?:tab|window)\)/gi, "").replace(/\u2060/g, "")
      // A note's way back, in words.
      .replace(/\s*\[(?:Return|Back) to (?:text|article|content)\]\(#[^)]*\)/gi, ""));

  // Dots and nothing else, where a page draws its icons.
  blocks = blocks.filter((b) => !/^[.·\s\u200b-\u200d\ufeff]{1,5}$/.test(b) && !/^(?:written|reviewed|edited|posted|published) by:?$/i.test(bare(b)));
  // A step's number on a line of its own, above its words: a list, as the page shows it.
  const steps = blocks.flatMap((b, i) => (/^\d{1,2}$/.test(b.trim()) && blocks[i + 1] && !/^(?:[#>|\d]|[-*+] |`{3})/.test(blocks[i + 1]!) ? [i] : []));
  if (steps.length > 1 && steps.every((at, n) => Number(blocks[at]) === n + 1)) for (const at of steps.reverse()) blocks.splice(at, 2, `${blocks[at]!.trim()}. ${blocks[at + 1]}`);
  // A note that opens with its own number again ("[^2]: 2").
  blocks = blocks.flatMap((b, i) => {
    const n = /^\[\^(\d+)\]: \1$/.exec(b.trim())?.[1];
    return n && blocks[i + 1] && !/^\[\^/.test(blocks[i + 1]!) ? [] : [i && new RegExp(`^\\[\\^(\\d+)\\]: \\1$`).test(blocks[i - 1]!.trim()) && !/^\[\^/.test(b) ? `${blocks[i - 1]!.trim().replace(/\d+$/, "")}${b.trim()}` : b];
  });
  // The list of parts went, its name stayed.
  for (let i = 0; i < Math.min(25, blocks.length - 1); i++)
    if (/^(?:table of )?contents:?$|^on this page:?$/i.test(bare(blocks[i]!)) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(blocks[i + 1]!) ) blocks.splice(i--, 1);
  // Pro Git's edition, and its chapter's name twice.
  if (host === "git-scm.com") while (/^\d(?:st|nd|rd|th) Edition$|^#+ \d+\.\d+ /.test(blocks[0] ?? "")) blocks.shift();
  // A paper's licence for its figures, over its abstract.
  if (/^Provided proper attribution is provided, .{20,200}$/.test(blocks[0] ?? "")) blocks.shift();
  // What a manual says to other programs, not to a reader.
  if (/^(?:this page is also available as markdown|for the complete documentation index, see)\b/i.test(bare(blocks[0] ?? "")) && blocks[0]!.length < 400) blocks.shift();
  // A picture's credit, said again for its larger copy.
  blocks = blocks.filter((b, i) => b !== blocks[i - 1] || !/^(?:credit|photo|image|illustration)s?(?: by)?\b.{0,120}$/i.test(bare(b)));
  // The page's own list of its parts, each a link down the page: Ore shows the outline beside the text.
  for (let i = 0; i < Math.min(8, blocks.length - 3); i++) {
    if (!/^(?:table of )?contents:?$|^(?:on|in) this (?:page|article|post):?$/i.test(bare(blocks[i]!))) continue;
    const items = blocks[i + 1]!.split("\n");
    // One part may have no place to link to.
    const linked = items.filter((l) => /^\s*(?:[-*+]|\d+[.)]) \[(?:\\.|[^\]\\])*\]\(#[^)\s]*\)$/.test(l)).length;
    if (linked > 1 && linked >= items.length - 1 && items.every((l) => /^\s*(?:[-*+]|\d+[.)]) /.test(l))) blocks.splice(i, 2);
    break;
  }
  // The page's date as its first line ("July 2023"): the source says it under its title.
  const [line = "", ...under] = (blocks[0] ?? "").split("\n"), day = line.replace(/[\s\u00a0]+/g, " ").trim();
  const at = /^[A-Z][a-z]{2,8}\.? (?:\d{1,2}(?:st|nd|rd|th)?, )?(?:19|20)\d\d$/.test(day) ? Date.parse(`${day.replace(/(\d)(?:st|nd|rd|th),/, "$1,").replace(/^([A-Za-z]+)\.? (\d{4})$/, "$1 1, $2")} UTC`) : NaN;
  if (published && !Number.isNaN(at) && new Date(at).toISOString().startsWith(published.slice(0, 7))) {
    const left = under.join("\n").trim();
    if (left) blocks[0] = left;
    else blocks.shift();
  }

  const own = (b: string) => {
    const a = /^\[((?:\\.|[^\]\\])*)\]\((\S+?)(?:\s+"[^"]*")?\)\.?(?:\s+\[view as markdown\]\([^)]*\))?$/i.exec(bare(b));
    return !!a && (TIPS.test(URL.parse(a[2]!, url)?.hostname ?? "") || /^(?:edit|improve|fix|view|fork|suggest|update)\b.{0,40}\b(?:page|post|github|tangled|gitlab|source|edits?)$/i.test(a[1]!));
  };
  while (blocks.length > 3 && own(blocks[0]!)) blocks.shift();
  // A count of likes, and what asks for one.
  const ask = (b: string) => /^\d{1,5}$/.test(b.trim()) || /^(?:enjoyed (?:reading )?this|your likes, comments)\b.{0,80}$/i.test(bare(b));
  for (let i = 0; i < Math.min(4, blocks.length - 3); i++) if (/^\d{1,5}$/.test(blocks[i]!.trim()) || /^last (?:updated|modified)(?: on)?:? [\p{L}\d., ]{6,24}$/iu.test(bare(blocks[i]!))) blocks.splice(i--, 1);
  const closing = (b: string) => own(b) || ask(b) || /^(?:was this (?:article|page|guide|tutorial|post) (?:helpful|useful)\??$|previous next$|loading(?:…|\.{3})?$|did you find what you were looking for|let us know so we can improve the quality|browse all .{3,40} content here:?$|explore all courses$|discover our full catalog|use code .{3,20} for \d+% off|(?:subscribe|sign up) (?:to|for) our (?:blog|newsletter)|get the latest posts in your inbox|licensed under (?:\[)?cc by|this content has been made available for informational purposes only|updated on \w{3,9} \d{1,2}, \d{4}$|disclaimer:?|as a service to our readers, harvard health|no content on this site, regardless of date)/i.test(bare(b)) || /^(?:\*{2})?follow (?:topics and authors|\S+ on (?:twitter|x|linkedin|instagram))\b/i.test(b.trim());
  const last = (b: string) => closing(b) || /^#{1,6} (?:browse all .{3,60}|related examples|feedback|share this.{0,20})$/i.test(b.trim()) || /^\[browse [^\]]{3,30}\]\([^)]*\)$/i.test(b.trim()) || /^related examples$/i.test(bare(b));
  while (blocks.length > 3 && last(blocks.at(-1)!)) {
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

/** The box that holds the text, on sites whose pages are mostly menus: the extractor took the menu of every lesson for it. */
const TEXT: [host: RegExp, path: RegExp, box: string][] = [
  [/^(?:www\.)?w3schools\.com$/, /./, "#main"],
  [/^huggingface\.co$/, /^\/(?:learn|docs)\//, ".prose-doc"],
];

/** Parts of a page its site sets inside the article, by the names the site gives them: PostgreSQL's news and version bars and
 *  its correction form, Smashing Magazine's newsletter box, a Docsy manual's commit line. */
const FURNITURE = ".sphx-glr-thumbnails, .w3-sidebar, .nextprev, #book-promo, .banner-content.prom, .sphx-glr-download-link-note, .sphx-glr-footer, .sphx-glr-signature, .sphx-glr-timing, .pillar-post-header-cta, .blog-topics-container, .pg-shout-box, #docComments, .c-garfield__nl, .td-page-meta__lastmod, .td-page-meta";
/** Takes them out before the extractor reads the page, and puts a TypeScript manual's samples back as plain code: the
 *  language's name, the compiler's words (said twice) and a "Try" link were lines of the program. */
export function siteFurniture(document: Document, url: string): void {
  const at = URL.parse(url);
  const box = at && TEXT.find(([host, path]) => host.test(at.hostname) && path.test(at.pathname))?.[2];
  const text = box ? document.querySelector(box) : undefined;
  if (text && (text.textContent ?? "").length > 400) {
    const article = document.createElement("article");
    article.append(...Array.from(text.childNodes));
    document.body.replaceChildren(article);
    // An advert for a course under W3Schools' lesson.
    for (const p of article.querySelectorAll("p")) if (/^\s*Free course: .*Created with\b/.test(p.textContent ?? "") && p.parentElement !== article) p.parentElement!.remove();
  }
  // "Heads up! This page uses features your browser doesn't support": the browser is not his.
  for (const e of document.querySelectorAll("p, div")) if (!e.querySelector("p, div, h1, h2") && (e.textContent ?? "").length < 300 && /\byour browser (?:doesn[’']t|does not|is not|isn[’']t) support/i.test(e.textContent ?? "") && /\b(?:modern|try|update|upgrade|best experience)\b/i.test(e.textContent ?? "")) e.remove();
  for (const e of document.querySelectorAll(FURNITURE)) e.remove();
  // A note's whole text, markup and all, held in its link for a pop-up (80,000 Hours): it spilled into the sentence.
  for (const a of document.querySelectorAll("a[title]")) if (/<\/?[a-z]/i.test(a.getAttribute("title")!) || a.getAttribute("title")!.length > 300) a.removeAttribute("title");
  // A note's mark raised by the page's style alone ("at the time.5"): a mark to every reader of the page, and a loose number to the extractor.
  // Both ends are named the way the extractor looks for.
  for (const a of document.querySelectorAll('a[href^="#fn-"]')) {
    const n = (a.textContent ?? "").trim(), note = document.getElementById(a.getAttribute("href")!.slice(1)) ?? document.getElementById(`fn:${n}`);
    if (!/^\d{1,3}$/.test(n) || a.closest("sup") || note?.tagName !== "LI") continue;
    const sup = document.createElement("sup");
    sup.id = `fnref:${n}`;
    const back = a.id;
    a.replaceWith(sup);
    a.removeAttribute("id");
    a.setAttribute("href", `#fn:${n}`);
    a.textContent = n;
    note.id = `fn:${n}`;
    if (back) for (const b of note.querySelectorAll(`a[href="#${back}"]`)) b.setAttribute("href", `#fnref:${n}`);
    sup.append(a);
  }
  // A standard's list of its own versions and editors, folded shut on the page; an RFC's running head.
  for (const e of document.querySelectorAll(".head details, table.ears")) e.remove();
  // A publisher's mark, drawn in the page's own address (Standard Ebooks' title page).
  for (const e of document.querySelectorAll('img[src^="data:image/svg+xml"]')) if (!e.getAttribute("alt")?.trim() || /\b(?:logo|title ?page|titlepage)\b/i.test(`${e.getAttribute("alt")} ${e.closest("[id]")?.id}`)) e.remove();
  // LWN's own index of the article, under it.
  for (const e of document.querySelectorAll("table")) if (/^\s*Index entries for this article/.test(e.textContent ?? "")) e.remove();
  for (const e of document.querySelectorAll(".row > [class*=col]")) if (/^\s*(?:Supported Versions|Development Versions|Unsupported versions):/.test(e.textContent ?? "")) e.remove();
  for (const pre of document.querySelectorAll("pre.twoslash")) {
    const lines = Array.from(pre.querySelectorAll(".line, .error")).map((l) => {
      if (!l.classList.contains("error")) return l.textContent ?? "";
      for (const c of l.querySelectorAll(".code")) c.remove();
      return `// Error: ${(l.textContent ?? "").replace(/\s+/g, " ").trim()}`;
    });
    if (!lines.length) continue;
    const code = document.createElement("code");
    code.className = `language-${pre.querySelector(".language-id")?.textContent?.trim() || "ts"}`;
    code.textContent = lines.join("\n").trimEnd();
    const plain = document.createElement("pre");
    plain.append(code);
    pre.replaceWith(plain);
  }
}

/** The page's own title where its tab shows only the site's ("CS231n Deep Learning for Computer Vision" over every chapter),
 *  or search words (Google's SRE books): the heading its text opens with. */
export function ownTitle(document: Document, url: string, title: string, md: string): string | undefined {
  const at = URL.parse(url);
  if (!at || at.pathname === "/") return undefined;
  const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  const sites = Array.from(document.querySelectorAll("a[href]")).some((a) => {
    const to = URL.parse(a.getAttribute("href")!, url);
    return to?.host === at.host && to.pathname === "/" && flat(a.textContent) === title;
  });
  // "Git - Rebasing": the book, then the chapter.
  if (at.host === "git-scm.com" && title.startsWith("Git - ")) return title.slice(6);
  if (!sites && !/^sre\.google$/.test(at.host)) return undefined;
  const head = md.split(/\n{2,}/).slice(0, 3).find((b) => /^#{1,2} \S/.test(b));
  const own = head && !head.includes("\n") && head.length < 120 ? head.replace(/^#+ /, "") : undefined;
  // The address says which heading is the page's: "/convolutional-networks/".
  const named = at.pathname.split("/").filter(Boolean).at(-1)!.replace(/\.\w+$/, "").split(/[-_]/).filter((w) => w.length > 2);
  return own && (!sites || (named.length > 1 && named.every((w) => own.toLowerCase().includes(w.toLowerCase())))) ? own : undefined;
}
