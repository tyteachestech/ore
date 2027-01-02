// What a page's site says around an article, and what it says of the article nowhere else: whose site it is, the day in
// its address, the record it asks to be cited by. Everything here works from the address, the page's own labels and the
// Markdown, so it runs after the extractor and needs none of its rules.
import { authorList, byline, cleanAuthor, outsideCode, paragraphs } from "./check.ts";
import { pageNodes } from "./json-ld.ts";
import { marginNotes } from "./speakers.ts";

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
  "retrievalpractice.org": "Pooja K. Agarwal",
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
  "deeplearningbook.org": "Ian Goodfellow et al.",
  "udlbook.github.io": "Simon J. D. Prince",
  "mml-book.github.io": "Marc Peter Deisenroth et al.",
  "mml-book.com": "Marc Peter Deisenroth et al.",
  "probml.github.io": "Kevin P. Murphy",
  "bishopbook.com": "Christopher M. Bishop and Hugh Bishop",
  "incompleteideas.net": "Rich Sutton",
  "supermemo.guru": "Piotr Wozniak",
  "e2eml.school": "Brandon Rohrer",
  "brandonrohrer.com": "Brandon Rohrer",
  "markmanson.net": "Mark Manson",
  "betterexplained.com": "Kalid Azad",
  "raptitude.com": "David Cain",
  "peterbloem.nl": "Peter Bloem",
  "dugas.ch": "Daniel Dugas",
  "situational-awareness.ai": "Leopold Aschenbrenner",
  "lethain.com": "Will Larson",
  "learnyousomeerlang.com": "Fred Hebert",
  "pmarchive.com": "Marc Andreessen",
  "ai-2027.com": "Daniel Kokotajlo et al.",
  "conversationswithtyler.com": "Tyler Cowen",
  "karpathy.ai": "Andrej Karpathy",
  "course.fast.ai": "Jeremy Howard",
  "julian.com": "Julian Shapiro",
  "nat.org": "Nat Friedman",
  "practicaltypography.com": "Matthew Butterick",
  "craftinginterpreters.com": "Robert Nystrom",
  "gameprogrammingpatterns.com": "Robert Nystrom",
  "probabilitycourse.com": "Hossein Pishro-Nik",
  "krebsonsecurity.com": "Brian Krebs",
  "antirez.com": "Salvatore Sanfilippo", "matklad.github.io": "Alex Kladov", "kwokchain.com": "Kevin Kwok", "learnopengl.com": "Joey de Vries",
  "automatetheboringstuff.com": "Al Sweigart", "composingprograms.com": "John DeNero", "prog21.dadgum.com": "James Hague", "microservices.io": "Chris Richardson",
  "htdp.org": "Matthias Felleisen, Robert Bruce Findler, Matthew Flatt, Shriram Krishnamurthi", "natureofcode.com": "Daniel Shiffman", "thebookofshaders.com": "Patricio Gonzalez Vivo, Jen Lowe",
  "swiftbysundell.com": "John Sundell", "jepsen.io": "Kyle Kingsbury", "chemguide.co.uk": "Jim Clark", "guidetojapanese.org": "Tae Kim", "sarabander.github.io": "Harold Abelson, Gerald Jay Sussman",
  "greenteapress.com": "Allen B. Downey", "scratchapixel.com": "Jean-Colas Prunier", "oauth.net": "Aaron Parecki",
  "tonsky.me": "Nikita Prokopov",
  "blog.regehr.org": "John Regehr",
  "blog.acolyer.org": "Adrian Colyer",
  "boz.com": "Andrew Bosworth",
  "andrewchen.com": "Andrew Chen",
  "beej.us": "Brian “Beej” Hall",
};
/** The same for one part of a site others share. */
const PARTS: [host: string, path: string, who: string][] = [
  ["abseil.io", "/resources/swe-book/", "Titus Winters et al."],
  ["econtalk.org", "/", "Russ Roberts"],
  ["ncase.me", "/", "Nicky Case"],
  ["git-scm.com", "/book/", "Scott Chacon and Ben Straub"],
  ["web.stanford.edu", "/~jurafsky/slp3", "Dan Jurafsky and James H. Martin"],
  ["explained.ai", "/matrix-calculus", "Terence Parr and Jeremy Howard"],
  ["folger.edu", "/explore/shakespeares-works/", "William Shakespeare"],
  ["hyperphysics.phy-astr.gsu.edu", "/hbase/", "Carl R. Nave"],
  ["nlp.seas.harvard.edu", "/annotated-transformer", "Alexander Rush et al."],
];
/** The writer of a site kept by one person, by its address. */
export const ownerAt = (url: string) => {
  const at = URL.parse(url), host = (at?.hostname ?? "").replace(/^www\./, "");
  return PARTS.find(([h, path]) => h === host && at!.pathname.startsWith(path))?.[2] ?? OWNERS[host];
};

const WORD = "\\p{Lu}[\\p{L}’'-]*\\.?";
const NAME = new RegExp(`^(?:\\p{Lu}\\.)*${WORD}(?: ${WORD}){1,3}$`, "u");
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
    const n = flat(s).replace(/[\p{So}\p{Sk}\u2000-\u200f\ufe0f]/gu, "").trim().replace(/(?:[’']s)?\s+(?:blog|weblog|website|homepage|site)$/i, "").replace(/,? all rights reserved\.?$/i, "").replace(/[.,]$/, "");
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
  // A byline of one name, linked to the writer's own page ("by Sascha"): the extractor wants two.
  const lone = new Set(Array.from(document.querySelectorAll('article a[rel~="author"], header a[rel~="author"]')).map((a) => flat(a.textContent)).filter((t) => /^\p{Lu}\p{Ll}{2,20}$/u.test(t) && !FIRM.test(t)));
  if (lone.size === 1) return [...lone][0];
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
  // "© 2023 by Joseph M. Moxley", on the first lines.
  const held = /^(?:- )?\[?©\]?(?:\([^)]*\))? ?(?:\d{4}(?:[–-]\d{4})? )?(?:by )\[([^\]]{4,60})\]\(/m.exec(md.slice(0, 600))?.[1];
  if (held && NAME.test(held) && !FIRM.test(held)) return held;
  // Their name under the text, leading to their posts, and a line on them ("Laura is a freelance writer…").
  const ends = md.trim().split(/\n{2,}/), own = /^\[([^\]]{4,60})\]\([^)]*\/authors?\/[^)]*\)$/.exec(ends.at(-2)?.trim() ?? "")?.[1];
  if (own && NAME.test(own) && !FIRM.test(own) && ends.at(-1)!.trim().startsWith(own.split(" ")[0]!)) return own;
  // "By" on a line of its own, and the name on the next.
  const alone = /^\s*(?:[\s\S]{0,600}?\n\n)?by:?\n+\[([^\]]{4,60})\]\(/i.exec(md.slice(0, 1200))?.[1];
  if (alone && NAME.test(alone) && !FIRM.test(alone)) return alone;
  for (const line of md.split(/\n+/, 4)) {
    const plain = line.replace(/^#{1,6} /, "").replace(/[*_]/g, "").trim();
    // "By Leo Babauta" over the text, or a line that is two writers' names, each leading to them.
    const by = /^(?:By|by|BY):? (.{4,60})$/.exec(plain.replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1"))?.[1];
    if (by && NAME.test(by) && !FIRM.test(by)) return by;
    const linked = /^\[([^\]]+)\]\([^)]+\)(?: and |, )\[([^\]]+)\]\([^)]+\)$/.exec(plain);
    if (linked && [linked[1]!, linked[2]!].every((n) => NAME.test(n) && !FIRM.test(n))) return `${linked[1]} and ${linked[2]}`;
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
  const people = (blocks.includes("Author:") ? of("Author")! : "").replace(/\s*\\?<[^>]*>|\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").split(/,\s+/).filter((n) => /^\p{Lu}[\p{L}.’' -]{2,40}$/u.test(n));
  const made = blocks.includes("Created:") ? Date.parse(`${of("Created")} UTC`) : NaN;
  return { author: people.length ? cleanAuthor(byline(people)) : undefined, published: Number.isNaN(made) ? undefined : new Date(made).toISOString().slice(0, 10), rest: md.slice(end + 5).trim() };
}

/** What a page says of its writers and day in a place of its own: a gist (its owner, where the page's data had a number for
 *  a name), a speech at the Federal Reserve, Project Gutenberg's header, every author an RFC lists. */
