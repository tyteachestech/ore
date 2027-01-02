/** The page is only part of the source. A browser's visible text would save the same incomplete copy. */
export class IncompletePage extends Error {}

// What comes back from a page is checked before it becomes a source: a bot check, a login wall or a
// page with next to no text is refused with what to do next, never saved as if it were the content.
// Metadata a page gets wrong (a sentence as the author, a list of dates) is left blank instead.

/** What a failed `fetch` says: the host wasn't reached, so check the connection. Unless whoever wraps `fetch`
 *  refused the link in its own words (Ore Cloud's guard on private addresses names its error "Refused"): those
 *  are kept, since the connection is not what is wrong (F764). */
export const unreachable = (host: string) => (e: unknown): never => {
  if (e instanceof Error && e.name === "Refused") throw e;
  throw new Error(`Couldn’t reach ${host}. Check your connection and try again.`);
};

/** The same for a page he is adding: a site reached that hangs up, or never answers, refuses apps that aren't browsers
 *  (McKinsey, F2307), and checking the connection would fix nothing. Named "Unanswered", so a caller can tell it from
 *  a page that answered with a refusal. */
export const unanswered = (host: string) => (e: unknown): never => {
  const said = e instanceof Error ? `${(e as { code?: string }).code ?? ""} ${e.name} ${e.message}` : "";
  const hungUp = /ECONNRESET|socket connection was closed|stream error|HTTP\/?2/i.test(said);
  if (!hungUp && !/TimeoutError|timed? ?out/i.test(said)) return unreachable(host)(e);
  throw Object.assign(new Error(`${host} ${hungUp ? "hung up on Ore" : "didn’t answer Ore"}: some sites only answer a web browser. Open the page in your browser and ${FROM_TAB}, or paste its text here instead.`), { name: "Unanswered" });
};

/** An address's text with its %-codes read, or as it stands when one is broken ("50%off"). */
const plainPath = (s: string) => {
  try {
    return decodeURIComponent(s).toLowerCase();
  } catch {
    return s.toLowerCase();
  }
};

/** Whether a link was sent away from what it named: its last part named the page in words ("thinking-big" in
 *  /2010/02/18/thinking-big/) and the address it landed on keeps none of them, higher in the site (F2308: an old
 *  NASA article now redirects to a landing page, saved as the source). An id, one word (as likely a code: "AbCdEf"), a
 *  short link's own name for another site's page (tinyurl.com/learn-more), a renamed slug that keeps a word, or a page
 *  as deep in the site as it was ("/docs/setup-ssh" to "/docs/installation") passes. */
export function movedAway(asked: string, landed: string): boolean {
  if (!landed || landed === asked) return false;
  const a = new URL(asked), l = new URL(landed);
  const parts = (u: URL) => u.pathname.split("/").filter(Boolean).map(plainPath);
  const words = (s: string) => s.replace(/\.[a-z0-9]{2,5}$/, "").split(/[^\p{L}]+/u).filter((w) => w.length >= 4 && !/^(?:html?|php|aspx?|index)$/.test(w));
  // The same page under a new name keeps its number (a Stack Overflow question).
  if (parts(a).some((p) => /\d{5,}/.test(p) && parts(l).includes(p))) return false;
  const last = parts(a).at(-1) ?? "";
  const slug = words(last);
  // A page deep in a site, named by one long word ("/guides-sub-pages/metacognition/"), that ends at the front of a part of the same one.
  const org = (u: URL) => u.host.split(".").slice(-2).join(".");
  const front = parts(a).length > 1 && parts(l).length < 2 && org(a) === org(l) && slug.length === 1 && slug[0]!.length > 7;
  if (!slug.length || !(front || /[-_ ]/.test(last))) return false;
  if (parts(a).length === 1 && parts(l).length && a.host.replace(/^www\./, "") !== l.host.replace(/^www\./, "")) return false;
  const there = plainPath(l.pathname + l.search);
  return !slug.some((w) => there.includes(w)) && parts(l).length < parts(a).length;
}

