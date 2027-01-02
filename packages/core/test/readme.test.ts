import { expect, test } from "bun:test";
import { notebookToDoc } from "../src/ingest/notebook.ts";
import { cardOf, readmeText } from "../src/ingest/readme.ts";
import { htmlToMarkdown } from "../src/ingest/markdown.ts";
import { htmlToDoc } from "../src/ingest/web.ts";

const nb = (...cells: (string | { code: string; tags?: string[]; out?: string })[]) =>
  JSON.stringify({ cells: cells.map((c) => (typeof c === "string" ? { cell_type: "markdown", source: c } : { cell_type: "code", source: c.code, metadata: { tags: c.tags ?? [] }, outputs: c.out ? [{ output_type: "execute_result", data: { "text/plain": c.out } }] : [] })), metadata: { language_info: { name: "python" } } });
const words = (about: string) => `<p>${`Every cup of ${about} cools at a rate of its own, and the room decides the rest. `.repeat(12)}</p>`;

test("a README comes in without its badges, its own pictures kept and a button to open it a link", () => {
  const md = "# Kiln [![CI](https://github.com/a/kiln/actions/workflows/ci.yml/badge.svg)](https://github.com/a/kiln/actions)\n\n[![npm](https://img.shields.io/npm/v/kiln)](https://npm.im/kiln) [![Chat](https://dcbadge.vercel.app/api/server/x)](https://discord.gg/x)\n<a href=\"https://x.example\"><img src=\"https://badge.fury.io/py/kiln.svg\" alt=\"PyPI\"></a>\n\n[![Open In Colab](https://colab.example/assets/colab-badge.svg)](https://colab.example/kiln)\n\n![How it fires](docs/fire.png)\n\n```md\n![npm](https://img.shields.io/npm/v/kiln)\n```\n";
  const text = readmeText(md);
  expect(text.trim()).toBe("# Kiln\n\n[Open In Colab](https://colab.example/kiln)\n\n![How it fires](docs/fire.png)\n\n```md\n![npm](https://img.shields.io/npm/v/kiln)\n```");
});

test("a README's comments and lines that only make room go, and an HTML block stays whole without them", () => {
  expect(readmeText("<!---\nCopyright 2020\n-->\n\n&#160;\n\nText.\n").trim()).toBe("Text.");
  expect(readmeText("<div>\n\t<b>One</b>\n\t<br>\n\t<i>Two</i>\n</div>\n")).toBe("<div>\n\t<b>One</b>\n\t<i>Two</i>\n</div>\n");
});

test("HTML written inside a line of Markdown is Markdown's own, and code is left as written", () => {
  expect(htmlToMarkdown('Read the <a href="https://k.example/a_(b)">guide</a>, <em>all of it</em>, and <strong>then</strong> fire<sup>*</sup>. `<em>x</em>`')).toBe("Read the [guide](https://k.example/a_%28b%29), *all of it*, and **then** fire*. `<em>x</em>`");
});

test("a Hugging Face card is found behind a model's or dataset's page, its template's blanks left out", () => {
  expect(cardOf("https://huggingface.co/acme/kiln-7b")).toEqual({ raw: "https://huggingface.co/acme/kiln-7b/resolve/main/README.md", owner: "acme", name: "kiln-7b" });
  expect(cardOf("https://huggingface.co/datasets/acme/firings?x=1")!.raw).toBe("https://huggingface.co/datasets/acme/firings/resolve/main/README.md");
  for (const page of ["https://huggingface.co/docs/transformers", "https://huggingface.co/blog/kiln", "https://huggingface.co/spaces/acme/kiln", "https://huggingface.co/papers/2401.1"]) expect(cardOf(page)).toBeUndefined();
  expect(readmeText("# Kiln\n\n## Uses\n\nFiring.\n\n## Bias\n\n### Risks\n\n[More Information Needed](https://h.example)\n\n### Limits\n\n[More Information Needed]\n\n## Citation\n\nAcme, 2026.")).toBe("# Kiln\n\n## Uses\n\nFiring.\n\n## Citation\n\nAcme, 2026.");
});

test("a notebook leaves out what its writer hid, its licence, its buttons and an object's address", () => {
  const { body, title } = notebookToDoc(nb(
    "##### Copyright 2019 The Kiln Authors.", { code: "#@title Licensed under the Apache License, Version 2.0\n# you may not use this file" },
    '<table><td><a href="https://k.example/t">View on k.example</a></td><td><a href="https://colab.research.google.com/x"><img src="i.png">Run in Google Colab</a></td></table>',
    "# Firing\n:label:`sec_firing`\n&nbsp;", { code: "#| hide\nsetup()" }, { code: "secret()", tags: ["remove-cell"] }, { code: "plot(x)", tags: ["hide-input"], out: "42 degrees" }, { code: "# hide and seek\nplay()" }, { code: "style()", out: "<IPython.core.display.HTML at 0x10f034850>" }));
  expect(title).toBe("Firing");
  expect(body).toBe("# Firing\n\n```text\n42 degrees\n```\n\n```python\n# hide and seek\nplay()\n```\n\n```python\nstyle()\n```\n");
});

