// What a diagram's picked nodes, arrows and matrix cells can do past drawing them, and the text a drawing takes in.
import { addMatrix, cellOf, isLabel, isShape, labelOf, layoutMatrix, reroute, setLabel, syncAll, uid, type El, type Els, type Pt, type Style } from "./model";

// ---------- Matrix rows and columns ----------

type What = "row" | "col";
const cells = (els: Els, mid: string) => els.filter((e) => cellOf(e)?.matrix === mid);
export const matrixSize = (els: Els, mid: string) => {
  const all = cells(els, mid).map((e) => cellOf(e)!);
  return { row: Math.max(-1, ...all.map((c) => c.row)) + 1, col: Math.max(-1, ...all.map((c) => c.col)) + 1 };
};

/** Renumbers a matrix's rows or columns; a cell whose line maps to null goes, with its label and arrows on it. */
function relabel(els: Els, mid: string, what: What, to: (i: number) => number | null): El[] {
  const gone = new Set(cells(els, mid).filter((e) => to(cellOf(e)![what]) === null).map((e) => e.id));
  return els
    .filter((e) => !gone.has(e.id) && !(e.containerId && gone.has(e.containerId)))
    .map((e) => {
      const c = cellOf(e);
      return c?.matrix === mid ? { ...e, customData: { ...e.customData, oreCell: { ...c, [what]: to(c[what])! } } } : e;
    });
}

/** The matrix where it was: its corner can be the cell that moved, and the layout starts from the corner. */
function settle(before: Els, els: El[], mid: string): El[] {
  const all = cells(before, mid);
  const [x, y] = [Math.min(...all.map((e) => e.x)), Math.min(...all.map((e) => e.y))];
  const out = layoutMatrix(els.map((e) => (cellOf(e)?.matrix === mid ? { ...e, x, y } : e)), mid);
  return reroute(out, new Set(cells(out, mid).map((e) => e.id)));
}

/** An empty row or column at `at`; the ones from there on move along. */
export function insertLine(els: Els, mid: string, what: What, at: number): El[] {
  const size = matrixSize(els, mid);
  const moved = relabel(els, mid, what, (i) => (i >= at ? i + 1 : i));
  const other: What = what === "row" ? "col" : "row";
  const beside = at > 1 ? at - 1 : at + 1;
  const all = cells(moved, mid);
  const add: El[] = [];
  for (let i = 0; i < size[other]; i++) {
    const like = all.find((e) => cellOf(e)![what] === beside && cellOf(e)![other] === i) ?? all.find((e) => cellOf(e)![other] === i) ?? all[0]!;
    const c = { matrix: mid, [what]: at, [other]: i };
    add.push({ ...like, id: uid(), boundElements: null, link: null, ...(what === "row" ? { height: 56 } : { width: 180 }), customData: { oreCell: c } });
  }
  const last = moved.findLastIndex((e) => cellOf(e)?.matrix === mid);
  return settle(els, [...moved.slice(0, last + 1), ...add, ...moved.slice(last + 1)], mid);
}

export const deleteLine = (els: Els, mid: string, what: What, at: number): El[] => {
  const out = relabel(els, mid, what, (i) => (i === at ? null : i > at ? i - 1 : i));
  const ids = new Set(out.map((e) => e.id));
  // An arrow that led to a deleted cell goes with it, as it does when a node is deleted.
  return settle(els, out.filter((e) => !(e.type === "arrow" && [e.startBinding, e.endBinding].some((b) => b && !ids.has(b.elementId)))), mid);
};

/** Row or column `from` one place on; its neighbor takes its place. */
export const moveLine = (els: Els, mid: string, what: What, from: number, by: 1 | -1): El[] =>
  settle(els, relabel(els, mid, what, (i) => (i === from ? from + by : i === from + by ? from : i)), mid);

const cellText = (els: Els, e: El | undefined) => (e ? (labelOf(els, e.id)?.originalText ?? "") : "");

