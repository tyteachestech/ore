# Importer2 — seven days of adding things

Used the supplied release Mac app in connected WebKit across December 1–7, 2026, advancing only forward with `setSystemTime`. Added and sampled **12 sources**: two live articles, a generated 24-page PDF, a mathematical PDF, two EPUBs, a YouTube video, saved illustrated HTML, a live podcast, chaptered MP3, notebook and screenshot. Reimported every requested kind, searched all twelve by body words, checked retained originals and saved Markdown, tried three required refusals, and saved two real-AI Explain reviews. Read and reopened the EPUB and notebook on one continuing iPhone page after closing the Mac context. **Two S2 findings, each reproduced twice.** This was a compressed import journey, not seven full study sessions or complete readings of the long sources. Native YouTube playback, acoustic transcription accuracy, native iOS file serving/sync, daily-limit saturation and bonus laps were not verified. No diagram was encountered. Only this output folder was written; app and shared findings files were not changed.

## Findings

### 1. A repeated teaching sentence disappears from later PDF pages

**S2 · Mac · 2/2 settled visits, Days 2 and 7, with Reimport between them.** One generated input and its retained original, not two independent documents. The learner loses the explanation immediately before the instruction they are trying to understand. The original PDF survives intact, so this is incomplete imported learning content rather than destruction of the original file.

1. From a fresh Mac page using bridge 1762 and the supplied shim, open Add and paste the absolute path to `codex-out/importer2/inputs/cooling-guide.pdf`. Recreate it if needed with `python3 codex-out/importer2/generate-pdf.py`.
2. Let “Reading the pages for headings, tables and formulas…” finish. Hover the outline rail and choose **Lesson 24: Cooling trial 24**.
3. Read **Check the interpretation**. Compare it with page 24 of the original.
4. Use **Source actions → Reimport**, then reload/reopen the source and return to lesson 24. In this run the second settled visit was Day 7.

**What happened:** the original says “The temperature drops fastest when the gap is largest. A lower k means slower cooling. Trial 24 ends…” The imported paragraph starts **“24 ends with a final reminder…”**. The same first line is absent on **pages 10–24: 15 of 24 pages**. The final markers and all 24 numeric tables remain. Reimport reports the source is already up to date and retains the omission. The loss was present before background processing and remained afterward; it is not an unfinished-processing observation.

**Expected:** keep a body paragraph's teaching sentences even when the author repeats them. Repeated text alone should not identify a printer's running footer.

**Evidence:** [Day 2 settled reading](d2-pdf-last-settled.png), [Day 7 clear repeat](d7-pdf-repeat-clear.png), [original page 24](pdf-original-page24.png), [page-by-page checks](pdf-checks.json), [generator](generate-pdf.py). The Day 2 image has the outline open; Day 7 is the clearer reading evidence. The saved PDF matches the input byte for byte ([final audit](final-audit.json)).

**Suspected file:** `packages/core/src/ingest/pdf.ts:251–262`. The stamp filter considers the first/last three lines and deletes an identical candidate appearing on at least 60% of pages. On the two-digit lessons, the number wraps to the following line, making the preceding teaching line identical on 15 pages—enough to cross that threshold. This is a false-positive neighbor of F862's publisher-stamp removal, not a recurrence of its original unwanted-stamp case.

**Suggested fix:** distinguish a detached page-margin stamp from a line belonging to a body paragraph before deleting it. Add a repeated lesson/checklist paragraph fixture that must remain complete before and after page processing.

### 2. PDF processing replaces readable symbols with raw formula markup

**S2 · Mac · 2/2 settled visits, Days 2 and 7, plus Reimport confirmation.** The learner must decode markup or open the original to read mathematical notation that was initially readable.

1. From a fresh Mac page, Add the absolute path to `packages/core/test/fixtures/intake/files/inline-math.pdf`.
2. Read **Pricing a bundle** while the pages are being processed: Greek symbols and the squared exponent are visible.
3. Let page processing finish. Read the same two paragraphs again.
4. Reimport, then reload/reopen the source. The Day 7 repeat has the same result.

**What happened:** the completed reader shows literal `$\omega \in \Omega$`, `$v(\omega)$`, `$\mu$`, `$\sigma^2$` and other dollar-delimited formulas. The saved `doc.md` contains eight such formulas, and the reader has **zero `.katex` elements**. It has finished processing; no failure or incomplete-content notice explains the raw notation. Reimport does not repair it.

