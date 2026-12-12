import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { remarkPlugins } from "../src/math-md";
import { prose, rehypeAutoDir } from "../src/prose";

test("plain book slices match the full parser, including heading ranks, spacing and non-English text", () => {
  for (const md of ["# Chapter 1\n\nTest 1.\n\n## The answer\n\nEvery day.\n", "Écrire un résumé.\n\n中文。", "### Why?\n\nBecause!\n\n###### Notes", "1.2 miles", "A short line\n\nMore prose.\n\n"]) {
    const parts = prose(md);
    expect(parts).not.toBeNull();
    expect(renderToStaticMarkup(<>{parts}</>)).toBe(renderToStaticMarkup(<ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={[rehypeAutoDir]}>{md}</ReactMarkdown>));
  }
});
test("formatting, source links, footnotes, escapes and ambiguous blocks stay with Markdown", () => {
  for (const md of ["## Title ##","- item","1. list","1) list","a\nb","    code","> Quote","a &amp; b","www.site.com","a@b.com","https://ore.com","[note][a]","**bold**","~~del~~","a_b","$$formula$$","<br>","a\tb","A\r\n\r\nB","a\u0000b","Title\n---","\\!","[^n]: note","A\n\n#\n\nB","foo  ","a\n\n---"]) expect(prose(md)).toBeNull();
});

test("a book keeps automatic direction per paragraph and heading for mixed scripts", () => {
  const md = "# العنوان\n\n" + "שלום עולם. ".repeat(250).trim() + "\n\nEnglish text.";
  const html = renderToStaticMarkup(<>{prose(md)}</>);
  expect(html).toStartWith('<h1 dir="auto">العنوان</h1>\n<p dir="auto">שלום');
  expect(html).toEndWith('<p dir="auto">English text.</p>');
});