const signedInOnly = (host: string) => `${host} only shows this page to signed-in visitors. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;

/** Why the page a link landed on isn't the one it named, as the message to show; null when it is. */
export function elsewhere(asked: string, landed: string): string | null {
  if (!URL.canParse(landed)) return null;
  const at = new URL(landed), from = new URL(asked);
  // The page's own name (or a step of it, "/u/login/identifier"), or the part of the site it is in: a guide may have a chapter on it ("/docs/sso/how-it-works").
  const SIGN_IN = /^\/(?:log-?in|sign-?in|sso)(?:[/.]|$)|\/(?:log-?in|sign-?in|sso)(?:\.\w+|\/(?:identifier|password|challenge|authorize|oauth2?))?\/?$/i;
  if (SIGN_IN.test(at.pathname) && !SIGN_IN.test(from.pathname)) return signedInOnly(from.host);
  const site = (u: URL) => u.host.replace(/^www\./, "");
  // The site's front page, unless he asked for it under another of its names ("/index.html", "/en") or it says which page to show.
  const home = at.pathname === "/" && !at.search && site(at) === site(from) && !/^\/(?:(?:index|home|default)(?:\.\w+)?|[a-z]{2}(?:-[a-z]{2})?)?\/?$/i.test(from.pathname);
  if (!home && !movedAway(asked, landed)) return null;
  return `That link now leads to ${at.host}${at.pathname === "/" ? "’s home page" : at.pathname}, not the page it named. Find the page on the site, or an archived copy at web.archive.org, and add that link instead.`;
}

/** An old article's address that now answers with its section's list ("/roundtable/art-forgetting", titled "Roundtable"). */
export function sectionInstead(url: string, title: string, markdown: string): string | null {
  const at = /^https?:/.test(url) ? URL.parse(url) : null, [slug = "", section] = (at?.pathname ?? "").toLowerCase().split("/").filter(Boolean).reverse();
  const words = slug.split("-"), longest = words.reduce((a, b) => (b.length > a.length ? b : a));
  if (!section || words.length < 2 || longest.length < 5 || title.toLowerCase().replace(/\W+/g, "-") !== section || wordCount(markdown) > 600 || markdown.toLowerCase().includes(longest)) return null;
  return `That link now shows ${at!.host}’s list of ${title}, not the page it named. Find the page on the site, or an archived copy at web.archive.org, and add that link instead.`;
}

/** `to`, as `page` writes it, when it is a web address: a page never sends Ore to a file. */
export const webAddress = (to: string | null | undefined, page: string) => {
  const at = to ? URL.parse(to, page) : null;
  return at && /^https?:$/.test(at.protocol) ? at.href : undefined;
};

/** Where a page that is only a forwarding note sends the reader (`<meta http-equiv="refresh" content="0; url=…">`); none
 *  when it holds text of its own (a live blog that reloads itself), unless it sends to a file, or names no other web address. */
export function forwardsTo(html: string, url: string): string | undefined {
  // A page's note to browsers with scripts off (`<noscript>`) sends no one else.
  const tag = (html.slice(0, 20_000).replace(/<noscript\b[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, "").match(/<meta\b[^>]*>/gi) ?? []).find((m) => /http-equiv\s*=\s*["']?refresh\b/i.test(m));
  const to = tag?.match(/\bcontent\s*=\s*(["'])\s*[0-5](?:\.\d+)?\s*[;,]\s*url\s*=\s*['"]?(.*?)['"]?\s*\1/i)?.[2]?.replace(/&amp;/g, "&");
  const at = webAddress(to, url);
  // One that sends on to a file is only a note, whatever it says around it (Standard Ebooks asks for a donation).
  if (!at || (!/\.(?:epub|pdf)$/i.test(new URL(at).pathname) && html.replace(/<(script|style|noscript|title)\b[\s\S]*?<\/\1>|<[^>]+>/gi, " ").trim().length > 500)) return undefined;
  return at.replace(/#.*/, "") !== url.replace(/#.*/, "") ? at : undefined;
}

/** Who wrote a paper, as it is cited: "A", "A and B", or "A et al." past two. */
export const byline = (names: string[]): string | undefined => (names.length > 2 ? `${names[0]} et al.` : names.join(" and ") || undefined);

/** Below this many words a page is not something to read: a wall, a shell built in the browser. */
export const MIN_WORDS = 50;

/** Chinese and Japanese letters. */
const CJK_SCRIPTS = "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}";

/** Thai, Lao, Khmer and Burmese: written without spaces between words, which run to about four letters. */
const UNSPACED = /[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/gu;

/** Words in any script. Chinese and Japanese put no spaces between words, so each of their characters counts
 *  as one; Thai and its neighbours put none either, so every four of their letters do (Codex sweep 4). */
export function wordCount(md: string): number {
  const text = md.replace(/!\[(?:\\.|[^\]\\\n]|\n(?!\s*\n))*\]\([^)]*\)/g, " ").replace(/\]\([^)]*\)/g, "]");
  const CJK = new RegExp(`[${CJK_SCRIPTS}]`, "gu");
  const spaced = text.replace(CJK, " ").replace(UNSPACED, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return spaced + (text.match(CJK)?.length ?? 0) + Math.round((text.match(UNSPACED)?.length ?? 0) / 4);
}

// Chinese and Japanese letters, punctuation and full-width forms.
const CJK_END = new RegExp(`[${CJK_SCRIPTS}\\u3000-\\u303f\\uff00-\\uffef]$`, "u");
const CJK_START = new RegExp(`^[${CJK_SCRIPTS}\\u3000-\\u303f\\uff00-\\uffef]`, "u");
/** What goes between two lines joined into one paragraph: a space, except where a Chinese or Japanese
 *  sentence wraps, since those scripts put no space between words. */
export const lineBreakSpace = (before: string, after: string): string => (CJK_END.test(before) && CJK_START.test(after) ? "" : " ");

/** Text with Markdown's own characters escaped, so it reads as what it says: a doubled `$` would
 *  open math, a doubled `~` strikethrough or a code fence. */
export const escapeMarkdown = (s: string) => s.replace(/([\\`*_[\]<>])/g, "\\$1").replace(/([$~])(?=\1)/g, "\\$1");

