import { expect, test } from "bun:test";
import { citeQuote, citeSources } from "../src/cite";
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