/** A matrix as a Markdown table, which a note, Notion and a chat all take. */
export function matrixTable(els: Els, mid: string): string {
  const { row, col } = matrixSize(els, mid);
  const at = new Map(cells(els, mid).map((e) => [`${cellOf(e)!.row},${cellOf(e)!.col}`, e]));
  const line = (r: number) => `| ${Array.from({ length: col }, (_, c) => cellText(els, at.get(`${r},${c}`)).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|")).join(" | ")} |`;
  return [line(0), `|${" --- |".repeat(col)}`, ...Array.from({ length: row - 1 }, (_, i) => line(i + 1))].join("\n");
}

/** A table copied from a spreadsheet (tabs) or written in Markdown, or null. */
export function tableIn(txt: string): string[][] | null {
  const lines = txt.replace(/\r/g, "").replace(/^\n+|\n+$/g, "").split("\n");
  let rows: string[][];
  if (lines.length > 1 && lines.every((l) => l.includes("\t"))) rows = lines.map((l) => l.split("\t").map((c) => c.trim()));
  else if (lines.length > 2 && lines.every((l) => /^\s*\|.*\|\s*$/.test(l)) && /^[\s|:-]+$/.test(lines[1]!))
    rows = lines.filter((_, i) => i !== 1).map((l) => l.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|")));
  else return null;
  const width = Math.max(...rows.map((r) => r.length));
  if (width < 2 || width > 12 || rows.length > 40) return null;
  return rows.map((r) => [...r, ...Array<string>(width - r.length).fill("")]);
}

/** A matrix holding `rows`, laid out at `at`. */
export function tableMatrix(els: Els, at: Pt, rows: string[][], style: Style): { els: El[]; mid: string } {
  const made = addMatrix([], at, rows.length, rows[0]!.length, style).els;
  const mid = cellOf(made[0]!)!.matrix;
  let out = made;
  for (const e of made) {
    const c = cellOf(e)!;
    out = setLabel(out, e.id, rows[c.row]![c.col]!, { ...style, fontSize: Math.min(style.fontSize, 16) });
  }
  return { els: layoutMatrix([...els, ...out], mid), mid };
}

// ---------- Arrows and branches ----------

/** Each picked arrow the other way round: what it came from is now what it leads to. */
export const reverse = (els: Els, ids: Set<string>): El[] =>
  els.map((e) => {
    if (e.type !== "arrow" || !ids.has(e.id)) return e;
    const end = e.points![e.points!.length - 1]!;
    return {
      ...e,
      x: e.x + end[0],
      y: e.y + end[1],
      points: [...e.points!].reverse().map(([x, y]): Pt => [x - end[0], y - end[1]]),
      startBinding: e.endBinding ?? null,
      endBinding: e.startBinding ?? null,
    };
  });

/** A node and everything its arrows lead to, with those arrows: the part of a map he moves or copies as one. */
export function branch(els: Els, from: Iterable<string>): string[] {
  const out = new Set(from);
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of els) {
      if (e.type !== "arrow" || out.has(e.id) || !e.startBinding || !e.endBinding || !out.has(e.startBinding.elementId)) continue;
      out.add(e.id);
      out.add(e.endBinding.elementId);
      grew = true;
    }
  }
  return [...out];
}

/** Everything of the same kind and color as what is picked (a whole category, when a color means one). */
export const alike = (els: Els, picked: El): string[] =>
  els.filter((e) => !isLabel(e) && !e.locked && e.type === picked.type && e.strokeColor === picked.strokeColor && e.backgroundColor === picked.backgroundColor).map((e) => e.id);

/** The picked shapes all as big as the biggest of them, each about its own middle. */
export function sameSize(els: Els, ids: Set<string>): El[] {
  const picked = els.filter((e) => ids.has(e.id) && sizable(e));
  const [w, h] = [Math.max(...picked.map((e) => e.width)), Math.max(...picked.map((e) => e.height))];
  const set = new Set(picked.map((e) => e.id));
  return reroute(syncAll(els.map((e) => (set.has(e.id) ? { ...e, x: e.x - (w - e.width) / 2, y: e.y - (h - e.height) / 2, width: w, height: h } : e))), set);
}
export const sizable = (e: El) => isShape(e) && e.type !== "image" && !cellOf(e);

// ---------- Maps from other tools' text ----------

