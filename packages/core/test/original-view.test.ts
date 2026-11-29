import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseHTML } from "linkedom";
import { addSource, reimportSource, undoReimport } from "../src/ingest/index.ts";
import { sourceFile } from "../src/items.ts";
import { originalViewFile, savedHtmlView, writeOriginalView } from "../src/original-view.ts";
import { tempLibrary } from "./helpers.ts";

const fixture = join(import.meta.dir, "fixtures/intake/files/saved-lesson");
// The combined suite includes happy-dom app tests. Intake itself runs without browser globals.
const globals = globalThis as Record<string, unknown>;
const browserGlobals = { window: globals.window, getComputedStyle: globals.getComputedStyle };
beforeAll(() => { delete globals.window; delete globals.getComputedStyle; });
afterAll(() => { for (const [key, value] of Object.entries(browserGlobals)) if (value !== undefined) globals[key] = value; });
const roots: string[] = [];
afterEach(() => { for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true }); });
async function setup(extra = "") {
  const lib = await tempLibrary();
  const input = mkdtempSync(join(tmpdir(), "ore-original-view-"));
  roots.push(lib.root, input);
  cpSync(fixture, join(input, "page"), { recursive: true });
  const path = join(input, "page/lesson.html");
  writeFileSync(path, readFileSync(path, "utf8").replace("</article>", `${extra}</article>`));
  return { lib, input, path };
}
function view(dir: string) {
  const path = join(dir, "original-view.html");
  expect(existsSync(path)).toBe(true);
  return { path, document: parseHTML(readFileSync(path, "utf8")).document };
}
function linked(page: string, ref: string) {
  const path = fileURLToPath(new URL(ref, pathToFileURL(page)));
  expect(path.startsWith(dirname(page) + sep)).toBe(true);
  return path;
}

test("F684: the offline original resolves its figure and preserves the captured bytes through reimport", async () => {
  const { lib, input, path } = await setup();
  const bytes = readFileSync(path);
  const picture = readFileSync(join(dirname(path), "figure.png"));
  const item = await addSource(lib, path);
  const first = view(item.dir);
  expect(readFileSync(linked(first.path, first.document.querySelector("img")!.getAttribute("src")!))).toEqual(picture);
  expect(readFileSync(sourceFile(item)!)).toEqual(bytes);
  const before = readFileSync(item.docPath);
  rmSync(input, { recursive: true });
  // Rebuild from the kept original and its saved files, even after the viewing HTML was removed.
  rmSync(first.path);
  expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  const again = view(item.dir);
  expect(readFileSync(linked(again.path, again.document.querySelector("img")!.getAttribute("src")!))).toEqual(picture);
  expect(readFileSync(sourceFile(item)!)).toEqual(bytes);
  expect(readFileSync(item.docPath)).toEqual(before);
});

test("F684: local names cannot overwrite Ore files and references outside the page folder stay as written", async () => {
  const { lib, input, path } = await setup(`<object data="source.html"></object><img id="thumb" src="thumbnail.png"><img id="assets" src="assets/figure.png"><a id="parent" href="../outside.txt">outside</a><a id="symlink" href="escape.txt">escape</a><a id="missing" href="missing.pdf">missing</a>`);
  writeFileSync(join(dirname(path), "source.html"), "A different file, never Ore's original.");
  cpSync(join(dirname(path), "figure.png"), join(dirname(path), "thumbnail.png"));
  mkdirSync(join(dirname(path), "assets"));
  cpSync(join(dirname(path), "figure.png"), join(dirname(path), "assets/figure.png"));
  writeFileSync(join(input, "outside.txt"), "Outside the page folder");
  symlinkSync(join(input, "outside.txt"), join(dirname(path), "escape.txt"));
  const absolute = pathToFileURL(join(input, "outside.txt")).href;
  const local = pathToFileURL(join(dirname(path), "figure.png")).href;
  writeFileSync(path, readFileSync(path, "utf8").replace("</article>", `<a id="absolute" href="${absolute}">outside</a><img id="local" src="${local}"></article>`));
  const bytes = readFileSync(path);
  const item = await addSource(lib, path);
  const { document, path: page } = view(item.dir);
  expect(readFileSync(sourceFile(item)!)).toEqual(bytes);
  expect(readFileSync(linked(page, document.querySelector("object")!.getAttribute("data")!), "utf8")).toBe("A different file, never Ore's original.");
  for (const id of ["thumb", "assets", "local"]) expect(readFileSync(linked(page, document.getElementById(id)!.getAttribute("src")!))).toEqual(readFileSync(join(dirname(path), "figure.png")));
  for (const [id, ref] of [["parent", "../outside.txt"], ["absolute", absolute], ["symlink", "escape.txt"], ["missing", "missing.pdf"]]) expect(document.getElementById(id!)!.getAttribute("href")).toBe(ref!);
});

