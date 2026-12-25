import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The intake grid (D96): every content type Ore imports, against every way an import goes wrong.
// Each cell names the test that covers it (a unique part of its title), or says "n/a" (the type can't
// have it) or "gap: why" (a known hole, so it is seen, not forgotten). A new type gets a row, a new
// hazard gets a column, and an empty cell or a test name that matches nothing fails here.
// When an import bug turns up, its test fills the cell it fell through. What to fill next: grep "gap:" here.

const HAZARDS = [
  "title", // the content's own title, never the site's name, a file name or a tool's default
  "author",
  "date",
  "text", // the whole thing, phrases from start to end
  "headings",
  "images",
  "code",
  "tables",
  "math",
  "language", // text in another script: Arabic, Russian, Japanese
  "junk", // what isn't the content (a wall, a bot check, an empty or broken file) is refused with the next step
] as const;
type Hazard = (typeof HAZARDS)[number];
type Cell = string; // a test title (or a unique part of one), "n/a", or "gap: <why>"
type Row = Record<Hazard, Cell>;

const na = "n/a";
const SEQUENCE = "Open edX: read every tab in order";
const WEB_JUNK = "a bot check is never saved as the page";
const LANG = "other languages and scripts";
const TABLES = "embedded videos become a link where they stood; tables";
const VEGA = "a chart the page draws with Vega (Altair)";
const MATHML = "MathML formulas are imported once";
const MATRIX = "adjacent MathML tables in one matrix keep their rows and columns";
const RELATED_WORK = "a paper keeps its numbered Related Work section and paragraph";
const VIDEO_FILE = "article video files become safe links with their poster and caption";
const FOLD_OUT = "fold-out boxes and sections named with a link-box word keep their text";
const NEWSLETTER_PROSE = "a newsletter keeps the linked paragraphs that introduce its subject";
const SPACE = "comes in as its article, under the link he added";