**Expected:** display the mathematical symbols, subscripts and powers. The background improvement should preserve or improve readability.

**Evidence:** [initial readable extraction](d2-formula.png), [after processing](d2-formula-settled.png), [Day 7 repeat](d7-formula-repeat.png), [original](inline-original.png), [saved formula evidence](pdf-checks.json). The original PDF is byte-identical to the fixture.

**Suspected files:** `packages/core/src/ingest/pdf.ts:751,765` inserts the page reader's formulas with single `$` delimiters. `apps/desktop/src/math-md.ts:12` deliberately disables single-dollar source math. The test at `packages/core/test/tables.test.ts:291` expects the single-dollar output, so it does not catch the incompatibility in the rendered reader.

**Suggested fix:** emit Ore's supported inline-math representation when inserting the PDF formula, preserving literal currency and code. Guard both the saved body and the rendered reader after background page processing and reimport.

This concerns the new **D392 PDF formula insertion path**. F148 records incomplete inline-math extraction; here the extracted formula is present but uses syntax the reader deliberately does not render. F1086 and F1093 fixed this class for Markdown/notebooks; the tested notebook now renders correctly.

## UX misses

No additional twice-confirmed UX miss beyond the two reading failures. The stale AI estimates and Finish wording were already excluded by the prompt and are not new findings. I needed to inspect the outline implementation after initially targeting its folded list without hovering; the visible rail then worked. That automation mistake is not counted as a broken control or a measured learner delay.

## Known rows seen come back

No confirmed recurrence of an exact fixed case. F987's known missing podcast speaker attribution remains excluded. F1093/F1094 notebook math/table behavior passed on Mac and iPhone. F739's forwarded dates matched the saved capture and review timestamps. F1070's under-one-minute ending displayed **<1 min**, matching the saved duration. The PDF findings above are neighboring uncovered paths, not claims that these fixed cases regressed.

## Content checks and reimport results

The comparison sampled beginning/end, metadata provided by the input, headings and relevant structure. It is not a word-for-word certification of every spoken sentence. [Final audit](final-audit.json) records all twelve saved sources; [article checks](article-comparisons.json) include literal-match mismatches caused by Markdown/link spacing and site navigation, which are not treated as omissions.

| Source | Original comparison and result |
| --- | --- |
| Some blogging myths | Julia Evans, June 5 2023, 12 headings, opening and final thanks retained. Key point saved. Original HTML kept. |
| Why is DNS still hard to learn? | Julia Evans, July 28 2023, 12 headings, diagnostic code and final gotchas retained. Reimport said up to date; Key point and Done status survived. |
| Cooling field guide | 24 chapter entries, 24 tables and all end markers survive; numbers sampled at first/middle/last pages match. Teaching-line loss is finding 1. Plain-text formula characters remain, though nearby labels are flattened into prose. |
| Pricing a bundle | Maya Reed and both original paragraphs retained; Greek symbols become raw markup after processing: finding 2. |
| Signs and Lines | Ore Fixtures, headings, Visits/Trend table, embedded up-arrow image and poem line breaks survive on Mac. Reimport said up to date. |
| Linked Notes | Ore Fixtures, Rivers/Hills/Lakes, poem, numbered and lettered note text retained in Markdown; Notes folds and index present. No exhaustive footnote interaction test. |
| Josh Kaufman YouTube | Title/channel/date, 13 headings, timestamped transcript and closing applause retained alongside source VTT. Reimport said up to date. Native player unavailable in supplied bridge, with explicit recovery shown. |
| Watching a seed sprout | All three original paragraphs match, including the final shoot/window observation; local image retained and shown on Mac. No author/date supplied. |
| Sleep for success podcast | May 5 2016, recording and 17 timed passages through final credits retained. Play advanced to 0:08 of 9:23, then paused. Reimport said up to date. Speaker metadata is the known limitation. |
| Chaptered Audio Learning | Tagged title/author, 00:00 and 00:04 chapter starts, transcript and original MP3 retained. Reimport said up to date. ASR wording was not acoustically certified. |
| Cooling, measured notebook | Formula renders; $5/$10 and `$HOME/notes` remain literal; Python code, dataframe values 1/82 and 7/61, output fold and ending sentence retained. Reimport said up to date. |
| Testing-effect screenshot | Original displayed and kept; both original sentences match OCR. Reimport said up to date. No author/date supplied. |