export function ownFacts(document: Document, url: string): { author?: string; published?: string } {
  const at = URL.parse(url), flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  if (at?.hostname.endsWith("deeplearning.ai") && /^Analytics /.test(document.querySelector('meta[name="author"], meta[property="article:author"]')?.getAttribute("content") ?? "")) return { author: "DeepLearning.AI" };
  // Linear shows one of a post's writers, "and 3 others": its own data names them all.
  if (at?.hostname === "linear.app") {
    const more = /\band (\d+) others\b/.exec(flat(document.querySelector('[class*="_authors"]')?.textContent))?.[1];
    const held = Array.from(document.querySelectorAll("script:not([src])")).map((s) => s.textContent ?? "").find((s) => s.includes('\\"authors\\":[')) ?? "";
    const names = [...new Set([...held.slice(held.indexOf('\\"authors\\":[')).matchAll(/\\"name\\":\\"([^"\\]{3,40})\\"/g)].map((m) => m[1]!))];
    if (more && names.length > +more) return { author: names.slice(0, +more + 1).join(", ") };
  }
  if (at?.hostname === "gist.github.com") {
    return { author: at.pathname.split("/").filter(Boolean).length > 1 ? at.pathname.split("/")[1] : undefined };
  }
  // "作者：" and the name, marked up as a person's card under the text (Ruan Yifeng's blog).
  const card = Array.from(document.querySelectorAll(".vcard .fn, a.fn.url")).map((e) => ({ name: flat(e.textContent), by: flat(e.closest("p, div, span.author")?.textContent) })).find((c) => c.name && c.name.length < 40 && /^(?:作者|by|author|von|por|par)[：: ]/i.test(c.by));
  if (card) return { author: card.name };
  // Programmers' sites in Russian and Japanese, whose writer the page names for its own script.
  if (at?.hostname === "habr.com") { const who = flat(document.querySelector(".tm-article-presenter__snippet .tm-user-info__username, .tm-article-snippet__author .tm-user-info__username, .tm-user-info__username")?.textContent); if (who) return { author: who }; }
  if (at?.hostname === "zenn.dev") {
    const page = JSON.parse(document.getElementById("__NEXT_DATA__")?.textContent || "{}") as { props?: { pageProps?: { user?: { name?: string } } } }, who = page.props?.pageProps?.user?.name;
    if (who) return { author: who };
  }
  // A work on Wikisource: its author and year, which the page holds for programs. The last edit is no day of the book's.
  if (at?.hostname.endsWith("wikisource.org")) {
    const held = (id: string) => flat(document.getElementById(id)?.textContent), year = /\b1[0-9]\d\d\b|\b20\d\d\b/.exec(held("ws-year"))?.[0];
    const who = held("ws-author") || flat(Array.from(document.querySelectorAll('a[href*="/wiki/Author:"], a[title^="Author:"]'))[0]?.getAttribute("title")?.replace(/^Author:/, ""));
    if (who) return { author: cleanAuthor(who.replace(/ \([^)]*\)$/, "")), published: year };
  }
  // A research lab's post: who did the work heads the text, and its data names whoever put it online.
  const made = Array.from(document.querySelectorAll("h2, h3, h4")).find((e) => /^Contributors:?$/i.test(flat(e.textContent)))?.nextElementSibling;
  const makers = made ? Array.from(made.querySelectorAll("a")).map((a) => flat(a.textContent)).filter((n) => NAME.test(n) && !FIRM.test(n)) : [];
  if (makers.length > 1 && at?.hostname.endsWith("microsoft.com")) return { author: cleanAuthor(byline(makers)) };
  // An interview's page says when it was recorded, where its data has the day of some older template.
  const taped = at?.hostname === "conversationswithtyler.com" ? /\bRecorded ([A-Z][a-z]+ \d{1,2})(?:st|nd|rd|th)?, (\d{4})/.exec(document.body?.textContent ?? "") : null;
  if (taped) return { published: new Date(`${taped[1]}, ${taped[2]} UTC`).toISOString().slice(0, 10) };
  if (at?.hostname.endsWith("federalreserve.gov")) {
    const who = flat(document.querySelector("p.speaker")?.textContent).replace(/^(?:(?:Vice )?Chair(?:man|woman)?(?: for Supervision)?|Governor|President|Former Chair(?:man)?) /, "");
    const day = Date.parse(`${flat(document.querySelector(".article__time")?.textContent)} UTC`);
    return { author: NAME.test(who) ? who : undefined, published: Number.isNaN(day) ? undefined : new Date(day).toISOString().slice(0, 10) };
  }
  // A poem's poet (the Academy of American Poets), a play's (the Folger), and the essays kept at pmarchive.com.
  if (at?.hostname === "poets.org") { const poet = flat(document.querySelector("[data-byline-author-name]")?.textContent); if (poet) return { author: poet }; }
  // A day the page's script writes out (Posthaven's blogs).
  const unix = Number(document.querySelector(".posthaven-formatted-date[data-unix-time]")?.getAttribute("data-unix-time"));
  if (unix > 0) return { published: new Date(unix * 1000).toISOString().slice(0, 10) };
  // "Poetics by Aristotle", a book in MIT's classics.
  const old = at?.hostname === "classics.mit.edu" ? /\| .+ by (.{3,40})$/.exec(flat(document.querySelector("title")?.textContent))?.[1] : undefined;
  if (old) return { author: old };
  // A speech, by who gave it ("Martin Luther King, Jr: I Have a Dream Speech").
  const spoke = at?.hostname.endsWith("americanrhetoric.com") ? /^([^:]{5,50}): \S/.exec(flat(document.querySelector('meta[name="Title"]')?.getAttribute("content")))?.[1] : undefined;
  if (spoke) return { author: spoke.replace(/, (?=[JS]r\b)/, " ") };
  // "Author" and the names beside it, in the list of facts under a title (Quarto's pages, fast.ai).
  const said = Array.from(document.querySelectorAll("header dt, header .quarto-title-meta-heading, .title-meta dt")).find((e) => /^Authors?$/i.test(flat(e.textContent)))?.nextElementSibling;
  const people = said ? (said.querySelector("p, a") ? Array.from(said.querySelectorAll(said.querySelector("p") ? "p" : "a")).map((e) => flat(e.textContent)) : flat(said.textContent).split(/,? and |, /)).filter((n) => NAME.test(n)) : [];
  if (people.length) return { author: cleanAuthor(byline(people)) };
  // An encyclopedia's writer, under the article ("Author Information", then a name, an address and a university).
  const under = Array.from(document.querySelectorAll("h2, h3, h4, strong")).find((e) => /^Author Information:?$/i.test(flat(e.textContent)))?.nextElementSibling;
  const first = flat((under?.innerHTML ?? "").split(/<br|\n|<\/p>/i)[0]!.replace(/<[^>]*>/g, ""));
  if (NAME.test(first) && !FIRM.test(first)) return { author: first };
  const book = /\bAuthor:\s*([^\n]{3,80})/.exec(document.querySelector("#pg-header, .pg-boilerplate")?.textContent ?? "")?.[1];
  if (book) return { author: cleanAuthor(book) };
  // "Written by", and the name under it in a box of its own.
  const wrote = Array.from(document.querySelectorAll("p, span, div, dt")).find((e) => !e.children.length && /^Written by:?$/i.test(flat(e.textContent)))?.nextElementSibling;
  if (wrote && NAME.test(flat(wrote.textContent)) && !FIRM.test(flat(wrote.textContent))) return { author: flat(wrote.textContent) };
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

/** Who the page's own data names by pointing at them elsewhere in it ("author": {"@id": "…/person/eric-suni"}), or in one
 *  string with where each works ("Jay Shah (Colfax Research), Tri Dao (Princeton)"): the extractor reads neither. */
export function graphAuthors(html: string): string | undefined {
  const nodes = [...pageNodes(html)], named = new Map(nodes.filter((n) => n["@id"] && n.name).map((n) => [n["@id"], n]));
  const post = nodes.find((n) => /(?:Article|Posting)$/.test(String(n["@type"])) && n.author);
  const names = [post?.author ?? []].flat().flatMap((a) => {
    const who = (a && typeof a === "object" ? (a as { name?: unknown }).name ? a : named.get((a as { "@id"?: string })["@id"]) : undefined) as { name?: unknown; "@type"?: unknown } | undefined;
    if (!who || typeof who.name !== "string" || /Organization/.test(String(who["@type"])) && !/Person/.test(String(who["@type"]))) return [];
    return who.name.replace(/\s*\([^)]*\)/g, "").split(/,\s+(?=\p{Lu}\p{Ll}+ )/u).map((n) => n.trim());
  }).filter((n) => NAME.test(n) && !FIRM.test(n));
  return names.length ? cleanAuthor(byline([...new Set(names)])) : undefined;
}

/** Who keeps a site that one person publishes, as its own data has them (a WordPress blog: "Person" and "Organization" in one). */
export const keeper = (html: string): string | undefined => {
  const who = [...pageNodes(html)].filter((n) => [n["@type"]].flat().includes("Person") && [n["@type"]].flat().includes("Organization") && typeof n.name === "string").map((n) => String(n.name).split(" | ")[0]!);
  return who.length === 1 && NAME.test(who[0]!) && !FIRM.test(who[0]!) ? who[0] : undefined;
};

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

/** Raised text that stayed as HTML, which the reader shows none of: a reference led off the page ("beating GANs⁶" as three
 *  raised pieces) is a link with its number in brackets, and a raised degree sign is one. */
export const rawRaised = (b: string): string => !b.includes("<sup>") ? b : b.includes("`") ? b.split(/(`+[^`]*`+)/).map((t, i) => (i % 2 ? t : t && rawRaised(t))).join("") : b
  .replace(/<sup>(?:\[|&#91;)<\/sup>\[\**<sup>([\d, ]+)<\/sup>\**\]\(([^)\s]+)\)<sup>(?:\]|&#93;)<\/sup>/g, "[\\[$1\\]]($2)")
  .replace(/<sup>(?:<(?:em|i)>)?[∘◦](?:<\/(?:em|i)>)?<\/sup>/g, "°")
  .replace(/<sup>((?:[\s,;–-]|\d{1,3}|\[|\]|<a\s[^>]*>[^<\s]{1,12}<\/a>)+)<\/sup>/g, (all, inner: string) => !inner.includes("<a ") ? all : inner
    .replace(/<a\s[^>]*?href=(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([^<]*)<\/a>/g, (_, a?: string, c?: string, d?: string, t = "") => `\u0001${t.replace(/[[\]]/g, "")}\u0002${(a ?? c ?? d ?? "").replace(/&#38;|&amp;/g, "&").replace(/[()\s]/g, (x) => encodeURIComponent(x).replace("(", "%28").replace(")", "%29"))}\u0003`)
    .replace(/[\s,;[\]]+/g, "").replace(/(?<=^|\u0003)(\d{1,3})(?=$|\u0001)/g, "\\[$1\\]")
    .replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, "[\\[$1\\]]($2)"))
  // Raised links with words among them ("16, 17, [Squire 2003 Fundamental Neuroscience]"): the links, on the line.
  .replace(/<sup>((?:(?!<\/?sup>)[^\n])*<a\s(?:(?!<\/?sup>)[^\n])*)<\/sup>/g, (_, inner: string) => ` (${inner
    .replace(/<a\s[^>]*?href="([^"]*)"[^>]*>([^<]*)<\/a>/g, (_all, to: string, t: string) => `[${t}](${to.replace(/&amp;/g, "&").replace(/\(/g, "%28").replace(/\)/g, "%29")})`)
    .replace(/<\/?(?:em|i)>/g, "*").replace(/&#91;/g, "\\[").replace(/&#93;/g, "\\]").replace(/,(?=\S)/g, ", ")})`);

/** A post that stops at a request to join, with nothing after it: the start, sent as if it were the whole. */
export function stopsAtJoin(md: string): boolean {
  const blocks = md.trim().split(/\n{2,}/), near = blocks.slice(-12);
  const at = near.findIndex((b) => /^(?:this (?:article|post|story|guide|lesson|piece) (?:continues|is continued) (?:in|for) (?:our |the )?members|(?:create|sign up for|make) (?:a|your) free account to (?:continue|keep|finish) reading|(?:subscribe|upgrade|join|sign up) to (?:unlock|read|continue reading|keep reading) (?:the (?:rest|full)|this (?:piece|post|article|story))|to (?:read|continue reading) the (?:rest|full (?:article|story|post)),? (?:subscribe|sign|join|become)|the rest of this (?:article|post) is (?:for|only) |.{0,60}\bto unlock this (?:piece|post|article|story)\b)/i.test(bare(b).replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1")));
  return at >= 0 && blocks.length > 3 && near.slice(at + 1).every((b) => words(b) < 40);
}

/** Headings over a site's links to its other pages. */
const MORE = /^(?:keep learning|master .{2,30} step by step|more (?:articles|posts|stories|reading)(?: (?:from|on|by|in) .{1,40})?|(?:all|other|latest|recent|popular|similar) .{0,40}(?:articles|posts|stories)|related(?: (?:articles|posts|stories|content|pages|links))?|discover more (?:great )?content\b.{0,50}|you (?:might|may) also (?:like|enjoy|be interested in).*|read (?:next|this next|more)|up next|what to read next|keep (?:reading|learning)|recommended(?: (?:articles|posts|for you))?)[:.]?$/i;
const words = (s: string) => (s.replace(/!?\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").match(/[\p{L}\p{N}]+/gu) ?? []).length;
const TIPS = /^(?:www\.)?(?:ko-fi\.com|buymeacoffee\.com|patreon\.com|paypal\.me|liberapay\.com)$/;
const AD = /\]\([^)]*[?&](?:utm_medium=[^)&]*(?:popup|flashstrip|banner)|utm_content=[^)&]*sidebar)/i;
const bare = (b: string) => b.replace(/^#{1,6}\s+/, "").replace(/^(\*{2,3}|_{2,3})(.*)\1$/s, "$2").trim();

/** A magazine's notes marked * † ‡ and printed in the text where its page ended, as notes of the page, each with its mark. */
function printedNotes(blocks: string[]): string[] {
  let next = Math.max(0, ...blocks.flatMap((b) => [...b.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]))));
  const notes: string[] = [], out = [...blocks];
  for (let i = 0; i < out.length; i++) {
    const [, mark, words] = /^<sup>([*†‡§¶]{1,2})<\/sup>\s*(\S[\s\S]{15,})$/.exec(out[i]!) ?? [];
    if (!mark) continue;
    const sign = `<sup>${mark}</sup>`, at = out.slice(0, i).findLastIndex((b) => !b.startsWith(sign) && b.includes(sign));
    if (at < 0) continue;
    out[at] = out[at]!.replace(sign, `[^${++next}]`);
    notes.push(`[^${next}]: ${words}`);
    out.splice(i--, 1);
  }
  return [...out, ...notes];
}

const LINE = /^\[((?:\\.|!\[[^\]]*\]\([^)]*\)|[^\]\\])*)\]\((\S+?)(?:\s+"[^"]*")?\)$/;
/** Where a link asks a reader to sign up, buy or try. */
/** Links that only sell: every address is a shop's or a sign-up's, and the words ask for it. An article's own "Live demo" is not one. */
const sells = (b: string) => [...b.matchAll(/\]\((\S+?)(?:\s+"[^"]*")?\)(?!\])/g)].every((m) => SHOP.test(m[1]!)) && (b.includes("![") || /\b(?:sign|free|start|try|buy|shop|get|create|plans?|pricing|register|join|book|order|account|subscribe|visit|trial|explore|see|view|membership)\b/i.test(b.replace(/\]\([^)]*\)/g, "]")));
const SHOP = /\/(?:sign-?up|create-account|register|free-trial|trial|pricing|shop|store|checkout|book-a-demo)(?:[/?#]|$)/i;
/** A line that asks for an address or an account, and says nothing of the subject. */
const PITCH = /\bone-click unsubscribe\b|\b(?:sign up|get started|try it)(?: for)? free(?: today| now)?\.?[*_]*$|^[*_]*join (?:over |more than |the )?[\d,.]+[kKmM]?\+? (?:\w+ ){0,2}(?:writers|readers|subscribers|creators|marketers|people|others|learners|developers|designers|founders)\b|\bdelivered (?:straight )?to your inbox\b|^[*_]*get a weekly roundup\b/i;

/** What one site says around every page, a paragraph each: an advert for its maker's firm, its book or its toys, and where its
 *  other languages are. */
const SAID: [host: string, said: RegExp][] = [
  // Texts people keep for study, each under what its site says of itself.
  ["classics.mit.edu", /^(?:> )?\**(?:Commentary|Download):\*\*|^\|  \| \[Table of Contents\]/i],
  ["americanrhetoric.com", /^\[(?:Off-Site Audio|Listen|Top 100 American|Online Speech Bank|click for)|^\\?\[AUTHENTICITY CERTIFIED|^(?:Image #\d|See also:)|^\**Page Updated|^U\.S\. Copyright Status/i],
  ["linear.app", /^and \d+ others·?$|^copy link$/i],
  ["paulgraham.com", /^want to start a startup\?/i],
  ["waitbutwhy.com", /^pdf:\** we made a fancy pdf of this post|^.{0,40}you might as well cuddle with them|^\[!\[plushies ad|^\[!\[\]\([^)]*\)\]\(https:\/\/www\.pinterest\.com/is],
  ["todoist.com", /^todoist makes the world/i],
  ["probabilitycourse.com", /^the print version of the book is available|^practical uncertainty:|^\[!\[book cover|^\[next\]\(/i],
  ["inclusive-components.design", /^get the book!?$|^the \[inclusive components book\]|^!\[book cover/i],
  ["evanmiller.org", /^translations:|wizardmac\.com|^statistics the mac way|^\[back to evan/i],
  ["education.nationalgeographic.org", /^(?:grades|subjects|[\dK]+(?: - \d+)?\+?|loading\.\.\.|print|learning materials|instructional links|(?:[\w ]+, ){1,8}[\w ]+)$|^!\[ngs resource|^- \[(?:lesson|website|video|article) /i],
  ["sciencebasedmedicine.org", /^shares$/i],
  ["qiita.com", /^(?:register as a new user and use qiita|ユーザー登録して、?qiita|\[(?:what you can do with signing up|ログインすると使える機能について)\])/i],
  ["cnblogs.com", /阅读\(\d+\)/],
  ["learnpython.org", /datacamp/i],
  ["greenteapress.com", /^\[buy this book/i],
  ["pathsensitive.com", /^\[mirdin advanced/i],
  ["tarabrach.com", /^meditations talks blogs|^resources to support your|^\[view\]|^check out tara|^!\[meditation with tara/i],
  ["barbellmedicine.com", /^\[barbell medicine rounds|^\[\**click here to get|^not ready to buy|^no products in/i],
  ["microservices.io", /^want to learn more about this pattern|^take a look at my \[self-paced|^the regular price is|virtual-bootcamp/i],
  ["precisionnutrition.com", /^if you[’']re a coach, or you want|^you can help people build|^if you[’']d like to learn more, consider|^save up to \$|^click here to view the information/i],
  ["allencheng.com", /^special deal:|^what our readers say|^> this is the best summary|^\[learn more about our summaries/i],
  ["learn.adafruit.com", /^(?:beginner|intermediate|advanced|project guide|skill guide|product guide)$|^page last edited/i],
  ["swiftbysundell.com", /^this article has been archived|geniusscansdk|^swift by sundell is brought/i],
  ["corporatefinanceinstitute.com", /^(?:recent searches|suggestions)$|^\[excel courses\]/i],
  ["newadvent.org", /^\*?\[\*\*please help support the mission|^\|  \| \[home\]|^\[a\]\([^)]*a\.htm\)|^\[contact us\]/i],
  ["fourminutebooks.com", /^rate this book|^this book has an average rating|^last updated on/i],
  ["fluentin3months.com", /^(?:in this article|go to the videos)$/i],
  ["wiki.c2.com", /^last edit |^category[A-Z]\w+(?:,? category\w+)*$/i], ["c2.com", /^last edit |^category[A-Z]\w+(?:,? category\w+)*$/i],
  ["antirez.com", /^\[?antirez\]?\S* \d+ days ago/i],
  ["njlifehacks.com", /^i[’']ve been battling procrastination|^if you want to know how i[’']ve done it|^33 proven tactics|^\[\**33 proven/i],
  ["smartpassiveincome.com", /^!\[(?:rocket|people)[^\]]*icon|^never feel alone|^build a business that lasts|^\[join the superfans/i],
  ["tonsky.me", /^translations:/i],
  ["nullprogram.com", /^nullprogram\.com\/blog\//],
  ["staffeng.com", /^\[!\[\]\([^)]*\)\]\(https:\/\/staffeng\.com\/book|^previous chapter:|^book$|^if you[’']ve enjoyed reading the stories/i],
  ["theconversation.com", /^don[’']t have time to read about|^!\[imagine weekly climate newsletter/i],
];

/** Links that only go to the page before or after this one, as words or as arrows drawn. */
const around = (b: string) => {
  const names = [...b.matchAll(/\[(?:!\[([^\]]*)\]\([^)]*\)|((?:\\.|[^\]\\])*))\]\([^)]*\)/g)].map((m) => (m[1] ?? m[2] ?? "").trim());
  return !!names.length && names.length < 6 && names.every((n) => /^(?:[←→«»‹›<>]\s*)?(?:prev(?:ious)?|next|up|top|home|contents|index|back)(?: (?:chapter|page|post|section|lesson|part))?(?:\s*[←→«»‹›<>])?$/i.test(n)) && !b.replace(/\[(?:!\[[^\]]*\]\([^)]*\)|(?:\\.|[^\]\\])*)\]\([^)]*\)/g, "").replace(/[\s|·•/,()[\]-]/g, "");
};

/** What a page sets over its text: the way back up the site a word at a time, firms that use its maker's product, a word to
 *  other programs, and the title once more under them. */
function opening(blocks: string[], title?: string, host?: string): string[] {
  const out = [...blocks], first = (i: number) => bare(out[i] ?? "").trim();
  // A link taken apart, its brackets each a paragraph.
  for (let i = 0; i < out.length - 2; i++) if (out[i]!.trim() === "[" && /^\]\(\S+\)$/.test(out[i + 2]!.trim()) && !/[[\]]/.test(out[i + 1]!)) out.splice(i, 3, `[${out[i + 1]!.trim()}${out[i + 2]!.trim()}`);
  // A part's number beside its name, both leading to it.
  for (let i = 0; i < Math.min(40, out.length - 1); i++) if (/^\[\d{1,2}\]\(#\S+\)$/.test(out[i]!.trim()) && /^\[[^\]]+\]\(#\S+\)$/.test(out[i + 1]!.trim())) out.splice(i--, 1);
  // "Home", "Learn", then the part of the site this is in.
  const trail = (i: number) => LINE.exec(out[i]?.trim() ?? "");
  if (/^home$/i.test(trail(0)?.[1] ?? "")) {
    let n = 1;
    while (n < 5 && trail(n) && words(out[n]!) < 6) n++;
    if (n > 1 && out.length > n + 4 && words(out[n]!) < 5 && !/^[#!>|-]/.test(out[n]!)) n++;
    if (out.length > n + 3) out.splice(0, n);
  } else if (/^\[home\]\([^)]*\)\s*[»›>/]/i.test(out[0] ?? "") && words(out[0]!) < 25 && out.length > 4) out.shift();
  // A site's own menu, a short name over ten links or more, one to a line (Brendan Gregg's).
  const menu = (b = "") => b.split("\n").filter((l) => l.trim());
  if (/:$/.test(first(0)) && words(out[0]!) < 5) {
    let n = 1;
    while (n < 20 && menu(out[n]).length && menu(out[n]).every((l) => LINE.test(l.trim()))) n++;
    if (out.slice(1, n).flatMap(menu).length > 9 && out.length > n + 4) out.splice(0, n);
  }
  for (let i = 0; i < Math.min(5, out.length - 4); i++) {
    const t = first(i);
    // "This documentation is available as Markdown for AI agents", "Ask AI about this page".
    if (/^(?:ask (?:ai|claude|chatgpt) about this (?:page|article)|this (?:documentation|page|site) is (?:also )?available (?:as|in) markdown\b.{0,200}|google advert|access the .{3,30} membership\b.{0,40}|advertisement|sponsored|featured in:?|hide images|scroll or swipe to begin)$/is.test(t)) out.splice(i--, 1);
    // "85% of Fortune 100 companies choose Asana", and their marks.
    else if (/^(?:#|\*\*)/.test(out[i]!) && /^\s*[-*+] !\[/.test(out[i + 1]!) && out[i + 1]!.split("\n").length > 2 && out[i + 1]!.split("\n").filter((l) => l.trim()).every((l) => /^\s*[-*+] !\[[^\]]{2,30}\]\([^)]*\)\s*$/.test(l)) && /\b(?:compan(?:y|ies)|teams|customers|brands|trust(?:ed)?)\b/i.test(t)) out.splice(i--, 2);
    // "Access the essential membership", over a button to sign up.
    else if (LINE.test(out[i]!.trim()) && sells(out[i]!.trim())) { const named = i && /^#/.test(out[i - 1]!) ? 1 : 0; out.splice(i - named, 1 + named); i -= 1 + named; }
    // The same story told elsewhere, over the text and again under it.
    else if (i < 2 && /^\[← read the (?:story|article)\]/i.test(out[i]!.trim())) out.splice(i--, 1);
  }
  for (let i = 0; i < Math.min(5, out.length - 4); i++) if (around(out[i]!) || /^(?:expert reviewed|in this article|⇡|0:00 \/ 0:00|contents \d+ sections|\[(?:copy (?:as )?markdown|github|(?:ver )?(?:en )?español)\]\([^)]*\)|for the complete documentation index, see .{0,300}|.{0,160}\bcookies to (?:make|improve|ensure|give|provide)\b.{0,700}|by:|article contents|expand menu|\d\d\.\d\d\.\d\d|[*_]*sign up for (?:the|our) (?:daily|weekly|free) .{2,80}newsletter.{0,80})$/is.test(first(i).replace(/^[*_]+/, "")) || /^\[(?:copy (?:as )?markdown|github|(?:ver )?(?:en )?español)\]\(.*\)$/i.test(out[i]!.trim())) out.splice(i--, 1);
    // "Contributors:", "Jump to:" and links to the parts of this page.
    else if (/^(?:contributors?|jump to|on this page|skip to):/i.test(first(i)) && (words(first(i)) < 3 || words(out[i]!.replace(/\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, "")) < 8)) out.splice(i--, 1);
    // The way to this page as a list: "Home", "Blog", "Productivity", its title.
    else if (i < 2 && /^\s*[-*+] \[home\]\([^)]*\)/i.test(out[i]!) && out[i]!.split("\n").length < 7) out.splice(i--, 1);
  // The site's name as the first heading, over the page's own (JEPSEN).
  if (/^#{1,2} [^\n]{3,40}$/.test(out[0] ?? "") && /^#{1,2} /.test(out[1] ?? "") && host && first(0).toLowerCase() === host.replace(/^www\./, "").split(".")[0]) out.shift();
  // The title once more, whole, without its second half or behind its number ("1.4.3 Bayes' Rule").
  const plain = (s: string) => s.replace(/^\d+(?:\.\d+)+\s+/, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const head = /^#{1,2} [^\n]{3,160}$/.test(out[0] ?? "") ? plain(bare(out[0]!)) : "";
  if (head.length > 3 && title && out.length > 3 && (head === plain(title) || head === plain(title.split(/\s*(?:[—–|:]| - )\s*/)[0]!))) out.shift();
  return out;
}

/** "About the author", or "About Dr. Ada Reyes" over a line that starts with her name; "About Stoicism" is a part of the text. */
const aboutThem = (head: string, b: string) => /^about the authors?$/i.test(head) || (/^About (?:Dr\.? )?\p{Lu}[\p{L}.’'-]+ \p{Lu}/u.test(head) && /^.{0,40}?\b(?:is|was|has)\b/.test(bare(b)) && b.slice(0, 60).includes(head.replace(/^About (?:Dr\.? )?/, "").replace(/,.*$/, "").split(" ").at(-1)!));

/** What a page sets under its text: a request to sign up, a shop, links to the site's parts, the writer's own lines. */
function ending(blocks: string[], url: string): string[] {
  const out = [...blocks], host = URL.parse(url)?.host;
  const other = (to: string) => { const at = URL.parse(to, url); return !!at && /^https?:$/.test(at.protocol) && at.host !== host; };
  const code = (b: string) => /^\s*(?:`{3,}|~{3,})/.test(b);
  // A page's own list of its parts, set again after the end, and the site's column of offers under it.
  const again = out.findIndex((b, i) => i > out.length * 0.6 && i > out.length - 15 && b.split("\n").length > 2 && b.split("\n").every((l) => /^\s*[-*+] \[[^\]]+\]\(#[^)]+\)\s*$/.test(l)));
  if (again > 3 && !out.slice(again + 1).some((b) => words(b) > 60 || code(b) || /^\[\^/.test(b))) out.splice(again);
  // "For AI assistants": how another program should read this page.
  const agents = out.findIndex((b, i) => i > out.length * 0.6 && /^#+ for (?:ai|llm)s?(?: assistants| agents)?$/i.test(b.trim()));
  if (agents > 3) { const notes = out.slice(agents).filter((b) => /^\[\^/.test(b)); out.splice(agents, out.length, ...notes); }
  // The way back to the list of pages, on the last line of a list.
  if (out.length > 4) out[out.length - 1] = out.at(-1)!.replace(/\n\[back to [^\]]{3,40}\]\([^)]*\)$/i, "");
  // Notes stand under everything; what they stand under is looked at without them.
  const notes: string[] = [];
  while (/^\[\^[^\]]+\]: /.test(out.at(-1) ?? "")) notes.unshift(out.pop()!);
  for (let more = true; more && out.length > 4; ) {
    const b = out.at(-1)!.trim(), cover = /^\[!\[[^\]]*\]\([^)]*\)\]\((\S+?)(?:\s+"[^"]*")?\)$/.exec(b)?.[1], t = bare(b), link = LINE.exec(b), before = out.at(-2)!.trim();
    more = true;
    if (!b || /^[\s\u200b-\u200f\u2060\ufeff]+$/.test(out.at(-1)!) || b === "---") out.pop();
    else if (code(b)) break;
    else if (around(b)) out.pop();
    // "Next post ↑", the post, "Previous post ↓", the post.
    else if (link && /^(?:next|previous|newer|older) (?:post|article|chapter|page)\s*[↑↓→←]?:?$/i.test(bare(before))) out.splice(-2);
    else if (/^[*_]*(?:continue|next chapter|previous chapter|next lesson|next section)[*_]*\s*[:→]\s*[*_]*\[[^\]]+\]\([^)]*\)[*_]*$/i.test(b)) out.pop();
    // What it is filed under.
    else if (b.includes("](") && [...b.matchAll(/\]\(([^)\s]+)/g)].every((m) => /\/(?:tags?|category|categories|topics?)\//i.test(m[1]!)) && !b.replace(/#?\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, "").replace(/\b(?:tags?|filed under|topics?|categories)\b|[\s|·•,:#*-]/gi, "")) out.pop();
    else if (/^(?:shares?|no products in the cart\.?|rate this .{3,12}!?|last edit(?:ed)?(?: on)? .{6,30}|page last edited .{6,30}|unless stated otherwise, the documentation on this site\b.{0,500}|test your knowledge\s*\[?take a quiz.{0,120}|ready to (?:get started|take .{5,80})\?.{0,160}\baccount\b.{0,120}|(?:if you have (?:any )?)?questions, corrections,? (?:or|and) comments\b.{0,200})$/is.test(t) || /^!\[quizzes/i.test(b)) out.pop();
    // The start of the page again (a guide whose one part is shown twice, learn.adafruit.com).
    else if (/\/\/learn\.adafruit\.com\//.test(url) && words(b) > 18 && out.filter((x) => x === out.at(-1)).length === 2 && out.indexOf(out.at(-1)!) < 6 && words(before) > 18 && out.indexOf(out.at(-2)!) === out.indexOf(out.at(-1)!) - 1) out.splice(-2);
    // Numbers a page's script works by (Math is Fun's questions), the editors' initials.
    else if (/^\d+(?:,\d+){4,}$/.test(b) || /^(?:!\[[^\]]*Editorial[^\]]*\]\([^)]*\)\s*)?\([a-z]{2,4}(?:, [a-z]{2,4}){1,5}\)$/i.test(b)) out.pop();
    else if (/^(?:next you should read|yes ?no|was this (?:article|page) helpful\?|tweet)$/i.test(t) || /^\[(?:tweet|← read the (?:story|article)|back to [^\]]{3,30})\]\([^)]*\)$/i.test(b)) out.pop();
    // "[Previous …](…) [Next …](…)"
    else if (/^\[(?:Previous|←)[^\]]*\]\([^)]*\)\s*\[Next[^\]]*\]\([^)]*\)$/.test(b) || /^\[Next(?=[\p{Lu}])[^\]]*\]\([^)]*\)$/u.test(b)) out.pop();
    else if (words(t) < 45 && PITCH.test(t.replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1"))) { out.pop(); if (/^#/.test(out.at(-1)!) && out.length > 4) out.pop(); }
    // One button, or a row of them, to sign up or buy; the heading over it goes too.
    else if (b.includes("](") && !b.replace(/!?\[(?:\\.|!\[[^\]]*\]\([^)]*\)|[^\]\\])*\]\([^)]*\)/g, "").trim() && sells(b)) { out.pop(); if (/^#/.test(out.at(-1)!) && out.length > 4) out.pop(); }
    // A cover or a banner that leads off the site, with no word of its own.
    else if (cover && other(cover) && !/\.(?:png|jpe?g|gif|webp|svg)\b/i.test(cover)) out.pop();
    // The same text in other languages of a program, each a mark (Refactoring Guru).
    else if ((b.match(/\[!\[[^\]]*\]\([^)]*\)\]\(/g)?.length ?? 0) > 4 && !b.includes("\n") && !b.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "").trim()) out.pop();
    // "Continue to:", and where.
    else if (/^(?:continue to|read next|next up|up next):?(?=\s|$)/i.test(b) && words(b.replace(/\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, "")) < 4 && b.includes("](")) out.pop();
    // The site's parts, each a paragraph that is one link to it, and the line over them.
    else if (link && !other(link[2]!)) {
      let n = out.length;
      while (n > 4 && LINE.test(out[n - 1]!.trim()) && !out[n - 1]!.includes("![") && !other(LINE.exec(out[n - 1]!.trim())![2]!)) n--;
      if (out.length - n < 4) break;
      out.splice(n);
      if (/(?:\.{3}|…|:)$/.test(out.at(-1)!.trim()) && words(out.at(-1)!) < 8) out.pop();
    }
    // A writer's name that leads to their posts, and a line on them.
    else if (/^\[[^\]]+\]\([^)]*\/authors?\/[^)]*\)$/.test(before) && words(b) < 70 && b.startsWith(LINE.exec(before)![1]!.split(" ")[0]!)) { out.splice(-2); if (/^!\[[^\]]*\]\([^)]*\)$/.test(out.at(-1)!.trim())) out.pop(); }
    else if (words(b) < 200 && !before.includes("\n") && aboutThem(bare(before), b)) { out.splice(-2); if (/^!\[[^\]]*\]\([^)]*\)$/.test(out.at(-1)!.trim())) out.pop(); }
    else more = false;
  }
  return [...out, ...notes];
}

/** The article without what its site sets around every one of them: a list of its other posts, a tip jar, "Edit this page",
 *  the word "Contents" over a list that stayed behind, the same pull quote again between every two parts. Only whole
 *  paragraphs go, and only where they stand as the site's: a list an author made, with words of their own in it, stays. */
export function siteWords(md: string, url: string, published?: string, author?: string, title?: string): string {
  const host = URL.parse(url)?.host;
  // A post written with two line breaks between its paragraphs (HEY World) is one paragraph no longer.
  // Code keeps its empty lines.
  md = md.replace(/^([ \t>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t>]*\2[`~]*[ \t]*$)|(?<=\S)(?:[ \u00a0]*\n){2,}(?=\S)/gm, (all, code?: string) => (code ? all : "\n\n"));
  // A page set in from both sides, all of it one quotation: the text, and its lines with nothing on them end a paragraph.
  const set = md.trim().split(/\n{2,}/), quoted = set.filter((b) => b.startsWith(">"));
  if (quoted.length === 1 && words(quoted.join(" ")) > 600 && words(quoted.join(" ")) > words(md) * 0.9) md = set.map((b) => (b.startsWith(">") ? b.replace(/^> ?/gm, "").replace(/(?<=\S)(?:[ \u00a0]*\n){2,}(?=\S)/g, "\n\n") : b)).join("\n\n");
  const parts = paragraphs(md);
  const code = (b: string) => /^\s*(?:>\s?)*(?:`{3,}|~{3,})/m.test(b);
  let blocks = parts.map((b) => code(b) ? b : /^(?:\\?[*•]\s*){3,}$/.test(b.trim()) ? "---"
    // What a link says to a screen reader: "“4 layouts for the price of 1”(opens in new tab)".
    // A joiner no one sees, which ends up in what he copies or searches.
    : b.replace(/\s*\(opens? in (?:a )?new (?:tab|window)\)/gi, "").replace(/\u2060/g, "")
      // A note's way back, in words.
      .replace(/\s*\[(?:Return|Back) to (?:text|article|content)\]\(#[^)]*\)/gi, ""));

  // A card that is a link with a link in it, opened and closed across paragraphs: one link each, and none with no words.
  blocks = blocks.map((b) => (code(b) ? b : b.replace(/\[(\[(?:\\.|[^\]\\])+\]\((\S+?)\))\]\(\2\)/g, "$1").replace(/^(\[!\[[^\]]*\]\([^)]*\)\]\((\S+?)\))\]\(\2\)$/, "$1"))).filter((b) => !/^\[?\[\]\([^)]*\)$/.test(b.trim()));
  blocks = blocks.map((b) => (code(b) ? b : b
    // A chapter's first letter, drawn ("![W](…)HEN Jane"): the letter.
    .replace(/^!\[(\p{Lu})\]\([^)]*\)(?=\p{Lu}|[’'])/u, "$1")
    // A picture set beside the text it opens, run into its first word.
    .replace(/^(!\[(?:\\.|[^\]\\])*\]\([^)]*\))(?=\p{L}{2}[^\n]{80})/u, "$1\n\n")
    // A mark written for HTML in a link's hover words.
    .replace(/(\]\(\S+ "[^"\n]*?)&amp;(?=[^"\n]*"\))/g, "$1&")
    // A picture's name that is its file's number.
    .replace(/!\[[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\]/gi, "![]")));
  // A picture named by its file ("../_images/quickstart-2.png").
  blocks = blocks.map((b) => (code(b) ? b : b.replace(/!\[(?:\.{0,2}\/)?[^\]\s]*\/[^\]\s]+\.(?:png|jpe?g|svg|gif|webp)\]/gi, "![]")));
  // A course page's buttons, each a badge ("Ask a Question", "Open In Colab").
  if (/^(?:\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)\s*)+$/.test(blocks[0]?.trim() ?? "") && /\]\(https:\/\/(?:colab\.research\.google|studiolab\.sagemaker|discuss\.huggingface|mybinder)\./.test(blocks[0]!)) blocks.shift();
  // A paper's authors, their firms and their mail over its abstract: the source names them under its title.
  const abstract = /^(?:www\.)?(?:arxiv|ar5iv)\.org$|^ar5iv\./.test(host ?? "") ? blocks.findIndex((b) => /^#+ Abstract$/i.test(b.trim())) : -1;
  if (abstract > 0 && abstract < 7 && words(blocks.slice(0, abstract).join(" ")) < 400) blocks.splice(0, abstract);
  // The link to a page's own file, on the last line of its last list.
  if (blocks.length > 3 && !code(blocks.at(-1)!)) blocks[blocks.length - 1] = blocks.at(-1)!.replace(/\n\[(?:Update|Edit|View|Improve)[^\]\n]{0,40}GitHub\]\([^)\n]*\)$/i, "");
  // Who checked the page for errors (Harvard Health), set under the text as its writer would be.
  const checked = blocks.findIndex((b, i) => i > blocks.length - 7 && i > 3 && /^#{2,6} About the Reviewers?$/i.test(b.trim()));
  if (checked > 0 && words(blocks.slice(checked).join(" ")) < 200) blocks.splice(checked);
  // "Join 45,000 musicians", with a line on what they get.
  const joinUs = blocks.findIndex((b, i) => i > blocks.length - 6 && i > 3 && /^#{1,6} Join (?:over )?[\d,]+\+? \p{L}/iu.test(b.trim()));
  if (joinUs > 0 && words(blocks.slice(joinUs).join(" ")) < 60) blocks.splice(joinUs);
  // A magazine's word to its subscribers, over every article (LWN).
  if (host === "lwn.net") while (/^> .*\bLWN subscribers\b/.test(blocks[0] ?? "")) blocks.shift();
  // Dots and nothing else, where a page draws its icons; a lesson's arrows and clock.
  blocks = blocks.filter((b) => !/^(?:[←→↑↓«»‹›◀▶🕑]|\\[<>]|[\s\ufe0f])+$/u.test(b) && !/^[.·\s\u200b-\u200d\ufeff]{1,5}$/.test(b) && !/^(?:written|reviewed|edited|posted|published) by:?$/i.test(bare(b)));
  // A step's number on a line of its own, above its words: a list, as the page shows it.
  const steps = blocks.flatMap((b, i) => (/^\d{1,2}$/.test(b.trim()) && blocks[i + 1] && !/^(?:[#>|\d]|[-*+] |`{3})/.test(blocks[i + 1]!) ? [i] : []));
  if (steps.length > 1 && steps.every((at, n) => Number(blocks[at]) === n + 1)) for (const at of steps.reverse()) blocks.splice(at, 2, `${blocks[at]!.trim()}. ${blocks[at + 1]}`);
  // A note that opens with its number as the link back up to it.
  blocks = blocks.map((b) => b.replace(/^(\[\^[^\]]+\]: )\[(?:<sup>)?\d{1,3}(?:<\/sup>)?\]\(#[^)]*\)\s*(?=\S)/, "$1"));
  // A note that opens with its own number again ("[^2]: 2").
  blocks = blocks.flatMap((b, i) => {
    const n = /^\[\^(\d+)\]: \1$/.exec(b.trim())?.[1];
    return n && blocks[i + 1] && !/^\[\^/.test(blocks[i + 1]!) ? [] : [i && new RegExp(`^\\[\\^(\\d+)\\]: \\1$`).test(blocks[i - 1]!.trim()) && !/^\[\^/.test(b) ? `${blocks[i - 1]!.trim().replace(/\d+$/, "")}${b.trim()}` : b];
  });
  // Points typed as "• …", a paragraph each: a list.
  const dot = (b?: string) => !!b && /^[•‣▪●] ?\S/.test(b) && !/\n/.test(b.trim());
  blocks = blocks.reduce<string[]>((all, b, i) => {
    if (!dot(b) || !(dot(blocks[i - 1]) || dot(blocks[i + 1]))) return [...all, b];
    const item = `- ${b.trim().slice(1).trim()}`;
    return dot(blocks[i - 1]) ? [...all.slice(0, -1), `${all.at(-1)}\n${item}`] : [...all, item];
  }, []);
  blocks = printedNotes(blocks.map((b) => (code(b) ? b : rawRaised(b))));
  // An advert by its own link's label, a player's greeting, "Advertisement", a notebook's buttons, a rule drawn with underscores.
  blocks = blocks.filter((b) => code(b) || !((AD.test(b) && words(b) < 40) || /^(?:advertisement|ad|getting your trinity audio player ready.*|hold down the t key for 3 seconds to activate.*|share this page and inspire others!?|be a conversation starter: share this page.*)$/i.test(bare(b).replace(/\*/g, "").replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1")) || (words(b) < (b.startsWith("|") ? 90 : 24) && /\b(?:run|view|open) in (?:google )?colab\b/i.test(b) && b.includes("](http"))))
    .map((b) => (/^(?:\\?_){5,}$/.test(b.trim()) ? "---" : b));
  const line1 = (b: string) => bare(b).replace(/[\s\u00a0]+/g, " ").replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1").trim();
  // A label set small, tags and all ("<sub><strong>Sources:</strong></sub>").
  blocks = blocks.map((b) => (code(b) ? b : b.replace(/^<(sub|sup|small)>([^<]*\p{L}{4}[^<]*|<strong>[^<]{4,}<\/strong>)<\/\1>/gmu, (_, _t, t: string) => t.replace(/<\/?strong>/g, "**"))));
  // The day a page was changed, and the next page's card under it.
  const changed = blocks.findIndex((b, i) => i > blocks.length - 6 && /^last updated on$/i.test(bare(b)));
  if (changed > 3 && words(blocks.slice(changed).join(" ")) < 60) blocks.splice(changed);
  if (blocks.length > 1 && /^updated on \d\d\/\d\d\/\d{4}$/i.test(blocks[0]!.trim())) blocks.shift();
  // The Interaction Design Foundation's words over every definition.
  blocks = blocks.map((b, i) => (i < 4 && b.includes("**Be a conversation starter**") ? b.split("\n").filter((l) => !/^(?:Your constantly-updated definition of|\*\*Be a conversation starter\*\*)/.test(l)).join("\n") : b)).filter((b) => b.trim());
  // A heading with no words.
  blocks = blocks.filter((b) => !/^#{1,6}\s*$/.test(b.trim()));
  // A panel's closing cross, and the menu in it.
  const cross = blocks.findIndex((b, i) => i > 4 && i > blocks.length - 5 && /^[×✕✖]$/.test(b.trim()));
  if (cross > 0 && words(blocks.slice(cross).join(" ")) < 40) blocks.splice(cross);
  // A program that starts with empty lines.
  blocks = blocks.map((b) => b.replace(/^(`{3,}[^`\n]*\n)(?:[ \t]*\n)+(?=.*[^`\s])/, "$1"));
  // Around the text: "Skip to content", the trail and the turning of pages, the subjects a post is filed under.
  const plainLinks = (b: string) => b.replace(/!\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, "");
  const linksOnly = (b: string) => /\]\(/.test(plainLinks(b)) && !plainLinks(b).replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "").replace(/[\s|:›»>/·•*_,-]/g, "");
  const labels = (b: string) => [...b.matchAll(/\[((?:\\.|[^\]\\])*)\]\(/g)].map((m) => m[1]!.replace(/[*_]/g, "").trim());
  const turns = (b: string) => b.startsWith("|") && words(b) < 30 && labels(b).length > 0 && labels(b).every((l) => /^(?:[«<←‹ ]*)?(?:prev(?:ious)?|next|(?:table of )?contents|up|home|index)\b.{0,12}$/i.test(l));
  // A way in or a way to pay, alone ("[Create an AWS Account](…/signup)"); the chapters of a guide, above each of them; buttons that lead nowhere.
  const door = (b: string) => /^\[[^\]\n]{3,50}\]\(\S*(?:\/(?:signup|sign-up|signin|login|register|checkout|free-trial|trial)\b|checkout\.)\S*\)$/i.test(bare(b));
  const chapters = (b: string) => linksOnly(b.replace(/\\\./g, ".")) && labels(b).every((l) => /^\d{1,2}\\?\.\s/.test(l));
  const dead = (b: string) => linksOnly(b) && [...plainLinks(b).matchAll(/\]\(([^)\s]*)/g)].every((m) => m[1] === "#");
  while (blocks.length > 5 && door(blocks.at(-1)!)) blocks.pop();
  const edge = (b: string, i: number) => i < 8 || i > blocks.length - 4;
  blocks = blocks.filter((b, i) => !(blocks.length > 5 && edge(b, i) && (
    turns(b) || (i < 8 && (dead(b) || (i < 3 && door(b)) || (i < 2 && chapters(b) && blocks.slice(0, 2).flatMap(labels).length > 3) || (host === "www.wikihow.com" && /^(?:article|video)$/i.test(line1(b))) || (i === 0 && /\bibm\.com$/.test(host ?? "") && words(b) < 30 && /\bRead (?:the )?(?:findings|report|more)$/i.test(line1(b))) || /^skip to .{3,30}$/i.test(line1(b)) || /^(?:selected reading|this page has been archived and is no longer updated|cite|published: .{6,24} ?last updated: .{6,24})$/i.test(line1(b)) || (i === 0 && /^\[!\[[^\]]*\]\([^)]*\)\]\(https?:\/\/[^/)\s]+\/?\)$/.test(b.trim()) && URL.parse(/\]\(([^)]*)\)$/.exec(b.trim())![1]!)?.host === host) || /^!\[(?:site )?logo\]\([^)]*\)$/i.test(b.trim()) || /^- Reviewed by \[[^\n]*$/.test(b) || (i < 2 && /^\[(?:new|sale|sponsored|ad)\b.*\]\([^)]*\)$/i.test(b.trim()))
      || (i < 2 && /^(?:\[(?:\\.|[^\]\\])*\]\([^)]*\)\s*[:›»>/]\s*){3}/.test(b.trim()) && words(b) < 40 && !b.trim().includes("\n"))
      || (i < 3 && linksOnly(b) && labels(b).length > 2 && /\)\s*[:›»>/]\s*\[/.test(b) && !b.trim().includes("\n"))
      || (linksOnly(b) && !b.includes("![") && !/^\s*[-*+] /.test(b) && [...b.matchAll(/\]\((\S+?)[)\s]/g)].every((m) => /\/(?:category|categories|tag|tags)\//.test(m[1]!)))))
    || (host === "www.sqlite.org" && /^Small\. Fast\. Reliable\./.test(b)))));
  const adverts = SAID.find(([h]) => h === host?.replace(/^www\./, ""))?.[1];
  if (adverts && blocks.length > 5) blocks = blocks.filter((b, i) => (i > 12 && i < blocks.length - 8) || !adverts.test(bare(b).replace(/^[*_]+/, "")));
  blocks = opening(blocks, title, host);
  // The page's parts, each a paragraph that is one link down the page.
  const jump = (b?: string) => !!b && /^\[(?:\\.|[^\]\\])*\]\(#[^)\s]+\)$/.test(b.trim());
  for (let i = 0; i < Math.min(8, blocks.length - 6); i++) if (jump(blocks[i])) {
    let n = i;
    while (jump(blocks[n])) n++;
    if (n - i > 3 && n < blocks.length - 3) blocks.splice(i, n - i);
    break;
  }
  // "**Total Time**40 minutes", "1½cups": a recipe's facts and amounts, each in a box of its own on the page.
  blocks = blocks.map((b) => (code(b) ? b : b.replace(/^(\*\*[A-Z][\w ]{2,24}\*\*)(?=[\w])/gm, "$1 ").replace(/^((?:[-*+] )?\d*[\d¼½¾⅓⅔⅛⅜⅝⅞])(?=(?:cups?|tsp|tbsp|oz|lbs?|large|medium|small|pinch|sticks?|cloves?)\b)/gim, "$1 ")));
  // Notes the extractor set above the text, and the page's own copy of them under it.
  let head = 0;
  while (/^\[\^\d+\]: /.test(blocks[head] ?? "")) head++;
  const notes = blocks.slice(0, head), marks = notes.map((n) => /^\[\^\d+\]/.exec(n)![0]);
  if (head && head < blocks.length && !blocks.slice(head).some((b) => marks.some((m) => b.startsWith(`${m}: `)))) {
    const said = new Set(notes.map((n) => n.replace(/^\[\^(\d+)\]: /, "\\[$1\\] ")));
    blocks = blocks.slice(head).filter((b) => !said.has(b));
    if (/^notes:?$/i.test(bare(blocks.at(-1)!))) blocks.pop();
    blocks.push(...notes);
  }
  // A list whose every line is a paragraph with a dash and no space ("–create assessments").
  for (let i = 0; i < blocks.length; i++) {
    let n = i;
    while (/^[–—•·‣▪●] ?(?=[\p{L}\p{N}*[“"])[^\n]+$/u.test(blocks[n] ?? "")) n++;
    if (n - i > 2) blocks.splice(i, n - i, blocks.slice(i, n).map((b) => `- ${b.replace(/^[–—•·‣▪●] ?/u, "")}`).join("\n"));
  }
  // A first letter drawn large, a paragraph of its own ("R", "afael Rodríguez made his career…").
  for (let i = 0; i < Math.min(6, blocks.length - 1); i++) if (/^\p{Lu}$/u.test(blocks[i]!.trim()) && /^\p{Ll}{1,}[\p{L}’']* /u.test(blocks[i + 1]!)) blocks.splice(i, 2, blocks[i]!.trim() + blocks[i + 1]!);
  // A slide's number for a heading, twenty times over (Growth.Design's comics).
  const numbered = (b: string) => /^#{2,4} (?:Slide|Beat|Page|Panel) \d+$/.test(b.trim());
  if (blocks.filter(numbered).length > 7) blocks = blocks.filter((b) => !numbered(b));
  // "1.) First", steps with two marks after the number.
  if (blocks.filter((b) => /^\d{1,2}\.\) /.test(b)).length > 1) blocks = blocks.map((b) => (code(b) ? b : b.replace(/^(\d{1,2})\.\) /gm, "$1. ")));
  // The line under a title, said again as the first paragraph.
  if (blocks.length > 3 && blocks[0] === blocks[1] && blocks.filter((b) => b === blocks[0]).length === 2) blocks.shift();
  // What a page says over its text that the source says under its title: who wrote it, how long it takes to read, how often it was shared.
  for (let i = 0; i < Math.min(7, blocks.length - 3); i++) {
    const t = line1(blocks[i]!);
    if (/^\d{1,3}[ -]?min(?:ute)?s?(?: read(?:ing time)?)?$|^(?:estimated )?(?:reading|read) time:? (?:about )?\d{1,3} min(?:ute)?s?\.?$/i.test(t) || (i < 6 && /^(?:by|,|and)$/i.test(t) && (i === 0 || blocks.length > 8)) || /^(?:published|posted|updated):? [A-Z][a-z]{2,8}\.? \d{1,2},? (?:19|20)\d\d$/.test(t) || (author && (t === author || t.toLowerCase().replace(/^by:/, "by") === `by ${author.toLowerCase()}`))) blocks.splice(i--, 1);
    else if (/^\d+(?:[.,]\d+)?[kKmM]?$/.test(t) && /^(?:shares?|likes?|claps?|views?)$/i.test(line1(blocks[i + 1]!))) blocks.splice(i--, 2);
    else if (/^\d+(?:[.,]\d+)?[kKmM]? (?:shares?|likes?|claps?|views?)$/i.test(t)) blocks.splice(i--, 1);
  }
  // An item of a list with nothing in it.
  blocks = blocks.map((b) => (code(b) || !/^\s*[-*+]\s*$/m.test(b) ? b : b.split("\n").filter((l) => !/^\s*[-*+]\s*$/.test(l)).join("\n"))).filter((b) => b.trim());
  // The list of parts went, its name stayed.
  for (let i = 0; i < Math.min(25, blocks.length - 1); i++)
    if (/^(?:table of )?contents:?$|^on this page:?$/i.test(bare(blocks[i]!)) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(blocks[i + 1]!) ) blocks.splice(i--, 1);
  // A mark with no words (a category's icon) and a rule over the first paragraph.
  if (blocks.length > 4 && /^!\[\]\([^)]*svg[^)]*\)$/.test(blocks[0]!.trim()) && blocks[1]!.trim() === "---") blocks.splice(0, 2);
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
  while (blocks.length > 3 && (own(blocks[0]!) || /^share this (?:article|post|page|story)[.:!]?$/i.test(bare(blocks[0]!)))) blocks.shift();
  // A count of likes, and what asks for one.
  const ask = (b: string) => /^\d{1,5}$/.test(b.trim()) || /^(?:enjoyed (?:reading )?this|your likes, comments)\b.{0,80}$/i.test(bare(b));
  for (let i = 0; i < Math.min(4, blocks.length - 3); i++) if (/^\d{1,5}$/.test(blocks[i]!.trim()) || /^last (?:updated|modified)(?: on)?:? [\p{L}\d., ]{6,24}$/iu.test(bare(blocks[i]!))) blocks.splice(i--, 1);
  const closing = (b: string) => own(b) || ask(b) || /^(?:was this (?:article|page|guide|tutorial|post) (?:helpful|useful)\??$|previous next$|loading(?:…|\.{3})?$|did you find what you were looking for|let us know so we can improve the quality|browse all .{3,40} content here:?$|explore all courses$|discover our full catalog|.{0,400}\b(?:use|apply) (?:promo )?code .{3,20} for (?:\$\d+|\d+%) off|(?:subscribe|sign up) (?:to|for) our (?:blog|newsletter)|get the latest posts in your inbox|licensed under (?:\[)?cc by|this content has been made available for informational purposes only|updated on \w{3,9} \d{1,2}, \d{4}$|disclaimer:?|as a service to our readers, harvard health|google sites$|this entry was posted in\b|master the thinking tools of history|share this article$|more simply psychology answers$|instant answers built on|join [\d,]+ .{3,60}[!.]$|(?:!\[creative commons[^\n]*|\[!\[creative commons[^\n]*)?\s*(?:this work is |unless .{3,60}, (?:this work|content) is )?licensed under (?:a |the )?\[?(?:cc|creative commons)|\*\*learn something new every week|photo credit: [^\n]{3,60}$|\[build skills that keep you relevant\]|public domain(?:public domain)?falsefalse$|(?:\d{2,5}, ){5,}\d{2,5}$|url: https?:\/\/\S+$|we recommend these next steps:?$|©|copyright ©|(?:\[#[^\]]{2,40}\]\([^)]*\)\s*){2,}$|\*?forum\*?$|our \[?forums?\]?.{0,60} (?:is|are) full of helpful|\[connect these docs\]|share this (?:article|post|page)[.:!]?$|report abuse$|(?:\d+\. )?\[show more notes\]|\[?download the article \([\d.]+ [km]b\)|if you enjoyed this piece and want to hear more|this (?:page|post|article) (?:may )?contains? affiliate links|\[?\S+ is user supported\. we (?:may )?earn a commission|no content on this site, regardless of date|you are not logged in$|comments are loaded from github discussions|listing image: |go back$|originally published [a-z]+ \d{1,2}, \d{4}\.?$|\[become a member\]\(\S*$|or \[sign in\]\(#\)|!\[[^\]]*\blogo\]\([^)]*\)$|you may reproduce it for non-commercial use|if you enjoy using our handouts|!\[unknown user\]|!\[google logo\]|adding \S+ as an? .{0,40}will allow you to customize your google search|\*?this page was last (?:updated|modified) on [^\n]{6,40}$|table of contents: \[)/i.test(bare(b)) || /^(?:\*{2})?follow (?:topics and authors|\S+ on (?:twitter|x|linkedin|instagram))\b/i.test(b.trim());
  const last = (b: string) => closing(b) || /^#{1,6} (?:browse all .{3,60}|related examples|feedback|still have questions\?|share this.{0,20})$/i.test(b.trim()) || /^\[browse [^\]]{3,30}\]\([^)]*\)$/i.test(b.trim()) || /^related examples$/i.test(bare(b));
  while (blocks.length > 3 && last(blocks.at(-1)!)) {
    blocks.pop();
    if (blocks.at(-1)!.trim() === "---") blocks.pop();
  }
  // A column of links down the page, set after its end.
  const down = blocks.length - 1 - blocks.findLastIndex((b) => !/^\[(?:\\.|[^\]\\])*\]\(#[^)\s]+\)$/.test(b.trim()));
  if (down > 2) blocks.splice(-down);
  // A player's words ("Listen to this scenario", "0:00 / 3:23").
  if (blocks.length > 4 && /^\d+:\d\d \/ \d+:\d\d$/.test(blocks.at(-1)!.trim())) { blocks.pop(); if (/^listen to this\b.{0,30}$/i.test(bare(blocks.at(-1)!))) blocks.pop(); }
  while (blocks[0]?.trim() === "---") blocks.shift();
  // "Last updated on", and its day, under the last paragraph.
  for (const n of [2, 1]) if (blocks.length > n + 2 && /^last (?:updated|modified|edited)(?: on)?:?(?: [\p{L}\d.,:/ -]{4,40})?$/iu.test(blocks.slice(-n).map(bare).join(" "))) { blocks.splice(-n); break; }

  blocks = ending(blocks, url);
  // "Subscribe to our newsletter" and the line that asks for it, in the page's own language, after the last word.
  const post = blocks.findIndex((b, i) => i > Math.max(3, blocks.length - 7) && /^(?:#{1,6} )?(?=.*\b(?:newsletter|rassegna|рассылк|ニュースレター|boletín))[*_]*(?:inscreva-se|assine|suscríbete|suscribirse|recibe|abonnez-vous|inscrivez-vous|recevez|abonnieren|jetzt|hol dir|iscriviti|подпишитесь|подписаться)/i.test(b.trim().replace(/рассылк\p{L}+/iu, "newsletter")));
  if (post > 3 && words(blocks.slice(post).join(" ")) < 70) blocks.splice(post);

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
  // A list whose every line its page made a heading (a course's lectures, set large on Google Sites): a list.
  for (let i = 0; i < blocks.length; i++) {
    const level = /^#{2,6} (?=\S)/.exec(blocks[i]!)?.[0];
    let n = i;
    while (level && blocks[n]?.startsWith(level) && !blocks[n]!.includes("\n")) n++;
    if (n - i > 5) blocks.splice(i, n - i, blocks.slice(i, n).map((b) => `- ${b.slice(level!.length).trim()}`).join("\n"));
  }
  // The site's whole menu under the text (Google Cloud's): sixty links or more, and hardly a word that isn't one.
  const unlinked = (b: string) => words(b.replace(/\[(?:\\.|[^\]\\])*\]\([^)]*\)/g, ""));
  let wall = 0;
  for (let i = blocks.length - 1, links = 0, loose = 0; i > 8 && !code(blocks[i]!) && unlinked(blocks[i]!) < 60; i--) {
    links += labels(blocks[i]!).length;
    loose += unlinked(blocks[i]!);
    if (links > 60 && loose < links && /^\s*[-*+] /.test(blocks[i]!)) wall = i;
  }
  if (wall && words(blocks.slice(0, wall).join(" ")) > 500) {
    blocks.splice(wall);
    while (blocks.length > 5 && linksOnly(blocks.at(-1)!)) blocks.pop();
  }
  // "How did you like this week's letter? Loved | Great | Good | Meh | Bad", each a link to a survey.
  for (let i = blocks.length - 1; i > Math.max(3, blocks.length - 25); i--)
    if (linksOnly(blocks[i]!) && labels(blocks[i]!).length > 2 && labels(blocks[i]!).every((l) => /^(?:loved?(?: it)?|great|good|ok(?:ay)?|fine|meh|so-so|bad|poor|terrible|hated?(?: it)?|awful|excellent|amazing)[.!]?$/i.test(l))) {
      blocks.splice(i, 1);
      while (i > 3 && /\?[*_]*$/.test(blocks[i - 1]!.trim()) && words(blocks[i - 1]!) < 40 && /\b(?:like|feel|think|rate)\b/i.test(blocks[i - 1]!)) blocks.splice(--i, 1);
    }
  // The writer's own picture and a line on them, after the last word.
  const face = blocks.findIndex((b, i) => i > blocks.length - 8 && /^!\[[^\]]*\]\([^)]*\/(?:authors?|avatars?)\/[^)]*\)$/.test(b.trim()));
  if (face > 3 && words(blocks.slice(face).join(" ")) < 60) blocks.splice(face);
  // A heading the text ends on, its part left behind.
  while (blocks.length > 5 && /^#{1,6} [^\n]{1,80}$/.test(blocks.at(-1)!.trim())) blocks.pop();
  // A star or a dagger is raised already.
  blocks = blocks.map((b) => (code(b) ? b : b.replace(/<sup>(?:<(?:em|i)>)?([∗*†‡§¶✝✱]{1,4})(?:<\/(?:em|i)>)?<\/sup>/gu, (_, m: string) => m.replace(/[*∗✱]/g, "∗"))));
  // Lenny's Newsletter opens each free issue on what a subscriber would have had, over a rule.
  const open = host?.endsWith("lennysnewsletter.com") ? blocks.slice(0, 12).findIndex((b) => b === "---") : -1;
  if (open > 0 && blocks.slice(0, open).some((b) => b.includes("👋") && b.includes("Lenny"))) blocks.splice(0, open + 1, ...blocks.slice(0, 1).filter((b) => b.startsWith("#")));
  // "We'll spend $$$s on it" is money, and opened a formula that ran to the page's end.
  return outsideCode(blocks.join("\n\n"), (t) => t.replace(/(?<![\\$])\${3}(?!\$)/g, "\\$\\$\\$")) + "\n";
}

/** The box that holds the text, on sites whose pages are mostly menus: the extractor took the menu of every lesson for it. */
const TEXT: [host: RegExp, path: RegExp, box: string][] = [
  [/^(?:www\.)?w3schools\.com$/, /./, "#main"],
  [/^huggingface\.co$/, /^\/(?:learn|docs)\//, ".prose-doc"],
];

/** Parts of a page its site sets inside the article, by the names the site gives them: PostgreSQL's news and version bars and
 *  its correction form, Smashing Magazine's newsletter box, a Docsy manual's commit line. */
const FURNITURE = '#referringBooks, .egs-posts, [id^="credits-accordion"], .agent-docs-hint, .printinfo, .fdt-ftln-number, .fdt-line-number, .poem-actions, [data-byline-author-info], .ns-buttons, .sphx-glr-thumbnails, .w3-sidebar, .nextprev, #book-promo, .banner-content.prom, .sphx-glr-download-link-note, .sphx-glr-footer, .sphx-glr-signature, .sphx-glr-timing, .pillar-post-header-cta, .blog-topics-container, .pg-shout-box, #docComments, .c-garfield__nl, .td-page-meta__lastmod, .td-page-meta';
/** The same for one site, where the name is too plain to trust anywhere else: VisuAlgo's player and its terms, Perseus's map of the
 *  book and its side boxes, AI 2027's live chart, Vue's switch between two ways to write it. */
const THERE: [host: string, box: string][] = [
  ["visualgo.net", "#mode-menu, #media-controls, #status, #status-hide, #codetrace, #codetrace-hide, #status-for-embed, #left-bar, #right-bar, #progress-bar, .overlays, #mobile-playback-overlay, #actions, #action-hide, .electure-dropdown, #dropdown-temp-holder"],
  ["perseus.tufts.edu", "#navbar_wrapper, #left_col, #right_col, .text_container + .citation, #header_side"],
  ["ai-2027.com", '[class*="[grid-area:capability]"], [class*="[grid-area:header]"]'],
  ["longform.asmartbear.com", ".print-end-of-content, .sr-only, .newsletter-signup, .site-promos, p.centered:has(a[href*='skills.asmartbear'])"],
  ["deeplearning.ai", 'a[href*="/resources/#ebooks"]'],
  ["avalon.law.yale.edu", "img[alt='Logo']"],
  ["brendangregg.com", ".nav, .recent, .navmobile"],
  ["every.to", "[data-nosnippet]:has(#paywall-sell-block), .ea-block, .ea-block-footer"],
  ["commoncog.com", ".grid-cols-2:has(.post-nav)"],
  ["hubermanlab.com", '.w-dyn-empty, [slot="unavailable"]'],
  ["changelog.com", ".transcript-item-speaker-image"],
  ["quantum.country", ".curUser, .newUser"],
  ["fs.blog", ".wp-block-image:has(figcaption a[href*='/tgmm'])"],
];
/** A demo to play with: a slider and what it says beside it ("width:", "Hello", "to", "the", "world") are words of no sentence
 *  once nothing moves. It goes up to the largest box with no prose, heading, code, picture or table in it. */
function controls(document: Document, host: string) {
  const held = host.endsWith("joshwcomeau.com") ? 'input, button, [role="slider"]' : 'input[type="range"], [role="slider"]';
  const prose = (e: Element) => !!e.querySelector("h1, h2, h3, h4, pre, table, img, figure figcaption, video, math") || Array.from(e.querySelectorAll("p, li")).concat(e).some((p) => !p.querySelector("p, li, div") && (p.textContent ?? "").trim().split(/\s+/).length > 12);
  for (const e of Array.from(document.querySelectorAll(held))) {
    if (!e.isConnected || !e.closest("article, main") || e.closest("p, pre, h1, h2, h3, li")) continue;
    let box: Element = e;
    while (box.parentElement && !/^(?:ARTICLE|MAIN|BODY|SECTION)$/.test(box.parentElement.tagName) && !prose(box.parentElement)) box = box.parentElement;
    if (!prose(box)) box.remove();
  }
}
const EAST = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Cyrillic}\p{sc=Thai}\p{sc=Arabic}]/gu;
function hijacked(document: Document) {
  for (const article of document.querySelectorAll("article")) {
    const ps = Array.from(article.querySelectorAll("p")), other = (p: Element) => { const t = (p.textContent ?? "").replace(/\s/g, ""); return t.length > 30 && (t.match(EAST)?.length ?? 0) > t.length * 0.5; };
    const from = ps.findIndex(other);
    if (from < 8 || !ps.slice(from).some((p) => p.querySelector("a[href]")) || !ps.slice(from).every((p) => other(p) || !(p.textContent ?? "").trim())) continue;
    for (const p of ps.slice(from)) p.remove();
  }
}
/** Takes them out before the extractor reads the page, and puts a TypeScript manual's samples back as plain code: the
 *  language's name, the compiler's words (said twice) and a "Try" link were lines of the program. */
export function siteFurniture(document: Document, url: string): void {
  const at = URL.parse(url);
  // A space alone in italics or bold ("trained<em> </em>on") went with its marks, and the words beside it ran together.
  for (const e of document.querySelectorAll("em, i, strong, b")) if (!e.children.length && /^[\s\u00a0]+$/.test(e.textContent ?? "")) e.replaceWith(" ");
  // Spam a hacked site holds after its article's end, in letters the article never uses (The Gradient's posts sell costumes in Japanese).
  hijacked(document);
  marginNotes(document);
  // Commands the page's own formulas are written with draw nothing.
  for (const s of Array.from(document.querySelectorAll('script[type^="math/tex"]'))) if (/^\s*(?:\\(?:re)?newcommand\*?\{[^{}]+\}(?:\[[^\]]*\])*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}\s*)+$/.test(s.textContent ?? "")) s.remove();
  // This American Life sets each speaker as a heading over what they say: 271 of them in one episode.
  if (at?.hostname.endsWith("thisamericanlife.org")) for (const h of Array.from(document.querySelectorAll(".act-inner h4"))) {
    const who = document.createElement("p");
    who.textContent = `${h.textContent!.trim()}:`;
    h.replaceWith(who);
  }
  // Notes on a program beside its lines, two columns of a table (Go by Example): each note, then its code.
  for (const table of document.querySelectorAll("table")) {
    if (!table.querySelector("td.docs") || !table.querySelector("td.code pre") || table.querySelector("th")) continue;
    let code: Element | undefined;
    for (const row of Array.from(table.querySelectorAll("tr"))) {
      const docs = row.querySelector("td.docs"), pre = row.querySelector("td.code pre");
      if (docs?.textContent?.trim()) { table.before(...Array.from(docs.childNodes)); code = undefined; }
      if (!pre) continue;
      const more: string = (pre.textContent ?? "").replace(/^\n+|\s+$/g, "");
      if (code) code.textContent += `\n\n${more}`;
      else {
        const own = document.createElement("pre");
        code = document.createElement("code");
        code.textContent = more;
        own.append(code);
        table.before(own);
      }
    }
    table.remove();
  }
  // A first letter set larger than its word, in tags of its own ("M artin L uther K ing").
  for (const big of document.querySelectorAll("font[size]")) if (/^\p{Lu}$/u.test((big.textContent ?? "").trim()) && /^\p{Ll}/u.test(big.nextSibling?.textContent ?? "")) {
    const line = big.parentElement!;
    for (const f of Array.from(line.querySelectorAll("font"))) f.replaceWith(...Array.from(f.childNodes));
    line.normalize();
  }
  // An address Cloudflare hides from programs ("[email protected]"): the address, as the page shows it; one with none goes.
  for (const e of document.querySelectorAll('[data-cfemail], a[href*="/cdn-cgi/l/email-protection#"]')) {
    const held = e.getAttribute("data-cfemail") ?? e.getAttribute("href")!.split("#")[1] ?? "", bytes = (held.match(/../g) ?? []).map((h) => parseInt(h, 16));
    const mail = bytes.slice(1).map((c) => String.fromCharCode(c ^ bytes[0]!)).join("").replace(/\?.*$/, "");
    if (!/^[^@\s]+@[^@\s]+\.\w+$/.test(mail)) { if (e.tagName === "A" && !e.querySelector("[data-cfemail]")) e.replaceWith(...Array.from(e.childNodes)); continue; }
    if (/email.protected/.test(e.textContent ?? "")) e.textContent = mail;
    if (e.tagName === "A") e.setAttribute("href", `mailto:${mail}`);
  }
  // A shop's picture whose width its script fills in ("…certificate_{width}x.png"): the address as it stands opens nothing.
  for (const img of document.querySelectorAll('img')) for (const k of ["src", "data-src"]) if (/\{width\}|%7Bwidth%7D/.test(img.getAttribute(k) ?? "")) img.setAttribute(k, img.getAttribute(k)!.replace(/\{width\}|%7Bwidth%7D/g, "1080"));
  // Figma's menu of its other guides, in the middle of each.
  for (const h of document.querySelectorAll("section > h2")) if (/^\s*Explore more from\s*$/.test(h.textContent ?? "")) h.parentElement!.remove();
  // The Folger's plays: every space held, and a speaker's name like any word of the verse.
  for (const e of document.querySelectorAll(".fdt-speaker-container")) { const b = document.createElement("strong"); b.textContent = (e.textContent ?? "").trim(); e.replaceWith(b, " "); }
  if (document.querySelector(".fdt-alignment-spacing")) { const walk = document.createTreeWalker(document.body, 4); for (let n = walk.nextNode(); n; n = walk.nextNode()) n.nodeValue = n.nodeValue!.replaceAll("\u00a0", " "); }
  // A theme's notes: each a box of its own, its number in bold, and no list (Latent Space).
  const noted = Array.from(document.querySelectorAll(".footnote")).filter((n) => /^footnote-\d+$/.test(n.firstElementChild?.id ?? "") && /^\d+\.?$/.test((n.firstElementChild!.textContent ?? "").trim()));
  if (noted.length && noted.every((n) => document.querySelector(`a[href="#${n.firstElementChild!.id}"]`))) {
    const list = document.createElement("ol");
    noted[0]!.before(list);
    for (const n of noted) {
      const id = n.firstElementChild!.id.slice(9), item = document.createElement("li");
      n.firstElementChild!.remove();
      item.id = `fn:${id}`;
      item.append(...Array.from(n.childNodes));
      list.append(item);
      n.remove();
      for (const a of document.querySelectorAll(`a[href="#footnote-${id}"]`)) a.setAttribute("href", `#fn:${id}`), a.closest("sup")?.setAttribute("id", `fnref:${id}`);
    }
  }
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
  const here = at?.hostname.replace(/^(?:www|vuejs)\./, "") ?? "";
  for (const [host, box] of THERE) if (here === host) for (const e of document.querySelectorAll(box)) e.remove();
  if (/(?:^|\.)vuejs\.org$/.test(at?.hostname ?? "")) for (const e of document.querySelectorAll(".custom-block")) if (/^\s*API Preference/.test(e.textContent ?? "")) e.remove();
  // A link inside a link (a card with a button in it) came out with one bracket too many.
  for (const a of document.querySelectorAll("a[href] a[href]")) if (a.parentElement!.closest("a")!.getAttribute("href") === a.getAttribute("href")) a.replaceWith(...Array.from(a.childNodes));
  // A manual's code (Mintlify: LangChain, the Model Context Protocol), which its scroll boxes hid from the reader. Tabs that say
  // one thing in several languages or for several vendors give the first; any others (files, a request and its answer) give them all.
  const SAME = /^(?:python|(?:type|java)script|[tj]s|curl|node(?:\.?js)?|npm|npx|yarn|pnpm|bun|deno|uv|pip|poetry|conda|go|java|kotlin|ruby|php|rust|swift|c#|c\+\+|\.net|mac ?os(?:\/linux)?|linux|windows|google|gemini|openai|anthropic|claude|openrouter|fireworks|azure|aws|aws bedrock|bedrock|ollama|hugging ?face|baseten|mistral|groq|cohere|other)\b/i;
  const samples = (box: Element) => Array.from(box.querySelectorAll("pre")).map((pre) => {
    const plain = document.createElement("pre"), said = document.createElement("code");
    const language = pre.getAttribute("language") ?? pre.querySelector("code")?.getAttribute("language");
    if (language) said.className = `language-${language}`;
    said.textContent = pre.textContent;
    plain.append(said);
    return plain;
  });
  for (const group of document.querySelectorAll(".code-group")) {
    const all = group.querySelector('[data-component-part="code-group-tab-bar"]') ? samples(group) : [];
    const names = Array.from(group.querySelectorAll('[role="tab"]'), (t) => t.textContent!.trim());
    if (!all.length) continue;
    if (names.length !== all.length || names.every((n) => SAME.test(n))) group.replaceWith(all[0]!);
    else group.replaceWith(...all.flatMap((pre, i) => { const p = document.createElement("p"), b = document.createElement("strong"); b.textContent = names[i]!; p.append(b); return [p, pre]; }));
  }
  for (const root of document.querySelectorAll('.code-block:has([data-component-part="code-block-root"])')) root.replaceWith(...samples(root));
  if (document.querySelector('[data-component-part="code-block-root"], .code-group, [data-component-part="card-title"]')) for (const tabs of document.querySelectorAll('[role="tablist"]')) tabs.remove();
  // Cards that open by script (Mintlify's manuals): a heading each, with no link, they flooded the outline. A list.
  for (const title of document.querySelectorAll('[data-component-part="card-title"]')) {
    const card = title.closest(".card"), group = card?.parentElement;
    if (!card || !group || !card.isConnected) continue;
    const list = document.createElement("ul");
    group.before(list);
    for (const one of Array.from(group.children)) {
      const name = one.querySelector('[data-component-part="card-title"]'), text = one.querySelector('[data-component-part="card-content"]')?.textContent?.trim();
      if (!name) continue;
      if (Array.from(list.children).some((i) => i.textContent!.startsWith(name.textContent!.trim()))) { one.remove(); continue; }
      const item = document.createElement("li"), bold = document.createElement("strong");
      const to = one.getAttribute("href") ?? one.querySelector("a[href]")?.getAttribute("href");
      bold.textContent = name.textContent!.trim();
      if (to) { const a = document.createElement("a"); a.setAttribute("href", to); a.append(bold); item.append(a); } else item.append(bold);
      if (text) item.append(`: ${text}`);
      list.append(item);
      one.remove();
    }
    if (!group.children.length) group.remove();
  }
  // What a volunteer's edition says of itself, a page of it before the book (Standard Ebooks); the source's own page has it.
  if (at?.hostname === "standardebooks.org") for (const e of document.querySelectorAll("#imprint, #colophon, #uncopyright, #halftitlepage")) e.remove();
  // A photo's credit in the tags of a program.
  for (const pre of document.querySelectorAll("pre")) if (/^\s*(?:Photo|Image) credits?: [^\n]{3,60}\s*$/i.test(pre.textContent ?? "")) pre.remove();
  // Where a post is filed, its cards of other pages and its drawings, each in a frame that names what it shows (Habr, Qiita).
  if (at?.hostname === "habr.com") for (const e of document.querySelectorAll(".publication-hubs, .tm-article-presenter__meta, .tm-publication-hubs")) e.remove();
  if (at?.hostname === "qiita.com") for (const e of document.querySelectorAll("iframe[data-content]")) {
    const held = e.getAttribute("data-content")!, kind = e.getAttribute("src") ?? "", drawn = /embed-contents\/mermaid/.test(kind) && /"data":"((?:\\.|[^"\\])*)"/.exec(held)?.[1];
    const to = /embed-contents\/link-card/.test(kind) && /^https?%3A/i.test(held) ? decodeURIComponent(held) : undefined;
    const own = document.createElement(drawn ? "pre" : "p");
    if (drawn) { const code = document.createElement("code"); code.className = "language-mermaid"; code.textContent = JSON.parse(`"${drawn}"`) as string; own.append(code); }
    else if (to) { const a = document.createElement("a"); a.setAttribute("href", to); a.textContent = to; own.append(a); }
    if (drawn || to) e.replaceWith(own);
  }
  // "This page was translated from English by the community", over every translated page of MDN.
  if (at?.hostname === "developer.mozilla.org") for (const e of document.querySelectorAll(".translation-banner")) e.remove();
  // A gist's bar over each file: its name and a button to the raw one. The name stays where there are several.
  if (at?.hostname === "gist.github.com") {
    const bars = document.querySelectorAll(".file-header");
    for (const bar of bars) {
      const name = (bar.querySelector(".gist-blob-name")?.textContent ?? "").trim(), head = document.createElement("h2");
      head.textContent = name;
      if (bars.length > 1 && name && !/^gistfile\d+/.test(name)) bar.replaceWith(head);
      else bar.remove();
    }
  }
  // When a gist was last active, which its page shows where the day it was made would be.
  if (at?.hostname === "gist.github.com") for (const e of document.querySelectorAll("relative-time")) if (!/\bcreated\b/i.test(e.parentElement?.textContent ?? "")) e.remove();
  controls(document, at?.hostname ?? "");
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
  // A page with a site to itself: its own name, not its maker's ("Fogg Behavior Model - BJ Fogg").
  if (at?.pathname === "/") {
    const site = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim() ?? "";
    return site.length > 3 && (document.querySelector("title")?.textContent ?? "").trim() === `${site} - ${title}` ? site : undefined;
  }
  if (!at) return undefined;
  const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  // A chapter of "Software Engineering at Google" is named by its own heading: every page has the book's.
  if (at.hostname === "abseil.io" && at.pathname.includes("/swe-book/")) return flat(document.querySelector("h1")?.textContent) || undefined;
  // The New Yorker writes a second title for search ("The Coach in the Operating Room"); the story's own is over it.
  const hed = flat(document.querySelector('h1[data-testid="ContentHeaderHed"]')?.textContent);
  if (hed && hed.length < 160) return hed;
  // No title but an address: what its script or its first heading calls it, or the address's own words.
  if (/^(?:https?:\/\/|www\.)\S+$/.test(title)) {
    const script = Array.from(document.querySelectorAll("script:not([src])")).map((e) => /\b(?:blog|page|post|article)_?title\s*=\s*(["'])(.{3,120}?)\1/i.exec(e.textContent ?? "")?.[2]).find(Boolean);
    const slug = at.pathname.split("/").filter(Boolean).at(-1)!.replace(/\.\w+$/, "").replace(/[-_]+/g, " ").trim();
    return flat(script) || flat(document.querySelector("h1")?.textContent) || (/\p{L}{3}/u.test(slug) ? slug[0]!.toUpperCase() + slug.slice(1) : undefined);
  }
  const sites = Array.from(document.querySelectorAll("a[href]")).some((a) => {
    const to = URL.parse(a.getAttribute("href")!, url);
    return to?.host === at.host && to.pathname === "/" && flat(a.textContent) === title;
  });
  // A site's words in the tag for sharing ("Spanish Grammar Articles and Lessons"), over a page whose tab and heading agree.
  const tab = flat(document.querySelector("title")?.textContent), top = flat(Array.from(document.querySelectorAll("h1")).find((h) => flat(h.textContent).length > 3)?.textContent);
  const wordsIn = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const shared = flat(document.querySelector('meta[property="og:title"]')?.getAttribute("content"));
  if (top && shared.includes(title) && top.length < 120 && tab.startsWith(top) && !tab.includes(title) && [...wordsIn(title)].every((w) => !wordsIn(top).has(w))) return top;
  // "Chapter1", with its own heading under it: "1 PYTHON BASICS", "1.1 Getting Started".
  const numbered = /^#{1,3} (\d{1,2}(?:\.\d{1,2}){0,2}\.? +\p{L}.{2,90})$/mu.exec(md.slice(0, 2000))?.[1];
  if (numbered && / ?: ?\d+(?:\.\d+)+$/.test(title) && numbered.startsWith(title.split(/: ?/).at(-1)!)) return numbered;
  if (numbered && /^(?:chapter|section|lesson|unit|part) ?\d{1,3}$/i.test(title)) return /\p{Ll}/u.test(numbered) ? numbered : numbered.replace(/\p{Lu}+/gu, (w) => w[0]! + w.slice(1).toLowerCase());
  // "control_expressions - Documentation for Ruby 4.2", "Confessions - Christian Classics Ethereal Library".
  const from = /^(.{2,160}?) (?:[-–—|]) (?:Documentation for .{2,40}|Christian Classics Ethereal Library)$/.exec(title)?.[1];
  if (from) return from;
  // "Introduction", "Overview": whose, or a library holds five of them.
  if (/^(?:intro|introduction|overview|getting started|quick ?start|preface|basics|installation|tutorial)$/i.test(title)) {
    const site = flat(document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")) || (tab.startsWith(title) ? /^.{3,20}? ?[|–—·:-] ?(.{2,40})$/.exec(tab)?.[1] : undefined);
    if (site && /\p{L}/u.test(site) && !/[|]/.test(site) && letters(site) !== letters(title)) return `${title} · ${site}`;
  }
  // "Quickstart — Sentence Transformers documentation", "Keras documentation: Layers": the manual's name.
  const manual = /^(.{2,90}?) [—–-] .{2,60} documentation$/.exec(title)?.[1] ?? /^\S+ documentation: (.{2,120})$/.exec(title)?.[1];
  if (manual) return manual;
  // "Dario Amodei — Machines of Loving Grace": whose site it is, then the page.
  const mine = /^(.{5,40}?) (?:[—–|:-]) (\S.{2,120})$/.exec(title);
  if (mine && letters(mine[1]!) === letters(at.hostname.replace(/^www\./, "").split(".")[0]!)) return mine[2];
  // "The Avalon Project : The Federalist Papers No. 10", "The Internet Classics Archive | Poetics by Aristotle", a library's guides.
  const kept = /^The [\p{L} ]{3,40} (?:Archive|Project|Library) ?[:|] (\S.{2,120})$/u.exec(title)?.[1];
  if (kept) return at.host === "classics.mit.edu" ? kept.replace(/ by [^|]{3,40}$/, "") : kept;
  if (at.hostname.endsWith("americanrhetoric.com") && title.includes(": ")) return title.slice(title.indexOf(": ") + 2).replace(/ Speech$/, "");
  const guide = /^(?:Research|Library|Subject)? ?Guides: (.+): ([^:]{3,80})$/.exec(title);
  if (guide) return /^(?:home|overview|introduction|about|getting started)$/i.test(guide[2]!) ? guide[1] : guide[2];
  // "Stevey's Blog Rants: Execution in the Kingdom of Nouns": what the link home says, then the post.
  const colon = title.indexOf(": ");
  if (colon > 4 && Array.from(document.querySelectorAll("a[href]")).some((a) => flat(a.textContent) === title.slice(0, colon) && URL.parse(a.getAttribute("href")!, url)?.host === at.host && URL.parse(a.getAttribute("href")!, url)?.pathname === "/")) return title.slice(colon + 2);
  // The heading the address spells out, where the tab has only the blog's name.
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const last = at.pathname.split("/").filter(Boolean).at(-1)!.replace(/\.\w+$/, "").toLowerCase();
  if (/\b(?:blog|dictionary|encyclopa?edia|glossary)\b/i.test(title) && last.split("-").length > (/\bblog\b/i.test(title) ? 2 : 0) && !slug(title).includes(last)) {
    const named = Array.from(document.querySelectorAll("h1, h2, h3, h4")).map((h) => flat(h.textContent)).find((h) => slug(h) === last);
    if (named) return named[0]!.toUpperCase() + named.slice(1);
  }
  // "affect vs. effect on Vocabulary.com", "The Law of Shitty Clickthroughs at andrewchen", "Frank Chimero · The Web’s Grain".
  const label = letters(at.hostname.replace(/^www\./, "").split(".")[0]!);
  const placed = /^(.{4,120}) (?:on|at) ([\w.]{4,30})$/.exec(title);
  if (placed && letters(placed[2]!.replace(/\.\w{2,4}$/, "")) === label) return placed[1];
  const dotted = /^(.{4,40}?) · (\S.{2,120})$/.exec(letters(title) === label ? flat(document.querySelector("title")?.textContent) : title);
  if (dotted && letters(dotted[1]!) === label) return dotted[2];
  // "Dijkstra - finding shortest paths - Algorithms for Competitive Programming": the site's name, as its home page's link has it.
  const last2 = /^(.{4,160}) [-–—|] ([^-–—|]{6,60})$/.exec(title);
  if (last2 && Array.from(document.querySelectorAll("a[href]")).some((a) => { const to = URL.parse(a.getAttribute("href")!, url); return to?.host === at.host && /^\/(?:index\.html)?$/.test(to.pathname) && [flat(a.textContent), a.getAttribute("title"), a.getAttribute("aria-label")].includes(last2[2]!); })) return last2[1];
  // A health library's page named for a joke ("Controlled ZZZs"): its own heading, which its address ends in.
  if (at.hostname === "my.clevelandclinic.org") return flat(document.querySelector("h1")?.textContent) || undefined;
  // "Git - Rebasing": the book, then the chapter.
  if (at.host === "git-scm.com" && title.startsWith("Git - ")) return title.slice(6);
  if (!sites && !/^sre\.google$/.test(at.host)) return undefined;
  // The heading over the chapter's text, where the tab has the course's name on every page (CS231n).
  const post = flat(document.querySelector("article header h1, .post-header h1, .page-title")?.textContent);
  if (sites && post.length > 3 && post.length < 120 && post !== title) return post;
  if (sites && document.querySelector(".post-header h1") && !flat(document.querySelector(".post-header h1")!.textContent)) {
    const named = at.pathname.split("/").filter(Boolean).at(-1)!.replace(/\.\w+$/, "").replace(/[-_]+/g, " ");
    return named[0]!.toUpperCase() + named.slice(1);
  }
  const head = md.split(/\n{2,}/).slice(0, 3).find((b) => /^#{1,2} \S/.test(b));
  const own = head && !head.includes("\n") && head.length < 120 ? head.replace(/^#+ /, "") : undefined;
  // The address says which heading is the page's: "/convolutional-networks/".
  const named = at.pathname.split("/").filter(Boolean).at(-1)!.replace(/\.\w+$/, "").split(/[-_]/).filter((w) => w.length > 2);
  return own && (!sites || (named.length > 1 && named.every((w) => own.toLowerCase().includes(w.toLowerCase())))) ? own : undefined;
}