const SHAPE = /^([\w.-]+?)\s*(\(\[.+\]\)|\[\[.+\]\]|\[\(.+\)\]|\(\(.+\)\)|\[.+\]|\(.+\)|\{.+\}|>.+\])$/s;
const clean = (s: string) => s.replace(/^["']|["']$/g, "").replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim();

/** Mermaid's flowchart (what an AI or a README draws a map in) as Ore's own map lines; null when it is not one. */
export function fromMermaid(src: string): string | null {
  const body = src.trim().replace(/^```\w*\n?|\n?```$/g, "");
  if (!/^\s*(graph|flowchart)\b/m.test(body) && !/^\s*[\w.-]+\s*(\[|\(|\{)?.*\s(-->|==>|-\.->)/m.test(body)) return null;
  const names = new Map<string, string>();
  const node = (raw: string) => {
    const m = raw.trim().match(SHAPE);
    const id = m ? m[1]! : raw.trim().replace(/:::\w+$/, "");
    if (m) {
      const inner = clean(m[2]!.replace(/^(\(\[|\[\[|\[\(|\(\(|\[|\(|\{|>)|(\]\)|\]\]|\)\]|\)\)|\]|\)|\})$/g, ""));
      names.set(id, m[2]![0] === "{" ? `{${inner}}` : /^\(/.test(m[2]!) ? `(${inner})` : inner);
    }
    return id;
  };
  const edges: [string, string, string][] = [];
  const alone: string[] = [];
  for (const line of body.split(/\n|;\s*(?=\S|$)/)) {
    const l = line.trim();
    if (!l || /^(graph|flowchart|subgraph|end|direction|style|classDef|class|click|linkStyle|%%)\b|^%%/.test(l)) continue;
    // "A -- says --> B" and "A -->|says| B" both carry the label in the arrow.
    const parts = l.split(/\s*(?:--\s+(.+?)\s+-->|==\s+(.+?)\s+==>|-\.\s+(.+?)\s+\.->|(?:<?-{2,}>?|={2,}>|-\.+->|-{2,}[ox]))(?:\s*\|([^|]*)\|)?\s*/);
    let from = parts[0]!.split(/\s+&\s+/).map(node);
    if (parts.length === 1) alone.push(...from);
    for (let i = 5; i < parts.length; i += 5) {
      const label = clean(parts.slice(i - 4, i).find(Boolean) ?? "");
      const to = (parts[i] ?? "").split(/\s+&\s+/).filter((x) => x.trim()).map(node);
      for (const a of from) for (const b of to) edges.push([a, b, label]);
      from = to;
    }
  }
  if (!edges.length) return null;
  const name = (id: string) => names.get(id) ?? id;
  const joined = new Set(edges.flatMap(([a, b]) => [a, b]));
  return [...edges.map(([a, b, l]) => `${name(a)} -${l ? `${l}-` : ""}> ${name(b)}`), ...alone.filter((id) => !joined.has(id)).map(name)].join("\n");
}

/** Text that is a map, in the form "Type a map" reads, or null: Ore's own lines, Mermaid, and lines with a drawn
 *  arrow (which is also what Copy as text gives, so a copied map comes back as a map). */
export function mapIn(txt: string): string | null {
  const mermaid = fromMermaid(txt);
  if (mermaid) return mermaid;
  const lines = txt.split("\n").filter((l) => l.trim());
  if (lines.some((l) => /→|⟶|⇒/.test(l)) && lines.every((l) => l.length < 200)) {
    const own = new Set(lines.map((l) => l.trim()));
    return lines
      .map((l) => {
        const m = l.match(/^(.+?)\s*→\s*(.+?) \(([^()]+)\)$/);
        // "B (why)" is a name when it is also a line of its own, as in a copied map.
        if (m && !/→/.test(m[2]!) && own.has(m[2]!.trim())) return `${m[1]} -${m[3]}-> ${m[2]}`;
        return l.replace(/\s*(→|⟶|⇒)\s*/g, " -> ");
      })
      .join("\n");
  }
  return /\s-(?:[^>]+?-)?>\s|->/.test(txt) ? txt : null;
}
