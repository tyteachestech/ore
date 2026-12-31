// What hangs beside the note: each part's own evidence, level with the line it belongs to. The source a line came
// from, the question still open about it, the try that uses it. Laid over the page, never in the note's Markdown.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SKILL_COLORS, type Question, type Try } from "../ore";
import { planOf, usesOf, whenSaid } from "../Forge";
import { questionText } from "../Questions";
import { noteLines, partHeads, type NotePart } from "../../../../packages/core/src/note-parts";
import { SourceLine, useSources } from "./sources";
import { QuestionMark, TryMark } from "./Marks";

/** A link, its address with parentheses in it, plain or escaped: "[Set](https://en.wikipedia.org/wiki/Set_(mathematics))". */
const LINK = /(?<!\\)\[((?:[^\]\\]|\\.)*)\]\((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*\)/g;
/** A heading's words as drawn: strip Markdown and the editor's paired marks (editor/colors.ts). */
const color = `\\s+data-color="(?:${SKILL_COLORS.join("|")})"`;
const highlight = new RegExp(`<mark(?:${color})?\\s*>(.*?)</mark>`, "g");
const colored = new RegExp(`<span${color}\\s*>(.*?)</span>`, "g");
export const plain = (t: string) => t
  .replace(LINK, "$1")
  .replace(/\\(?=[!-/:-@[-`{-~])/g, "")
  .replace(/<u\s*>(.*?)<\/u>/g, "$1").replace(highlight, "$1").replace(colored, "$1")
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim();

/** What a heading is matched by, the same from the file and from the page: an equation is its LaTeX, which the page draws
 *  as KaTeX's own text. Twice, as an escaped `\[x\](y)` in the file is drawn as the `[x](y)` that `plain` reads as a link. */
const same = (t: string) => plain(plain(t)).replace(/[$\s]/g, "");
const drawn = (h: HTMLElement) => {
  if (!h.querySelector("[data-math]")) return h.textContent ?? "";
  const copy = h.cloneNode(true) as HTMLElement;
  for (const m of copy.querySelectorAll<HTMLElement>("[data-math]")) m.textContent = `$${m.dataset.math}$`;
  return copy.textContent ?? "";
};

/** Each part's own heading in the drawn note, in order; a part folded away has none. */
export function headingsOf(box: HTMLElement, parts: NotePart[]): (HTMLElement | undefined)[] {
  const out: (HTMLElement | undefined)[] = parts.map(() => undefined);
  const want = parts.map((p) => `${p.depth} ${same(p.heading)}`);
  let k = 0;
  for (const h of box.querySelectorAll<HTMLElement>(".note-editor :is(h1, h2, h3)")) {
    if (h.closest("blockquote")) continue;
    const i = want.indexOf(`${h.tagName[1]} ${same(drawn(h))}`, k);
    if (i < 0) continue;
    if (!h.closest(".toggle.closed")) out[i] = h;
    k = i + 1;
  }
  return out;
}

const cited = (a: HTMLElement) => /^ore:item\/([^#?]+)/.exec(a.dataset.oreHref ?? "")?.[1];

/** Each part's own lines, up to the next heading, as `noteParts` counts them: a `# comment` in a code block starts none. */
const linesOf = (text: string): string[][] => {
  const prose = noteLines(text), heads = partHeads(prose);
  return heads.map((h, k) => prose.slice(h.i + 1, heads[k + 1]?.i));
};
/** The sources each part cites, its heading's too: what a question or a try is filed beside. */
export const citesOf = (text: string, parts: NotePart[]): string[][] =>
  linesOf(text).map((lines, i) => [...`${parts[i]?.heading}\n${lines.join("\n")}`.matchAll(/ore:item\/([A-Z0-9]+)/g)].map((m) => m[1]!));
/** The words of one part as he wrote them, a paragraph or a point at a time: its drawings, tables and parts under it off. */
export const wordsOf = (text: string, at: number): { text: string; point: boolean }[] =>
  (linesOf(text)[at] ?? []).flatMap((line) => {
    if (!line.trim() || /^\s*(!\[|\||#{1,6} )/.test(line)) return [];
    const point = /^\s*(?:[-*+]|\d+[.)])\s+/.test(line);
    return [{ text: plain(line.replace(/^\s*(?:[-*+>]|\d+[.)])\s+/, "")), point }];
  });

/** The part a question or try belongs to: the first that cites a source it came from or was answered from. */
export const partFor = (cites: string[][], items: (string | undefined)[]): number => {
  for (const id of items) {
    const i = id ? cites.findIndex((c) => c.includes(id)) : -1;
    if (i >= 0) return i;
  }
  return -1;
};

type Hang = { key: string; part: number; cite?: string; body: ReactNode };

export function Margin({ host, parts, text, tries, questions, onSource, onTry, onQuestion }: {
  host: { current: HTMLElement | null };
  parts: NotePart[];
  text: string;
  tries: Try[];
  questions: Question[];
  onSource: (id: string) => void;
  onTry: (id: string) => void;
  onQuestion: (id: string) => void;
}) {
  const cites = useMemo(() => citesOf(text, parts), [text, parts]);
  const sources = useSources(useMemo(() => cites.flat(), [cites]));
  const hangs = useMemo(() => {
    const out: Hang[] = [];
    parts.forEach((_, i) => {
      const seen = new Set<string>();
      for (const id of cites[i] ?? []) {
        const item = sources.get(id);
        if (seen.has(id) || !item) continue;
        seen.add(id);
        out.push({ key: `s${i}${id}`, part: i, cite: id, body: <SourceLine item={item} title={item.title} onOpen={() => onSource(id)} /> });
      }
      for (const t of tries) {
        // An idea with no plan yet has nothing to say beside a part; its place is the list of tries.
        if (partFor(cites, [t.item]) !== i || (t.status !== "done" && !t.active && !t.when)) continue;
        const last = t.status === "done" ? undefined : t.uses?.findLast((u) => u.reflection)?.reflection;
        out.push({
          key: `t${t.id}`, part: i,
          body: (
            <button className="desk-hang" data-kind="try" onClick={() => onTry(t.id)}>
              <TryMark t={t} size={22} />
              <span>
                <span className="t">{planOf(t)}</span>
                <span className="s">{t.status === "done" ? "Part of how I work" : t.active ? last ? `Last time: ${last}` : "Trying now" : usesOf(t) ? `Used · ${t.when}` : whenSaid(t.when)}</span>
              </span>
            </button>
          ),
        });
      }
      for (const q of questions) {
        if (q.status === "done" || partFor(cites, [q.item, ...q.answers.map((a) => a.item)]) !== i) continue;
        out.push({
          key: `q${q.id}`, part: i,
          body: (
            <button className="desk-hang" data-kind="question" onClick={() => onQuestion(q.id)}>
              <QuestionMark q={q} size={22} />
              <span><span className="t">{questionText(q)}</span></span>
            </button>
          ),
        });
      }
    });
    return out;
  }, [parts, cites, sources, tries, questions, onSource, onTry, onQuestion]);

  const layer = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<Record<string, number>>({});
  const place = useRef(() => {});
  place.current = () => {
    const box = host.current, lay = layer.current;
    if (!box || !lay || !lay.offsetWidth) return;
    const o = box.getBoundingClientRect().top;
    const heads = headingsOf(box, parts);
    const rows = heads.map((h) => h?.getBoundingClientRect().top);
    // A drawing beside its text starts level with the part's heading.
    for (const d of box.querySelectorAll<HTMLElement>(".note-diagram")) {
      const p = d.parentElement!;
      const y = p.getBoundingClientRect().top;
      const i = rows.reduce<number>((at, r, j) => (r !== undefined && r <= y + 1 ? j : at), -1);
      const want = d.hasAttribute("data-beside") && i >= 0 ? `${Math.round(rows[i]! - y)}px` : "";
      if (d.style.marginTop !== want) d.style.marginTop = want;
    }
    const lx = lay.getBoundingClientRect().left;
    const walls = [...box.querySelectorAll<HTMLElement>(".note-diagram, .note-image, table")].map((e) => e.getBoundingClientRect()).filter((r) => r.right > lx + 4).map((r) => ({ top: r.top - o - 14, bottom: r.bottom - o + 14 })).sort((a, b) => a.top - b.top);
    const next: Record<string, number> = {};
    let low = 0;
    for (const h of hangs) {
      const el = lay.querySelector<HTMLElement>(`[data-hang="${CSS.escape(h.key)}"]`);
      const head = heads[h.part];
      if (!el || !head) continue;
      const end = rows.slice(h.part + 1).find((r) => r !== undefined) ?? Infinity;
      const link = h.cite ? [...box.querySelectorAll<HTMLElement>("a.ore-link")].find((a) => cited(a) === h.cite && a.getBoundingClientRect().top >= rows[h.part]! && a.getBoundingClientRect().top < end) : undefined;
      const line = head.getBoundingClientRect();
      let y = Math.max(low, (link ? link.getClientRects()[0]?.top ?? line.top : line.top) - o - 2);
      // Never over a drawing that takes the page's width: under it instead.
      for (const w of walls) if (y < w.bottom && y + el.offsetHeight > w.top) y = w.bottom;
      next[h.key] = Math.round(y);
      low = y + el.offsetHeight + 10;
    }
    setTops((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  };
  useLayoutEffect(() => void place.current());
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let raf = 0;
    const soon = () => (cancelAnimationFrame(raf), (raf = requestAnimationFrame(() => place.current())));
    const ro = new ResizeObserver(soon);
    ro.observe(box);
    const mo = new MutationObserver((ms) => ms.some((m) => !layer.current?.contains(m.target)) && soon());
    mo.observe(box, { subtree: true, childList: true, characterData: true });
    soon();
    return () => (cancelAnimationFrame(raf), ro.disconnect(), mo.disconnect());
  }, [host]);
  return (
    <div className="desk-margin" ref={layer} role="complementary" aria-label="Beside the note">
      {hangs.map((h) => (
        <div key={h.key} data-hang={h.key} style={{ top: tops[h.key] ?? 0, visibility: tops[h.key] === undefined ? "hidden" : undefined }} onMouseDown={(e) => e.stopPropagation()}>{h.body}</div>
      ))}
    </div>
  );
}
