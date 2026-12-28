import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addSource, addText, backfillSource } from "../src/ingest/index.ts";
import { epubCover, pageImage, thumbnailFile } from "../src/ingest/thumbnail.ts";
import { tempLibrary } from "./helpers.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...Array.from({ length: 96 }, (_, i) => i)]);

function epub(opf: string, files: Record<string, Uint8Array> = {}) {
  return zipSync({
    mimetype: strToU8("application/epub+zip"),
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'),
    "OEBPS/content.opf": strToU8(opf),
    "OEBPS/ch1.xhtml": strToU8("<html><body><h1>One</h1><p>Some text in the first chapter of the book.</p></body></html>"),
    ...files,
  });
}

describe("thumbnails (D77)", () => {
  test("pageImage: og:image first, resolved against the page; then twitter, then apple-touch-icon", () => {
    const base = "https://example.com/blog/post";
    expect(pageImage('<head><meta name="twitter:image" content="/t.png"><meta property="og:image" content="img/og.jpg?a=1&amp;b=2"></head><body>', base)).toBe(
      "https://example.com/blog/img/og.jpg?a=1&b=2",
    );
    expect(pageImage("<head><meta content='https://cdn.x/t.png' name='twitter:image'></head>", base)).toBe("https://cdn.x/t.png");
    expect(pageImage('<head><link rel="apple-touch-icon" sizes="180x180" href="/icon.png"></head>', base)).toBe("https://example.com/icon.png");
    expect(pageImage('<head><link rel="icon" href="/favicon.ico"></head>', base)).toBeUndefined();
    // PubMed Central's card is the library's notice, the same on every paper (food2 M26).
    expect(pageImage('<head><meta name="og:image" content="https://cdn.ncbi.nlm.nih.gov/pmc/cms/images/pmc-card-share.jpg?_=0"></head>', base)).toBeUndefined();
    expect(pageImage('<head><meta property="og:image" content="data:image/png;base64,AAAA"></head>', base)).toBeUndefined();
  });

  test("a paper that names no picture has its first figure's, never the archive's logo", () => {
    const icon = '<link rel="apple-touch-icon" href="/static/icon.png">';
    const arxiv = (body: string) => `<html><head>${icon}</head><body><img src="/arxiv-logo.png"><article class="ltx_document">${body}</article></body></html>`;
    const figure = '<figure class="ltx_table"><table></table></figure><figure class="ltx_figure"><img src="2612.00001v1/arch.svg"><img src="2612.00001v1/trend.png" class="ltx_graphics"></figure>';
    for (const page of ["abs/2612.00001", "html/2612.00001v1", "pdf/2612.00001"]) expect(pageImage(arxiv(figure), `https://arxiv.org/${page}`)).toBe("https://arxiv.org/html/2612.00001v1/trend.png");
    expect(pageImage(arxiv("<p>No figures.</p>"), "https://arxiv.org/abs/2612.00001")).toBeUndefined();
    expect(pageImage(arxiv('<base href="/html/2612.00001v1/"><figure><img src="x1.png"></figure>'), "https://arxiv.org/html/2612.00001v1")).toBe("https://arxiv.org/html/2612.00001v1/x1.png");
    expect(pageImage(arxiv('<figure><table></table></figure><footer><img src="/funder.png"></footer>'), "https://arxiv.org/html/2612.00001v1")).toBeUndefined();
    const pmc = `<head><meta name="citation_title" content="Kites">${icon}</head><body><img src="/seal.png"><figure class="fig"><img class="graphic" src="https://cdn.ncbi.nlm.nih.gov/pmc/blobs/1/fig1.jpg"></figure></body>`;
    expect(pageImage(pmc, "https://pmc.ncbi.nlm.nih.gov/articles/PMC1/")).toBe("https://cdn.ncbi.nlm.nih.gov/pmc/blobs/1/fig1.jpg");
  });

  test("epubCover: cover-image property, else <meta name=cover>, else an image named cover", () => {
    const manifest = (item: string, meta = "") =>
      `<package><metadata><dc:title>B</dc:title>${meta}</metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>${item}</manifest><spine><itemref idref="c1"/></spine></package>`;
    const img = { "OEBPS/images/front.png": PNG };
    expect(epubCover(epub(manifest('<item id="x" href="images/front.png" media-type="image/png" properties="cover-image"/>'), img))).toEqual({ ext: "png", data: PNG });
    expect(epubCover(epub(manifest('<item id="pic" href="images/front.png" media-type="image/png"/>', '<meta name="cover" content="pic"/>'), img))?.ext).toBe("png");
    expect(epubCover(epub(manifest('<item id="cover-jpg" href="images/front.png" media-type="image/jpeg"/>'), img))?.ext).toBe("jpg");
    expect(epubCover(epub(manifest('<item id="fig1" href="images/front.png" media-type="image/png"/>'), img))).toBeUndefined();
  });

  test("an EPUB added from a file gets its cover as thumbnail.*; pasted text gets none", async () => {
    const lib = await tempLibrary();
    const path = join(lib.root, "book.epub");
    writeFileSync(
      path,
      epub(
        '<package><metadata><dc:title>Book</dc:title><dc:creator>Ann Author</dc:creator></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="cv" href="cover.png" media-type="image/png" properties="cover-image"/></manifest><spine><itemref idref="c1"/></spine></package>',
        { "OEBPS/cover.png": PNG },
      ),
    );
    const item = await addSource(lib, path);
    expect(item.meta.author).toBe("Ann Author");
    expect(thumbnailFile(item)).toBe(join(item.dir, "thumbnail.png"));
    expect(new Uint8Array(readFileSync(thumbnailFile(item)!))).toEqual(PNG);
    const text = await addText(lib, "# Notes\n\nJust text.");
    expect(thumbnailFile(text)).toBeUndefined();
    expect(await backfillSource(lib, text)).toEqual({ thumbnail: undefined, author: undefined });
  });

  test("backfill remakes a thumbnail that isn't a picture; a good one is kept", async () => {
    const lib = await tempLibrary();
    const path = join(lib.root, "book.epub");
    writeFileSync(
      path,
      epub(
        '<package><metadata><dc:title>Book</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="cv" href="cover.png" media-type="image/png" properties="cover-image"/></manifest><spine><itemref idref="c1"/></spine></package>',
        { "OEBPS/cover.png": PNG },
      ),
    );
    const item = await addSource(lib, path);
    writeFileSync(thumbnailFile(item)!, "<html>404</html>");
    await backfillSource(lib, item);
    expect(new Uint8Array(readFileSync(thumbnailFile(item)!))).toEqual(PNG);
  });
});

test("a PDF or EPUB with a web picture keeps its own cover or first page (F1272)", async () => {
  const { prepareWebPicture } = await import("../src/ingest/thumbnail.ts");
  for (const type of ["pdf", "epub"] as const) {
    expect(await prepareWebPicture({ type, title: "x", picture: "http://127.0.0.1:9/cover.png" } as never)).toBeUndefined();
  }
});
