import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

const w = new Window();
for (const k of ["document", "NodeFilter", "Node", "Range"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { indexText, rangeFor, sourceQuote, sourceSkeleton, wholeMath } = await import("../src/text");

test("one equation of a list that repeats its words is saved, and marked again, on its own row", () => {
  for (const word of ["Solve", "計算", "احسب"]) {
    const lines = Array.from({ length: 20 }, (_, i) => `${word} $$x+${i + 10}=37$$.`);
    const body = lines.map((l) => `- ${l}`).join("\n");
    const root = document.createElement("article");
    root.innerHTML = renderToStaticMarkup(createElement(Markdown, {
      remarkPlugins: [remarkGfm, [remarkMath, { singleDollarTextMath: false }]],
      rehypePlugins: [[rehypeKatex, { output: "htmlAndMathml", throwOnError: false }]],
    }, body));
    document.body.append(root);
    const rows = [...root.querySelectorAll("li")];
    const src = sourceSkeleton(body), idx = indexText(root);
    lines.forEach((exact, i) => {
      const sel = document.createRange();
      sel.setStart(rows[i]!.firstChild!, 0);
      sel.setEnd(rows[i]!.lastChild!, (rows[i]!.lastChild as Text).data.length);
      const start = body.indexOf(exact);
      expect(sourceQuote(src, body, idx, wholeMath(sel))).toEqual({ exact, start });
      const marked = rangeFor(idx, src, body, { exact, start, prefix: "", suffix: "" });
      expect(rows.findIndex((r) => r.contains(marked!.startContainer))).toBe(i);
    });
    root.remove();
  }
});
