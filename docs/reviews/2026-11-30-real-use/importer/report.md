# Importer: three-day import and reading audit

I brought fourteen sources into the empty Mac library across three forward-only page dates, November 30–December 2, 2026: illustrated article, Wikipedia, YouTube, podcast episode, direct MP3, arXiv paper, scan, PDF slides, PowerPoint, Word, notebook, screenshot, a linked-note EPUB, and a long EPUB. I also imported two feeds through OPML, attached an audiobook, checked cancellation, duplication, refusal, failure/retry, saved highlights, and note persistence, then used the separate iPhone page for books, notes, recall, and Feed. One persistent source-attribution defect was confirmed. This was **not a completed three-day review simulation**: Mac add results said `enrich: skipped`, no exercises or reviews existed, and Mac writes stayed dated November 30 despite advancing the page clock. Native playback, external-app launching, native iPhone behavior, and the unavailable AI/day-rollover paths remain unverified. All owned pages and connections are closed. No repository files were changed; artifacts are confined to this folder and app writes to the assigned scratch libraries.

## Findings

### 1. Podcast import drops the named speaker and the original page's date

**S2 — Mac.** A learner checking who made an explanation has to return to the website. The episode's title and transcript arrive, but its source attribution does not.

1. From a fresh Mac page on an empty scratch library, press ⌘N and add `https://podcasts.ox.ac.uk/probability-puzzle`.
2. Wait for import to finish; this run took **36,518 ms** from submission to the import result.
3. Open **The Probability Puzzle** and inspect its source metadata. The author is empty (the editable placeholder says **Author**) and no date appears.
4. Use the original-page URL. Oxford identifies **David Wallace** under **People** and shows **Date Added: 07/01/2015**.
5. Reload the Mac page and reopen the same source. The missing attribution persists. Read its saved `doc.md`: neither `author` nor `published` is present.

**Expected:** retain the identifiable speaker and preserve the site's date with its correct meaning. “Date Added” is a website-added date; this report does **not** assert that it is the lecture's publication date or that it should silently become one.

**Actual:** both pieces of source context disappear from the reader metadata. The roughly 39-minute audio and transcript were retained, so this is not an episode-detection or empty-transcript failure.

**Reproduction:** **2/2 reader checks of one imported source**: initial import on day 1 and a fresh reload/reopen on day 3. I did not perform two independent downloads. Both the rendered reader and canonical metadata agree.

**Evidence:** [first reader check](day1-podcast.png), [original website](day1-podcast-original.png), [repeat reader check](day3-podcast-metadata-repeat.png), [saved original-page text](podcast-original.txt), [source inventory with frontmatter](source-inventory.json). Canonical source: `items/2026/the-probability-puzzle-01M8PHMVR1EPFKTQRGSNNB5CMC/doc.md` in the assigned Mac library.

**Suspected code:** `packages/core/src/ingest/web.ts:563` returns generic extractor author/date fields; `packages/core/src/ingest/index.ts:286` copies those fields into the audio episode. The visible People/Date Added fields do not reach the result. This is a suspected extraction gap, not a proven patch location.

**Known-row comparison:** F122 concerns loss of extracted publication metadata; F797/F904 concern episode content detection. This source reaches the episode/audio path, but its visible page attribution is not extracted. I did not classify those fixed rows as recurring.

## Known rows seen again

