import { afterAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// convertFileSrc, as the app's asset protocol answers it.
(globalThis as Record<string, unknown>).window = { __TAURI_INTERNALS__: { convertFileSrc: (p: string) => `asset://${p}` } };
const { ExerciseText, Formulas } = await import("../src/ExerciseText");
const { spoken } = await import("../src/math-md");
const { passageText } = await import("../src/text");
// The stand-in is this file's alone: left behind, the next file to load a module that listens on `window` breaks on it (F422).
afterAll(() => void delete (globalThis as Record<string, unknown>).window);
const html = (text: string, inline = false, dir: string | null = "/lib/items/agents") => renderToStaticMarkup(createElement(ExerciseText, { text, dir: dir ?? undefined, inline }));

// F333: an exercise's question and answer were drawn as plain text, so its formulas,
// code and images showed raw.
test("an exercise's math, code and source images are drawn; plain text stays as it was", () => {
  expect(html("What does $$E=mc^2$$ mean in this diagram?")).toContain("katex");
  const answer = html("![Workflow patterns](assets/patterns.svg)\n\n$$E=mc^2$$\n\n```js\nconst e = m * c ** 2;\n```");
  expect(answer).toContain('src="asset:///lib/items/agents/assets/patterns.svg"');
  expect(answer).toContain("katex-display");
  expect(answer).toMatch(/<pre><code class="language-js">const e = m \* c \*\* 2;/);
  // An AI's own $x$ is a formula too, as in a tutor reply (F320); a price is not.
  expect(html("So $x^2$ costs $5.")).toContain("katex");
  expect(html("It costs $5 and $10.")).not.toContain("katex");
  // A line break he typed stays a line break; a blank, still a blank.
  expect(html("line one\nline two")).toBe("<p>line one\nline two</p>");
  expect(html("The ____ effect")).toBe("<p>The ____ effect</p>");
  // In a one-line list (a skill's fan, "You can now explain") no paragraph wraps it.
  expect(html("Why $$x$$?", true)).not.toContain("<p>");
  // One line is drawn inside rows and buttons (a quiz's key point): a link there is its words, code stays code (F732).
  expect(html("See [MDN on `Promise.all`](https://developer.mozilla.org/x)", true)).toBe("See MDN on <code>Promise.all</code>");
});

test("every place an exercise's question or answer is shown draws it with ExerciseText", () => {
  for (const f of ["Review.tsx", "SkillPage.tsx", "Home.tsx", "skill/TriesView.tsx", "Exercises.tsx"]) {
    const src = readFileSync(join(import.meta.dir, "../src", f), "utf8");
    expect({ f, raw: src.match(/\{[\w.?]+\.(question|answer)\}\s*</g) }).toEqual({ f, raw: null });
  }
});

// Simulated learner run 2026-11-26 (owner): Review's key points and the grader's feedback showed code's backticks raw.
test("Review draws an exercise's key points and the grader's feedback with ExerciseText", () => {
  const src = readFileSync(join(import.meta.dir, "../src/Review.tsx"), "utf8");
  expect(src.match(/className="quiz-point">\{\w+\}|\{grade\??\.feedback\}\s*</g)).toBeNull();
});

// F340 (review of #440): text that looks like a tag was dropped, so "List<T>" read "List".
test("text in an exercise that looks like a tag shows as typed", () => {
  expect(html("What does List<T> return?")).toBe("<p>What does List&lt;T&gt; return?</p>");
  expect(html("Use <br> or <kbd>K</kbd>")).toBe("<p>Use &lt;br&gt; or &lt;kbd&gt;K&lt;/kbd&gt;</p>");
  expect(html("<div>a block</div>")).toContain("&lt;div&gt;a block&lt;/div&gt;");
});

// F341 (review of #440): in a one-line spot its paragraphs ran together ("First part.Second
// part.") and a code block or a formula on its own line was drawn as a block inside the line.
test("in a one-line spot an exercise is one line: blocks joined by a space, code and formulas inline", () => {
  expect(html("First part.\n\nSecond part.", true)).toBe("First part. Second part.");
  const line = html("Run this:\n\n```js\nconst a = 1;\n```\n\n$$x^2$$\n\nThen ![a chart](assets/c.png)", true);
  expect(line).not.toMatch(/<pre|katex-display|<p>|<img/);
  expect(line).toContain("<code>const a = 1;</code>");
  expect(line).toContain("katex");
  expect(line).toContain("a chart");
  expect(html("- one\n- two", true)).toBe("one two");
});

// F342 (review of #440): with no source folder an image got its relative path as src, a broken picture.
test("an image with no source folder to load from shows its alt text", () => {
  expect(html("See ![Workflow patterns](assets/patterns.svg)", false, null)).toBe("<p>See Workflow patterns</p>");
  expect(html("![A web one](https://example.com/a.png)", false, null)).toContain('src="https://example.com/a.png"');
});

// Month rehearsal: VoiceOver heard "$dx$" and "\\int" in Review.
test("an exercise is said with its formulas in words, never as TeX", () => {
  expect(spoken("What does the $d$ in $dx$ mean? ____.")).toBe("What does the d in d, x mean? blank.");
  expect(spoken("The expression $\\int dV$ **adds** `up`.")).toBe("The expression integral, d, V adds up.");
  expect(spoken("Between $5 and $10.")).toBe("Between $5 and $10.");
  // Whatever is on the screen is said: what looks like a tag, a picture's words, a dollar in code.
  expect(spoken("What does <div> hold? See ![The attention diagram](a.png).")).toBe("What does <div> hold? See The attention diagram.");
  expect(spoken("`echo $$` prints it, `kill $$` ends it.\n\n- One\n- Two")).toBe("echo $$ prints it, kill $$ ends it. One Two");
  // What KaTeX has no words for stays its TeX, without the dollars.
  expect(spoken("$\\begin{matrix}1\\end{matrix}$")).toBe("\\begin{matrix}1\\end{matrix}");
  for (const f of ["Review.tsx", "Finish.tsx", "Reader.tsx", "Tutor.tsx"])
    expect(readFileSync(join(import.meta.dir, "../src", f), "utf8")).not.toMatch(/aria-label=\{(q\.q|.*\$\{(p|p\.text|c\.answer|t\.card\.question)\})/);
});

test("a highlight's passage on one line draws its formulas", () => {
  const drawn = (md: string) => renderToStaticMarkup(createElement(Formulas, { text: passageText(md, true) }));
  expect(drawn("**Why** $$\\frac{dy}{dx}$$ is a ratio")).toMatch(/^Why <span><span class="katex">.*<\/span> is a ratio$/);
  // The comma stays on the formula's line (month rehearsal).
  expect(drawn("Such as $$x^2$$, and we")).toMatch(/^Such as <span class="math-end">.*<\/span>,<\/span> and we$/);
  expect(drawn("A multiplier ($$e^x$$) of")).toMatch(/^A multiplier <span class="math-end">\(<span>.*<\/span>\)<\/span> of$/);
  expect(drawn("It costs $5 and $10.")).toBe("It costs $5 and $10.");
  // A TeX comment ends with its line: on one line it ate the rest of the formula.
  expect(passageText("$$a + % the first\nb$$", true)).toBe("\u0002a + % the first\nb\u0003");
  expect(drawn("`echo $$` prints the shell, `kill $$` ends it")).toBe("echo $$ prints the shell, kill $$ ends it");
});

test("a numbered equation is drawn with its number in a line of text too, not as red code", () => {
  const numbered = ["$$\nM = 4\\pi r^3 \\tag{4}\n$$", "$$\\begin{align*} a & = b \\tag{1} \\\\ c & = d \\tag{2} \\end{align*}$$"];
  const drawn = numbered.map((text) => renderToStaticMarkup(createElement(Formulas, { text: passageText(text, true) })));
  const cell = renderToStaticMarkup(createElement(ExerciseText, { text: numbered[0]!, inline: true }));
  for (const html of [...drawn, cell]) expect(html).not.toContain("katex-error");
  expect(drawn[0]).toContain("(4)");
  expect(drawn[1]).toContain("(2)");
  expect(spoken(numbered[0]!)).toContain("equals");
});
