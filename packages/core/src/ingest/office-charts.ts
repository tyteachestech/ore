import type { Asset } from "../items.ts";
import { chartAsset } from "./charts.ts";
import { escapeMarkdown } from "./check.ts";
import { xmlText } from "./office.ts";

// A chart in an Office file is numbers and settings the app draws, with no picture kept, so it came in as nothing.
// It is drawn here from the values the file saved with it, as a page's own Vega charts are (charts.ts); a kind Ore
// doesn't draw (a radar, a map) leaves a line in its place (D96), never a silent hole.

type Row = { x: string | number; y: number; s: string; i: number };

/** The marks for the kinds of chart that read as what they are; `x` counts, not names, where `numbers`. */
const KINDS: Record<string, { mark: object; numbers?: true }> = {
  barChart: { mark: { type: "bar" } },
  bar3DChart: { mark: { type: "bar" } },
  lineChart: { mark: { type: "line", point: true } },
  line3DChart: { mark: { type: "line", point: true } },
  areaChart: { mark: { type: "area", opacity: 0.6 } },
  scatterChart: { mark: { type: "point", filled: true }, numbers: true },
  pieChart: { mark: { type: "arc" } },
  pie3DChart: { mark: { type: "arc" } },
  doughnutChart: { mark: { type: "arc", innerRadius: 60 } },
};

const between = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
/** A title's words: its runs, or the cell it takes them from. */
const words = (xml: string) => [...xml.matchAll(/<(?:t|v)\b[^>]*>([\s\S]*?)<\/(?:t|v)>/g)].map((m) => xmlText(m[1]!)).join("").replace(/\s+/g, " ").trim();
/** A series' saved values by their place, dates read from Excel's day count (`epoch`: 1970's first day in it). */
function points(xml: string, epoch: number): Map<number, string> {
  const code = between(xml, "formatCode");
  const bare = code.replace(/\[[^\]]*\]|"[^"]*"/g, "");
  const date = /[dy]|m{3}/i.test(bare) && !/general/i.test(code);
  // Names in levels (quarters under years), the inner first: an outer one stands for the places after it too.
  const levels = [...xml.matchAll(/<lvl>([\s\S]*?)<\/lvl>/g)].map((m) => points(m[1]!, epoch));
  if (levels.length > 1) {
    const [inner, ...outer] = levels as [Map<number, string>, ...Map<number, string>[]];
    const over = (level: Map<number, string>, i: number) => [...level].filter(([k]) => k <= i).sort((a, b) => b[0] - a[0])[0]?.[1];
    return new Map([...inner].map(([i, v]) => [i, [...outer.map((l) => over(l, i)).reverse(), v].filter(Boolean).join(" ")]));
  }
  return new Map([...xml.matchAll(/<pt\b[^>]*\bidx="(\d+)"[^>]*>\s*<v>([\s\S]*?)<\/v>/g)].map((m) => {
    const v = xmlText(m[2]!);
    return [Number(m[1]), date && v && !Number.isNaN(Number(v)) ? new Date((Number(v) - epoch) * 86400000).toISOString().slice(0, /d/i.test(bare) ? 10 : 7) : v];
  }));
}

/** A date as `points` writes it, by the day or the month. */
const DAY = /^\d{4}-\d{2}(?:-\d{2})?$/;

/** An Office chart part (`<c:chartSpace>`) as Markdown: its drawing, saved as `asset`,
 *  or a line that says a chart was here. `epoch` is its workbook's, unless the chart says it counts from 1904. */
