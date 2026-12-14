# Import corpus

Many real files of every kind, imported the way Ore imports them and each held against its original, so a
change to any import shows up on files no fixture covers (D122). The fixtures in `test/fixtures/intake/` and
the goldens test one sample per hazard; this tests breadth: many publishers, many kinds of PDF.

```bash
bun run corpus                        # the open corpus (open.json), fetched once into .corpus/cache
bun run corpus ~/Calibre\ Library     # every file under his own folders, read only
bun run corpus --accept               # save this run as the one later runs compare against
bun run corpus --resume               # go on with a run that stopped
# --jobs 2  --only epub,pdf  --per 40 (a sample spread through each kind)  --timeout 600  --out <dir>
bun packages/core/corpus/lost.ts <original> <doc.md>   # what a doc.md dropped, longest runs first
```

Each file is imported in its own process into a scratch library under the temp folder, deleted after. Nothing
is written beside the files.

## Two corpora
- **Open** (`open.json`): openly licensed files by link and sha256 (IDPF samples, Standard Ebooks, arXiv,
  Apache POI's Office test files, notebooks; Pro Git as a book and a PDF in Chinese, Japanese, Russian and Korean;
  reports, lecture slides, subtitles, plain text, a README, a CSV). Its accepted run is `open-baseline/` in the
  repo, so a PR shows what an import change did to it. A link whose bytes changed fails with its new hash: check
  it and re-pin. Link to bytes that stay put: a release file or a commit's raw file on GitHub (never `master`), a
  publisher's numbered version. Standard Ebooks now sends a download page in place of the file and Project
  Gutenberg rebuilds its files, so neither can be pinned.
- **Private**: his own folders. Copyrighted, never committed: results, docs and the baseline stay in
  `.corpus/` (gitignored). Files whose path names them as his business (tax, bank, medical, résumé, lease…:
  `PERSONAL` in `run.ts`) are left out by name.

## Web pages
`web.json` lists web pages saved on one day (`bun run corpus packages/core/corpus/web.json`), so a run reads the
same bytes while the sites change: each is imported as the page at its address, the way a browser tab's page is.
Openly licensed pages are kept gzipped in `web/` with their accepted run in `web-baseline/`; the rest (`private`)
are copyrighted, so their copies live in `.corpus/web/` (the project's shared files hold them, under
`corpus/web/`) and their accepted run in `.corpus/baseline/`. A page that no longer imports the same is a change
to read, like any file's. To add one, save its HTML, gzip it, and add its address, hash and kind of site. Its pictures are still fetched from the site, so a run offline or after a site moves them shows picture counts change.

## Feeds, videos and podcast episodes
`media.json` lists links to follow or add: feeds (RSS, Atom, JSON Feed, a page naming its feed, a YouTube channel),
videos (YouTube, TED) and episodes (Apple Podcasts, a show's own page). Each is replayed from a tape of what the
network answered on the day it was saved (`tape.ts`): every fetch, and a video's `yt-dlp -J`, so a run is offline and
reads the same bytes while the sites change. Sound is never kept: an episode's audio is a stub "heard" as one line, so
a run checks finding the episode (its audio, title, show, date), not hearing it. A feed's run lists its posts and opens
the newest as Ore opens one, and flags what the posts get wrong (no title, markup in a title, no date or a date that
can't be, a link twice). `bun run corpus packages/core/corpus/media.json --record` saves the tapes a link is missing,
live; YouTube refuses the cloud, so videos are taped on the Mac. Open tapes are in `media/` with their run in
`media-baseline/`; the rest in `.corpus/media/` (the project's shared files hold them, under `corpus/media/`).

## What it reports
For each file, what changed since the accepted run (title, author, headings, code, tables, formulas, pictures,
first and last words) and its new flags (`audit.ts`): junk in the text (mojibake, HTML or entities left in,
words split at line ends, repeated lines), a broken outline, and, read against the original's own bytes
(`original.ts`, not through Ore's import): text lost, text added, order changed, headings, tables, formulas or
pictures lost. A flag is a lead, not a bug: read the doc.md (and `lost.ts`) first. Known false leads: long
chapter titles, a math paper's formulas counted as lost text, a figure's word labels read as cut paragraphs.

A bug it finds is fixed like any other: a small fixture and a failing test first, a `findings.md` row.

## What it holds, and what it does not yet (2026-12-14)
Web pages: 56, in English, Chinese, Japanese, German, French, Russian, Arabic, Hebrew and Hindi; blogs, news, docs
sites (Sphinx, MkDocs, Docusaurus, mdBook, Quarto, Writerside), open textbooks, health and reference pages, a
whole book on one page. Files: 65. Feeds, videos and episodes: 40.

Not held, because the cloud can't fetch or hear them; each needs the Mac or his browser:
- Pages that refuse a plain fetch: Medium, Stack Overflow, Reddit, X, Khan Academy, PubMed Central, the Feynman
  Lectures. Save them from a signed-in browser tab.
- Scanned PDFs and photos (Vision reads them) and sound files (speech): Mac only.
- Videos off YouTube (Vimeo, Bilibili, a course platform's player), Shorts, a live stream, a playlist; a Spotify
  or Pocket Casts episode link; a podcast in a language other than English or Spanish. YouTube refuses the cloud,
  so these are taped on the Mac.
- Real Word and PowerPoint files (a thesis, a lecture deck): the open ones are Apache POI's test files. His own
  folders cover these in the private run.

