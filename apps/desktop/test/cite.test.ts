import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { citeAnswer, citeExercise, citeExercises, citeMarks, citeQuote, citeSources, noteOut, tableOut } from "../src/cite";
import { quoteIn } from "../src/text";

test("a highlight copies as a quote with its linked source, and his note under it", () => {
  const c = citeQuote("Retrieval beats rereading.", { title: "The Testing Effect [2024]", url: "https://x.org/a (b)" }, "Use in class");
  expect(c.text).toBe("> Retrieval beats rereading.\n> — [The Testing Effect \\[2024\\]](https://x.org/a%20%28b%29)\n\nUse in class");
  expect(c.html).toBe('<blockquote><p>Retrieval beats rereading.</p><p>— <a href="https://x.org/a (b)">The Testing Effect [2024]</a></p></blockquote><p>Use in class</p>');
});

test("a source with no link copies its title; several copy as a list", () => {
  expect(citeQuote("a\n\nb", { title: "Notes <1>" }).html).toBe("<blockquote><p>a</p><p>b</p><p>— Notes &lt;1&gt;</p></blockquote>");
  expect(citeSources([{ title: "A", url: "https://a" }]).text).toBe("[A](https://a)");
  expect(citeSources([{ title: "A", url: "https://a" }, { title: "B" }]).text).toBe("- [A](https://a)\n- B");
});

test("a quote that starts or ends inside a link, bold or italics copies its words, and code keeps its marks and lines", () => {
  const body = "See the [learning guide](https://example.org/manual) and practise. Use *spaced\nreview* often, **test\nyourself** well.[^1]\n\n- one **a**\n- two\n\n```js\nif (a * b) {\n  c();\n}\n```\n\nRun `x*y` at 2 \\* 3.\n\nSo $$\na_* = b_*\n$$ holds.\n\n[^1]: A note.\n";
  const quote = (from: string, to: string) => {
    const at = body.indexOf(from);
    return quoteIn(body)(body.slice(at, body.indexOf(to, at) + to.length), at);
  };
  expect(quote("guide", "practise")).toBe("guide and practise");
  expect(quote("review* often", "test")).toBe("review often, test");
  expect(quote("test\n", "two")).toBe("test\nyourself well.\none a\ntwo");
  expect(quote("if (a", "}")).toBe("if (a * b) {\n  c();\n}");
  expect(quote("two", "c();")).toBe("two\nif (a * b) {\n  c();");
  expect(quote("Run", "3.")).toBe("Run x*y at 2 * 3.");
  expect(quote("So", "holds")).toBe("So $$\na_* = b_*\n$$ holds");
});

test("all his marks in a source copy under its headings, each said once, with what he wrote on them", () => {
  const c = citeMarks({ title: "Spacing", url: "https://x.org/s" }, [
    { heading: "Why", quote: "One.\n\nTwo.", words: ["Mine"] }, { heading: "Why", quote: "Three.", words: [] }, { heading: "How", words: ["A point of his own"] },
  ]);
  expect(c.text).toBe("# [Spacing](https://x.org/s)\n\n## Why\n\n> One.\n> Two.\n\nMine\n\n> Three.\n\n## How\n\nA point of his own");
  expect(c.html.match(/<h2>/g)).toHaveLength(2);
});

test("a question copies with his answer, an exercise with its key points, several with a line between", () => {
  expect(citeAnswer("Why <space>?", ["a", "b"])).toEqual({ text: "**Why <space>?**\n\na\n\nb", html: "<p><b>Why &lt;space&gt;?</b></p><p>a</p><p>b</p>" });
  expect(citeExercise({ question: "Q", answer: "A", rubric: ["one", "two"] }).text).toBe("**Q**\n\nA\n\n- one\n- two");
  expect(citeExercises([{ question: "Q", answer: "A" }, { question: "R", answer: "B" }]).text).toBe("**Q**\n\nA\n\n---\n\n**R**\n\nB");
});

test("a note copied for another app keeps its web links, and a link into Ore as its words", () => {
  expect(noteOut("See [Spacing](ore:source/01A) and [a page](https://x.org).\n")).toBe("See Spacing and [a page](https://x.org).");
});

test("a table copies as Markdown and as cells, with a formula as its TeX and a covered cell left blank", () => {
  const { document } = new Window();
  document.body.innerHTML = `<table><tr><th>Word</th><th>Means</th></tr><tr><td>a|b</td><td class="covered">secret</td></tr><tr><td><span class="katex">x2<annotation>x^2</annotation></span><button>Copy</button></td></tr></table>`;
  const c = tableOut(document.querySelector("table") as unknown as HTMLTableElement);
  expect(c.text).toBe("| Word | Means |\n| --- | --- |\n| a\\|b |  |\n| $x^2$ |  |");
  expect(c.html).toContain("<th>Word</th>");
  expect(c.html + c.text).not.toContain("secret");
});
