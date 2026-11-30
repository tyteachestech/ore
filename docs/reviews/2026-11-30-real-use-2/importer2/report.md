# Importer2 — second real-use round

## Coverage and limits

Used the release Mac web app with the real CLI and Codex AI on an empty, dedicated library, advancing through November 30, December 1 and December 2, 2026; then used one continuing iPhone page. Attempted the requested additional source types, saved **25 Mac sources**, inspected and highlighted **17** of them (including the first and last of ten playlist lessons), completed one source's Finish flow, edited a saved highlight note and reimported, and rated one Explain exercise. On iPhone, three file imports matched the Mac's titles and Markdown bodies exactly; two pasted links were queued after browser network failures. Read the prior round and intake gaps before testing. This is an import-focused run, not three complete ten-minute review sessions. Native sharing, native video playback, successful phone link parity, missed-day behavior, daily-limit saturation and bonus laps remain unverified. No application files were changed; all test artifacts are in this folder.

## Findings

### 1. Vimeo's login failure sends the learner to unrelated upgrade advice

**S2 · Mac · 2/2 attempts · 7.111 seconds of failed import waits, plus unmeasured troubleshooting.**

I wanted to add a video and start reading. The importer refused it safely, but its explanation made recovery a command-line research task. The underlying Vimeo authentication requirement is not the reported bug; the user-facing recovery is.

Steps from a fresh Mac page connected to this tester's bridge:

1. Open Home, then **+ Add**.
2. Paste `https://vimeo.com/76979871` and press Enter.
3. Wait for the error: 3,807 ms in the first attempt.
4. Close Add, reopen it and submit the same URL. The second attempt returned the same error in 3,304 ms. The retry was in the same running page, not a new browser context.

**Expected:** Explain that this video requires authenticated access and give a supported next step that addresses that cause. If Ore cannot obtain it through this route, say so plainly and name an available alternative, such as adding a transcript the learner already has.

**Actual:** The error says “The web client only works when logged-in,” lists `--cookies`, `--cookies-from-browser`, `--username`, `--password`, `--netrc-cmd` and `--netrc`, points to a downloader FAQ, then says to run `brew upgrade yt-dlp`. Add has no place to supply those arguments. The upgrade advice does not address the reported authentication requirement. No source was saved, and no credentials or upgrade command were supplied during this test.

Screenshots: [first attempt](d3-Vimeo-add-error.png), [repeat](d3-Vimeo-retry-error.png). These paths are relative to `codex-out/importer2/`. Exact visible text is in their adjacent `.txt` files; timings are in [timings.jsonl](timings.jsonl).

Suspected cause: `packages/core/src/ingest/youtube.ts:259`, in `ytdlpRun`, passes the last stderr line directly into the learner's error and appends the same upgrade instruction for every nonzero exit. This conflicts with the useful-next-step requirement for refused imports (D96).

## Known rows seen again

**No fixed row was conclusively reproduced.** Named intake gaps and the excluded open rows are not new findings here. In particular, relative Markdown pictures and the basic saved-HTML adjacent-file case worked; this run does not reopen F674 or F684.

Two independently imported Markdown files showed single-dollar formulas as literal text. Looking up `apps/desktop/src/math-md.ts:11` and D38 was necessary to learn that this is intentional: double-dollar math is supported; single dollars remain dollars. This is logged as learning friction, not a new rendering defect or a recurrence of the PDF-math gap. The screen did not explain this syntax boundary. Evidence: [first formula](d1-markdown-math.png), [second formula](d2-formula-repeat-start.png).

## What passed

- Substack retained the article title, Ethan Mollick byline, October 20, 2024 date, four headings, illustrations and ending; opening and ending Key points were saved.
- GitHub README retained structure, pictures, code and its license ending; the single Python file retained its fenced code through the final method.
- Markdown preserved frontmatter title/author/date, a relative picture, table and fenced code; the supported double-dollar display formula rendered.
- Plain text retained the supplied paragraphs; the filename supplied the title where metadata was absent.
- Saved HTML loaded its adjacent image; no live network fetch was needed for that local image case.
- Footnote HTML retained the two section headings in the outline and its reference opened Notes; the input's navigation table of contents was removed as navigation.
- The synthetic long article retained all 30 sections and its final paragraph; beginning and ending highlights saved.
- The small two-column PDF preserved left-column then right-column text and bottom notes, plus its title and author.
- Password-protected and invalid PDFs gave different, appropriate recovery instructions and did not create broken sources.
- The Google-Docs-shaped DOCX fixture retained all three marked paragraphs; absent metadata used a filename fallback.
- Kindle-style clippings remained readable with book name, location/date, highlight and note text; this verifies text import only.
- Captionless Big Buck Bunny imported through Mac speech transcription, with a timed “Hmm...” at 00:54 and retained description; downloaded metadata had no manual or automatic subtitle tracks.
- The YouTube playlist saved ten lessons; the first and last opened with timed transcripts and chapter outlines and accepted beginning/end highlights.
- A committed README highlight-note edit survived reimport: “Saved edit before reimport: backward follows the computation graph.”
- The day-one Markdown note remained saved on later days.
- A real Explain grade suggested Hard, while the learner's chosen Good remained available and was recorded separately.
- Three phone file titles and bodies exactly matched their Mac imports; plain text also reopened within the continuing phone journey.

