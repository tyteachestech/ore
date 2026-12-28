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

test("a number in a table cell never breaks at its minus sign, and words in one still wrap", () => {
  const html = renderToStaticMarkup(<ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={[rehypeAutoDir]}>{"| method | est |\n| --- | --- |\n| well-known 2-step way | (3.09E-04) |"}</ReactMarkdown>);
  expect(html).toContain('<td dir="auto" class="number">(3.09E-04)</td>');
  expect(html).toContain('<td dir="auto">well-known 2-step way</td>');
});

test("a dash typed as -- never breaks over a line's end, in a talk's text and in a long book's (month rehearsal, maker M12)", () => {
  const full = (md: string) => renderToStaticMarkup(<ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={[rehypeAutoDir]}>{md}</ReactMarkdown>);
  expect(full("such a talk-- way *too heavy--the* crime")).toBe('<p dir="auto">such a talk<span class="dash">--</span> way <em>too heavy<span class="dash">--</span>the</em> crime</p>');
  // An arrow too: a line began "> 45" (month 5, historian M2).
  expect(full("30 -> 9 --> 40, a well-known count")).toBe('<p dir="auto">30 <span class="dash">-&gt;</span> 9 <span class="dash">--&gt;</span> 40, a well-known count</p>');
  expect(full("run `a--b` now")).toBe('<p dir="auto">run <code>a--b</code> now</p>');
  expect(prose("such a talk-- way too heavy")).toBeNull();
});

test("a line of English that opens with an Arabic word runs left to right, and an Arabic line in an English list keeps its own way", () => {
  const full = (md: string) => renderToStaticMarkup(<ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={[rehypeAutoDir]}>{md}</ReactMarkdown>);
  const list = full("- الرَّحْمَن - Al Rahman or El Rahman instead of Ar-Raḥmān\n- مكتبة - shop\n- أهلا وسهلا");
  expect(list.match(/dir="\w+"/g)).toEqual(['dir="ltr"', 'dir="ltr"', 'dir="ltr"', 'dir="auto"']);
  expect(full("الشمس - the sun, a solar letter")).toStartWith('<p dir="ltr">');
  // An Arabic list's item stays the list's way, however much English it holds.
  expect(full("- الثقة + التصحيح = hypercorrection\n- أثر الاختبار يتفوق على إعادة القراءة")).not.toContain('dir="ltr"');
  expect(renderToStaticMarkup(<>{prose("الشمس - the sun, a solar letter")}</>)).toStartWith('<p dir="ltr">');
  expect(full("تطبيق Ore يقرأ الكتب والمقالات")).toStartWith('<p dir="auto">');
  expect(full("1. بيت\n2. مدرسة")).toStartWith('<ol dir="rtl">');
  // Digits alone have no letter to go by.
  expect(full("١٢٣")).toBe('<p dir="auto">١٢٣</p>');
});