test("F684: stylesheets, nested CSS images, srcset and inline styles keep their local files offline", async () => {
  const { lib, path } = await setup(`<link rel="stylesheet" href="styles/main.css"><img id="responsive" src="figure.png" srcset="figure.png 1x, figure%20two.png 2x"><div id="styled" style="background: url('figure.png')"></div>`);
  mkdirSync(join(dirname(path), "styles"));
  writeFileSync(join(dirname(path), "styles/main.css"), '@import "colors.css"; .figure { background: url("../figure.png"); }');
  writeFileSync(join(dirname(path), "styles/colors.css"), ".figure { color: green }");
  cpSync(join(dirname(path), "figure.png"), join(dirname(path), "figure two.png"));
  const item = await addSource(lib, path);
  const { document, path: page } = view(item.dir);
  const cssPath = linked(page, document.querySelector("link")!.getAttribute("href")!);
  const css = readFileSync(cssPath, "utf8");
  for (const ref of [css.match(/@import "([^"]+)"/)![1]!, css.match(/url\("([^"]+)"\)/)![1]!]) {
    const p = fileURLToPath(new URL(ref, pathToFileURL(cssPath)));
    expect(p.startsWith(item.dir + sep)).toBe(true);
    expect(existsSync(p)).toBe(true);
  }
  for (const candidate of document.getElementById("responsive")!.getAttribute("srcset")!.split(",")) expect(existsSync(linked(page, candidate.trim().split(/\s+/)[0]!))).toBe(true);
  expect(existsSync(linked(page, document.getElementById("styled")!.getAttribute("style")!.match(/url\('([^']+)'\)/)![1]!))).toBe(true);
});

test("F684: reimport and Undo keep the matching viewing copy without changing the original", async () => {
  const { lib, path } = await setup();
  const item = await addSource(lib, path);
  const original = readFileSync(sourceFile(item)!);
  // A hand edit to the original is still read; the derived view must follow it.
  writeFileSync(sourceFile(item)!, original.toString().replace("third day", "fourth day"));
  const changed = await reimportSource(lib, item.meta.id);
  expect(changed.changed).toBe(true);
  expect(readFileSync(view(item.dir).path, "utf8")).toContain("fourth day");
  await undoReimport(lib, item.meta.id, changed.step);
  expect(readFileSync(view(item.dir).path, "utf8")).toContain("third day");
});

test("F684: reimporting an older saved page creates a view without refusing its missing adjacent files", async () => {
  const { lib, path } = await setup();
  const item = await addSource(lib, path);
  for (const name of ["original-view.html", "original-view.json", "original-files"]) rmSync(join(item.dir, name), { recursive: true, force: true });
  expect(originalViewFile(item)).toBeUndefined();
  const before = readFileSync(sourceFile(item)!);
  expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  expect(readFileSync(sourceFile(item)!)).toEqual(before);
  expect(view(item.dir).document.querySelector("img")!.getAttribute("src")).toBe("figure.png");
});

test("F684: list and reader answers offer the viewing copy separately from the kept original", async () => {
  const { lib, path } = await setup();
  const item = await addSource(lib, path);
  for (const args of [["ls"], ["show", item.meta.id]]) {
    const p = Bun.spawn([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], {
      env: { ...process.env, ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" }, stdout: "pipe", stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    expect(code).toBe(0);
    expect(err).toBe("");
    const answer = JSON.parse(out);
    const source = Array.isArray(answer) ? answer[0] : answer;
    expect(source.source_file).toBe(sourceFile(item));
    expect(source.original_view).toBe(originalViewFile(item));
  }
});

test("F684: unchanged reimports reuse the view and re-adding a legacy original supplies its files", async () => {
  const { lib, path } = await setup('<link rel="stylesheet" href="style.css">');
  writeFileSync(join(dirname(path), "style.css"), "body { color: green }");
  const item = await addSource(lib, path);
  const names = readdirSync(join(item.dir, "original-files"));
  const html = readFileSync(view(item.dir).path);
  expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  expect(readdirSync(join(item.dir, "original-files"))).toEqual(names);
  expect(readFileSync(view(item.dir).path)).toEqual(html);
  rmSync(join(item.dir, "original-view.html"));
  rmSync(join(item.dir, "original-view.json"));
  rmSync(join(item.dir, "original-files"), { recursive: true });
  expect((await addSource(lib, path)).meta.id).toBe(item.meta.id);
  const restored = view(item.dir);
  expect(existsSync(linked(restored.path, restored.document.querySelector("img")!.getAttribute("src")!))).toBe(true);
});

test("F684: data srcsets, a remote base, CSS cycles and hostile destination paths stay safe", async () => {
  const { path, input } = await setup();
  const decode = (data: Uint8Array) => new TextDecoder().decode(data);
  writeFileSync(join(dirname(path), "a.css"), '@import "b.css";');
  writeFileSync(join(dirname(path), "b.css"), '@import "a.css";');
  const result = await savedHtmlView('<html><head><link href="a.css"></head><body><img src="figure.png" srcset="figure.png, figure.png"><img src="figure.png" srcset="data:image/png;base64,AAAA 1x, figure.png 2x"></body></html>', path, decode);
  const document = parseHTML(result.html).document;
  const sets = [...document.querySelectorAll("img")].map(el => el.getAttribute("srcset")!);
  expect(sets[0]!.match(/original-files\//g)).toHaveLength(2);
  expect(sets[1]).toStartWith("data:image/png;base64,AAAA 1x, original-files/");
  expect(result.files.filter(f => f.name.endsWith(".css"))).toHaveLength(4); // two raw, two viewing files
  const remote = await savedHtmlView('<html><head><base href="https://example.com/page/"></head><body><img src="figure.png"><img src="figure.png" srcset="figure.png 1x, second.png 2x"><div style="background:url(figure.png)"></div></body></html>', path, decode);
  expect(remote.html).toContain('src="https://example.com/page/figure.png"');
  expect(remote.html).toContain("https://example.com/page/second.png 2x");
  expect(remote.html).toContain("url(https://example.com/page/figure.png)");
  expect(remote.files).toHaveLength(0);
  const destination = join(input, "destination");
  mkdirSync(destination);
  symlinkSync(dirname(path), join(destination, "original-files"));
  expect(() => writeOriginalView(destination, result)).toThrow("inside its source folder");
});

test("F684 review: a page's links are left as written, nothing they point at is copied, and a link to the page itself stays in the copy", async () => {
  const { lib, path } = await setup('<a id="video" href="lecture.mp4">video</a><a id="site" href="index.html">site</a><a id="self" href="lesson.html#b">contents</a><p id="b">b</p>');
  writeFileSync(join(dirname(path), "lecture.mp4"), new Uint8Array(4096));
  writeFileSync(join(dirname(path), "index.html"), '<p>another page</p><img src="figure.png">');
  const item = await addSource(lib, path);
  const { document } = view(item.dir);
  expect(document.querySelector("#video")!.getAttribute("href")).toBe("lecture.mp4");
  expect(document.querySelector("#site")!.getAttribute("href")).toBe("index.html");
  expect(document.querySelector("#self")!.getAttribute("href")).toBe("original-view.html#b");
  // Only the figure the page shows was copied: no video, no second page.
  expect(readdirSync(join(item.dir, "original-files")).map((f) => f.split(".").pop())).toEqual(["png"]);
});

test("F684 review: a page with no <head> still says its copy is UTF-8", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-original-view-"));
  roots.push(dir);
  const path = join(dir, "bare.html");
  const html = '<!doctype html><meta charset="windows-1252"><title>café</title><p>x';
  writeFileSync(path, html);
  const v = await savedHtmlView(html, path, (b) => new TextDecoder().decode(b));
  expect(v.html).toMatch(/<meta charset="utf-8">/i);
  expect(v.html).not.toContain("windows-1252");
});

test("F684 review: the same page added again writes no second set of files", async () => {
  const { lib, path } = await setup('<link rel="stylesheet" href="style.css">');
  writeFileSync(join(dirname(path), "style.css"), "body { color: green }");
  const item = await addSource(lib, path);
  const names = readdirSync(join(item.dir, "original-files")).sort();
  for (let i = 0; i < 3; i++) expect((await addSource(lib, path)).meta.id).toBe(item.meta.id);
  expect(readdirSync(join(item.dir, "original-files")).sort()).toEqual(names);
});