All **eight local original files** match the supplied/generated inputs byte for byte. Web sources keep their fetched HTML; YouTube keeps its transcript, and the podcast keeps its audio/page/transcript. Reimport results were no-change results, not tests of a publisher changing a source remotely.

On iPhone, the independently imported EPUB and notebook `doc.md` bodies match the Mac exactly: **240 and 484 characters**, respectively ([phone audit](phone-audit.json)). Both reopened on the same page with their text and structure intact. [Notebook](phone-notebook-reopened.png) has two rendered formulas and one numeric table. The EPUB's 71-byte image exists in IndexedDB but its `/library-file/lib/...` URL cannot be served by this browser setup: `apps/desktop/vite.config.ts:115–119` serves the on-disk seed, not newly written IndexedDB assets. [EPUB](phone-epub-reopened.png) therefore does **not** certify native iPhone image rendering. This is excluded as a harness limitation, not filed as a product bug.

## Refusals

No source folder was created by any of these attempts. Input remained available to correct.

| Attempt | Response and next step | Time |
| --- | --- | ---: |
| Authored login HTML | Says it is for signed-in visitors; open in browser and use Browser tab, or paste text | 794 ms |
| Empty HTML fixture | Says the HTML is empty; save a fresh copy or paste text | 796 ms |
| Broken PDF | Says damaged/partial PDF; download again or export from Preview | 1,293 ms |

Evidence: [login](d7-refusal-login.png), [empty](d7-refusal-empty.png), [broken PDF](d7-refusal-broken.png). A mistakenly typed nonexistent fixture path on Day 4 also got useful check-the-path/drag-file advice; its script timeout is excluded from product wait measurements.

## Saved days, ratings and endings

Canonical source counts at the day boundaries were **2, 4, 6, 8, 10, 12, 12**. Captures fall on the corresponding simulated days. The DNS source's Finish is December 1; the others remained reading. A blogging recall was submitted and then left while AI worked; no finished-source claim is made for it.

| Day | Saved reviews | Saved active time | Saved next due | End screen |
| --- | ---: | ---: | --- | --- |
| 1–2 | 0 | 0 | — | No review ending |
| 3 | 1 Good, confidence 2 | 56,561 ms | Dec 5, 08:01:58 Pacific | <1 min, 1 memory kept, +2 days |
| 4–6 | 0 | 0 | Dec 5 exercise remained waiting | No review ending |
| 7 | 1 Good, confidence 3 | 69,246 ms | Dec 19, 08:03:23 Pacific | 1 min, 1 memory kept |

The second review was two calendar days after its due date and remained available. Both AI suggestions were Easy (4); both saved ratings were the chosen **Good (3)**. The first session ended caught up; the second was closed on its next new exercise. The session receipts match the one-review/one-kept results ([audit](final-audit.json), [Day 3 ending](d3-review-end.png), [Day 7 ending](d7-review-end.png)). Day 3's full ring reflects caught-up completion, not ten minutes of saved time. `review-session.ts:425–457` stops the clock while away/in a source, and caps retained exercise time at three minutes; the two saved durations are below that cap. AI checking is included in review time. These are saved app durations, not independently observed human thinking times. No daily new-exercise limit was reached or certified.

## Where the minutes went

Measured portions only. Reading and troubleshooting were not continuously timed; inventing totals would overstate precision. Waiting overlaps Adding and Review. Automation/code inspection and selector mistakes are excluded from learner-time claims.

| Day | Review recorded | Reading | Adding/reimporting measured | Waiting | Lost / recovery |
| --- | ---: | --- | ---: | --- | --- |
| 1 | 0 | Two articles, one Key point each, recall/Finish; unmeasured | 1.611 s | Recall AI still working when left; no exact completion time | No quantified loss |
| 2 | 0 | PDF first/last pages, table/formula comparison; unmeasured | 5.235 s | Background page processing visible; total not timed | Original comparison exposed missing sentence and raw math |
| 3 | 0.943 min | Two EPUB samples; unmeasured | 2.067 s | Explain complete by 19.272 s observation | No quantified loss |
| 4 | 0 | Video transcript and illustrated saved page; unmeasured | 9.189 s | Included in Adding | Native video playback unavailable; harness limit |
| 5 | 0 | Podcast transcript/audio and MP3 chapters; unmeasured | 28.851 s | Podcast import 13.897 s; reimport 13.119 s | No quantified product loss |
| 6 | 0 | Notebook and screenshot; unmeasured | 2.320 s, excluding untimed successful screenshot reimport | Included in Adding | No quantified loss |
| 7 | 1.154 min | Reopened PDF failures; twelve searches; two phone reads | 1.048 s Mac reimport; 0.046 s measured phone notebook import | Explain 10.426 s; searches total 9.536 s | Three correct refusals total 2.883 s; two unresolved PDF detours |

