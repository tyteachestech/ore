import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { rehypeAutoDir } from "../src/prose";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLFormElement", "Node", "NodeFilter", "navigator", "localStorage", "ResizeObserver", "getComputedStyle"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { stamped } = await import("../src/Reader");

// F3204 fixed this for a source's text; a transcript's lines are drawn by their own component, which set the direction again.
test("a transcript's line of English that opens with an Arabic word runs left to right, as in any text", () => {
  const line = (md: string) => renderToStaticMarkup(<ReactMarkdown rehypePlugins={[rehypeAutoDir]} components={stamped}>{md}</ReactMarkdown>);
  expect(line("[00:10] الشمس - the sun, a solar letter")).toStartWith('<p class="tp" dir="ltr"><span class="ts" data-t="10"');
  expect(line("الشمس - the sun, a solar letter")).toStartWith('<p dir="ltr">');
  expect(line("[00:10] الاختبار يقوي الذاكرة")).toStartWith('<p class="tp" dir="auto">');
});
