import { cleanDate } from "./check.ts";

/** What a PDF's first page prints about it, where the file itself doesn't say: its title, who wrote it and when.
 *  Every rule needs the page to say so plainly: a wrong author or day is worse than none. */

const NAME = /^(?!.*(?:\p{Lu}{4}|\.\p{Ll}))\p{Lu}[\p{L}.'’-]*(?: (?:\p{Lu}[\p{L}.'’-]*|v[ao]n|de[rnl]?|d[aiu]|l[ae]|el|al|bin)){1,4}(?<=\p{L}{2}\.?)$/u;
/** Where somebody works, or what stands right under a name. */
const PLACE = /\b(?:University|Universit[àéä]t?|Institute?|Institut|Laborator(?:y|ies)|Labs?|Department|School|College|Associates|Academy|Centre|Center|Hospital|Foundation|Research|Inc\.?|Ltd\.?|Corporation|MIT|CMU|UCLA|Google|Microsoft|IBM|DeepMind|OpenAI|Anthropic|Meta AI|ETH)\b|^\S+@\S+\.\w+$/;
/** A heading or a place set as a name is ("New York", "Working Paper"). */
const NOT_NAMED = /\b(?:New|San|Los|Las|North|South|East|West|United|Saint|St|Working|Paper|Report|Press|Series|Volume|Chapter|Section|Part|Introduction|Abstract|Summary|Contents|Overview|Research|Review|Journal|Lecture|Notes|Guide|Edition|University|Institute|Department|School|College|Inc|Ltd|Street|Avenue|The|And|For|With|How|Why|What|Of|In|On|To|Machine|Deep|Learning|Theory|Science|Data|Computer|System|Systems|Analysis)\b/;
const named = (s: string) => NAME.test(s) && !NOT_NAMED.test(s);
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** A name's raised marks, and the spaces a mark leaves. */
const bare = (s: string) => s.replace(/\uE010[^\uE011]*\uE011/g, "").replace(/[\uE000-\uE005]/g, "").replace(/(?<=\p{L}\.?) ?[\d*†‡§¶∗⋆¹²³⁴-⁹,]+$/u, "").replace(/\s+/g, " ").trim();
/** A line as printed, its raised marks with it. */
const flat = (s: string) => s.replace(/[\uE000-\uE005\uE010\uE011]/g, "").replace(/\s+/g, " ").trim();
/** "KEN THOMPSON" as a name is written. */
const unshout = (s: string) => (/\p{Ll}/u.test(s) ? s : s.replace(/\p{L}+/gu, (w) => (w.length === 1 ? w : w[0]! + w.slice(1).toLowerCase())));

