// A big EPUB for the stress bench's import step: `chapters` chapters of generated text (~50 KB each), with a
// contents page and headings, zipped as a real book is. Text written here, so it can be shared.
import { strToU8, zipSync } from "fflate";

export function stressEpub(chapters = 120): Uint8Array {
  let seed = 11;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const W = ["memory", "retrieval", "spacing", "practice", "the", "of", "a", "recall", "learner", "test", "forgetting", "schema"];
  const sentence = () => Array.from({ length: 12 }, () => W[Math.floor(rnd() * W.length)]).join(" ") + ".";
  const page = (title: string, body: string) =>
    `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head><body>${body}</body></html>`;
  const files: Record<string, Uint8Array> = {
    mimetype: strToU8("application/epub+zip"),
    "META-INF/container.xml": strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
  };
  const ids = Array.from({ length: chapters }, (_, i) => `c${i + 1}`);
  for (const [i, id] of ids.entries()) {
    const sections = Array.from({ length: 5 }, (_, s) => `<h2>${i + 1}.${s + 1} On ${W[s % W.length]}</h2>${Array.from({ length: 16 }, () => `<p>${Array.from({ length: 4 }, sentence).join(" ")}</p>`).join("")}`);
    files[`OEBPS/${id}.xhtml`] = strToU8(page(`Chapter ${i + 1}`, `<h1>Chapter ${i + 1}</h1>${sections.join("")}`));
  }
  files["OEBPS/nav.xhtml"] = strToU8(page("Contents", `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${ids.map((id, i) => `<li><a href="${id}.xhtml">Chapter ${i + 1}</a></li>`).join("")}</ol></nav>`));
  files["OEBPS/content.opf"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:5b0c1d3e-0000-4000-8000-00000000057e</dc:identifier><dc:title>An Imported Stress Book</dc:title><dc:creator>Sam Okafor</dc:creator><dc:language>en</dc:language></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${ids.map((id) => `<item id="${id}" href="${id}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest>
<spine>${ids.map((id) => `<itemref idref="${id}"/>`).join("")}</spine></package>`);
  return zipSync(files);
}
