// What Project Gutenberg's own making of an e-book leaves in it, put right before its pages are read: a picture's caption
// inside its chapter's heading, a page of its own for each picture's larger copy, a title page's small lines as chapters,
// and verse typed with spaces, which read as a program's code.

const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Typed lines as the verse or prose they are: each line kept where it was set short, run together where it only wrapped. */
function typed(pre: Element): Element[] | undefined {
  const lines = (pre.textContent ?? "").replace(/\t/g, "    ").split("\n").map((l) => l.trimEnd());
  const said = lines.filter((l) => l.trim());
  // Columns, or a drawing: only letters of one width hold them.
  if (!said.length || pre.querySelector("img, a[href], sup") || said.filter((l) => /\S {3,}\S|[|+=_]{2,}|[{}<>]|(?:\. ){4}|-{4,}/.test(l)).length * 5 > said.length) return undefined;
  const document = pre.ownerDocument, edge = Math.min(...said.map((l) => l.search(/\S/)));
  const out: Element[] = [];
  let part: string[] = [];
  const flush = () => {
    if (!part.length) return;
    const p = document.createElement("p");
    // Prose: every line but the last runs to the edge.
    const prose = part.length > 1 && part.slice(0, -1).every((l) => l.trim().length > 50) && part.slice(1).every((l) => l.search(/\S/) === part[1]!.search(/\S/));
    if (prose) p.textContent = part.map((l) => l.trim()).join(" ");
    else part.forEach((l, i) => {
      if (i) p.append(document.createElement("br"));
      p.append("\u2003".repeat(Math.min(8, Math.floor((l.search(/\S/) - edge) / 2))) + l.trim());
    });
    out.push(p);
    part = [];
  };
  for (const l of lines) l.trim() ? part.push(l) : flush();
  flush();
  return out;
}

/** "by H. G. Wells", "Translated by Helen Zimmern": a line of the title page, not a chapter. */
export const titleLine = (words: string, creators: string[]): boolean =>
  words.length < 90 && (/^(?:newly )?(?:translated|edited|illustrated|rendered)\b.{0,30}\bby\b/i.test(words) ||
    (/^by:? /i.test(words) && creators.some((c) => c.length > 2 && words.toLowerCase().includes(c.split(" ").at(-1)!.toLowerCase()))));

export function gutenbergPages(docs: Map<string, Document>, creators: string[]): void {
  for (const [path, page] of docs) {
    // A picture's larger copy, on a page with nothing but a way back: the picture is in its chapter already.
    if (page.querySelector("img.x-ebookmaker-wrapper") && flat(page.body?.textContent).replace(/^back$/i, "") === "") {
      docs.delete(path);
      continue;
    }
    for (const h of Array.from(page.querySelectorAll("h1, h2, h3, h4"))) {
      const words = flat(h.textContent), caption = h.querySelector(".caption");
      if (caption && flat(caption.textContent) && flat(caption.textContent) !== words) {
        const p = page.createElement("p");
        p.append(...Array.from(h.querySelectorAll("img")), page.createElement("br"), flat(caption.textContent));
        if (!p.querySelector("img")) p.querySelector("br")?.remove();
        caption.remove();
        h.after(p);
      }
      if (titleLine(words, creators)) {
        const p = page.createElement("p");
        p.append(...Array.from(h.childNodes));
        p.id = h.id;
        h.replaceWith(p);
      }
    }
    // "New original cover art included with this eBook is granted to the public domain."
    for (const e of Array.from(page.querySelectorAll("li, p"))) {
      if (!/^(?:the )?(?:new original cover art|cover image was created by the transcriber)\b.{0,90}\bpublic domain\.?$/i.test(flat(e.textContent))) continue;
      const box = e.closest(".transnote, .tn") ?? e.closest("ul") ?? e;
      const name = /^transcriber[’']?s[’']? notes?:?$/i, only = flat(box.textContent).replace(flat(e.textContent), "").trim().replace(name, "") === "";
      if (only && name.test(flat(box.previousElementSibling?.textContent)) && !box.nextElementSibling) box.previousElementSibling!.remove();
      (only ? box : e).remove();
    }
    for (const pre of Array.from(page.querySelectorAll("pre"))) {
      const own = typed(pre);
      if (!own?.length) continue;
      if (pre.id) own[0]!.id = pre.id;
      pre.replaceWith(...own);
    }
  }
}

/** A person's rank before their name, as Gutenberg's list of authors sorts it ("Emperor of Rome Marcus Aurelius", "graf Leo Tolstoy"). */
export const plainName = (name: string) => name.replace(/^(?:Saint|graf|Graf|Freiherr|Baron|Emperor of \p{Lu}\p{L}+|King of \p{Lu}\p{L}+|Bishop of \p{Lu}\p{L}+) (?=\p{Lu}\p{L}+ (?:\p{Ll}+ )?\p{Lu})/u, "");