No confirmed recurrence of a fixed row. Existing PDF inline-math, table, and vector-figure limitations were excluded rather than reported anew (including F148/F150/F151 and the intake grid's named gaps). The supplied open-row exclusions and F930–F979 were checked before testing. An apparent raw-math problem in the illustrated article was also present on the original page and was excluded.

The Mac date mismatch below is **not evidence that F739 returned**. The supplied bridge's behavior did not match the required page-clock setup.

## Where the minutes went

These are measured lower bounds, not a reconstructed human time sheet. I did not continuously meter active reading, fixture preparation, or every interaction; script/debugging time is not learner time. Waiting overlaps adding and reading, so columns must not be added together.

| Day | Review | Reading | Adding | Waiting | Lost |
| --- | --- | --- | --- | --- | --- |
| 1 — Nov 30 page date | 0 min; no exercises | Sampled six sources; active reading not continuously metered | Six unique imports: **44.474 s / 0.741 min** total CLI service time | Episode submission-to-result **36.518 s / 0.609 min**, visible import state; included in adding | Speaker/date check required an original-site detour; duration not metered. No observed data loss |
| 2 — Dec 1 page date | 0 min; no exercises | Six new sources plus the paper; active reading not continuously metered | Six unique imports: **3.114 s / 0.052 min** total CLI service time | Paper's richer page reading **45.149 s / 0.752 min**, visible progress | Day-rollover/review validation unavailable; duration not treated as a product cost. Screenshot failure recovered without retyping its path |
| 3 — Dec 2 page date | 0 min; no exercises | Two books, source-note edits, audio attachment, metadata repeat; phone EPUB/recall/chapter navigation | Two Mac EPUB import responses **0.363 s**; OPML service **0.431 s**; audiobook attachment **0.752 s** | Long Mac book usable in **0.738 s**, reopened **0.789 s**; phone first text **0.500 s** | No observed data loss. Phone Feed unavailable through this browser setup; time not counted as a product defect |

Mac canonical snapshots contain **6 → 12 → 14 sources**. The final inventory has **26 current highlights**, **0 exercises**, and **0 reviews**. The two one-paragraph OCR sources each have one highlight covering the entire short body; the other twelve sources each have two. No review ratings, due-date changes, missed-day behavior, daily exercise limits, or review-end totals can therefore be claimed as tested. Phone recall was saved and its source marked Done on December 2, independently of the Mac library.

## Felt slow

| Action | Measured wait | What the learner saw |
| --- | ---: | --- |
| Read the arXiv paper's formulas/tables more fully | **45,149 ms** | Progress was shown; basic text and Original were available |
| Add Oxford podcast episode | **36,518 ms** | Import progress, then the saved episode |
| Add YouTube lecture | **3,317 ms** | Adding, then the transcript source |
| Add arXiv PDF | **2,629 ms** | CLI service duration; not a full press-to-usable measurement |
| Add Wikipedia | **1,817 ms** | Adding, then the saved source |
| Import scanned PDF | **1,776 ms** | Import response after OCR |
| Add illustrated article | **1,322 ms** | Adding, then the saved source |

The complete sorted action measurements, short waits included, are in [felt-slow.md](felt-slow.md); [timings.jsonl](timings.jsonl) preserves raw probes. No >1-second **blank** wait was confirmed. Completion times above 100 ms alone do not prove that initial feedback was absent; that first-feedback latency was not separately measured for every action. Invalid selector/endpoint measurements are explicitly excluded in the appendix.

## Coverage and original comparisons

| Day / source | Checked | Limits |
| --- | --- | --- |
| 1: [Prompt Engineering](https://lilianweng.github.io/posts/2023-03-15-prompt-engineering/) | Lilian Weng, March 15 2023; outline, seven image assets, code, beginning/end; original page comparison | Sampled content, not every code character |
| 1: [Spaced repetition](https://en.wikipedia.org/wiki/Spaced_repetition) | Title, Wikipedia attribution/date, sections, figure, notes; beginning/end highlights verified in final files | Not every reference was followed |
| 1: [3Blue1Brown lecture](https://www.youtube.com/watch?v=aircAruvnKk) | Title, channel, October 5 2017 date, chapters, timed transcript, saved VTT; beginning/end selections | Mock player endpoint is unavailable; native video playback not tested |
| 1: [Oxford episode](https://podcasts.ox.ac.uk/probability-puzzle) | Audio, timed transcript, start/end and original page; speaker/date defect above | Transcript accuracy was sampled, not scored against 39 minutes of listening |
| 1: `chaptered.mp3` | Title/artist metadata, two chapters, ten-second transcript, start/end; retained bytes match input | Existing fixture; not successful macOS `say` generation or an audio-quality evaluation |
| 1–2: [Attention Is All You Need](https://arxiv.org/pdf/1706.03762) | Title, authors, date, 15-page Original, outline, math/table warning, richer page reading, start/end; highlight reanchoring after richer reading | Not a claim of fully faithful mathematical layout; known gaps excluded |
| 2: `scan.pdf` | OCR of one paragraph, image-backed Original, whole-body highlight | Small scan only; no large textbook or handwriting claim |
| 2: `notes.docx` | Title, Ada Learner, headings, list, table values, start/end; compared Word XML | Native Word launch not certified |
| 2: `measuring-recall.ipynb` | Markdown, code indentation, loaded image, table, Output affordance, start/end; original JSON retained | Output disclosure not exhaustively exercised |
| 2: `deck.pptx` | Three slides, headings, two speaker notes, first/last notes, Original slide view; compared PPTX XML | Small synthetic deck |
| 2: [MIT Python lecture slides](https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/e921a690079369751bcce3e34da6c6ee_MIT6_0001F16_Lec1.pdf) | Dropped PDF through app event path; 35 slides, outline, code/text, Original, start/end | Existing vector-figure gap excluded; metadata author `Bell, Ana` retained |
| 2: `screenshot.png` | Visible failure with path retained, successful retry, OCR against original, full short-body highlight | One simple text screenshot |
| 3: `memory-field-notes.epub` | Two chapters; title/author/date; reciprocal untyped note links; closed chapter Notes; hover/click; start/end; saved/edited source note | Small authored EPUB constructed for this run |
| 3: audiobook on that EPUB | Attachment, playback clock 0–10 seconds, Remove and ⌘Z restore; text and highlights preserved | Used existing speech fixture after `say` failed; audible quality/word-follow not certified |
| 3: `pride-and-prejudice.epub` | About 704 KB decoded text; front matter plus 61 chapters; beginning/end, outline, reopen and highlights | Generated wrapper around [public-domain text](https://raw.githubusercontent.com/GITenberg/Pride-and-Prejudice_1342/master/1342-0.txt), license retained; sampled, not read in full or a multi-megabyte stress test |
| 3: `learning-feeds.opml` | Both Lilian Weng and Julia Evans feeds saved; By feed lists both | No recent posts arrived, so Later, mute words, and AI feed line were not exercised |
| 3: iPhone | Separate empty seed; EPUB add/open, note tap, recall save/Done without AI; long-book chapter 30 jump and reopen; 390-point touch page | No native simulator, physical selection handles, keyboard gestures, or Mac sync; Feed blocked by browser CORS |

⌘N paste and ⌘O flowed through the app; file pickers used the supplied mock. The PDF drop used the mock Tauri drag event rather than an OS drag. Highlight creation used real DOM selections and the app's selection handling, not a physical mouse sweep; canonical saves and endpoints were verified. Original PDFs/slide views were exercised in the reader, websites compared in a temporary second page, and local containers inspected read-only. The mock's external-open call is not proof that a native Word/audio/EPUB application launched. [original-checks.json](original-checks.json) records retained originals; all nine imported local-file originals match their input bytes.

## What passed

- Duplicate article returned the existing source and “already here”; source count did not increase.
- GitHub login page was refused with a next step and no saved source.
- Canceling a direct MP3 URL cleared the active import, retained the input, and left no source; cancel response was 45 ms. The earlier arXiv import finished too fast to count as a cancellation test.
- Injected screenshot-import failure showed an error and retained the path; retry saved the source in 806 ms.
- All fourteen sources have persisted start/end coverage in the final highlight inventory, with whole-body selection for the two one-paragraph sources.
- Richer PDF reading preserved the paper's two highlights through reanchoring.
- EPUB chapter notes start closed and their references reveal the matching note on Mac and iPhone.
- Source note survived reload, another edit, and navigation/reopen.
- Audiobook Remove followed by Undo restored the player without losing book text/highlights.
- Long book reopened quickly on Mac; iPhone reopened at chapter 30 after navigating away.
- OPML saved both feeds; no feed was reported skipped.
- iPhone recall saved without AI and Done returned to Home.

## Setup limits and evidence

- **AI and dates:** all successful Mac add results returned `enrich: skipped`; canonical snapshots contain no exercises/reviews. Writes stayed at actual November 30 timestamps despite page-clock moves to December 1 and 2 before reload. Bridge source gates these capabilities behind `ORE_MOCK_REAL_AI`, `ORE_MOCK_ENRICH`, and `ORE_BRIDGE_PAGE_CLOCK`; the observed service did not act like that configured setup. I requested a setup check and did not restart or replace the supplied service. This is a test-environment blocker, not a new product finding. The “Couldn't write prequestions” state cannot be judged as real AI failure in this run.
- **Speech generation:** `say` failed with `sandbox_extension_issue_file failed for /usr/bin: 1 (Operation not permitted)` and produced no usable speech. Empty output was excluded. An existing speech fixture allowed the attachment journey to continue.
- **Playback:** YouTube's mock `player_port` returned null. The UI exposed the unavailable player and Open YouTube, but this does not certify the installed app's player.
- **Phone Feed:** two Follow attempts retained the URL and showed retryable errors. Console evidence identifies preflight HTTP 405; this browser page lacks the native fetch path. See [phone-network-errors.jsonl](phone-network-errors.jsonl) and [retry screenshot](phone-feed-retry-error.png). Not reported as a native-phone bug.
- **Timing:** action probes use monotonic `performance.now()` around the action and stated completion guard; imported-file response is distinct from reader usability. CLI traces provide the marked service-only durations. No frozen page timers were installed. Raw commands preserve mistaken selectors and setup attempts; those are not product findings.

Evidence indexes: [friction log](log.md), [source inventory](source-inventory.json), [final Mac snapshot](final-library.json), [phone IndexedDB export](phone-files.json), [day 1 calls](day1-final-calls.json), [day 2 calls](day2-final-calls.json), [day 3 final calls](day3-mac-final-calls.json). Snapshots are observations, not changes written back to the library.
