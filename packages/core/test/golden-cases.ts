import { join } from "node:path";

// The golden sources (golden.test.ts), shared with Ore Cloud's server test (packages/cloud), which must read
// each one into the same doc.md as the Mac (#549).
export const FIX = join(import.meta.dir, "fixtures/intake");

// Both importers see the same saved video for each player. Reusing the talk on unrelated pages
// puts duplicate evidence in the library the retrieval tests search.
export const goldenPlayer = `#!/bin/sh
case "$*" in
  *oreKiteLine*) exit 1 ;;
  *oreGolden02*) cat '${join(FIX, "video/leaf.info.json")}' ;;
  *oreGolden03*) cat '${join(FIX, "video/cup.info.json")}' ;;
  *) cat '${join(FIX, "video/talk.info.json")}' ;;
esac
`;

const HTML = "text/html; charset=utf-8";
// Each golden doc is also a source in the Ask eval (eval/ask.ts): a new one on the same topic as a
// question there can crowd out that question's evidence, so pick a fixture's subject apart from theirs.
// A page whose markup is kept and words rewritten (rewrite-page.ts) is marked `rewritten`: its random
// learning words would crowd out every question's evidence, so the eval leaves it out (REWRITTEN).
export const CASES: { name: string; add: string; serve?: Record<string, [string, string]>; rewritten?: true; paste?: "text" | "html" }[] = [
  { name: "pdf-hazards", add: join(FIX, "files/hazards.pdf") }, // footnotes, powers, hyphens, running heads
  { name: "pdf-outline", add: join(FIX, "files/outline.pdf") }, // the PDF outline as chapters
  { name: "pdf-textbook", add: join(FIX, "files/textbook.pdf") }, // margin notes, numbered headings, lists
  { name: "pdf-glossary", add: join(FIX, "files/glossary.pdf") }, // a margin glossary's definitions (make-glossary-pdf.py)
  { name: "pdf-figures", add: join(FIX, "files/figures.pdf") },
  { name: "pdf-map-soft-mask", add: join(FIX, "files/persian-wars-map.pdf") },
  { name: "pdf-scripts", add: join(FIX, "files/scripts.pdf") }, // Russian, Greek, Japanese, Chinese, Arabic
  { name: "pdf-code", add: join(FIX, "files/code.pdf") }, // code blocks and typewriter words (make-code-pdf.py)
  { name: "epub", add: join(FIX, "files/book.epub") }, // make-book-epub.ts
  { name: "office-word-merged", add: join(FIX, "office/word-merged.docx") },
  { name: "office-rtf-cp1251", add: join(FIX, "office/rtf-cp1251.rtf") },
  { name: "office-slides-table", add: join(FIX, "office/slides-table.pptx") },
  { name: "office-sheets-formula", add: join(FIX, "office/sheets-formula.xlsx") },
  { name: "office-sheets-time", add: join(FIX, "office/sheets-time.xlsx") },
  { name: "office-notebook-attachment", add: join(FIX, "office/notebook-attachment.ipynb") },
  { name: "office-notebook-error", add: join(FIX, "office/notebook-error.ipynb") },
  { name: "office-notebook-html", add: join(FIX, "office/notebook-html.ipynb") },
  { name: "office-notebook-order", add: join(FIX, "office/notebook-order.ipynb") },
  { name: "office-text-relative", add: join(FIX, "office/text-relative.md") },
  { name: "office-word-outline", add: join(FIX, "office/word-outline.docx") },
  { name: "office-word-outline-after-plain", add: join(FIX, "office/word-outline-after-plain.docx") },
  { name: "office-notebook-cell-attachments", add: join(FIX, "office/notebook-cell-attachments.ipynb") },
  { name: "office-text-reference", add: join(FIX, "office/text-reference.md") },
  { name: "epub-front-matter", add: join(FIX, "files/front-matter.epub") }, // make-study-epubs.ts: a publisher's pages before the text, marked
  { name: "word", add: join(FIX, "files/notes.docx") },
  { name: "powerpoint", add: join(FIX, "files/deck.pptx") },
  { name: "rtf-textedit", add: join(FIX, "files/textedit.rtf") },
  { name: "rtf-word", add: join(FIX, "files/word.rtf") },
  { name: "excel", add: join(FIX, "files/vocab.xlsx") },
  { name: "csv", add: join(FIX, "files/verbs.csv") },
  { name: "notebook", add: join(FIX, "files/numpy.ipynb") },
  { name: "notebook-math-table", add: join(FIX, "files/math-table.ipynb") },
  { name: "pdf-symbol-bullets", add: join(FIX, "files/symbol-bullets.pdf") },
  { name: "pdf-handout", add: join(FIX, "files/handout.pdf") },
  { name: "pdf-double-spaced", add: join(FIX, "files/double-spaced.pdf") },
  { name: "pdf-journal", add: join(FIX, "files/journal.pdf") },
  { name: "youtube-auto-captions", add: "https://www.youtube.com/watch?v=oreGolden01", serve: { "https://captions.test/talk.en.vtt": ["video/talk.en.vtt", "text/vtt"] } },
  { name: "podcast-player-date", add: "https://overcast.fm/+Sundial", serve: { "https://overcast.fm/+Sundial": ["audio/player-date.html", HTML], "https://audio.test/sundial.wav": ["audio/sundial.wav", "audio/wav"] } },
  { name: "podcast-publisher-language", add: "https://workshop.test/episodes/sundial", serve: { "https://workshop.test/episodes/sundial": ["audio/episode-language.html", HTML], "https://audio.test/sundial.wav": ["audio/sundial.wav", "audio/wav"] } },
  { name: "podcast-player-language", add: "https://pca.st/episode/sundial", serve: { "https://pca.st/episode/sundial": ["audio/episode-language.html", HTML], "https://audio.test/sundial.wav": ["audio/sundial.wav", "audio/wav"] } },
  // Wikipedia (CC BY-SA 4.0) and the Python docs (PSF License) may be shared.
  { name: "web-kite-lines", add: "https://ocw.mit.edu/courses/kites/pages/lines/", serve: {
    "https://ocw.mit.edu/courses/kites/pages/lines/": ["web/kite-lines.html", HTML],
    "https://ocw.mit.edu/courses/kites/lines.vtt": ["video/kite-lines.vtt", "text/vtt"],
  } },
  { name: "web-kite-short", add: "https://ocw.mit.edu/courses/kites/pages/pull/", serve: {
    "https://ocw.mit.edu/courses/kites/pages/pull/": ["web/kite-short.html", HTML],
    "https://ocw.mit.edu/courses/kites/lines.vtt": ["video/kite-lines.vtt", "text/vtt"],
  } },
  { name: "podcast-transistor", add: "https://show.test/65", serve: {
    "https://show.test/65": ["audio/transistor.html", HTML],
    "https://media.transistor.test/5/one.mp3?download=true&src=site": ["audio/sundial.wav", "audio/wav"],
  } },
  { name: "epub-standard-download", add: "https://standardebooks.org/ebooks/ada-marsh/the-small-river", serve: {
    "https://standardebooks.org/ebooks/ada-marsh/the-small-river/downloads/ada-marsh_the-small-river.epub": ["web/standard-download.html", HTML],
    "https://standardebooks.org/ebooks/ada-marsh/the-small-river/downloads/ada-marsh_the-small-river.epub?download-token=1": ["files/small-river.epub", "application/epub+zip"],
  } },
  { name: "pasted-subject-only", add: join(FIX, "files/subject-only.txt"), paste: "text" },
  { name: "web-nice", add: "https://www.nice.org.uk/guidance/ng1", serve: {
    "https://www.nice.org.uk/guidance/ng1": ["web/nice-overview.html", HTML],
    "https://www.nice.org.uk/guidance/ng1/chapter/Recommendations": ["web/nice-recommendations.html", HTML],
    "https://www.nice.org.uk/guidance/ng1/chapter/Context": ["web/nice-context.html", HTML],
  } },
  { name: "web-research-square", add: "https://www.researchsquare.com/article/rs-1/v1", serve: {
    "https://www.researchsquare.com/article/rs-1/v1": ["web/research-square.html", HTML],
    "https://assets-eu.researchsquare.com/files/rs-1/v1/0590.png": ["files/saved-lesson/figure.png", "binary/octet-stream"],
  } },
  { name: "web-soft-hyphens", add: "https://example.org/breaks", serve: { "https://example.org/breaks": ["web/soft-hyphens.html", HTML] } },
  { name: "web-wikipedia", add: "https://en.wikipedia.org/wiki/Spaced_repetition", serve: { "https://en.wikipedia.org/wiki/Spaced_repetition": ["web/wikipedia.html", HTML] } },
  { name: "web-hn-thread", add: "https://news.ycombinator.com/item?id=11408447", serve: { "https://news.ycombinator.com/item?id=11408447": ["web/hn-thread.html", HTML] }, rewritten: true },
  { name: "web-speakerdeck", add: "https://speakerdeck.com/jennybc/how-to-name-files", serve: { "https://speakerdeck.com/jennybc/how-to-name-files": ["web/speakerdeck.html", HTML] }, rewritten: true },
  { name: "web-discourse", add: "https://meta.discourse.org/t/discourse-new-user-guide/96331", serve: { "https://meta.discourse.org/t/discourse-new-user-guide/96331": ["web/discourse-topic.html", HTML] }, rewritten: true },
  { name: "web-arxiv-paper", add: "https://arxiv.org/html/2401.00002", serve: { "https://arxiv.org/html/2401.00002": ["web/paper-citations.html", HTML] } },
  { name: "web-arxiv-sections", add: "https://arxiv.org/html/2401.00003", serve: { "https://arxiv.org/html/2401.00003": ["web/paper-sections.html", HTML] } },
  { name: "web-arxiv-parts", add: "https://arxiv.org/html/2401.00004", serve: { "https://arxiv.org/html/2401.00004": ["web/paper-parts.html", HTML] } },
  { name: "web-worked-examples", add: "https://example.org/cake", serve: { "https://example.org/cake": ["web/worked-examples.html", HTML] } },
  { name: "web-formula-pictures", add: "https://example.org/folding", serve: { "https://example.org/folding": ["web/formula-pictures.html", HTML] } },
  { name: "web-sequence", add: "https://example.com/courseware/cup", serve: { "https://example.com/courseware/cup": ["web/sequence.html", HTML], "https://captions.test/cup.vtt": ["video/cup.vtt", "text/vtt"], "https://example.com/assets/courseware/cup-curve.png": ["files/screenshot.png", "image/png"] } },
  { name: "web-lesson-video", add: "https://example.com/notebook", serve: { "https://example.com/notebook": ["web/lesson-video.html", HTML], "https://captions.test/leaf.vtt": ["video/leaf.vtt", "text/vtt"] } },
  { name: "web-academy-lesson", add: "https://academy.claude.com/courses/ai-fluency-framework-foundations/introduction-to-ai-fluency", serve: { "https://academy.claude.com/courses/ai-fluency-framework-foundations/introduction-to-ai-fluency": ["web/academy-lesson.html", HTML], "https://academy.claude.com/assets/v1/content/courses/ai-fluency-framework-foundations/lessons/01-introduction-to-ai-fluency/index-lyovv4rv.js": ["web/academy-lesson.js", "text/javascript"], "https://captions.test/talk.en.vtt": ["video/talk.en.vtt", "text/vtt"] }, rewritten: true },
  // A ChatGPT answer pasted as HTML (ore add --stdin --html), written for Ore in the shape its page copies.
  { name: "pasted-chatgpt", add: join(FIX, "files/chatgpt-copy.html"), paste: "html", serve: { "https://images.example.org/starter-rise.png": ["files/screenshot.png", "image/png"] } },
  { name: "web-python-docs", add: "https://docs.python.org/3/tutorial/classes.html", serve: { "https://docs.python.org/3/tutorial/classes.html": ["web/docs-python.html", HTML] } },
];
