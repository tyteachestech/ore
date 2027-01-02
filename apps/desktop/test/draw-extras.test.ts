import { describe, expect, test } from "bun:test";
import { alike, branch, deleteLine, fromMermaid, insertLine, mapIn, matrixSize, matrixTable, moveLine, reverse, sameSize, tableIn, tableMatrix } from "../src/draw/extras";
import { addMap, bounds, cellOf, DEFAULT_STYLE, describe as read, labelOf, parseMap, shape } from "../src/draw/model";

const grid = () => tableMatrix([], [0, 0], [["", "Cost", "Speed"], ["Bus", "low", "slow"], ["Taxi", "high", "fast"]], DEFAULT_STYLE);

describe("a matrix's rows and columns", () => {
  test("a pasted table becomes a matrix, and a matrix copies back as the same table", () => {
    const { els, mid } = grid();
    expect(matrixSize(els, mid)).toEqual({ row: 3, col: 3 });
    const md = matrixTable(els, mid);
    expect(md).toBe("|  | Cost | Speed |\n| --- | --- | --- |\n| Bus | low | slow |\n| Taxi | high | fast |");
    expect(tableIn(md)).toEqual([["", "Cost", "Speed"], ["Bus", "low", "slow"], ["Taxi", "high", "fast"]]);
    expect(tableIn("a\tb\nc\td\n")).toEqual([["a", "b"], ["c", "d"]]);
    expect(tableIn("just a\ttab")).toBeNull();
    expect(tableIn("two\nlines")).toBeNull();
  });
  test("insert, move and delete keep every other cell's words in place", () => {
    const { els, mid } = grid();
    const at = { x: Math.min(...els.map((e) => e.x)), y: Math.min(...els.map((e) => e.y)) };
    const more = insertLine(els, mid, "row", 2);
    expect(matrixTable(more, mid).split("\n").slice(2)).toEqual(["| Bus | low | slow |", "|  |  |  |", "| Taxi | high | fast |"]);
    expect(matrixTable(insertLine(els, mid, "col", 1), mid).split("\n")[0]).toBe("|  |  | Cost | Speed |");
    expect(matrixTable(moveLine(els, mid, "row", 2, -1), mid).split("\n").slice(2)).toEqual(["| Taxi | high | fast |", "| Bus | low | slow |"]);
    const less = deleteLine(more, mid, "col", 1);
    expect(matrixTable(less, mid).split("\n")[0]).toBe("|  | Speed |");
    expect(less.some((e) => e.type === "text" && e.originalText === "low")).toBe(false);
    expect({ x: Math.min(...less.map((e) => e.x)), y: Math.min(...less.map((e) => e.y)) }).toEqual(at);
    expect(new Set(more.filter(cellOf).map((e) => `${cellOf(e)!.row},${cellOf(e)!.col}`)).size).toBe(12);
  });
});

describe("arrows, branches and sizes", () => {
  const map = addMap([], "A -because-> B -> C\nA -> D\nX -> Y", DEFAULT_STYLE, [0, 0]).els;
  const id = (t: string) => map.find((e) => labelOf(map, e.id)?.originalText === t)!.id;
  test("reversed, an arrow leads the other way and keeps its label", () => {
    const arrow = map.find((e) => e.startBinding?.elementId === id("A") && e.endBinding?.elementId === id("B"))!;
    const out = reverse(map, new Set([arrow.id]));
    expect(read(out)).toContain("B → A (because)");
    expect(bounds(out.find((e) => e.id === arrow.id)!)).toEqual(bounds(arrow));
  });
  test("a branch is the node and all it leads to", () => {
    expect(new Set(branch(map, [id("B")]).filter((i) => map.find((e) => e.id === i)!.type !== "arrow"))).toEqual(new Set([id("B"), id("C")]));
    expect(branch(map, [id("A")])).toHaveLength(7);
  });
  test("same kind and color; same size about each middle", () => {
    const a = shape("ellipse", { x: 0, y: 0, w: 10, h: 10 }, DEFAULT_STYLE);
    const b = shape("ellipse", { x: 50, y: 0, w: 30, h: 20 }, DEFAULT_STYLE);
    const red = { ...shape("ellipse", { x: 0, y: 90, w: 10, h: 10 }, DEFAULT_STYLE), strokeColor: "#e03131" };
    expect(alike([a, b, red], a)).toEqual([a.id, b.id]);
    const [x] = sameSize([a, b, red], new Set([a.id, b.id]));
    expect([x!.x, x!.y, x!.width, x!.height]).toEqual([-10, -5, 30, 20]);
  });
});

describe("maps from other text", () => {
  test("Mermaid's flowchart", () => {
    const m = parseMap(fromMermaid("```mermaid\ngraph TD;\n  A[Spaced practice] -->|strengthens| B(Memory)\n  B -- enables --> C{Transfer?}\n  C -.-> D & E[\"Use <br>it\"]\n  style A fill:#fff\n```")!);
    expect(m.nodes).toEqual(["Spaced practice", "Memory", "Transfer?", "D", "Use it"]);
    expect(m.edges.map((e) => `${e.from}>${e.to}:${e.label}`)).toEqual(["Spaced practice>Memory:strengthens", "Memory>Transfer?:enables", "Transfer?>D:", "Transfer?>Use it:"]);
    expect([...m.kinds]).toEqual([["Memory", "ellipse"], ["Transfer?", "diamond"]]);
  });
  test("a map copied as text comes back as the same map", () => {
    const first = addMap([], "Sleep -helps-> Memory (long)\nMemory (long) -> Skill", DEFAULT_STYLE, [0, 0]).els;
    const text = read(first);
    expect(read(addMap([], mapIn(text)!, DEFAULT_STYLE, [0, 0]).els)).toBe(text);
  });
  test("plain text is not a map", () => {
    expect(mapIn("A sentence -- with a dash, and nothing else.")).toBeNull();
    expect(mapIn("- one\n- two")).toBeNull();
  });
});