## Source-by-source evidence

All filenames below are in this folder. “Start/end” means the corresponding reader screenshots and audit JSON, not proof that every sentence was compared. Images, tables, math, code and timestamps were checked where present in the sample; a source without one of those features cannot establish its support.

| Source | Result and sample limits | Evidence prefix / artifact |
|---|---|---|
| Substack: Thinking Like an AI | Imported; article metadata, images, outline and ending checked | `d1-substack-*`, `inventory.json` |
| Medium spaced-repetition article | Bot-check refusal in 805 ms; useful browser/paste recovery; content fidelity untested | `d1-medium.*` |
| `karpathy/micrograd` README | Imported; title/byline, headings, three loaded pictures, code, license ending | `d1-readme-*` |
| `micrograd/engine.py` | Imported fenced code; selection covered the whole code block, not separate start/end anchors | `d1-code-*` |
| Markdown with relative image | Imported image, table, code, metadata; single-dollar math caveat above | `d1-markdown-*` |
| Plain `.txt` | Imported whole sample, two saved highlights | `d1-text-*` |
| Saved HTML and adjacent image | Local fixture, not a newly created browser Save Complete bundle | `d1-saved-html-*` |
| Japanese Wikipedia | Live URL refused with HTTP 429; continued with existing saved markup fixture | `d2-Japanese-page-add-error.*`, `d3-japanese-complete-*` |
| Arabic page | Saved markup opened with Arabic and mixed English; no translation-accuracy assessment | `d2-arabic-*` |
| Footnotes and TOC | Authored small HTML sample; headings and footnote interaction checked | `d2-footnotes-*`, `d2-footnote-open.*` |
| 30,000-word article | Authored repetitive Markdown: 30,000 body words, 30 sections; not a complex live publication | `d2-long-*` |
| Two-column chapter PDF | Authored one-page, 87-word layout sample with small bottom notes; not a full textbook chapter | `d2-pdf-*` |
| Locked PDF | Safely refused; suggests unlocking/exporting in Preview | `d2-Locked-PDF-add-error.*` |
| Broken file named `.pdf` | Safely refused; suggests redownload or readable export | `d2-Broken-PDF-add-error.*` |
| Google Docs export | Existing Google-Docs-shaped DOCX fixture, not a new export from a Google account | `d2-google-doc-*` |
| Captionless YouTube | Big Buck Bunny, `aqz-KE-bpKQ`; sparse speech makes this a weak long-transcription-quality test | `d3-nocaptions-*`, `nocaptions-metadata.json` |
| YouTube playlist | Neural Networks: Zero to Hero, ten saved lessons; intermediate eight not individually read/highlighted | `d3-playlist-first-*`, `d3-playlist-last-*` |
| Vimeo | Twice refused; recovery finding above | `d3-Vimeo-*-error.*` |
| Kindle highlights | Authored `My Clippings.txt`; no automatic attachment to books or proprietary Kindle-format claim | `d2-kindle-*` |
| iPhone | Plain text, DOCX, second formula Markdown saved; Substack and README links queued | `phone-*-reader.png`, `phone-files.json`, `verification.json` |

## Saved-data and day checks

Snapshots read the tester's library without modifying it. Counts are at each snapshot, not a promise that background enrichment had finished.

| Simulated day, starting 08:00 Pacific | Sources | Exercise files | Recorded ratings | Checked against the screen |
|---|---:|---:|---:|---|
| Nov 30 | 6 | 0 | 0 | Empty-library start; Finish used; no review credit claimed |
| Dec 1 | 14 | 6 | 0 | Drafts appeared after background work; no review credit claimed |
| Dec 2 | 25 | 19 | 1 | End screen: one memory kept, +2 days, 1 minute; Home: 1 of 10 minutes |

The Dec 2 saved rating is **Good (3)** with **AI suggestion Hard (2)** and **102,240 ms** elapsed. Its saved next due date is **December 4 at 08:02:43 Pacific**. The end receipt records one review, one memory kept, zero rescued and two days. The settled end screen agrees: [screenshot](d3-end-settled.png). The elapsed value is 1 minute 42.240 seconds, includes automation dwell, and is below the three-minute per-exercise credit cap. It is not a measurement of human learning time.

