import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { addSource, addTab, addText, peekLink, reimportSource } from "../src/ingest/index.ts";
import { tempLibrary } from "./helpers.ts";

// F-new-file-name-links: Notion makes a link of any name that ends like a web address, so "CLAUDE.md" comes in
// as [CLAUDE.md](http://CLAUDE.md), a link to a site that isn't there.
describe("a file's name that Notion turned into a link", () => {
  const body = async (md: string, html = false) => (await addText(await tempLibrary(), md, { html })).body;

  test("is the plain name again, in a list, a table and bold text", async () => {
    const md = await body('# Notes\n\nKeep [CLAUDE.md](http://CLAUDE.md) short. See **[learn-ai-sources.md](http://learn-ai-sources.md/)**.\n\n| File | Job |\n| --- | --- |\n| [run_all.sh](http://run_all.sh) | runs [main.py](http://main.py) |\n');
    expect(md).toContain("Keep CLAUDE.md short. See **learn-ai-sources.md**.");
    expect(md).toContain("| run_all.sh | runs main.py |");
  });

  test("is the plain name again in a paste that carries its HTML", async () => {
    const md = await body('<h1>Notes</h1><p>Keep <a href="http://CLAUDE.md">CLAUDE.md</a> short, and read <a href="https://agents.md">AGENTS.md</a> for the format other tools share.</p>', true);
    expect(md).toContain("Keep CLAUDE.md short");
    expect(md).toContain("[AGENTS.md](https://agents.md");
  });

  test("is the plain name again on a Notion page added from the browser", async () => {
    const html = readFileSync(join(import.meta.dir, "fixtures/intake/web/notion-page.html"), "utf8").replace("To memory step", 'Keep <a href="http://CLAUDE.md">CLAUDE.md</a> short. To memory step');
    expect(html).toContain("http://CLAUDE.md");
    const item = await addTab(await tempLibrary(), { tab: { browser: "Chrome", url: "https://samheckle.notion.site/Notes-64ca302e57af4021840c045bfd750a39", title: "Notes", html, text: "Notes\nKeep CLAUDE.md short. To memory step" } });
    expect(item.body).toContain("Keep CLAUDE.md short");
  });

  test("a real link stays: another name, https, a path, a site, and an example in code", async () => {
    const kept = ["[AGENTS.md](https://agents.md)", "[the guide](http://CLAUDE.md)", "[README.md](http://example.com/README.md)", "[obsidian.md](http://obsidian.md)", "[brew.sh](http://brew.sh)", "[docs.rs](http://docs.rs)", "[example.com](http://example.com)", "`[CLAUDE.md](http://CLAUDE.md)`"];
    const md = await body(`# Links\n\n${kept.join("\n\n")}\n\n\`\`\`\n[CLAUDE.md](http://CLAUDE.md)\n\`\`\`\n`);
    for (const k of kept) expect(md).toContain(k);
    expect(md).toContain("```\n[CLAUDE.md](http://CLAUDE.md)\n```");
  });
});

// F-new-hf-space: a Hugging Face Space's page is only a frame around the article, which sits at an address of its own.
describe("a Hugging Face Space that is an article", () => {
  const link = "https://huggingface.co/spaces/acme/blogpost-demo";
  const inner = "https://acme-blogpost-demo.static.hf.space/index.html";
  const web = (f: string) => readFileSync(join(import.meta.dir, "fixtures/intake/web", f), "utf8");
  const frame = web("hf-space.html");
  const article = web("hf-space-article.html");
  const real = globalThis.fetch;
  afterEach(() => void (globalThis.fetch = real));
  const serve = (pages: Record<string, string>) => {
    const asked: string[] = [];
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u instanceof Request ? u.url : u);
      asked.push(url);
      return pages[url] ? new Response(pages[url], { headers: { "content-type": "text/html" } }) : new Response("gone", { status: 404 });
    }) as typeof fetch;
    return asked;
  };

  test("comes in as its article, under the link he added", async () => {
    serve({ [link]: frame, [inner]: article });
    expect(await peekLink(link)).toMatchObject({ title: "Cleaning web text", type: "article" });
    const lib = await tempLibrary();
    const item = await addSource(lib, link);
    expect(item.meta).toMatchObject({ title: "Cleaning web text", url: link });
    expect(item.body).toContain("Duplicate pages teach a model");
    expect(item.body.match(/^## .+/gm)).toEqual(["## Why duplicates go first", "## A filter to try"]);
    expect(item.body).toContain("https://acme-blogpost-demo.static.hf.space/assets/chart.png");
    expect(item.body).toContain("def keep(page):\n    return page.words > 50");
    expect(item.body).toContain("a person reading a hundred pages by eye");
    // Reimport follows the same link to the same article.
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  });

  test("a frame that leads anywhere else is not followed", async () => {
    const asked = serve({ [link]: frame.replace(inner, "https://evil.example/static.hf.space/index.html") });
    expect(await peekLink(link)).toMatchObject({ refused: expect.stringContaining("huggingface.co") });
    expect(asked).toEqual([link]);
  });
});
