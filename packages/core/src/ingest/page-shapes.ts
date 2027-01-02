/** Pages that set their text in tags meant for something else, put right before the extractor reads them. */
export function pageShapes(document: Document): void {
  const words = (s: string | null | undefined) => (s ?? "").split(/\s+/).filter(Boolean).length;
  const el = (tag: string, text = "") => { const e = document.createElement(tag); e.textContent = text; return e; };

  // An essay in a <pre> (antirez.com): the lines are paragraphs as long as they come, no code has them.
  for (const pre of document.querySelectorAll("pre")) {
    if (pre.querySelector("code, span, table")) continue;
    // A program inside it is between rows of ```, as in Markdown.
    const fences = [...(pre.textContent ?? "").matchAll(/^```([\w+#-]*)[^\n]*$/gm)].map((m) => m[1]!);
    const all = (pre.textContent ?? "").split(/^```[^\n]*$/m), text = all.filter((_, i) => i % 2 === 0).join("\n\n"), lines = text.split("\n").filter((l) => l.trim());
    if (words(text) < 150 || text.length / lines.length < 160 || lines.filter((l) => /[.?!:)”"]$/.test(l.trim())).length < lines.length * 0.35) continue;
    const box = el("div");
    for (const [part, code] of all.flatMap((t, i): [string, string?][] => (i % 2 ? [[t.replace(/^\n+|\s+$/g, ""), fences[i - 1] || "text"]] : t.split(/\n\s*\n/).map((p) => [p.trim()]))).filter(([p]) => p)) {
      if (code) { const block = el("pre"); const inner = el("code", part); if (code !== "text") inner.setAttribute("class", `language-${code}`); block.append(inner); box.append(block); continue; }
      const head = /^(#{1,4}) +([^\n]{2,120})$/.exec(part);
      if (head) { box.append(el(`h${Math.max(2, head[1]!.length)}`, head[2]!)); continue; }
      const p = el("p");
      part.split("\n").forEach((l, i) => { if (i) p.append(el("br")); p.append(document.createTextNode(l)); });
      box.append(p);
    }
    pre.replaceWith(box);
  }

  // A program in a <code> alone, its lines kept by the page's style sheet (iquilezles.org): it ran together on one line.
  for (const code of document.querySelectorAll("code")) {
    const text = code.textContent ?? "";
    if (code.closest("pre") || (text.match(/\n/g)?.length ?? 0) < 2 || !/[{};=]/.test(text)) continue;
    // On lines of its own: nothing beside it but line breaks.
    const beside = (n: ChildNode | null): boolean => !n || /^(?:BR|P|DIV|H[1-6]|UL|OL|PRE|TABLE|HR|FIGURE|B|STRONG)$/.test(n.nodeName) || (n.nodeType === 3 && !n.textContent!.trim() && beside(n.nextSibling));
    const before = code.previousSibling, far = before?.nodeType === 3 && !before.textContent!.trim() ? before.previousSibling : before;
    if (!beside(code.nextSibling) || (far && far.nodeName !== "BR")) continue;
    const pre = el("pre"), inner = el("code", text.replace(/^\n+|\s+$/g, ""));
    pre.append(inner);
    code.replaceWith(pre);
  }

  // A page laid out in one table, its text a row or two of it (chemguide.co.uk): every paragraph ran together in a cell.
  for (const table of document.querySelectorAll("table")) {
    if (!table.isConnected || table.querySelector("th, thead, caption") || table.closest("pre")) continue;
    const cells = Array.from(table.querySelectorAll("td")).filter((c) => c.closest("table") === table);
    const leads = (c: Element) => Array.from(c.querySelectorAll("a")).reduce((n, a) => n + words(a.textContent), 0) > words(c.textContent) * 0.6;
    const holds = (c: Element) => Array.from(c.querySelectorAll("p")).filter((p) => words(p.textContent) > 12).length;
    if (!cells.some((c) => holds(c) > 2 && words(c.textContent) > 150)) continue;
    if (cells.filter((c) => words(c.textContent)).length > 1 && cells.filter((c) => holds(c) || words(c.textContent) < 4).length < cells.length * 0.6) continue;
    const box = el("div");
    for (const c of cells) {
      if (!words(c.textContent) && !c.querySelector("img, iframe")) continue;
      // A column of links or covers beside the text.
      if (!holds(c) && (leads(c) || c.querySelectorAll("a img").length > 2)) continue;
      const part = el("div");
      part.append(...Array.from(c.childNodes));
      box.append(part);
    }
    table.replaceWith(box);
  }
  // Its headings are larger type: <font size="4"><b>.
  for (const font of document.querySelectorAll('font[size="4"], font[size="5"], font[size="+1"], font[size="+2"]')) {
    const text = (font.textContent ?? "").replace(/\s+/g, " ").trim(), bold = font.querySelector("b, strong") ?? font.closest("b, strong");
    if (!bold || text.length < 3 || text.length > 90 || font.querySelector("img, a, table") || font.closest("h1, h2, h3, h4, a, td, li") || /[.,;]$/.test(text)) continue;
    if ((font.parentElement?.closest("p")?.textContent ?? "").trim().length > text.length + 4) continue;
    font.replaceWith(el("h2", text));
  }

  // "CHAPTER I", "BOOK TWO" as plain lines of a long text (ccel.org): its outline.
  const DIVISION = /^(?:book|chapter|part|canto|act|scene|section) (?:[ivxlc]{1,7}|\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\.?$/i;
  const named = Array.from(document.querySelectorAll("p")).filter((p) => (p.textContent ?? "").length < 24 && DIVISION.test((p.textContent ?? "").trim()));
  if (named.length > 2 && document.querySelectorAll("article h2, main h2, h2, h3").length < named.length) {
    const kind = (p: Element) => p.textContent!.trim().split(" ")[0]!.toLowerCase(), over = kind(named[0]!);
    const two = named.some((p) => kind(p) !== over);
    for (const p of named) p.replaceWith(el(two && kind(p) !== over ? "h3" : "h2", p.textContent!.trim()));
  }

  // A word with a button that says it aloud, no space after it in the page ("**ser**and").
  for (const a of document.querySelectorAll("a[audiourl]")) {
    let after: Node | null = a;
    while (after && !after.nextSibling) after = after.parentNode;
    a.replaceWith(document.createTextNode(/^[\p{L}(]/u.test(after?.nextSibling?.textContent ?? "") ? " " : ""));
  }

  // The mark beside a heading that links to it: a line "#" under every heading (docs.flutter.dev).
  for (const a of document.querySelectorAll('a[href^="#"]')) if (/^\s*(?:#|¶|§|🔗)\s*$/u.test(a.textContent ?? "") && /^H[1-6]$/.test(a.previousElementSibling?.tagName ?? a.nextElementSibling?.tagName ?? "")) a.remove();
}
