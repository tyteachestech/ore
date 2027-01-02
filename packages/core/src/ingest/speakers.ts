// Notes set in a page's margin, and a conversation written out with each speaker's name on a line of its own.
import { paragraphs } from "./check.ts";

const WORD = "\\p{Lu}[\\p{L}’'.-]*";
const NAME = new RegExp(`^(?:(?:Dr|Prof|Mr|Mrs|Ms)\\. )?${WORD}(?: (?:de|van|von|der|la|${WORD})){0,4}$`, "u");

/** A note in the margin beside its line ("…for longer<span class=marginnote>The literature…") ran on in the middle of the
 *  sentence: each is a footnote, and the star that pointed at it is its mark. */
export function marginNotes(document: Document): void {
  const notes = Array.from(document.querySelectorAll("p span, li span")).filter((e) => /(?:^| )margin-?note(?: |$)/i.test(e.getAttribute("class") ?? "") && !e.querySelector("img, figure") && (e.textContent ?? "").trim().length > 3);
  if (notes.length < 2 || document.querySelector('.footnotes, #footnotes, [class*="footnote-ref"], sup a[href^="#fn"]')) return;
  const list = document.createElement("ol"), box = document.createElement("div");
  box.id = "footnotes";
  for (const [i, e] of notes.entries()) {
    const n = i + 1, mark = document.createElement("sup"), to = document.createElement("a"), note = document.createElement("li"), said = document.createElement("p");
    mark.id = `fnref:${n}`; to.setAttribute("href", `#fn:${n}`); to.textContent = String(n); mark.append(to);
    note.id = `fn:${n}`;
    const star = /^\s*(\*+|[†‡])\s*/.exec(e.textContent ?? "")?.[1], before = e.previousSibling, first = e.firstChild;
    if (star && before?.nodeType === 3 && before.textContent!.trimEnd().endsWith(star)) {
      before.textContent = before.textContent!.trimEnd().slice(0, -star.length);
      if (first?.nodeType === 3) first.textContent = first.textContent!.trimStart().slice(star.length).trimStart();
    }
    for (let was = e.previousElementSibling; was && /^(?:LABEL|INPUT)$/.test(was.tagName) && /margin-toggle/.test(was.className); was = e.previousElementSibling) was.remove();
    said.append(...Array.from(e.childNodes)); note.append(said); list.append(note);
    e.replaceWith(mark);
  }
  box.append(list);
  notes.length && (document.querySelector("article, main") ?? document.body).append(box);
}

/** Who is speaking, alone over what they say ("Andrew Huberman:", then a paragraph; or their name as a link to this turn): the
 *  name opens their words instead, and is not said again while they go on. */
export function speakers(md: string): string {
  const blocks = paragraphs(md);
  const who = blocks.map((b) => {
    const m = /^(?:\*\*)?(?:([^:[\]*\n]{2,40}):|\[([^\]\n]{2,40})\]\(#[^)\s]+\):?)(?:\*\*)?$/.exec(b.trim());
    const name = (m?.[1] ?? m?.[2])?.trim();
    return name && (NAME.test(name) || /^SPEAKER \d+$/i.test(name)) ? name : undefined;
  });
  const turns = new Map<string, number>();
  for (const [i, w] of who.entries()) if (w && !who[i + 1] && /^[\p{L}\p{N}"“‘'[\\*_(¿¡…]/u.test(blocks[i + 1] ?? "")) turns.set(w, (turns.get(w) ?? 0) + 1);
  // A word over each of many parts ("Example:") is no one: one speaker alone has both names.
  const known = [...turns].filter(([w, n]) => n > 2 && (turns.size > 1 || w.includes(" "))).map(([w]) => w);
  if (!known.length || [...turns.values()].reduce((a, b) => a + b, 0) < 8 || known.every((w) => !w.includes(" ") && known.length < 2)) return md;
  const out: string[] = [];
  let now = "";
  for (let i = 0; i < blocks.length; i++) {
    const w = who[i];
    if (!w || !turns.has(w)) { if (/^#/.test(blocks[i]!)) now = ""; out.push(blocks[i]!); continue; }
    if (w !== now && blocks[i + 1] !== undefined) { out.push(`**${w}:** ${blocks[++i]!}`); now = w; }
  }
  return out.join("\n\n");
}
