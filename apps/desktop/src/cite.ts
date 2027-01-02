import { errorText, type Notify } from "./util";

/** Copy with the source attached (Readwise, Kindle): Markdown for text fields, HTML alongside so it
 *  pastes rich into Notes or Mail. Plain ⌘C on selected text never comes here. */
export type Cited = { text: string; html: string };
type Source = { title: string; url?: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const mdLink = ({ title, url }: Source) => {
  const t = title.replace(/([[\]])/g, "\\$1");
  return url ? `[${t}](${url.replace(/[()\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)})` : t;
};
const htmlLink = ({ title, url }: Source) => (url ? `<a href="${esc(url)}">${esc(title)}</a>` : esc(title));

/** "> quote — Title (link)", with his note under it when he wrote one. */
export function citeQuote(quote: string, src: Source, note?: string): Cited {
  const lines = quote.trim().split(/\n+/);
  const n = note?.trim();
  return {
    text: [...lines.map((l) => `> ${l}`), `> — ${mdLink(src)}`].join("\n") + (n ? `\n\n${n}` : ""),
    html: `<blockquote>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p>— ${htmlLink(src)}</p></blockquote>` + (n ? `<p>${esc(n)}</p>` : ""),
  };
}

/** His marks in a source, in reading order under its headings: each passage as a quote, then what he wrote on it. */
export type CitedMark = { heading?: string; /** None for a key point of his own. */ quote?: string; words: string[] };
export function citeMarks(src: Source, marks: CitedMark[]): Cited {
  const text = [`# ${mdLink(src)}`], html = [`<h1>${htmlLink(src)}</h1>`];
  let under: string | undefined;
  for (const m of marks) {
    if (m.heading && m.heading !== under) (text.push(`## ${m.heading}`), html.push(`<h2>${esc(m.heading)}</h2>`));
    under = m.heading;
    if (m.quote) {
      const lines = m.quote.trim().split(/\n+/);
      text.push(lines.map((l) => `> ${l}`).join("\n"));
      html.push(`<blockquote>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}</blockquote>`);
    }
    for (const w of m.words) (text.push(w), html.push(`<p>${esc(w)}</p>`));
  }
  return { text: text.join("\n\n"), html: html.join("") };
}

/** A question and what he has answered, piece by piece. */
export const citeAnswer = (question: string, pieces: string[]): Cited => ({
  text: [`**${question}**`, ...pieces].join("\n\n"),
  html: `<p><b>${esc(question)}</b></p>${pieces.map((p) => `<p>${esc(p)}</p>`).join("")}`,
});

/** An exercise for a note or a message: its question, its answer, and the key points an answer is marked against. */
export const citeExercise = (x: { question: string; answer: string; rubric?: string[] }): Cited => {
  const points = x.rubric ?? [], a = citeAnswer(x.question, [x.answer]);
  return points.length ? { text: `${a.text}\n\n${points.map((p) => `- ${p}`).join("\n")}`, html: `${a.html}<ul>${points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` } : a;
};
/** Several, one after another. */
export const citeExercises = (xs: Parameters<typeof citeExercise>[0][]): Cited => {
  const all = xs.map(citeExercise);
  return { text: all.map((c) => c.text).join("\n\n---\n\n"), html: all.map((c) => c.html).join("<hr>") };
};

/** His note as Markdown for another app: a link into Ore goes nowhere there, so it is its words. */
export const noteOut = (md: string) => md.replace(/\[((?:\\.|[^\]\\])*)\]\(ore:[^)]*\)/g, "$1").trim();

/** A source as its linked title; several as a list. */
export function citeSources(srcs: Source[]): Cited {
  if (srcs.length === 1) return { text: mdLink(srcs[0]!), html: htmlLink(srcs[0]!) };
  return { text: srcs.map((s) => `- ${mdLink(s)}`).join("\n"), html: `<ul>${srcs.map((s) => `<li>${htmlLink(s)}</li>`).join("")}</ul>` };
}

/** Their addresses alone, one a line, for a message or a browser (Safari's Copy Link). */
export const copyLinks = (srcs: Source[], notify: Notify) => {
  const urls = srcs.flatMap((s) => s.url ?? []);
  return navigator.clipboard.writeText(urls.join("\n")).then(() => notify(urls.length > 1 ? `Copied ${urls.length} links` : "Link copied"), (e) => notify(errorText(e), "error"));
};

/** A table for a note, a document or a sheet: Markdown as text, and its cells as a table where that is taken. A
 *  covered cell stays covered: what he is testing himself on isn't shown by its copy. */
export function tableOut(table: HTMLTableElement): Cited {
  const rows = Array.from(table.rows, (r) => Array.from(r.cells, (c) => (c.classList.contains("covered") ? "" : cellWords(c))));
  const wide = Math.max(0, ...rows.map((r) => r.length));
  const line = (r: string[]) => `| ${Array.from({ length: wide }, (_, i) => (r[i] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`;
  const [head = [], ...rest] = rows;
  const html = (r: string[], tag: string) => `<tr>${r.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`;
  return {
    text: [line(head), `|${" --- |".repeat(wide)}`, ...rest.map(line)].join("\n"),
    html: `<table><thead>${html(head, "th")}</thead><tbody>${rest.map((r) => html(r, "td")).join("")}</tbody></table>`,
  };
}
/** A cell's words, with an equation once, as its TeX. */
function cellWords(cell: Element): string {
  const c = cell.cloneNode(true) as Element;
  for (const k of c.querySelectorAll(".katex")) k.replaceWith(`$${k.querySelector("annotation")?.textContent ?? ""}$`);
  for (const b of c.querySelectorAll("button, [data-noindex]")) b.remove();
  return (c.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Puts both forms on the clipboard; plain text only where rich copy isn't offered. */
export async function copyCited(c: Cited): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    try {
      return await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": new Blob([c.text], { type: "text/plain" }), "text/html": new Blob([c.html], { type: "text/html" }) }),
      ]);
    } catch {
      // fall through to plain text
    }
  }
  await navigator.clipboard.writeText(c.text);
}