export async function officeChart(part: string, epoch = 25569): Promise<{ markdown: string; asset?: Asset }> {
  const xml = part.replace(/<(\/?)[\w-]+:/g, "<$1");
  if (/<date1904\b(?![^>]*val="(?:0|false)")/.test(xml)) epoch = 24107;
  const plot = between(xml, "plotArea");
  const kinds = Object.keys(KINDS).filter((k) => plot.includes(`<${k}`));
  const all = [...plot.matchAll(/<([a-zA-Z0-9]+Chart)\b/g)].length;
  const names = new Set<string>();
  // A series whose numbers the file didn't save would be missing from the drawing without a word.
  let whole = all === kinds.length;
  /** The bottom axis's places, in the file's order: a series may have no value for the first. */
  const order = new Map<number, string>();
  const layers = kinds.map((k) => {
    const body = between(plot, k);
    const rows: Row[] = [];
    let drawn = 0;
    for (const [n, m] of [...body.matchAll(/<ser>([\s\S]*?)<\/ser>/g)].entries()) {
      const s = words(between(m[1]!, "tx")) || `Series ${n + 1}`;
      const xs = points(between(m[1]!, "cat") || between(m[1]!, "xVal"), epoch);
      const values = between(m[1]!, "val") || between(m[1]!, "yVal");
      if (!/<num(?:Cache|Lit)\b/.test(values)) whole = false;
      // Words where a scatter counts: Excel counts its points instead.
      const counted = KINDS[k]!.numbers && [...xs.values()].some((x) => !DAY.test(x) && Number.isNaN(Number(x)));
      // A name that comes back (Jan, a year later) is a place of its own: told apart by letters with no width.
      const seen = new Map<string, number>();
      const places = new Map([...xs].map(([i, x]) => {
        seen.set(x, (seen.get(x) ?? -1) + 1);
        return [i, KINDS[k]!.numbers ? x : x + "\u200b".repeat(seen.get(x)!)];
      }));
      for (const [i, x] of places) if (!order.has(i)) order.set(i, x);
      const before = rows.length;
      for (const [i, v] of points(values, epoch)) {
        const x = (counted ? undefined : places.get(i)) ?? String(i + 1);
        if (!order.has(i)) order.set(i, x);
        if (v === "" || Number.isNaN(Number(v))) continue;
        rows.push({ x: KINDS[k]!.numbers && !DAY.test(x) ? Number(x) : x, y: Number(v), s, i });
        names.add(s);
      }
      if (rows.length > before) drawn++;
    }
    // Rings inside rings: drawn as one, every share would be wrong.
    if (/pie|doughnut/i.test(k) && drawn > 1) whole = false;
    return { kind: k, rows, up: [...body.matchAll(/<axId\b[^>]*val="([^"]*)"/g)][1]?.[1], sideways: /<barDir\b[^>]*val="bar"/.test(body), stacked: /<grouping\b[^>]*val="stacked"/.test(body), share: /<grouping\b[^>]*val="percentStacked"/.test(body) };
  });
  const title = words(between(plot ? xml.slice(0, xml.indexOf("<plotArea")) : xml, "title")) || (names.size === 1 ? [...names][0]! : "");
  const alt = (title || "Chart").replace(/[[\]]/g, " ");
  const axis = (tag: string) => words(between(between(plot, tag), "title")) || null;
  const [xTitle, yTitle] = kinds.includes("scatterChart") ? [...plot.matchAll(/<valAx>([\s\S]*?)<\/valAx>/g)].map((m) => words(between(m[1]!, "title")) || null) : [axis("catAx") ?? axis("dateAx"), axis("valAx")];
  // Two kinds may each have their own scale (sales in thousands, a rate under 1).
  const scales = new Map([...plot.matchAll(/<valAx>([\s\S]*?)<\/valAx>/g)].map((m) => [m[1]!.match(/<axId\b[^>]*val="([^"]*)"/)?.[1], words(between(m[1]!, "title"))]));
  const apart = new Set(layers.map((l) => l.up)).size > 1 && layers.every((l) => scales.has(l.up));
  const color = names.size > 1 ? { color: { field: "s", type: "nominal", title: null, sort: null } } : {};
  const bottom = order.size ? [...order].sort(([a], [b]) => a - b).map(([, x]) => x) : null;
  const draw = ({ kind, rows, up, sideways, stacked, share }: (typeof layers)[number]) => {
    const { mark, numbers } = KINDS[kind]!;
    const data = { values: rows };
    if (/pie|doughnut/i.test(kind)) return { data, mark, encoding: { theta: { field: "y", type: "quantitative", stack: true }, color: { field: "x", type: "nominal", title: null, sort: null }, order: { field: "i", type: "quantitative" } } };
    const bar = kind.startsWith("bar");
    const x = { field: "x", type: !numbers ? "ordinal" : rows.some((r) => typeof r.x === "string") ? "temporal" : "quantitative", sort: numbers ? null : bottom, title: xTitle ?? null };
    const y = { field: "y", type: "quantitative", title: (apart ? scales.get(up) : yTitle) || null, ...(share ? { stack: "normalize", axis: { format: "%" } } : stacked ? {} : { stack: null }) };
    const beside = bar && !stacked && !share && names.size > 1 ? { [sideways ? "yOffset" : "xOffset"]: { field: "s", sort: null } } : {};
    return { data, mark, encoding: { ...(sideways ? { y: x, x: y } : { x, y }), ...beside, ...color } };
  };
  // Every kind and series in it can be drawn, or the picture would leave some of the chart out.
  const asset =
    whole && layers.some((l) => l.rows.length)
      ? await chartAsset({
          background: "white",
          width: 480,
          height: 300,
          ...(title ? { title } : {}),
          // Those on one axis share its scale.
          ...(apart ? { resolve: { scale: { y: "independent" } }, layer: [...scales.keys()].map((id) => ({ layer: layers.filter((l) => l.up === id).map(draw) })).filter((l) => l.layer.length) } : { layer: layers.map(draw) }),
        })
      : null;
  return asset ? { markdown: `![${alt}](assets/${asset.name})`, asset } : { markdown: `*A chart was here${title ? `: ${escapeMarkdown(title)}` : ""}. Open the original to see it.*` };
}