/** Who wrote it, from the lines under the title. */
export function authorsUnder(lines: string[], title: string, large: (line: number) => boolean = () => false): string[] {
  const t = squash(title), part = (l: string) => squash(l).length > 3 && t.includes(squash(l));
  let at = lines.findIndex((l) => part(l) && t.startsWith(squash(l)));
  if (at < 0 || !t) return [];
  while (at < lines.length && part(lines[at]!)) at++;
  const rest = lines.slice(at, at + 24), one = bare(rest[0] ?? "");
  // A list of three names or more, over as many lines as it takes, needs no marks: no list of places has it.
  let text = "", list: string[] = [];
  for (const [i, l] of rest.slice(0, 12).entries()) {
    const line = l.replace(/\uE010[^\uE011]*\uE011/g, "").replace(/[\uE000-\uE005]/g, "").trim();
    // A line that ends on a whole name, over one that opens on another ("…, Deborah A. Wallach", "Mike Burrows, …").
    const whole = text.includes(",") && named(bare(text.split(/,|;/).at(-1)!)) && named(bare(line.split(/,|;/)[0]!));
    text = `${text}${whole ? "," : ""} ${line}`.trim();
    const names = text.split(/\s*(?:,\s*and|,|;|&|\band)\s+/).map(bare).filter(Boolean);
    if (names.length > 2 && names.every(named)) list = names;
    else if (i > 3 || !names.slice(0, -1).every(named)) break;
  }
  if (list.length) return list;
  // Names parted only by the numbers of where they work ("Alec Radford * 1 Jong Wook Kim * 1 Chris Hallacy 1").
  for (let n = 1, line = ""; n <= 4 && n <= rest.length; n++) {
    line = `${line} ${flat(rest[n - 1]!)}`.trim();
    const marked = line.split(/\s*(?:[*†‡∗⋆¹²³⁴-⁹]|\d)(?:[\s,]*(?:[*†‡∗⋆¹²³⁴-⁹]|\d))*\s*/).filter(Boolean);
    if (marked.length > 2 && marked.every(named)) list = marked;
  }
  if (list.length) return list;
  // One name to a line, under a book's title and its subtitle ("Gareth James", "Daniela Witten", …).
  for (const from of [0, 1, 2, 3]) {
    const end = rest.findIndex((l, i) => i >= from && !named(bare(l)));
    const stack = rest.slice(from, end < 0 ? rest.length : end).map(bare);
    if (stack.length > 2 && stack.length < 9) return stack;
  }
  // Names side by side on a cover, the last under them ("Gareth James Daniela Witten Trevor Hastie", "Robert Tibshirani").
  for (const [i, l] of rest.slice(0, 3).entries()) {
    const words = bare(l).split(" "), last = bare(rest[i + 1] ?? ""), pairs = words.flatMap((w, j) => (j % 2 ? [] : [`${w} ${words[j + 1]}`]));
    if (words.length > 5 && words.length % 2 === 0 && pairs.every(named) && named(last) && last.split(" ").length === 2) return [...pairs, last];
  }
  // A name spaced out letter by letter on a cover ("R y a n S i n g e r").
  const spaced = rest.slice(0, 4).map(flat).find((l) => /^(?:\p{L} ){7,}\p{L}$/u.test(l))?.replace(/ /g, "").replace(/(?<=\p{Ll})(?=\p{Lu})/gu, " ");
  if (spaced && named(spaced)) return [spaced];
  // Each name beside or over an address of its own: "Nitish Srivastava nitish@cs.toronto.edu".
  const beside = rest.flatMap((l, i) => {
    const m = /^(.{5,40}?)\s+\S*@\S*(?:\.\w+)?$/.exec(bare(l));
    return m && named(bare(m[1]!)) ? [bare(m[1]!)] : named(bare(l)) && (/^(?:.{2,40} )?\S+@\S+\.\w+$/.test(bare(rest[i + 1] ?? "")) || (PLACE.test(rest[i + 1] ?? "") && /^\S+@\S+\.\w+$/.test(bare(rest[i + 2] ?? "")))) ? [bare(l)] : [];
  });
  if (beside.length > 1) return [...new Set(beside)];
  // Two names on the line under a subtitle ("Henry L. Roediger, III, and Jeffrey D. Karpicke").
  for (const l of rest.slice(0, 3)) {
    const two = flat(l).replace(/, (?=(?:Jr|Sr|I{2,3}|IV)\b)/g, " ").split(/,? and |,? & /).map((n) => n.replace(/ (?:Jr\.?|Sr\.?|I{2,3}|IV)$/, ""));
    // A third, over a place of their own, before the abstract.
    const third = rest.slice(1).flatMap((x, i) => (named(bare(x)) && PLACE.test(rest[i + 2] ?? "") ? [bare(x)] : []));
    if (two.length === 2 && two.every((n) => named(bare(n)))) return [...flat(l).replace(/, (?=(?:Jr|Sr|I{2,3}|IV)\b)/g, " ").split(/,? and |,? & /).map(bare), ...third.slice(0, 3)];
  }
  // A name set large alone under a book's title.
  if (named(one) && large(at) && !large(at + 1)) return [one];
  // A lecturer's name alone, under "CS229 Lecture notes".
  if (named(one) && /\b(?:lecture|notes|course|class|lessons?)\b/i.test(title)) return [one];
  // One name over where they work ("Leslie Lamport", "Massachusetts Computer Associates, Inc."), or a maker over "Abstract".
  const next = bare(rest[1] ?? "");
  if (named(one) && ((PLACE.test(next) && next.length < 120) || /^abstract\b/i.test(next))) return [one];
  if (/^\p{Lu}[\p{L} ]{2,30}$/u.test(one) && one.split(" ").length < 4 && /^abstract\.?$/i.test(next) && !/^(?:draft|preprint|working paper|technical report)/i.test(one)) return [one];
  // "Philip Wadler, University of Glasgow".
  const where = /^([^,]{5,40}), (.+)$/.exec(one);
  if (where && named(bare(where[1]!)) && /^(?:The )?(?:University|Institute|MIT\b)/.test(where[2]!) && !/ and |;/.test(where[2]!)) return [bare(where[1]!)];
  // A name in capitals, under a line or two that sums it up ("KEN THOMPSON").
  const shout = rest.slice(0, 6).map(bare).find((l) => /^[\p{Lu}.'’ -]{8,30}$/u.test(l) && l.split(" ").length < 4 && named(unshout(l)));
  if (shout && rest.slice(0, 6).filter((l) => /^[\p{Lu}.'’ -]{8,}$/u.test(bare(l))).length < 3 && /^(?:introduction|abstract)\b/i.test(bare(rest[rest.findIndex((l) => bare(l) === shout) + 1] ?? ""))) return [unshout(shout)];
  return [];
}

/** "Copyright © 2017. Tom M. Mitchell. All rights reserved." */
export function owner(page: string): string | undefined {
  const who = /(?:Copyright(?: ?c?©)?|©) ?\d{4}(?:[–-]\d{4})?[.,]? (?:by )?(\p{Lu}[\p{L}.'’-]*(?: \p{Lu}[\p{L}.'’-]*){1,3})[.,]? All rights reserved/u.exec(page)?.[1]?.replace(/\.$/, "");
  if (who && named(who) && !PLACE.test(who)) return who;
  // "Copyright © 2008–2010 John Lafferty, Han Liu, and Larry Wasserman Do Not Distribute".
  const all = /Copyright \S{0,3} ?\d{4}(?:[–-]\d{4})? ([^.\d]{5,120}?) Do Not Distribute/i.exec(page)?.[1]?.split(/, and |, | and /);
  if (all?.every(named)) return all.join(", ");
  // "Speech and Language Processing. Daniel Jurafsky & James H. Martin. Copyright © 2026."
  const both = /[.,] ([^.,]*(?: \p{Lu}\.)?[^.,]*)\.? (?:Copyright )?© ?\d{4}/u.exec(page)?.[1]?.split(/ & | and /);
  return both && both.length > 1 && both.every(named) ? both.join(", ") : undefined;
}

/** A book's writer, from its copyright page ("Copyright © 2015 Allen Downey.") where one of its first pages has the name on a line of its own. */
export function bookOwner(pages: string[][]): string | undefined {
  const who = /(?:Copyright(?: ?©)?|©) ?\d{4}(?:[–-]\d{4})? (?:by )?(\p{Lu}[\p{L}.'’-]*(?: \p{Lu}[\p{L}.'’-]*){1,2}?)\.(?: |$)/u.exec(pages.flat().map(flat).join(" "))?.[1];
  return who && named(who) && !PLACE.test(who) && pages.some((p) => p.some((l) => bare(l) === who)) ? who : undefined;
}

/** A title field the page knows nothing of: what the press's program called the file ("atc proceedings", "rfeet.qrk"). */
export function strayTitle(field: string | undefined, printed: string | undefined, page: string): boolean {
  const words = (s: string) => s.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const said = new Set(words(page));
  return !!field && !!printed && words(printed).length > 2 && (/^\S+\.(?:qrk|qxd|qxp|indd|fm|tex|dvi|ps)$/i.test(field) || (/^[^\p{Lu}]{4,40}$/u.test(field) && !words(field).some((w) => said.has(w))));
}

/** A title that holds more than the title: who gave the talk ("Richard Hamming “You and Your Research”"), the writer's name under it
 *  ("… Learning Algorithms David J.C. MacKay"), the cover sheet Science puts on a download, or the small capitals the ACM's magazine
 *  prints, which come out as small letters with a stray capital. */
export function unmixed(title: string | undefined, lines: string[]): { title: string; author?: string } | undefined {
  if (!title) return undefined;
  const talk = /^(\p{Lu}[^“"]{4,40}) [“"]([^”"]{4,})[”"]$/u.exec(title);
  if (talk && named(talk[1]!)) return { title: talk[2]!, author: talk[1]! };
  const sheet = /^(.{10,}?) ?, et al\. ?(\p{Lu}[^,]{4,40}?) ?,/u.exec(title);
  if (sheet && named(sheet[2]!)) return { title: sheet[1]!, author: `${sheet[2]} et al.` };
  const under = lines.map(bare).find((l) => named(l) && title.endsWith(` ${l}`));
  const rest = under && title.slice(0, -under.length - 1);
  if (rest && rest.split(" ").length > 3 && !/(?:\b(?:of|by|with|for|on|and|to|the|in|from|an?|about|sir|president|saint)|[:,–—-])$/i.test(rest)) return { title: rest, author: under };
  const page = lines.map(flat).join(" ");
  if (/^\p{Ll}/u.test(title) && /communications of the acm/i.test(page)) {
    const by = /\bby (\p{L}{2,} (?:\p{L}\.? )?\p{L}{3,})\b/u.exec(page)?.[1]?.replace(/(?<=^|[ -])\p{Ll}/gu, (c) => c.toUpperCase());
    return { title: title[0]!.toUpperCase() + title.slice(1).replace(/(?<=\s)\p{Lu}(?=\p{Ll})/gu, (c) => c.toLowerCase()), author: by };
  }
  return undefined;
}

/** NBER's cover sheet: every working paper's title, names and month, all in one size. */
export function nber(lines: string[]): { title: string; authors: string[]; date?: string } | undefined {
  const at = lines.findIndex((l) => /^NBER WORKING PAPERS? SERIES$/.test(bare(l)));
  const end = lines.findIndex((l) => /^Working Paper \d{3,6}\b/i.test(flat(l)));
  if (at < 0 || end < at) return undefined;
  const between = lines.slice(at + 1, end).map(bare).filter(Boolean), first = between.findIndex(named);
  if (first < 1 || !between.slice(first).every(named)) return undefined;
  const date = lines.slice(end).map(flat).find((l) => /^(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/.test(l));
  return { title: between.slice(0, first).join(" "), authors: between.slice(first), date: cleanDate(date?.match(/^\w+ \d{4}/)?.[0]) };
}

const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const DAY = `(?:${MONTH} \\d{1,2}(?:st|nd|rd|th)?,? (?:19|20)\\d\\d|\\d{1,2}(?:st|nd|rd|th)? ${MONTH},? (?:19|20)\\d\\d)`;
const dated = (d: string | undefined) => cleanDate(d?.replace(/(?<=\d)(?:st|nd|rd|th)\b/, "").replace(/\bSept\b/, "Sep").replace(/^(\d+ \p{L}+),/u, "$1"));

/** When it came out: the day the page gives it, else a month or the year of its copyright line. */
export function printedDate(lines: string[]): string | undefined {
  const page = lines.map(flat), text = page.join(" ").replace(/[*_]+/g, "").replace(/\s+/g, " ");
  // A court's decision, an arXiv stamp, a journal's own line.
  const day = new RegExp(`\\b(?:Decided|DECIDED) (${DAY})`).exec(text)?.[1] ?? new RegExp(`\\barXiv:\\S+ \\[[^\\]]+\\] (\\d{1,2} ${MONTH} \\d{4})`).exec(text)?.[1];
  if (day) return dated(day);
  const jmlr = /^Journal of Machine Learning Research \d+ \((\d{4})\).*Published (\d{1,2})\/(\d\d)\b/.exec(page.slice(0, 3).join(" "));
  if (jmlr) return `${jmlr[1]}-${jmlr[2]!.padStart(2, "0")}`;
  // A line that is only a day or a month, near the top ("August 23, 2026", "April 2023").
  const alone = page.slice(0, 25).find((l) => new RegExp(`^(?:(?:Draft|Version|Revised|Date|Dated|Updated|Last updated|This version|This draft)(?: of)?:? )?(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,? |\\d{1,2} ?[-–] ?(?=\\d))?(?:${DAY}|${MONTH} (?:19|20)\\d\\d)$`, "i").test(l));
  if (alone) return dated(alone.replace(/^(?:Draft|Version|Revised|Dated?|Updated|Last updated|This version|This draft)(?: of)?:? /i, "").replace(/^(?:\p{L}+day,? |\d{1,2} ?[-–] ?)/u, ""));
  // "31st Conference on Neural Information Processing Systems (NIPS 2017), Long Beach, CA, USA."
  const met = /\b(?:Conference|Symposium|Workshop) on [^.()]{5,90}\(\p{L}[\p{L} -]{1,20} ?[’']?((?:19|20)\d\d)\)/u.exec(text)?.[1];
  if (met) return met;
  // One year, and no other, after every © on the page.
  const years = new Set([...text.matchAll(/(?:©|\bCopyright(?: ?c?©| ?\(c\))?) ?((?:19|20)\d\d)(?![–-]|\d)/gi)].map((m) => m[1]!));
  return years.size === 1 ? [...years][0] : undefined;
}

/** A Supreme Court opinion's file: "20-1199 Students for Fair Admissions, Inc. v. Harvard (06/29/2023)". */
export function opinion(said: string | undefined): { title: string; date: string } | undefined {
  const m = /^\d{1,2}[-–]\d{1,5},? (.+ v\. .+?) \((\d\d)\/(\d\d)\/((?:19|20)\d\d)\)$/.exec(said ?? "");
  return m ? { title: m[1]!, date: `${m[4]}-${m[2]}-${m[3]}` } : undefined;
}

/** The parts of a court's opinion are its outline: the syllabus, whose opinion it is ("JUSTICE KAGAN, … dissenting."), and "I", "A". */
export function opinionParts(pages: string[]): string[] {
  let syllabus = false;
  return pages.map((p) => p.split("\n\n").flatMap((b) => {
    const t = b.replace(/\*\*/g, "").trim();
    if (t === "Syllabus") return syllabus ? [] : ((syllabus = true), ["## Syllabus"]);
    if (t.length < 260 && /^(?:CHIEF )?JUSTICE \p{Lu}+\b[^.]*\b(?:delivered the opinion of the Court|announced the judgment of the Court|concurring|dissenting)\b[^.]*\.$/u.test(t)) return [`## ${t}`];
    return [/^[IVX]{1,4}$/.test(t) ? `### ${t}` : /^[A-D]$/.test(t) ? `#### ${t}` : b];
  }).join("\n\n"));
}

/** What is no title at all: what a printer or a server called the file. */
export const FILE_NAMED = /^(?:printmgr file|[a-z]{1,4}\d{3,8}|[A-Z]{2,5}\d{5,8}|[Ss]lide \d+|[Tt]itle|[Dd]ocument\d*|[Ll]ayout \d+|[Pp]rint|pdf|[a-z]{1,3}|(?:Abstract|ABSTRACT)|(?:Cover|Title|cover|title) page)$/;

/** A title field that holds the whole reference: "Principles of Instruction, by Barak Rosenshine; American Educator Vol. 36". */
export function reference(said: string | undefined): { title: string; author: string } | undefined {
  const m = /^(.{4,}?)(,|(?<=[?!.”"]))? [Bb]y (\p{Lu}[^,;()]+?)(?:[,;(].*)?$/u.exec(said ?? "");
  // With no comma before "by", what follows the name must still be the magazine's.
  return m && (m[2] ? true : named(m[3]!) && /[,;(]/.test(said!.slice(m[1]!.length))) && m[3]!.split(" ").length <= 5 ? { title: m[1]!.replace(/[,;]$/, ""), author: m[3]!.trim() } : undefined;
}

/** Lines that are only the points and bars of a chart drawn in letters (R's plots: "•", "|| | ||"): a textbook's page held hundreds.
 *  A bullet alone in the margin of its text stays. */
export function unplotted<T extends { text: string }>(lines: T[]): T[] {
  const mark = (l: T | undefined) => !!l && /^[\s•●○◦·∙|+×✕*◆■▲]+$/.test(flat(l.text)) && flat(l.text).length > 0;
  return lines.filter((l, i) => {
    if (!mark(l)) return true;
    if (/[^\s][\s]*[^\s]/.test(flat(l.text)) || flat(l.text) === "|") return false;
    let from = i, to = i;
    while (mark(lines[from - 1])) from--;
    while (mark(lines[to + 1])) to++;
    return to - from < 3;
  });
}

/** A title without the mark of its footnote, or the space of a hyphen at a line's end ("The UNIX Time- Sharing System"). */
export const tidied = (t: string | undefined): string | undefined => t?.replace(/(?<=\p{L}{2})[ ]?[∗*†‡]+$/u, "").replace(/(?<=\p{Ll}{2})- (?=\p{Lu}\p{Ll})/gu, "-");