test("a notebook keeps the pictures written as HTML, and is signed by the line over its text", () => {
  const d = notebookToDoc(nb('<div align="right"><i>Ada Kiln, 12 Feb 2016</i></div>\n\n# Cooling', '<div><a href="https://k.example"><img src="https://k.example/cover.png" alt="Cover"></a></div>'));
  expect(d).toMatchObject({ title: "Cooling", author: "Ada Kiln", published: "12 Feb 2016" });
  expect(d.body).toContain("[![Cover](https://k.example/cover.png)](https://k.example)");
});

test("a gist is its text: no bar over its one file, a heading for each of several, and its heading over a file's name", async () => {
  const bar = (name: string) => `<div class="file-header"><a href="/raw">Raw</a><strong class="gist-blob-name">${name}</strong></div>`;
  const page = (title: string, body: string) => `<html><head><title>${title}</title></head><body><main><article>${body}</article></main></body></html>`;
  const one = await htmlToDoc(page("kilns.md", `${bar("kilns.md")}<h1>Why kilns crack</h1>${words("tea")}${words("milk")}`), "https://gist.github.com/ada/1");
  expect(one.title).toBe("Why kilns crack");
  expect(one.markdown).not.toMatch(/\bRaw\b|kilns\.md/);
  const two = await htmlToDoc(page("Two files", `${bar("tea.md")}${words("tea")}${bar("milk.md")}${words("milk")}`), "https://gist.github.com/ada/2");
  expect(two.markdown).toContain("## tea.md");
  expect(two.markdown).toContain("## milk.md");
});

test("a Qiita post keeps what its frames show: a link by its address, a drawing by its source", async () => {
  const frame = (kind: string, held: string) => `<iframe src="https://qiita.com/embed-contents/${kind}#x" data-content='${held}'></iframe>`;
  const { markdown } = await htmlToDoc(`<html><head><title>Tea</title></head><body><article>${words("tea")}${frame("link-card", "https%3A%2F%2Fk.example%2Ftea")}${words("milk")}${frame("mermaid", '{"data":"graph TD;\\n A--&gt;B;","key":"1"}')}${words("rice")}<p>Register as a new user and use Qiita more conveniently</p></article></body></html>`, "https://qiita.com/ada/items/1");
  expect(markdown).toContain("https://k.example/tea");
  expect(markdown).toContain("graph TD;\n A-->B;");
  expect(markdown).not.toMatch(/Interactive on|Register as/);
});

test("writers of pages in Russian, Japanese and Chinese are named, and a title written in codes is read", async () => {
  const by = async (url: string, extra: string, title = "Tea") => htmlToDoc(`<html><head><title>${title}</title></head><body><article>${words("tea")}${words("milk")}${extra}</article></body></html>`, url);
  expect((await by("https://habr.com/ru/articles/1/", '<span class="tm-user-info__username"> ada_kiln </span><div class="publication-hubs">Хабы: Чай</div>')).author).toBe("ada_kiln");
  expect((await by("https://zenn.dev/ada/articles/tea", '<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"user":{"name":"エイダ"}}}}</script>')).author).toBe("エイダ");
  expect((await by("https://tea.example/a", '<p class="vcard author">作者： <a class="fn url" href="/">阮一峰</a></p>')).author).toBe("阮一峰");
  expect((await by("https://tea.example/b", "", "C&amp;#x2B;&amp;#x2B; for tea")).title).toBe("C++ for tea");
});

test("a page's plea for its newsletter in its own language goes, and MDN's note on a translation", async () => {
  const doc = (url: string, body: string) => htmlToDoc(`<html><head><title>Chá</title></head><body><main><article>${body}</article></main></body></html>`, url);
  const pt = await doc("https://cha.example/a", `${words("tea")}<h2>Two</h2>${words("milk")}${words("rice")}<h2>Inscreva-se em nossa Newsletter</h2><p>Receba novidades direto no seu e-mail.</p>`);
  expect(pt.markdown).not.toMatch(/Newsletter|Receba/);
  const es = await doc("https://developer.mozilla.org/es/docs/Web/HTTP", `<div class="translation-banner notecard"><p>Esta página ha sido traducida del inglés por la comunidad.</p></div>${words("tea")}${words("milk")}`);
  expect(es.markdown).toStartWith("Every cup of tea");
});

test("a README's code keeps its empty lines, a card with blanks too, and a raised number stays raised", () => {
  const code = "```py\ndef one(): ...\n\n\ndef two(): ...\n```";
  expect(readmeText(`# Kiln\n\n${code}\n`).trim()).toBe(`# Kiln\n\n${code}`);
  expect(readmeText(`# Kiln\n\n${code}\n\n## Bias\n\n[More Information Needed]\n`).trim()).toBe(`# Kiln\n\n${code}`);
  expect(htmlToMarkdown("10<sup>6</sup> samples, H<sub>2</sub>O, x<sup>1/2</sup>, <sub>Built by us</sub>")).toBe("10⁶ samples, H₂O, x^(1/2), Built by us");
});