Date advancement used `setSystemTime` before reload, moving forward only; timers were not installed/frozen. Because the test moved dates quickly while enrichment was still running, background drafting crossed a day boundary. I did not certify new-exercise daily limits or every remaining exercise's eligibility. Evidence: `day1-files.json`, `day2-files.json`, `day3-files.json`, `inventory.json`, [verification.json](verification.json).

Phone parity compares the saved title and Markdown body, excluding expected capture-date and ID differences: plain text **215 characters**, DOCX **189**, formula Markdown **226**, all exact matches. This is independent-import parity, not a sync test.

## Where the minutes went

These are measured intervals, not reconstructed session totals. Reading, navigation and troubleshooting were not continuously timed. Waiting overlaps adding: **do not add the columns together**. Import timing ends when Add closes or an error appears; it can precede a usable reader.

| Day | Review | Reading | Adding / reimporting | Waiting | Lost / failed attempts |
|---|---|---|---|---|---|
| Nov 30 | 0 recorded | Not measured; six sources sampled and one Finish flow | 6.103 s measured import intervals | Included in adding; AI completion not precisely timed | Medium refusal: 0.805 s; recovery time unmeasured |
| Dec 1 | 0 recorded | Not measured; imported samples and start/end highlighting | 14.127 s imports + 1.607 s reimport = **15.734 s** | Included in adding; PDF alone 5.071 s | Japanese, locked and broken refusals: **2.400 s** combined; recovery unmeasured |
| Dec 2 | **1 min 42.240 s** credited, including automation dwell | Not measured; video/playlist samples and phone files | Mac **48.361 s**; phone file sheet closures **0.138 s**, not reader-ready time | Included in adding; playlist 31.899 s, captionless video 9.351 s | Vimeo **7.111 s** plus unmeasured troubleshooting; phone network waits unmeasured |

## Felt slow

The table below includes **every captured action interval**, longest first, including fast controls for comparison. Timings use `performance.now()` around actions and include automation round trips. They do not separately measure the first visible feedback; therefore these numbers alone do not prove a blank wait or a press ignored for 100 ms. Selector timeouts caused by the test script are excluded. The exact latency of real AI grading/Finish feedback was not captured.

| Day | Action | ms |
|---|---|---:|
| 3 | Playlist add | 31899 |
| 3 | No-caption YouTube add | 9351 |
| 2 | Two-column PDF add | 5071 |
| 3 | Vimeo add | 3807 |
| 3 | Vimeo retry | 3304 |
| 2 | README reimport after note edit | 1607 |
| 2 | Japanese saved page add | 1374 |
| 1 | add Substack submit | 1302 |
| 2 | Arabic saved page add | 1301 |
| 1 | GitHub README add | 1294 |
| 1 | Saved HTML add | 819 |
| 2 | Locked PDF add | 813 |
| 1 | Medium add | 805 |
| 2 | Second formula add | 805 |
| 1 | Plain text add | 797 |
| 2 | Footnote page add | 797 |
| 2 | Kindle clippings add | 797 |
| 2 | Japanese page add | 795 |
| 1 | GitHub code add | 794 |
| 2 | Long article add | 793 |
| 2 | Broken PDF add | 792 |
| 2 | Google Docs export add | 789 |
| 3 | Good rating to next exercise | 312 |
| 1 | Markdown file add | 292 |
| 1 | Finish Done | 75 |
| 3 | Phone plain file submit | 55 |
| 3 | Phone formula file submit | 42 |
| 3 | Phone Google export submit | 41 |

## Unresolved observations and harness limits

- Japanese saved markup included a protocol-relative image without its corresponding offline asset/base context. Its broken image is not certified as a new importer defect from this fixture.
- Single-dollar math friction is documented above but follows D38. No request to change that settled decision is implied.
- Twice, text typed into a note input without committing with Enter was absent after a harness reload. No corresponding saved note write was found. That is not evidence of losing an already saved note; the committed-note reimport check passed. Native close/blur persistence needs a separate controlled test.
- Phone links encountered cross-origin fetch denial in this browser setup (`phone-errors.jsonl`). The UI queued them with Mac/retry guidance. No proxy workaround was added, so successful pasted-link content parity is unverified.
- File inputs were exercised through the phone screen with touch navigation and Playwright file selection; the native iOS share sheet was not available.
- The supplied video-player mock could not prove native playback. Transcript import and timestamp presence were checked instead.
- No repeatable crash, saved-data loss or block of the whole daily loop was confirmed. This does not certify untested behaviors.

The chronological working evidence is [log.md](log.md); raw action intervals are [timings.jsonl](timings.jsonl). Application source and shared findings were left unchanged.
