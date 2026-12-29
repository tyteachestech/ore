import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { aiMath, reply, ungrouped } from "../src/math-md";

// F320: an AI writes its formulas as $x$, \(x\) or \[x\]; a reply draws them as the reader does ($$x$$).
test("an AI's $x$, \\(x\\) and \\[x\\] become $$x$$; prices, $$x$$ and code stay as written", () => {
  expect(aiMath("Inline $E=mc^2$ here.")).toBe("Inline $$E=mc^2$$ here.");
  expect(aiMath("So \\(a^2+b^2\\) and")).toBe("So $$a^2+b^2$$ and");
  expect(aiMath("Then \\[\\frac{1}{2}\\] done").replace(/\s*\n+\s*/g, "|")).toBe("Then|$$\\frac{1}{2}$$|done");
  expect(aiMath("It costs $5 and $10, or $5-$10.")).toBe("It costs $5 and $10, or $5-$10.");
  expect(aiMath("Already $$x$$ and\n\n$$\ny\n$$")).toBe("Already $$x$$ and\n\n$$\ny\n$$");
  expect(aiMath("Run `echo $HOME$` or\n\n```sh\necho $a$\n```")).toBe("Run `echo $HOME$` or\n\n```sh\necho $a$\n```");
});

test("shell variables, a block still being written and a$b$c are not formulas", () => {
  expect(aiMath("Add `bin` to $HOME/$USER/bin and $PATH.")).toBe("Add `bin` to $HOME/$USER/bin and $PATH.");
  expect(aiMath("Set $A and $B, then a$b$c.")).toBe("Set $A and $B, then a$b$c.");
  expect(aiMath("Run:\n\n```sh\necho $a$ and")).toBe("Run:\n\n```sh\necho $a$ and");
});

test("a formula alone in its paragraph is drawn on its own line in a list and a quote too; in a table cell it stays inline", () => {
  const html = (md: string) => renderToStaticMarkup(createElement(ReactMarkdown, reply, md));
  expect(html("- step one\n\n  $$x^2$$\n")).toMatch(/<li>[\s\S]*katex-display/);
  expect(html("> $$x^2$$\n")).toMatch(/<blockquote>[\s\S]*katex-display/);
  expect(html("| a |\n|---|\n| $$x^2$$ |\n")).not.toContain("katex-display");
  expect(html("$$x^2$$")).toContain("katex-display");
});

// D321: a reply typed out letter by letter never shows a formula's TeX half written.
test("a reply being typed out stops outside its formulas", async () => {
  const { wholeFormulas } = await import("../src/math-md");
  const full = "The curve: $$\\frac{1}{1+e^{-x}}$$ and inline $E=mc^2$ for $5 a copy.";
  const cut = (n: number) => wholeFormulas(full.slice(0, n), full);
  // Inside a formula the whole of it shows; before or after one the cut stays where it is.
  expect(cut(full.indexOf("frac"))).toBe(full.slice(0, full.indexOf("$$ and") + 2));
  expect(cut(full.indexOf("mc"))).toBe(full.slice(0, full.indexOf("$ for") + 1));
  expect(cut(5)).toBe(full.slice(0, 5));
  // A price is not a formula.
  expect(cut(full.indexOf("a copy"))).toBe(full.slice(0, full.indexOf("a copy")));
  // The model hasn't sent the close yet: stop before the opening.
  expect(wholeFormulas("So $$\\frac{1", "So $$\\frac{1")).toBe("So ");
  expect(wholeFormulas("So \\(x^", "So \\(x^")).toBe("So ");
});

// Month rehearsal, 2026-12-25: a comma after a formula started the next line, and a book's formulas written in
// braces, `$${u=1+x+…}$$`, could not break, so one pushed the iPhone's page 404 pt wide.
test("a formula keeps the punctuation that touches it, breaks where it can, and holds what can't break in a box of its own", async () => {
  const { sourceSkeleton, indexText } = await import("../src/text");
  const { Window } = await import("happy-dom");
  const html = (md: string) => renderToStaticMarkup(createElement(ReactMarkdown, reply, md));
  const doc = (md: string) => {
    const root = new Window().document.createElement("div");
    root.innerHTML = html(md);
    return root as unknown as HTMLElement;
  };
  const ends = (md: string) => [...doc(md).querySelectorAll(".math-end")].map((e) => e.lastChild!.textContent);
  expect(ends("Such as $$ax^4$$, and we (as $$x$$). Then $$y$$ and $$n$$th, $$z$$.")).toEqual([",", ").", "."]);
  expect(ends("So $$x$$, *or* **$$y$$**, then.")).toEqual([","]);
  // And the bracket or quote that opens right before it, which stood alone at a line's end.
  const held = (md: string) => [...doc(md).querySelectorAll(".math-end")].map((e) => [...e.childNodes].map((c) => (c.nodeType === 3 ? c.textContent : "x")).join(""));
  expect(held("a multiplier ($$e^{rt}$$). So [“$$x$$”] and f($$y$$ + 1) and $$a$$($$b$$)")).toEqual(["(x).", "[“x”]", "(x", "(x)"]);
  // So does one that came as a picture (PLOS writes a negative z so): the line after it began ", p = 0.9569" (month 5, ecologist M1).
  expect(ends("at *z* = ![](z.png), *p* = 0.9569, and ![](a.png) alone")).toEqual([","]);
  // In braces it is drawn as without them, so it breaks at each + and =; two groups side by side stay two.
  const bases = (md: string) => doc(`So ${md} is`).querySelectorAll(".katex-base").length;
  expect(bases("$${u=1+x+y}$$")).toBe(4);
  expect(bases("$${{u=1+x+y}}$$")).toBe(4);
  expect(bases("$${a+b}{c+d}$$")).toBe(1);
  // One long piece can scroll; a short one is left alone.
  const fits = (md: string) => doc(`So ${md} is`).querySelectorAll(".math-fit > .katex-base").length;
  expect(fits("$$\\dfrac{\\text{Rate of change of P}}{\\text{Rate of change of D}}$$")).toBe(1);
  expect(fits("$$ax^4$$")).toBe(0);
  // Highlights and offsets: the same characters in the source and on the page.
  const md = "Such as $${x+c}$$, or $$\\dfrac{\\text{Rate of change of P}}{\\text{Rate of change of D}}$$. Then";
  for (const k of ["document", "NodeFilter"] as const) (globalThis as Record<string, unknown>)[k] ??= (new Window() as unknown as Record<string, unknown>)[k];
  expect(indexText(doc(md)).chars).toBe(sourceSkeleton(md).chars);
});

test("a numbered formula set in a line of text keeps its number, however TeX spaces it", () => {
  expect(ungrouped("p=kv^2 \\tag {3}")).toBe("p=kv^2 \\qquad\\text{(3)}");
  expect(ungrouped("p=kv^2 \\tag*{\\textit{a}}")).toBe("p=kv^2 \\qquad\\text{\\textit{a}}");
});