/** A Markdown text cut at its empty lines, a block of code whole however many it holds. */
export function paragraphs(md: string): string[] {
  const parts: string[] = [], cuts = md.trim().split(/(\n{2,})/);
  let fence = "";
  for (let i = 0; i < cuts.length; i += 2) {
    if (fence) parts[parts.length - 1] += cuts[i - 1]! + cuts[i]!;
    else parts.push(cuts[i]!);
    for (const [, mark] of cuts[i]!.matchAll(/^\s*(?:>\s?)*(`{3,}|~{3,})/gm)) fence = !fence ? mark! : mark!.startsWith(fence) ? "" : fence;
  }
  return parts;
}

/** Changes a Markdown text, its code left as written: fenced or indented, in a list or not, and inline. */
export function outsideCode(md: string, change: (text: string) => string): string {
  const { fromMarkdown } = require("mdast-util-from-markdown") as typeof import("mdast-util-from-markdown");
  type Node = { type: string; children?: Node[]; position?: { start: { offset?: number }; end: { offset?: number } } };
  let out = "", at = 0;
  const walk = (n: Node) => {
    if (n.type === "code" || n.type === "inlineCode") {
      const { start, end } = n.position!;
      out += change(md.slice(at, start.offset!)) + md.slice(start.offset!, end.offset!);
      at = end.offset!;
    }
    n.children?.forEach(walk);
  };
  walk(fromMarkdown(md));
  return out + change(md.slice(at));
}

// The colon is Wikipedia's, before the page it cites ("³⁶˸¹⁹⁵⁶").
const SET = "0123456789+−–-=():abcdefghijklmnopqrstuvwxyz";
const RAISED = { sup: "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾˸ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖ ʳˢᵗᵘᵛʷˣʸᶻ", sub: "₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎ ₐ   ₑ  ₕᵢⱼₖₗₘₙₒₚ ᵣₛₜᵤᵥ ₓ  " };
/** A short power or index in the letters that are set raised or lowered; none when one of its characters has none. */
export function raised(kind: "sup" | "sub", text: string): string | undefined {
  // A chord's kind (△⁷, °⁷, ⌀⁷) has no raised letter of its own, and "G^(△7)" is not how one is written.
  const chord = kind === "sup" && /^([°º△▵∆Δø⌀∅⦰])(\d{1,2})$/u.exec(text);
  if (chord) return chord[1]! + raised("sup", chord[2]!);
  // The numbers of several notes ("12,13") stay apart.
  const letters = [...text].map((c) => (/[,\s]/.test(c) ? c : RAISED[kind][SET.indexOf(c)]?.trim()));
  return text && text.length <= 12 && letters.every(Boolean) ? letters.join("") : undefined;
}

/** The next step for a page only his browser can open (D96). */
export const FROM_TAB = "add it from the browser (Browser tab in the add box, or `ore add --tab`)";

export const BOT = /client challenge|making sure you[’']re not a bot|just a moment|one moment, please|attention required|verify (?:to continue|you are human)|are you a (?:robot|human)|checking (?:if the site connection is secure|your browser)|security check|access denied|enable javascript and cookies|a required part of this site couldn.t load/i;
const LOGIN = /\b(?:log ?in|sign ?in|sign up|create (?:an|your) account|subscribe to (?:continue|read))\b/i;

/** Why a page can't be kept, as the message to show, or null when it reads as content. */
export function refusal(title: string, markdown: string, host: string): string | null {
  const words = wordCount(markdown);
  if (words < 300 && (BOT.test(title) || /^human verification$/i.test(title) || BOT.test(markdown.slice(0, 2000))))
    return `${host} showed a bot check instead of the page, so Ore couldn’t read it. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;
  if (words < MIN_WORDS && LOGIN.test(markdown))
    return signedInOnly(host);
  if (words < MIN_WORDS)
    return `Found almost no text on ${host} (${words} words): the page may be built in the browser or need a sign-in. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;
  return null;
}

/** A file's author unless it is only a tool's or a template's default name ("anonymous" is ReportLab's). */
export const fileAuthor = (a: string | undefined): string | undefined =>
  a?.trim() && !/^(python-(docx|pptx)|openpyxl|microsoft office user|windows user|user|owner|author|unknown|anonymous|administrator|admin|[a-z]{1,3}(?::[a-z]{1,4}){2,})$/i.test(a.trim()) ? a.trim() : undefined;

/** Authors as a reader names them, from a book's creators or a file's author field. A creator a tool left as its default ("Unknown") is no one, and a
 *  library manager's sort form, several in one ("Lovett, Marsha C.;Bridges, Michael W."), is turned back
 *  to the names on the cover (corpus run 2026-11-28). */
export function authorList(creators: string[], { field = false } = {}): string | undefined {
  // An EPUB creator is one person, so "Last, First" is its sort form. A PDF's Author field is free text: "Strunk,
  // White" there is two people, so it is turned only when it is surely one name in sort form (an initial, as in
  // "Brewer, William F.", or names a library manager joined with ";").
  const sorted = (c: string, given: string) => !field || c.includes(";") || /(?:^|\s)\p{Lu}\.(?:\s|$)/u.test(given);
  const names = creators
    .map((c) => c.replace(/\s*\((?:authors?|editors?|eds?\.?)\)$/i, "").replace(/(?<=\p{L})\*+(?=,|$)/gu, "").replace(/(?<=\b\p{Lu}\.)(?=\p{Lu}\p{Ll}{2})/gu, " "))
    // "Ada Reyes and Tomas Bell and Mo Lind", as some tools join them.
    .map((c) => (field && (c.match(/ and /g)?.length ?? 0) > 1 && c.split(" and ").every((n) => /^(?:\p{Lu}[\p{L}.'’-]* ){1,3}\p{Lu}[\p{L}.'’-]+$/u.test(n) && !/\b(?:Department|Institute|University|Office|Health|Services)\b/.test(n)) ? c.replace(/ and /g, ", ") : c))
    .flatMap((c) => c.split(/\s*;\s*/).map((n) => [c, n] as const))
    // A library's heading for a person, "Thompson, Silvanus P. (Silvanus Phillips), 1851-1916" (Project Gutenberg's pages).
    .map(([c, n]) => [c, n.replace(/(?:\s*\([^()]*\))?,\s*(?:(?:active|approximately|ca\.|b\.|d\.)\s*)?\d{3,4}\??(?:\s*-\s*(?:\d{3,4}\??)?)?(?:\s*(?:BCE?|CE|AD))?\.?$/i, "")] as const)
    .map(([c, n]) => {
      const m = /^([\p{Lu}][\p{L}'’-]+),\s*([\p{Lu}][\p{L}.'’ -]*?)$/u.exec(n.trim());
      return m && m[2]!.split(" ").length <= 3 && sorted(c, m[2]!) && !/^(?:jr|sr|ii|iii|iv|md|phd|inc|ltd|llc)\.?$/i.test(m[2]!) ? `${m[2]} ${m[1]}` : n.trim();
    })
    .filter((n) => fileAuthor(n));
  return names.length ? [...new Set(names)].join(", ") : undefined;
}

/** An author as a page names one, or undefined when it isn't a name: a sentence fragment, a list of initials, a long blurb. */
export function cleanAuthor(a: string | undefined): string | undefined {
  // WordPress names the link to their other posts too: "Ana Ruiz, View all posts by Ana Ruiz".
  const others = /[\s,(|·–—-]*\b(?:(?:view|see|read|show) (?:all|more) (?:posts|articles|stories) by|(?:(?:learn|read|see|find out|know) )?more about) /i;
  // And the month it was written, held in one field with the name ("Michael Nielsen, January 2019").
  const said = a?.replace(/\s+/g, " ").trim().replace(/, (?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? (?:\d{1,2}, )?\d{4}$/, "");
  if (said && / [·|] Last updated\b/i.test(said)) return cleanAuthor(said.replace(/ [·|] Last updated\b.*$/i, ""));
  // A byline with its editor and a note's number run on ("Ann LearnerORELINE3ORELINE", "Ann Learner6Edited by Bo Tester").
  if (said && /ORELINE|\p{Ll}\d{0,2} ?Edited by \p{Lu}/u.test(said)) return cleanAuthor(said.replace(/ORELINE\d+ORELINE/g, "").replace(/(?<=\p{Ll})\d{0,2} ?Edited by \p{Lu}.*$/u, ""));
  // The link's own name counts only where no other is given.
  // An account's number, and the full stop after a book's author ("Marcus Aurelius.").
  if (said && /^\d{5,}$/.test(said)) return undefined;
  const s = fileAuthor(said?.replace(/^(?:written )?by:? (?=\p{Lu})/iu, "").replace(/(?<=^\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)* \p{Lu}\p{Ll}{4,})\.$/u, "").replace(others.exec(said)?.index ? new RegExp(`${others.source}[^,]*`, "gi") : others, ""));
  if (!s || s.length > 120 || !/^[\p{Lu}\p{Lo}\d@]/u.test(s)) return undefined;
  // A footer's links run together ("PermissionsAccessibilityDigital Accessibility", HBR).
  if (/^(?:Permissions|Accessibility|Privacy|Terms|Contact|Careers)(?=\p{Lu}|$)/u.test(s)) return undefined;
  // What a document is, not who wrote it (the W3C's pages).
  if (/^W3C (?:Recommendation|Working Draft|Candidate)/.test(s)) return undefined;
  // No one's name ("Staff", LibreTexts).
  if (/^(?:Staff|Admin|Administrator|Editor|Guest|Anonymous User|webmaster)$/i.test(s)) return undefined;
  // A button, not a person ("Buy the Books").
  if (/^(?:Buy|Shop|Subscribe|Sign (?:up|in)|Log ?in|Download|Follow|Share|Donate|Read (?:more|the)) ?(?:the|our|your|us|to|now|this|all|$)/.test(s)) return undefined;
  // A byline's day beside its name: "Andrew Gerrand 5 January 2011".
  const dated = /^(\p{Lu}.*?\p{L}{2})[\s,|·–—-]+(?:\d{1,2} [A-Z][a-z]{2,8}|[A-Z][a-z]{2,8} \d{1,2},?) (?:19|20)\d\d$/u.exec(s);
  if (dated) return dated[1];
  // "Posted by Jakob Uszkoreit, Software Engineer, Natural Language Understanding": the name, not the post.
  const posted = /^(?:Posted|Published|Reviewed) by (\p{Lu}[\p{L}.’'-]*(?: \p{Lu}[\p{L}.’'-]*){1,3})(?:,|$)/u.exec(s);
  if (posted) return posted[1];
  const parts = s.replace(/,? \((?:PhD|Ph\.D\.|MD|M\.D\.|EdD)\)|, (?:PhD|Ph\.D\.|MD|M\.D\.|EdD|BSc|MSc|MPH|RDN?|RN|LCSW|PharmD|PsyD|CSCS|CPT|M\.Ed\.|Ed\.D\.|M\.S\.|M\.A\.)(?=,|$)|, Staff$/g, "")
    // An account beside the name ("Paul Hudson @twostraws"), and Blogger's link to the writer's page.
    .replace(/(?<=\p{L}{2}) @\w{2,30}$/u, "").replace(/, View my complete profile$/, "").split(/\s*,\s*/);
  // The same names twice, from two tags of one page; a title won, not a name.
  // "Richard Stim, Rich Stim": one person, by their long name.
  const once = [...new Set(parts)].filter((p, _, all) => !all.some((o) => o !== p && o.split(" ").at(-1) === p.split(" ").at(-1) && o.split(" ").length === 2 && p.split(" ").length === 2 && p.split(" ")[0]!.length > 2 && o.length > p.length && o.startsWith(p.split(" ")[0]!)));
  if (once.length < parts.length || parts.join(", ") !== s) return once.join(", ");
  if (parts.length > 1 && parts.every((p) => p.replace(/\W/g, "").length <= 3)) return undefined;
  return s;
}

/** A file's metadata title, or undefined when it is only a tool's default or a file name ("Document1",
 *  "Untitled", "Microsoft Word - draft.docx", "1706"): the text's own heading is a better title than those.
 *  Real titles that look alike stay: "Microsoft Word 2019 Step by Step", "Untitled Goose Game", and with
 *  `numbers` (an EPUB, whose title a publisher wrote) a book's bare number, "1984" or "2666". */
export function cleanTitle(t: string | undefined, { numbers = false } = {}): string | undefined {
  const s = t?.replace(/\s+/g, " ").trim();
  // Only a dash, as some offices fill the field in.
  if (!s || !/[\p{L}\p{N}]/u.test(s)) return undefined;
  if (numbers && /^\d+$/.test(s)) return s;
  // An export link's id or a file name with no spaces ("1diPCNuI9me_eH…?format=pdf&dat=…", a Google Docs PDF's,
  // 1,004 letters long: corpus run 2026-11-28) names no one's work.
  // ASCII only: a long Chinese or Japanese title has no spaces either, and may hold a number.
  if (/^[\x21-\x7e]{25,}$/.test(s) && /[\d?&=_]/.test(s)) return undefined;
  // A file's name left in the title field ("MIT6_0001F16_Welcome", lecture slides saved as a PDF): one word
  // with an underscore and a number, or its first word has two ("MIT6_0002F16_Lecture 4").
  if (/^(?=\S*\d)(?:[\x21-\x7e]*_[\x21-\x7e]*$|\w+_\w+_)/.test(s)) return undefined;
  // Or a name with spaces that ends as a working copy's does ("how to give a tedx talk final copy_em", "Summary1_A4").
  if (/(?:final|copy|draft|v\d+)_\w{1,4}$|_(?:final|copy|draft|v\d+|a4)$/i.test(s)) return undefined;
  const junk = /^(?:\d+|[\w.-]+\.(?:docx?|pptx?|pdf|dvi|e?ps|tex|indd|qxd|qxp|p65|md|txt|pages|key|xlsx?|csv|numbers|png|jpe?g|tiff?|svg)|arxiv:\S+.*|book\s*\d+|sheet\s*\d+|microsoft (?:word|powerpoint) - .*|powerpoint presentation|untitled(?:[ -]+(?:document|presentation|deck|\d+))*|(?:new )?(?:document|presentation|slide)\s*\d*)$/i;
  return junk.test(s) ? undefined : s;
}

/** A date as a page gives one, or undefined unless it is one real date ("1 month ago", "Elapsed00:00" and lists are dropped). */
export function cleanDate(d: string | undefined): string | undefined {
  // The extractor joins a page's two records of one time ("2020-09-21T23:44:01-04:00, 2020-09-22T03:44:01Z").
  const s = d?.trim().replace(/^(?:posted|published|updated)(?: on)?:? /i, "").replace(/^(\d{4}-\d\d-\d\dT[^,\s]+), \d{4}-\d\d-\d\dT[^,\s]+$/, "$1");
  if (!s || s.length > 40 || (s.replace(/(:\d\d(?:\.\d+)?) ?[+-]\d{4}$/, "$1").match(/\d{4}/g) ?? []).length !== 1 || Number.isNaN(Date.parse(s))) return undefined;
  // A month alone ("October 2024") is that month, not its first day.
  const month = /^([A-Z][a-z]{2,8})\.? ((?:19|20)\d\d)$/.exec(s);
  if (month) return `${month[2]}-${String(new Date(Date.parse(`1 ${month[1]} ${month[2]} UTC`)).getUTCMonth() + 1).padStart(2, "0")}`;
  return s;
}

/** A discretionary break shouldn't split a search word. It can be data in code,
 *  a URL or a file name, so edit only prose and its labels after parsing entities. */
export const SOFT_HYPHEN = /\u00ad|&shy;|&#(?:0*173|x0*ad);/i;
export function removeSoftHyphens(doc: Document) {
  const text = doc.createTreeWalker(doc, 4 /* SHOW_TEXT */);
  for (let n = text.nextNode(); n; n = text.nextNode()) {
    if (n.nodeValue?.includes("\u00ad") && !n.parentElement?.closest("pre,code,kbd,samp,script,style,textarea,math,svg"))
      // A word broken by hand at the end of a line ("open-\u00ad minded") is one word again.
      n.nodeValue = n.nodeValue.replace(/(?<=\p{L})-\u00ad\s+(?=\p{Ll})/gu, "-").replaceAll("\u00ad", "");
  }
  for (const label of doc.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"],meta[name="dc.title" i],img[alt]')) {
    const key = label.matches("img") ? "alt" : "content";
    const value = label.getAttribute(key);
    if (value?.includes("\u00ad")) label.setAttribute(key, value.replaceAll("\u00ad", ""));
  }
}

/** Ruby (a reading set over Japanese or Chinese letters) as the letters with their reading after them in
 *  brackets, 東京（とうきょう）, the way books without ruby print it: the reader shows no raw HTML (Codex sweep 4). */
export const flattenRuby = (html: string): string =>
  html.replace(/<ruby\b[^>]*>([\s\S]*?)<\/ruby>/gi, (_, inner: string) => {
    const parts = inner.replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi, "").split(/<rt\b[^>]*>([\s\S]*?)<\/rt>/i);
    const text = (s = "") => s.replace(/<[^>]+>/g, "").trim();
    let out = "";
    for (let i = 0; i < parts.length; i += 2) out += text(parts[i]) + (parts[i + 1] !== undefined && text(parts[i + 1]) ? `（${text(parts[i + 1])}）` : "");
    return out;
  });

/** Typewriter faces: Courier, Consolas, Menlo, anything "Mono" (the Monotype foundry's aside), TeX's (cmtt, sftt,
 *  lmtt, Nimbus Mono), and the ones book tools set code in without "mono" in the name: M+ 1m and 1mn
 *  (Asciidoctor's PDFs), Source Code Pro, Fira Code, Cascadia Code, Iosevka, Lucida Console, Letter Gothic, Hack. */
export const MONO_FONT = /mono(?!type)|monaco|courier|consolas|menlo|inconsolata|typewriter|^(?:cm|sf|lm|ec|cmsl)tt|^nimbusmon|^m-?plus-?\d?(?:mn?(?![a-z])|code)|sourcecode|firacode|cascadia|iosevka|lucidacons|lettergothic|^hack(?![a-z])/i;
