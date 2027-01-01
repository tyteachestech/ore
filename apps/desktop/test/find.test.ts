import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import katex from "katex";

const w = new Window();
for (const k of ["document", "NodeFilter", "HTMLElement", "Node"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { findAll, findRanges, fold, keptMatch, search } = await import("../src/Find");

describe("find in source", () => {
  test("folding keeps every offset", () => {
    expect(fold("Don’t Stop")).toBe("don't stop");
    expect(fold("İx").length).toBe(2);
    expect(fold("A\tB\u00a0C\n“D”")).toBe('a b c "d"');
  });

  test("matches ignore case and do not overlap", () => {
    expect(findAll("Aaa aa", "aa")).toEqual([0, 4]);
    expect(findAll("Spacing", "  ")).toEqual([]);
    expect(findAll("it’s fine", "it's")).toEqual([0]);
  });

  test("an accent typed as its own mark and one typed with its letter find each other (Codex sweep 4)", () => {
    const hay = "άλφα and α\u0301λφα, cà phê and ca\u0300 phê";
    expect(findRanges(hay, "άλφα")).toEqual([[0, 4], [9, 14]]);
    expect(findRanges(hay, "α\u0301λφα")).toEqual([[0, 4], [9, 14]]);
    expect(findRanges(hay, "cà phê").length).toBe(2);
    const p = document.createElement("div");
    p.innerHTML = "<p>α\u0301λφα</p>";
    document.body.append(p as unknown as Node);
    expect(search([p as unknown as HTMLElement], "άλφα").map((r) => r.toString())).toEqual(["α\u0301λφα"]);
  });

  test("Find matches without accents and highlights the original letters (F903)", () => {
    const p = document.createElement("p");
    p.textContent = "corazón, corazo\u0301n, corazon, cafe\u0301";
    document.body.append(p as unknown as Node);
    const matches = (query: string) => search([p as unknown as HTMLElement], query).map((r) => r.toString());
    expect(matches("corazon")).toEqual(["corazón", "corazo\u0301n", "corazon"]);
    expect(matches("corazón")).toEqual(["corazón", "corazo\u0301n", "corazon"]);
    expect(matches("cafe")).toEqual(["cafe\u0301"]);
  });

  test("Find lights B₁₂ for a typed B12", () => {
    expect(findRanges("Vitamin B₁₂, 10 m²", "b12")).toEqual([[8, 11]]);
    expect(findRanges("Vitamin B₁₂, 10 m²", "m2")).toEqual([[16, 18]]);
  });

  test("extra spaces, tabs and line breaks between words, in the text or in Find, still match", () => {
    expect(findRanges("the 東京  إلى\t  京都 line", "東京 إلى 京都")).toEqual([[4, 16]]);
    expect(findRanges("東京 إلى 京都", "東京   إلى\t京都")).toEqual([[0, 9]]);
    expect(findRanges("cafe\u0301  au   lait", "café au lait")).toEqual([[0, 16]]);
    // Two paragraphs are still two, and a dot he types is a dot.
    expect(findAll("one \u0000 two", "one two")).toEqual([]);
    expect(findAll("axb a.b", "a.b")).toEqual([4]);
  });

  test("Find keeps Hindi vowel signs and Japanese voicing marks", () => {
    expect(findAll("का कि", "का")).toEqual([0]);
    expect(findAll("が か か\u3099", "か")).toEqual([2]);
    expect(findAll("が か か\u3099", "が")).toEqual([0, 4]);
  });

  test("a match runs across inline marks, never across paragraphs, left pane before right", () => {
    const left = document.createElement("div");
    left.innerHTML = "<p>desirable <strong>diff</strong>iculties</p><p>end</p><p>start</p><button>end start</button>";
    const right = document.createElement("div");
    right.innerHTML = "<p>Desirable difficulties again</p>";
    document.body.append(left as unknown as Node, right as unknown as Node);
    const rs = search([left, right] as unknown as HTMLElement[], "desirable difficulties");
    expect(rs.map((r) => r.toString())).toEqual(["desirable difficulties", "Desirable difficulties"]);
    expect(rs[0]!.startContainer.parentNode).toBe(left.querySelector("p") as unknown as ParentNode);
    expect(search([left] as unknown as HTMLElement[], "end start")).toEqual([]);
  });

  test("a formula's words are found once, in the drawing he sees, not in the copy kept for VoiceOver", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p>The count ${katex.renderToString("x_i + 730491", { output: "htmlAndMathml" })} is 730491 <span aria-hidden="true">730491</span></p>`;
    document.body.append(root as unknown as Node);
    const where = (query: string) => search([root] as unknown as HTMLElement[], query).map((r) => r.startContainer.parentElement!.closest(".katex-html, .katex-mathml")?.className ?? "prose");
    expect(where("730491")).toEqual(["katex-html", "prose"]);
    expect(where("xi+730491")).toEqual(["katex-html"]);
    root.remove();
  });

  test("a formula's own writing, as library search reads it, finds the formula only when nothing on the page says it", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p>Set ${katex.renderToString("\\alpha = 0.05", { output: "htmlAndMathml" })} first.</p>`;
    document.body.append(root as unknown as Node);
    const found = (query: string) => search([root] as unknown as HTMLElement[], query).map((r) => r.toString());
    expect(found("alpha").length).toBe(1);
    expect(found("alpha")[0]).toContain("α");
    expect(found("first")).toEqual(["first"]);
    expect(found("beta")).toEqual([]);
    root.remove();
  });

  test("the match he is on stays the current one as a long book's earlier text is drawn above it", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>memory one</p><p>memory two, memory three</p>";
    document.body.append(root as unknown as Node);
    const look = () => search([root] as unknown as HTMLElement[], "memory");
    const on = look()[2]!;
    root.insertAdjacentHTML("afterbegin", "<p>memory and memory</p>");
    expect(keptMatch(look(), on, 2)).toBe(4);
    // His match is gone: the same count, or the last there is.
    root.lastElementChild!.remove();
    expect(keptMatch(look(), on, 2)).toBe(2);
    expect(keptMatch(look().slice(0, 1), on, 2)).toBe(0);
    expect(keptMatch([], on, 2)).toBe(0);
    root.remove();
  });
});