const GRID: Record<string, Row> = {
  // Web pages
  Essay: { title: "essay", author: "gap: Paul Graham's pages name no author the extractor reads", date: "essay", text: "F954: an essay's plain", headings: na, images: na, code: na, tables: na, math: na, language: LANG, junk: "F2307: an interrupted article offers Browser tab" },
  "Blog with images and code": { title: "blog with diagrams and code", author: "a blog whose byline is only in its head", date: "blog with diagrams and code", text: "blog with two kinds of footnotes", headings: "blog with diagrams and code", images: "a page's images are saved beside it", code: "blog with diagrams and code", tables: TABLES, math: "inline math becomes", language: LANG, junk: "an old article that redirects to a page of links" },
  "Docs site": { title: "docs with code (MDN)", author: na, date: "docs with code (MDN)", text: "docs with code (Python)", headings: "docs with code (Python)", images: na, code: "docs with code (Python)", tables: "a <table> shown as code stays code", math: na, language: LANG, junk: WEB_JUNK },
  "Page whose share picture is one of its own": { title: "a page's own share picture (og:image) stays in the article", author: "a page's own share picture (og:image) stays in the article", date: "a page's own share picture (og:image) stays in the article", text: "a page's own share picture (og:image) stays in the article", headings: na, images: "a page's own share picture (og:image) stays in the article", code: na, tables: na, math: na, language: na, junk: WEB_JUNK },
  "Page with fold-out boxes, drawings and a date only on screen": { title: FOLD_OUT, author: na, date: FOLD_OUT, text: FOLD_OUT, headings: FOLD_OUT, images: FOLD_OUT, code: na, tables: na, math: na, language: na, junk: FOLD_OUT },
  "Page whose figures its script draws": { title: "a figure drawn by the page's script (a canvas, an empty drawing box) leaves a line", author: na, date: na, text: "a figure drawn by the page's script (a canvas, an empty drawing box) leaves a line", headings: na, images: "a figure drawn by the page's script (a canvas, an empty drawing box) leaves a line", code: na, tables: na, math: na, language: na, junk: WEB_JUNK },
  Wikipedia: { title: "Wikipedia", author: "Wikipedia", date: "Wikipedia", text: "Wikipedia", headings: "Wikipedia", images: "Wikipedia", code: na, tables: "a table nested in a cell", math: "Wikipedia's formulas", language: LANG, junk: WEB_JUNK },
  Newsletter: { title: "newsletter (Substack)", author: "newsletter (Substack)", date: "newsletter (Substack)", text: NEWSLETTER_PROSE, headings: "newsletter (Substack)", images: "newsletter (Substack)", code: na, tables: na, math: na, language: LANG, junk: "F955: a Substack post's embedded tweet is a quote" },
  Tutorial: { title: "tutorial", author: "tutorial", date: "tutorial", text: "tutorial", headings: "tutorial", images: "tutorial", code: "tutorial", tables: na, math: "a Pandoc or Quarto page's formulas", language: LANG, junk: WEB_JUNK },
  "Page with MathML annotations": { title: MATHML, author: MATHML, date: MATHML, text: MATHML, headings: MATHML, images: na, code: na, tables: na, math: MATHML, language: na, junk: WEB_JUNK },
  "Page with split MathML matrices": { title: MATRIX, author: MATRIX, date: MATRIX, text: MATRIX, headings: MATRIX, images: na, code: na, tables: na, math: MATRIX, language: na, junk: WEB_JUNK },
  "Page with charts drawn by its scripts (Vega, Altair)": { title: VEGA, author: na, date: na, text: VEGA, headings: na, images: VEGA, code: na, tables: na, math: na, language: na, junk: VEGA },
  "Forum thread": { title: "a forum thread (Hacker News)", author: "a forum thread (Hacker News)", date: "a forum thread (Hacker News)", text: "a forum thread (Hacker News)", headings: "a forum topic (Discourse)", images: "a forum topic (Discourse)", code: na, tables: na, math: na, language: LANG, junk: WEB_JUNK },
  "Page built in the browser (Notion)": { title: "a page built in the browser (Notion) comes in as its visible text", author: na, date: na, text: "a page built in the browser (Notion) comes in as its visible text", headings: "a Notion page keeps its headings, images, code and tables", images: "a Notion page keeps its headings, images, code and tables", code: "a Notion page keeps its headings, images, code and tables", tables: "a Notion page keeps its headings, images, code and tables", math: na, language: LANG, junk: "a page built in the browser (Notion) says to paste it" },
  "Shared AI chat (Claude)": { title: "a chat shared from Claude comes in from the tab", author: "a chat shared from Claude comes in from the tab", date: "a chat shared from Claude comes in from the tab", text: "a chat shared from Claude comes in from the tab", headings: "a chat shared from Claude comes in from the tab", images: "gap: no shared chat with an image saved yet; its visuals and files are not in the shared copy", code: "gap: no shared chat with code saved yet", tables: "a chat shared from Claude comes in from the tab", math: "gap: no shared chat with a formula saved yet", language: LANG, junk: "a shared chat's link on its own is a page built in the browser" },
  "Signed-in page (Medium, NYT, X, Reddit)": { title: "a signed-in article comes in from the tab's HTML", author: "gap: not checked on a tab capture", date: "gap: not checked on a tab capture", text: "a signed-in article comes in from the tab's HTML", headings: na, images: na, code: na, tables: na, math: na, language: LANG, junk: "links Ore can't read yet say why at once" },
  "Hugging Face Space that is an article": { title: SPACE, author: "gap: a Distill-style page names its authors in a JSON block Ore doesn't read", date: "gap: a Distill-style page's date is in that same JSON block", text: SPACE, headings: SPACE, images: SPACE, code: SPACE, tables: na, math: na, language: na, junk: "a frame that leads anywhere else is not followed" },
  "arXiv paper": { title: "arXiv abstract link", author: "arXiv abstract link", date: na, text: RELATED_WORK, headings: RELATED_WORK, images: "arXiv abstract link", code: na, tables: na, math: "arXiv abstract link", language: na, junk: RELATED_WORK },
  "GitHub repo or file": { title: "GitHub file link reads the raw file", author: "GitHub repo reads its README", date: na, text: "GitHub repo reads its README", headings: "GitHub file link reads the raw file", images: "GitHub repo reads its README", code: "GitHub link to a code file reads it as code", tables: na, math: na, language: LANG, junk: "a link that isn't the web, or is cut off" },
  "Google Docs and Slides": { title: "a public Google Doc is titled by its name", author: "Word: headings, lists, tables, title and author", date: na, text: "nbviewer and Google links", headings: "Word: headings, lists, tables, title and author", images: "Word: images are saved with the source", code: na, tables: "Word: headings, lists, tables, title and author", math: na, language: na, junk: "a private Google Doc's sign-in page is refused" },
  "Open edX sequence": { title: SEQUENCE, author: na, date: na, text: SEQUENCE, headings: SEQUENCE, images: "gap: a figure shared across tabs", code: "gap: an exercise with code", tables: "gap: a table in a tab", math: "gap: a formula in a tab", language: "gap: a translated lesson", junk: "Open edX refuses an unreadable tab" },
  "Course page and lessons": { title: "lessons come in page order", author: "course page: junk metadata is dropped", date: "course page: junk metadata is dropped", text: "a Claude Academy lesson: its page's text and its video's transcript", headings: "numbered course sections survive ids made from their heading words", images: "the course page's own picture becomes the course's cover", code: na, tables: na, math: na, language: na, junk: "lessons come in page order, once each, without the start button" },
  "Page with a video": { title: "keeps the page's text, then the transcript", author: "a lesson with a VideoObject keeps the transcript and the written exercise", date: "a lesson with a VideoObject keeps the transcript and the written exercise", text: "a lesson with a VideoObject keeps the transcript and the written exercise", headings: "a lesson with a VideoObject keeps the transcript and the written exercise", images: na, code: na, tables: na, math: na, language: na, junk: "a page that only wraps its video is the video" },
  "Article with video files": { title: VIDEO_FILE, author: VIDEO_FILE, date: VIDEO_FILE, text: VIDEO_FILE, headings: VIDEO_FILE, images: VIDEO_FILE, code: na, tables: na, math: na, language: na, junk: VIDEO_FILE },
  "Saved web page (.html file)": { title: "a title is one line", author: "F684: a saved HTML page keeps an offline viewing copy as well as its complete reading text", date: "F684: a saved HTML page keeps an offline viewing copy as well as its complete reading text", text: "a title is one line", headings: "F684: a saved HTML page keeps an offline viewing copy as well as its complete reading text", images: "a saved web page read again from its kept copy keeps the pictures it saved", code: "F684: a saved HTML page keeps an offline viewing copy as well as its complete reading text", tables: na, math: na, language: LANG, junk: "an empty HTML file explains how to save readable content" },
  "Slides online (Speaker Deck)": { title: "slides online (Speaker Deck)", author: "slides online (Speaker Deck)", date: "slides online (Speaker Deck)", text: "slides online (Speaker Deck)", headings: "slides online (Speaker Deck)", images: "slides online (Speaker Deck)", code: na, tables: na, math: na, language: na, junk: WEB_JUNK },
  "RSS or Atom feed (Follow)": { title: "Atom: title, site, posts newest first", author: "RSS 2.0: CDATA titles, dc:creator", date: "RSS 2.0: CDATA titles, dc:creator", text: "opening reads it without listing it", headings: na, images: "Atom: title, site, posts newest first", code: na, tables: na, math: na, language: na, junk: "finds the feed a page names" },
  "Atom feed with inherited bases": { title: "feed intake resolves inherited", author: "feed intake resolves inherited", date: "feed intake resolves inherited", text: "feed intake resolves inherited", headings: na, images: "feed intake resolves inherited", code: na, tables: na, math: na, language: na, junk: na },
  "RSS feed with declared encoding": { title: "feed intake decodes declared", author: "feed intake decodes declared", date: "feed intake decodes declared", text: "feed intake decodes declared", headings: na, images: na, code: na, tables: na, math: na, language: "feed intake decodes declared", junk: na },
  "RSS GUID fallback": { title: "feed intake uses permalink GUIDs", author: na, date: na, text: "feed intake uses permalink GUIDs", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "feed intake uses permalink GUIDs" },
  "Atom text constructs": { title: "feed intake preserves plain Atom titles", author: na, date: na, text: "feed intake preserves plain Atom titles", headings: na, images: na, code: "feed intake preserves plain Atom titles", tables: na, math: na, language: na, junk: na },
  "Prefixed Atom feed": { title: "feed intake discovers and refreshes prefixed Atom", author: "feed intake discovers and refreshes prefixed Atom", date: "feed intake discovers and refreshes prefixed Atom", text: "feed intake discovers and refreshes prefixed Atom", headings: na, images: "feed intake discovers and refreshes prefixed Atom", code: na, tables: na, math: na, language: na, junk: "Add recognises a prefixed Atom link" },

  // Video
  "YouTube video": { title: "YouTube: title, channel and date", author: "YouTube: title, channel and date", date: "YouTube: title, channel and date", text: "VTT rolling captions", headings: "YouTube: title, channel and date", images: "pageImage: og:image first", code: na, tables: na, math: na, language: "a video in another language reads its own captions", junk: "links Ore can't read yet say why at once" },
  "Other video sites (TED, Vimeo)": { title: "TED (any yt-dlp site)", author: "TED (any yt-dlp site)", date: "TED (any yt-dlp site)", text: "TED (any yt-dlp site)", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "a near-empty page (a video site's shell) is refused" },
  "Video with no captions": { title: "a YouTube video with no captions is heard", author: "a YouTube video with no captions is heard", date: "a YouTube video with no captions is heard", text: "a YouTube video with no captions is heard", headings: "a YouTube video with no captions is heard", images: na, code: na, tables: na, math: na, language: "speech in a language the Mac has no model for says so", junk: "a video a page only embeds is never downloaded" },
  "Video file (.mp4, .mov)": { title: "a video file over 200 MB is heard where it lies", author: na, date: na, text: "a video file over 200 MB is heard where it lies", headings: na, images: na, code: na, tables: na, math: na, language: "gap: a file's language isn't known, so it is heard in the Mac's", junk: "an older macOS and silence each say what to do" },
  "YouTube playlist": { title: "Claude Academy courses and lessons and YouTube playlists are courses", author: na, date: na, text: "a changed YouTube playlist keeps lesson identity, order and complete transcripts", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "links Ore can't read yet say why at once" },

  // Audio
  "Podcast episode (Apple Podcasts)": { title: "an Apple Podcasts episode", author: "an Apple Podcasts episode", date: "an Apple Podcasts episode", text: "an Apple Podcasts episode", headings: na, images: na, code: na, tables: na, math: na, language: "a Spanish show on Apple Podcasts is heard in Spanish", junk: "a podcast feed asks for one episode" },
  "Podcast episode (Apple Podcasts, past the lookup's newest 200)": { title: "an episode on Apple Podcasts older than the lookup's last 200", author: "an episode on Apple Podcasts older than the lookup's last 200", date: "an episode on Apple Podcasts older than the lookup's last 200", text: "an episode on Apple Podcasts older than the lookup's last 200", headings: na, images: na, code: na, tables: na, math: na, language: "gap: the feed's language is read but not checked for an older episode", junk: "an episode on Apple Podcasts older than the lookup's last 200" },
  "Spotify episode": { title: "a Spotify episode: the same episode's audio", author: "a Spotify episode: the same episode's audio", date: "a Spotify episode: the same episode's audio", text: "a Spotify episode: the same episode's audio", headings: na, images: na, code: na, tables: na, math: na, language: "a Spotify episode is heard in its feed's language", junk: "a Spotify-only show says so" },
  "Episode page (other players)": { title: "another player's episode page", author: "another player's episode page", date: "a podcast player's episode keeps its published date", text: "an audio file becomes a timed transcript", headings: na, images: na, code: na, tables: na, math: na, language: "a podcast player's episode uses its declared spoken language", junk: "links Ore can't read yet say why at once" },
  "Episode page (a show's or publisher's own site)": { title: "an episode takes its nearest heading before the player", author: "a publisher's episode page", date: "a publisher's episode page", text: "a podcast host's episode with audio and video downloads keeps its audio and timed transcript", headings: na, images: na, code: na, tables: na, math: na, language: "a publisher's episode is heard in its declared spoken language", junk: "a podcast industry news story with one embedded clip stays an article" },
  "Audio link or file": { title: "an audio file's own title, artist and chapters come in", author: "an audio file's own title, artist and chapters come in", date: "an audio file's own date tags", text: "an audio file becomes a timed transcript", headings: "an audio file's own title, artist and chapters come in", images: na, code: na, tables: na, math: na, language: "gap: a file's language isn't known, so it is heard in the Mac's", junk: "an older macOS and silence each say what to do" },
  // The book's own text stays as its EPUB gave it (the EPUB rows): the recording only lends its times.
  "Audiobook on a book (docs/design/audiobook-sync.md)": { title: na, author: na, date: na, text: "an audiobook lends a book its times: every word read is timed", headings: na, images: na, code: na, tables: na, math: na, language: "gap: only English has been matched; a language Apple's speech engine has no model for is refused by the transcriber's own message", junk: "another book's recording is refused with the next step, and nothing is kept" },

  // Files
  PDF: { title: "PDF: title from page 1", author: "PDF: the author from its metadata", date: na, text: "PDF: a textbook page without its margin notes", headings: "PDF: its outline (bookmarks) makes the chapters, though the headings are set in the body's size", images: "PDF: a map with a soft mask keeps its colours", code: "PDF: a programming book's code keeps its lines and indents", tables: "PDF: tables and display formulas read by the page reader", math: "PDF: a paragraph's inline formulas come from the page reader", language: "PDF in other scripts", junk: "a damaged or locked PDF says what to do" },
  "Scanned PDF": { title: "a scanned PDF is read page by page, titled by its first heading", author: na, date: na, text: "a scanned PDF is read page by page", headings: "a scanned PDF is read page by page", images: "a scanned PDF decodes its JPEG 2000 images and JBIG2 masks", code: na, tables: na, math: na, language: "a screenshot in Japanese: its lines join without spaces", junk: "an image with no text is refused" },
  "EPUB added again": { title: "the same EPUB after extraction changes", author: na, date: na, text: "the same EPUB after extraction changes", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "a broken original elsewhere cannot block" },
  "EPUB pull quotes": { title: "EPUB: marked pull quotes", author: "EPUB: marked pull quotes", date: na, text: "EPUB: marked pull quotes", headings: "EPUB: marked pull quotes", images: na, code: na, tables: na, math: na, language: "EPUB: marked pull quotes", junk: na },
  EPUB: { title: "epub file → chapters in spine order", author: "epub file → chapters in spine order", date: "EPUB: the book's date", text: "epub file → chapters in spine order", headings: "epub file → chapters in spine order", images: "EPUB: an illustration on its own page after the text begins stays in the book", code: "EPUB: an example in <pre> with no <code> is a code block", tables: "EPUB: a table keeps the pictures in its cells", math: "EPUB: MathML comes in as formulas", language: na, junk: "EPUB: an unresolved spine chapter refuses the whole import with a next step" },
  Word: { title: "Word: a never-titled file", author: "Word: headings, lists, tables, title and author", date: na, text: "Word: headings, lists, tables, title and author", headings: "office-12: Word outline levels become reader headings", images: "Word: images are saved with the source", code: "Word: code keeps its lines and indent, fenced", tables: "office-01: Word merged cells keep outcomes in their columns", math: "office-03: Word equations come in as formulas", language: na, junk: "adding a file again repairs a missing original without replacing learning records" },
  PowerPoint: { title: "PowerPoint: each slide's title", author: "PowerPoint: each slide's title", date: na, text: "PowerPoint: package-root notes preserve content and highlights on reimport", headings: "PowerPoint: each slide's title", images: "PowerPoint: each slide's pictures after its text", code: na, tables: "office-04: PowerPoint native tables keep their rows and columns", math: na, language: na, junk: "office-13: PowerPoint refuses a missing listed slide without saving a source" },
  "Notebook (.ipynb)": { title: "notebook: a # comment in code is not the title", author: na, date: na, text: "office-10: notebook output figures and explanations keep execution order", headings: "notebook: Markdown cells", images: "office-08: notebook Markdown attachments are saved as usable images", code: "notebook: Markdown cells", tables: "office-09: notebook errors and HTML-only results survive import", math: "notebook: inline $ math in its Markdown becomes the reader's own form", language: na, junk: "an unreadable file type says which ones work" },
  "Subtitles (.srt, .vtt)": { title: "subtitles: a timed transcript", author: na, date: na, text: "subtitles: a timed transcript", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "an unreadable file type says which ones work" },
  "Book or standard as plain text (.txt)": { title: "a book as plain text has its chapters as its outline", author: "a book as plain text has its chapters as its outline", date: "gap: a Gutenberg header's Release Date is the e-book's, not the book's, so none is kept", text: "a book as plain text has its chapters as its outline", headings: "a standard as paged plain text has its sections as its outline", images: na, code: "a standard as paged plain text has its sections as its outline", tables: "gap: a table drawn in columns stays a drawing in a code block, not a table", math: na, language: "text originals retain their input bytes and declared encoding", junk: "Markdown saved as .txt is left as written" },
  "Page of preformatted text (an RFC)": { title: "a page that is all preformatted text (an RFC)", author: "gap: an RFC names its authors in a column of its header block", date: "gap: an RFC's date is in its header block", text: "a page that is all preformatted text (an RFC)", headings: "a page that is all preformatted text (an RFC)", images: na, code: "a page that is all preformatted text (an RFC)", tables: na, math: na, language: na, junk: WEB_JUNK },
  "Markdown or text file": { title: "a # comment in fenced code is not the title", author: "a Markdown note's own frontmatter (Obsidian)", date: "a Markdown note's own frontmatter (Obsidian)", text: "a Markdown note's own frontmatter (Obsidian)", headings: "a Markdown note's own frontmatter (Obsidian)", images: "office-11: a Markdown file saves its adjacent image inside the library", code: "a Markdown note's own frontmatter (Obsidian)", tables: na, math: "a Markdown file's inline $ math becomes the reader's own form", language: "text originals retain their input bytes and declared encoding", junk: "Finder's own files are refused" },
  "Rich Text (.rtf)": { title: "RTF from Word: title, author and date", author: "RTF from Word: title, author and date", date: "RTF from Word: title, author and date", text: "RTF from TextEdit", headings: "RTF from Word: title, author and date", images: "RTF from Word: title, author and date", code: na, tables: "RTF from Word: title, author and date", math: na, language: "office-02: RTF literal bytes use the declared code page", junk: "a damaged or empty RTF file says so" },
  "Spreadsheet (.xlsx, .csv, .tsv)": { title: "Excel: each sheet a table", author: "Excel: each sheet a table", date: na, text: "CSV and TSV: a table", headings: "Excel: each sheet a table", images: "gap: a sheet's charts and pictures aren't kept", code: na, tables: "office-07: Excel clock time wraps at midnight while duration keeps days", math: "office-06: Excel uncached formulas remain visible", language: "Excel: each sheet a table", junk: "office-14: Excel refuses a missing listed worksheet without saving a partial workbook" },
  "Pages, Keynote, Numbers, Kindle, old Word (.doc)": { title: "gap: refused with how to export a copy Ore reads", author: na, date: na, text: "gap: refused with how to export a copy Ore reads", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "Pages, Keynote, Kindle and old Word files say how to save a copy" },
  "Image or screenshot": { title: "a screenshot: its text to read", author: na, date: na, text: "a screenshot: its text to read", headings: "a screenshot: its text to read", images: "a photo with mostly low-confidence text keeps the image and the words, under a line that says to check them", code: na, tables: na, math: na, language: "a screenshot in Japanese: its lines join without spaces", junk: "a failed screenshot band refuses the partial text and saves no source" },
  "Pasted text": { title: "pasted text → Markdown source titled by its heading", author: "a Markdown note's own frontmatter (Obsidian)", date: "a Markdown note's own frontmatter (Obsidian)", text: "pasted text → Markdown source titled by its heading", headings: na, images: "pasted Markdown's images are saved beside it", code: "a # comment in fenced code is not the title", tables: "pasted text that starts with code, a quote, a list, a table, a rule or a picture is named by its first words", math: na, language: na, junk: "pasted text → Markdown source titled by its heading" },
  "Pasted page (a ChatGPT answer, a selection)": { title: "a pasted ChatGPT answer keeps", author: na, date: na, text: "a pasted ChatGPT answer keeps", headings: "a pasted ChatGPT answer keeps", images: "a pasted ChatGPT answer keeps", code: "a pasted ChatGPT answer keeps", tables: "a pasted ChatGPT answer keeps", math: "a pasted ChatGPT answer keeps", language: na, junk: "pasted text → Markdown source titled by its heading" },
  "Browser tab": { title: "a signed-in article comes in from the tab's HTML", author: na, date: na, text: "a signed-in article comes in from the tab's HTML", headings: na, images: na, code: na, tables: na, math: na, language: na, junk: "a tab still showing a sign-in says to sign in there" },
};