## Felt slow

Every successfully captured action interval is listed below, slowest first. These use `performance.now()` around the action and include automation overhead. The first Explain measurement is an upper bound from the first completed-feedback observation. The 3.342-second ending includes animation. Visible working states were present in the sampled long imports/checks. No twice-reproduced blank wait over one second or unacknowledged press over 100 ms was established. Failed selector waits, terminal-input recovery and the phone import's intentional return to Home are excluded.

| Day | Action | Measured interval |
| --- | --- | ---: |
| 3 | Explain check observed complete by | 19,272 ms |
| 5 | Add Sleep for success podcast | 13,897 ms |
| 5 | Reimport podcast | 13,119 ms |
| 7 | Day 7 Explain check | 10,426 ms |
| 4 | Add Josh Kaufman video | 4,847 ms |
| 4 | Reimport YouTube | 3,544 ms |
| 3 | Good rating to ending | 3,342 ms |
| 2 | Add 24-page cooling PDF | 1,821 ms |
| 2 | Reimport cooling PDF | 1,529 ms |
| 7 | Refuse broken | 1,293 ms |
| 7 | Reimport web article | 1,048 ms |
| 2 | Reimport formula PDF | 1,042 ms |
| 5 | Reimport MP3 | 1,037 ms |
| 6 | Add screenshot | 970 ms |
| 6 | Add cooling notebook | 913 ms |
| 2 | Add inline formula paper | 843 ms |
| 3 | Add table EPUB | 828 ms |
| 1 | Add blogging article | 812 ms |
| 7 | Search ukulele | 807 ms |
| 7 | Search teleported | 802 ms |
| 1 | Add DNS article | 799 ms |
| 4 | Add saved HTML lesson | 798 ms |
| 5 | Add chaptered MP3 | 798 ms |
| 3 | Add linked notes EPUB | 796 ms |
| 7 | Refuse empty | 796 ms |
| 7 | Search getaddrinfo | 795 ms |
| 7 | Search levee | 795 ms |
| 7 | Search general names | 795 ms |
| 7 | Refuse login | 794 ms |
| 7 | Search tonight | 794 ms |
| 7 | Search wet paper | 794 ms |
| 7 | Search twenty-one | 793 ms |
| 7 | Search THERMAL24 | 792 ms |
| 7 | Search Quiz yourself | 791 ms |
| 7 | Search biological clock | 790 ms |
| 7 | Search buyer | 788 ms |
| 3 | Reimport EPUB | 443 ms |
| 6 | Reimport notebook | 437 ms |
| 2 | PDF outline jump to lesson 24 | 380 ms |
| 7 | Phone open EPUB | 117 ms |
| 7 | Phone import notebook to Home | 46 ms |
| 1 | Recall Continue response | 26 ms |

## What passed

- All twelve sources were searchable by a distinctive word or phrase from their bodies.
- Every requested source kind reimported without duplicates; the article's Key point and Done status survived.
- All eight local originals remained byte-identical to their inputs.
- Login-only HTML, empty HTML and damaged PDF were refused with useful next steps and no source created.
- EPUB tables, poem line breaks and note text survived; the Mac embedded image loaded.
- Notebook formulas, currency, code and numeric output survived on Mac and iPhone.
- Screenshot OCR preserved both sentences and retained the original image.
- Podcast audio played and paused; timed text reached the closing credits.
- Simulated capture dates, the missed due date and saved next-review dates matched library files.
- Both recorded ratings were the learner's Good choice, despite AI suggesting Easy.
- Both review endings matched the saved count and duration.
- Both phone sources reopened within the continuing page with matching saved bodies.

## Run closure

Closed the owned pages and contexts and disconnected from the supplied browser. No server was started or stopped. No application code, shared findings file, personal library or installed app was changed. Generated inputs and all evidence stay under `codex-out/importer2/`; inputs are disposable and the PDF generator is retained beside this report.