/** Every test title in core's tests, plus the named cases of table-driven ones (`name: "…"`, the golden ones kept in golden-cases.ts). */
function titles(): string[] {
  const dir = import.meta.dir;
  const out: string[] = [];
  for (const f of readdirSync(dir).filter((f) => (f.endsWith(".test.ts") && f !== "intake-grid.test.ts") || f === "golden-cases.ts")) {
    const src = readFileSync(join(dir, f), "utf8");
    for (const m of src.matchAll(/\btest\(\s*(["'`])((?:\\.|(?!\1).)*)\1/g)) out.push(m[2]!.replace(/\\(.)/g, "$1"));
    for (const m of src.matchAll(/\bname: "((?:\\.|[^"])*)"/g)) out.push(m[1]!.replace(/\\(.)/g, "$1"));
  }
  return out;
}

describe("intake grid", () => {
  const all = titles();

  test("every content type has a cell for every hazard", () => {
    const empty = Object.entries(GRID).flatMap(([type, row]) => HAZARDS.filter((h) => !row[h]?.trim()).map((h) => `${type} × ${h}`));
    expect(empty).toEqual([]);
  });

  test("every cell names one test that exists, or says n/a or gap: why", () => {
    const bad: string[] = [];
    for (const [type, row] of Object.entries(GRID))
      for (const h of HAZARDS) {
        const c = row[h];
        if (c === na || /^gap: \S/.test(c)) continue;
        const hits = all.filter((t) => t === c).length || all.filter((t) => t.includes(c)).length;
        if (hits !== 1) bad.push(`${type} × ${h}: "${c}" matches ${hits} tests`);
      }
    expect(bad).toEqual([]);
  });
});
